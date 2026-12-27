import { Router } from 'express';
import {
  BudgetTransactionType,
  PriorityLevel,
  PurchaseRequestStatus,
  RequestType,
} from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../config/prisma';
import { authenticate } from '../../middleware/auth';
import { assertLabAccess, buildLabScopeWhere, requireAdmin, requireLabIncharge } from '../../middleware/rbac';
import { validate } from '../../middleware/validate';
import { buildPaginationMeta, getSkipTake, paginationQuerySchema } from '../../common/pagination';
import { sendCreated, sendSuccess } from '../../common/response';
import { generateDocNumber } from '../../common/generators';
import { writeAuditLog } from '../../common/audit';
import { createNotification } from '../../common/notify';
import { calculateBudgetSummary, D, round2 } from '../../common/decimal';
import { BadRequestError, ConflictError, NotFoundError } from '../../common/errors';
import { ACTIVE_REQUEST_STATUSES, assertValidRequestTransition } from './requestStateMachine';

const router = Router();
router.use(authenticate);

// Check duplicate active requests for same lab + equipment
router.post(
  '/check-duplicates',
  validate({
    body: z.object({
      laboratoryId: z.string().uuid().optional(),
      equipmentIds: z.array(z.string().uuid()).min(1),
    }),
  }),
  async (req, res, next) => {
    try {
      const targetLabId = req.user!.isAdmin ? req.body.laboratoryId : req.user!.laboratoryId;
      if (!targetLabId) throw new BadRequestError('Laboratory is required');
      assertLabAccess(req.user!, targetLabId);
      const matches = await prisma.purchaseRequest.findMany({
        where: {
          laboratoryId: targetLabId,
          status: { in: ACTIVE_REQUEST_STATUSES },
          items: { some: { equipmentId: { in: req.body.equipmentIds } } },
        },
        select: { id: true, requestNumber: true, title: true, status: true, createdAt: true },
      });
      sendSuccess(res, { hasDuplicates: matches.length > 0, matches });
    } catch (err) {
      next(err);
    }
  },
);

// Admin pending review queue
router.get('/review-queue', requireAdmin, async (_req, res, next) => {
  try {
    const queue = await prisma.purchaseRequest.findMany({
      where: {
        status: { in: ['SUBMITTED', 'UNDER_REVIEW', 'CLARIFICATION_REQUIRED', 'APPROVED', 'PARTIALLY_APPROVED'] },
      },
      include: {
        laboratory: { select: { id: true, code: true, shortName: true, name: true } },
        requestedBy: { select: { id: true, fullName: true, employeeId: true } },
        items: true,
      },
      orderBy: [{ priority: 'desc' }, { createdAt: 'asc' }],
    });
    sendSuccess(res, queue);
  } catch (err) {
    next(err);
  }
});

// List requests (Admin sees all 4 labs; LAB_INCHARGE sees only their assigned lab)
router.get(
  '/',
  validate({
    query: paginationQuerySchema.extend({
      laboratoryId: z.string().uuid().optional(),
      status: z.nativeEnum(PurchaseRequestStatus).optional(),
      requestType: z.nativeEnum(RequestType).optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      const { page, limit, search, laboratoryId, status, requestType } = req.query as unknown as {
        page: number;
        limit: number;
        search?: string;
        laboratoryId?: string;
        status?: PurchaseRequestStatus;
        requestType?: RequestType;
      };
      const where = {
        ...buildLabScopeWhere(req.user!, laboratoryId),
        ...(status ? { status } : {}),
        ...(requestType ? { requestType } : {}),
        ...(search ? { OR: [{ requestNumber: { contains: search } }, { title: { contains: search } }] } : {}),
      };
      const [total, items] = await prisma.$transaction([
        prisma.purchaseRequest.count({ where }),
        prisma.purchaseRequest.findMany({
          where,
          ...getSkipTake(page, limit),
          include: {
            laboratory: { select: { id: true, code: true, shortName: true, name: true } },
            requestedBy: { select: { id: true, fullName: true } },
            _count: { select: { items: true } },
          },
          orderBy: { createdAt: 'desc' },
        }),
      ]);
      sendSuccess(res, items, 200, buildPaginationMeta(page, limit, total));
    } catch (err) {
      next(err);
    }
  },
);

// Detailed view (includes available lab budget, previous requests, and duplicate warnings for Admin)
router.get('/:id', async (req, res, next) => {
  try {
    const pr = await prisma.purchaseRequest.findUnique({
      where: { id: req.params.id },
      include: {
        laboratory: true,
        requestedBy: { select: { id: true, fullName: true, email: true, employeeId: true } },
        reviewedBy: { select: { id: true, fullName: true } },
        budget: true,
        items: {
          include: {
            equipment: { select: { id: true, sku: true, name: true, trackingMode: true } },
            incident: { select: { id: true, incidentNumber: true, incidentType: true, severity: true } },
          },
        },
        statusHistory: {
          include: { performedBy: { select: { id: true, fullName: true, role: true } } },
          orderBy: { createdAt: 'asc' },
        },
        purchaseOrders: {
          select: { id: true, poNumber: true, status: true, totalAmount: true, issuedAt: true, vendor: { select: { companyName: true } } },
          orderBy: { createdAt: 'desc' },
        },
      },
    });
    if (!pr) throw new NotFoundError('Request');
    assertLabAccess(req.user!, pr.laboratoryId);

    // Extra review context
    const equipIds = pr.items.map((i) => i.equipmentId).filter((v): v is string => Boolean(v));
    const [labBudgets, previousRequests, duplicateWarnings] = await Promise.all([
      req.user!.isAdmin
        ? prisma.budget.findMany({ where: { laboratoryId: pr.laboratoryId, isActive: true } })
        : Promise.resolve([]),
      prisma.purchaseRequest.findMany({
        where: { laboratoryId: pr.laboratoryId, id: { not: pr.id } },
        take: 5,
        orderBy: { createdAt: 'desc' },
        select: { id: true, requestNumber: true, title: true, status: true, totalEstimatedAmount: true, createdAt: true },
      }),
      equipIds.length
        ? prisma.purchaseRequest.findMany({
            where: {
              id: { not: pr.id },
              laboratoryId: pr.laboratoryId,
              status: { in: ACTIVE_REQUEST_STATUSES },
              items: { some: { equipmentId: { in: equipIds } } },
            },
            select: { id: true, requestNumber: true, title: true, status: true },
          })
        : Promise.resolve([]),
    ]);

    sendSuccess(res, {
      ...pr,
      labBudgets: labBudgets.map((b) => ({ ...b, summary: calculateBudgetSummary(b) })),
      previousRequests,
      duplicateWarnings,
    });
  } catch (err) {
    next(err);
  }
});

// Create multi-item material or repair request
router.post(
  '/',
  requireLabIncharge,
  validate({
    body: z.object({
      laboratoryId: z.string().uuid().optional(),
      requestType: z.nativeEnum(RequestType),
      priority: z.nativeEnum(PriorityLevel).default('NORMAL'),
      title: z.string().min(4).max(200),
      justification: z.string().min(10),
      requiredDate: z.string().datetime().optional().nullable(),
      submitImmediately: z.boolean().default(true),
      duplicateOverride: z.boolean().default(false),
      duplicateReason: z.string().optional(),
      items: z
        .array(
          z.object({
            equipmentId: z.string().uuid().optional().nullable(),
            incidentId: z.string().uuid().optional().nullable(),
            categoryName: z.string().max(120).optional(),
            itemName: z.string().min(2).max(180),
            specifications: z.string().optional(),
            damagedOrMissingQty: z.coerce.number().min(0).default(0),
            requestedQty: z.coerce.number().positive(),
            estimatedUnitPrice: z.coerce.number().min(0),
            unitOfMeasurement: z.string().max(30).default('UNIT'),
          }),
        )
        .min(1),
    }),
  }),
  async (req, res, next) => {
    try {
      // LAB_INCHARGE always derives laboratory from authenticated user
      const targetLabId = req.user!.isAdmin ? req.body.laboratoryId : req.user!.laboratoryId;
      if (!targetLabId) throw new BadRequestError('Laboratory is required');
      assertLabAccess(req.user!, targetLabId);

      const lab = await prisma.laboratory.findUnique({ where: { id: targetLabId } });
      if (!lab) throw new NotFoundError('Laboratory');

      const equipIds = req.body.items
        .map((i: { equipmentId?: string | null }) => i.equipmentId)
        .filter((v: string | null | undefined): v is string => Boolean(v));

      if (equipIds.length > 0 && !req.body.duplicateOverride) {
        const dup = await prisma.purchaseRequest.findFirst({
          where: {
            laboratoryId: lab.id,
            status: { in: ACTIVE_REQUEST_STATUSES },
            items: { some: { equipmentId: { in: equipIds } } },
          },
          select: { requestNumber: true, title: true },
        });
        if (dup) {
          throw new ConflictError(
            `Duplicate active request detected (${dup.requestNumber}: ${dup.title}). Enable duplicate override with a reason to proceed.`,
          );
        }
      }

      const calculatedItems = await Promise.all(
        req.body.items.map(async (item: {
          equipmentId?: string | null;
          incidentId?: string | null;
          categoryName?: string;
          itemName: string;
          specifications?: string;
          damagedOrMissingQty: number;
          requestedQty: number;
          estimatedUnitPrice: number;
          unitOfMeasurement: string;
        }) => {
          let snapshot = '0.000';
          if (item.equipmentId) {
            const inv = await prisma.laboratoryInventory.findUnique({
              where: { laboratoryId_equipmentId: { laboratoryId: lab.id, equipmentId: item.equipmentId } },
            });
            snapshot = inv ? inv.availableQty.toString() : '0.000';
          }
          const lineTotal = round2(D(item.requestedQty).mul(D(item.estimatedUnitPrice)));
          return {
            equipmentId: item.equipmentId ?? null,
            incidentId: item.incidentId ?? null,
            categoryName: item.categoryName ?? null,
            itemName: item.itemName,
            specifications: item.specifications ?? null,
            currentStockSnapshot: snapshot,
            damagedOrMissingQty: item.damagedOrMissingQty,
            requestedQty: item.requestedQty,
            estimatedUnitPrice: round2(item.estimatedUnitPrice).toFixed(2),
            estimatedTotalPrice: lineTotal.toFixed(2),
            unitOfMeasurement: item.unitOfMeasurement,
          };
        }),
      );

      const totalEstimated = calculatedItems.reduce((acc, i) => acc.add(D(i.estimatedTotalPrice)), D(0));
      const initialStatus: PurchaseRequestStatus = req.body.submitImmediately ? 'SUBMITTED' : 'DRAFT';

      const created = await prisma.$transaction(async (tx) => {
        const pr = await tx.purchaseRequest.create({
          data: {
            requestNumber: generateDocNumber('REQ'),
            laboratoryId: lab.id,
            requestedById: req.user!.id,
            requestType: req.body.requestType,
            priority: req.body.priority,
            status: initialStatus,
            title: req.body.title,
            justification: req.body.justification,
            requiredDate: req.body.requiredDate ? new Date(req.body.requiredDate) : null,
            duplicateOverride: req.body.duplicateOverride,
            duplicateReason: req.body.duplicateReason ?? null,
            totalEstimatedAmount: round2(totalEstimated).toFixed(2),
            submittedAt: req.body.submitImmediately ? new Date() : null,
            items: { create: calculatedItems },
            statusHistory: {
              create: [
                {
                  previousStatus: null,
                  newStatus: initialStatus,
                  performedById: req.user!.id,
                  comments: req.body.submitImmediately ? 'Submitted to Central Admin for review' : 'Saved as draft',
                },
              ],
            },
          },
          include: { items: true },
        });

        if (req.body.submitImmediately) {
          await createNotification(
            {
              notifyAdmins: true,
              type: 'REQUEST_SUBMITTED',
              title: `New Request ${pr.requestNumber} (${lab.shortName})`,
              message: `${pr.title} submitted by ${req.user!.fullName} (Est. INR ${pr.totalEstimatedAmount}).`,
              entityType: 'PURCHASE_REQUEST',
              entityId: pr.id,
            },
            tx,
          );
        }
        await writeAuditLog(
          { actorId: req.user!.id, action: 'REQUEST_CREATED', entityType: 'PURCHASE_REQUEST', entityId: pr.id },
          tx,
        );
        return pr;
      });
      sendCreated(res, created);
    } catch (err) {
      next(err);
    }
  },
);

// Central Admin review decision: Approve, Partially Approve (per-item), Reject (reason required), Request Clarification, Approve Repair, etc.
router.post(
  '/:id/review',
  requireAdmin,
  validate({
    body: z.object({
      action: z.enum([
        'START_REVIEW',
        'APPROVE',
        'PARTIALLY_APPROVE',
        'REJECT',
        'REQUEST_CLARIFICATION',
        'START_REPAIR',
        'COMPLETE_REPAIR',
        'CANCEL',
      ]),
      comments: z.string().max(1000).optional(),
      rejectionReason: z.string().max(1000).optional(),
      budgetId: z.string().uuid().optional().nullable(),
      items: z
        .array(
          z.object({
            itemId: z.string().uuid(),
            approvedQty: z.coerce.number().min(0),
            approvedUnitPrice: z.coerce.number().min(0),
            adjustmentNotes: z.string().max(500).optional(),
          }),
        )
        .optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      const { action, comments, rejectionReason, budgetId, items } = req.body;
      if (action === 'REJECT' && !rejectionReason?.trim()) {
        throw new BadRequestError('A rejection reason is mandatory when rejecting a request.');
      }

      const targetStatusMap: Record<string, PurchaseRequestStatus> = {
        START_REVIEW: 'UNDER_REVIEW',
        APPROVE: 'APPROVED',
        PARTIALLY_APPROVE: 'PARTIALLY_APPROVED',
        REJECT: 'REJECTED',
        REQUEST_CLARIFICATION: 'CLARIFICATION_REQUIRED',
        START_REPAIR: 'UNDER_REPAIR',
        COMPLETE_REPAIR: 'REPAIR_COMPLETED',
        CANCEL: 'CANCELLED',
      };
      const targetStatus = targetStatusMap[action];

      const updated = await prisma.$transaction(async (tx) => {
        const prRows = await tx.$queryRaw<Array<{ id: string; requestNumber: string; laboratoryId: string; status: PurchaseRequestStatus; requestType: RequestType; budgetId: string | null; reservedAmount: string }>>`
          SELECT id, requestNumber, laboratoryId, status, requestType, budgetId, reservedAmount
          FROM purchase_requests WHERE id = ${req.params.id} FOR UPDATE
        `;
        if (!prRows.length) throw new NotFoundError('Request');
        const pr = prRows[0];

        assertValidRequestTransition(pr.status, targetStatus, pr.requestType);

        const existingItems = await tx.purchaseRequestItem.findMany({ where: { requestId: pr.id } });
        let totalApproved = D(0);
        let nextReserved = D(pr.reservedAmount);
        let nextBudgetId = budgetId ?? pr.budgetId;

        if (action === 'APPROVE' || action === 'PARTIALLY_APPROVE') {
          for (const ex of existingItems) {
            const override = items?.find((i: { itemId: string }) => i.itemId === ex.id);
            const appQty = override ? D(override.approvedQty) : action === 'APPROVE' ? D(ex.requestedQty) : D(0);
            const appPrice = override ? round2(override.approvedUnitPrice) : round2(ex.estimatedUnitPrice);
            const appTotal = round2(appQty.mul(appPrice));

            await tx.purchaseRequestItem.update({
              where: { id: ex.id },
              data: {
                approvedQty: appQty.toFixed(3),
                approvedUnitPrice: appPrice.toFixed(2),
                approvedTotalPrice: appTotal.toFixed(2),
                adjustmentNotes: override?.adjustmentNotes ?? null,
              },
            });
            totalApproved = totalApproved.add(appTotal);
          }

          // Reserve approved budget atomically (for non-zero approved amount if budget selected)
          if (nextBudgetId && totalApproved.gt(0) && pr.requestType !== 'REPAIR') {
            const bRows = await tx.$queryRaw<Array<{ id: string; allocatedAmount: string; reservedAmount: string; committedAmount: string; spentAmount: string; name: string }>>`
              SELECT id, allocatedAmount, reservedAmount, committedAmount, spentAmount, name
              FROM budgets WHERE id = ${nextBudgetId} FOR UPDATE
            `;
            if (!bRows.length) throw new NotFoundError('Budget');
            const b = bRows[0];
            const avail = round2(D(b.allocatedAmount).sub(D(b.reservedAmount)).sub(D(b.committedAmount)).sub(D(b.spentAmount)));
            if (avail.lt(totalApproved)) {
              throw new ConflictError(`Insufficient available budget in ${b.name}. Available: INR ${avail.toFixed(2)}, Required: INR ${totalApproved.toFixed(2)}`);
            }
            await tx.budget.update({
              where: { id: b.id },
              data: { reservedAmount: { increment: totalApproved.toNumber() }, version: { increment: 1 } },
            });
            await tx.budgetTransaction.create({
              data: {
                budgetId: b.id,
                transactionType: BudgetTransactionType.RESERVE,
                amount: totalApproved.toFixed(2),
                referenceType: 'PURCHASE_REQUEST',
                referenceId: pr.id,
                description: `Reserved on ${action} of ${pr.requestNumber}`,
                performedById: req.user!.id,
              },
            });
            nextReserved = totalApproved;
          }
        }

        if (action === 'CANCEL' && nextBudgetId && nextReserved.gt(0)) {
          await tx.budget.update({
            where: { id: nextBudgetId },
            data: { reservedAmount: { decrement: nextReserved.toNumber() }, version: { increment: 1 } },
          });
          await tx.budgetTransaction.create({
            data: {
              budgetId: nextBudgetId,
              transactionType: BudgetTransactionType.RELEASE_RESERVATION,
              amount: nextReserved.toFixed(2),
              referenceType: 'PURCHASE_REQUEST',
              referenceId: pr.id,
              description: `Released reservation on cancellation of ${pr.requestNumber}`,
              performedById: req.user!.id,
            },
          });
          nextReserved = D(0);
        }

        const saved = await tx.purchaseRequest.update({
          where: { id: pr.id },
          data: {
            status: targetStatus,
            reviewedById: req.user!.id,
            reviewedAt: new Date(),
            budgetId: nextBudgetId,
            adminComments: comments ?? undefined,
            rejectionReason: action === 'REJECT' ? rejectionReason : undefined,
            ...(action === 'APPROVE' || action === 'PARTIALLY_APPROVE'
              ? { totalApprovedAmount: round2(totalApproved).toFixed(2), reservedAmount: nextReserved.toFixed(2) }
              : { reservedAmount: nextReserved.toFixed(2) }),
            ...(action === 'COMPLETE_REPAIR' ? { completedAt: new Date() } : {}),
            version: { increment: 1 },
          },
          include: { items: true },
        });

        await tx.requestStatusHistory.create({
          data: {
            requestId: pr.id,
            previousStatus: pr.status,
            newStatus: targetStatus,
            performedById: req.user!.id,
            comments: action === 'REJECT' ? rejectionReason : comments || `Admin action: ${action}`,
          },
        });

        const notifType =
          action === 'APPROVE'
            ? pr.requestType === 'REPAIR'
              ? 'REPAIR_APPROVED'
              : 'REQUEST_APPROVED'
            : action === 'PARTIALLY_APPROVE'
              ? 'REQUEST_PARTIALLY_APPROVED'
              : action === 'REJECT'
                ? 'REQUEST_REJECTED'
                : action === 'REQUEST_CLARIFICATION'
                  ? 'CLARIFICATION_REQUIRED'
                  : action === 'COMPLETE_REPAIR'
                    ? 'REPAIR_COMPLETED'
                    : 'SYSTEM';

        await createNotification(
          {
            laboratoryId: pr.laboratoryId,
            type: notifType,
            title: `${pr.requestNumber}: ${targetStatus.replace(/_/g, ' ')}`,
            message: (action === 'REJECT' ? rejectionReason : comments) || `Status updated to ${targetStatus.replace(/_/g, ' ')}.`,
            entityType: 'PURCHASE_REQUEST',
            entityId: pr.id,
          },
          tx,
        );
        await writeAuditLog(
          {
            actorId: req.user!.id,
            action: `REQUEST_${action}`,
            entityType: 'PURCHASE_REQUEST',
            entityId: pr.id,
            metadata: { from: pr.status, to: targetStatus, totalApproved: totalApproved.toFixed(2) },
          },
          tx,
        );
        return saved;
      });
      sendSuccess(res, updated);
    } catch (err) {
      next(err);
    }
  },
);

// Lab In-charge resubmit after clarification or cancel draft/submitted
router.post(
  '/:id/resubmit',
  requireLabIncharge,
  validate({ body: z.object({ comments: z.string().max(1000).optional() }) }),
  async (req, res, next) => {
    try {
      const updated = await prisma.$transaction(async (tx) => {
        const pr = await tx.purchaseRequest.findUnique({ where: { id: req.params.id } });
        if (!pr) throw new NotFoundError('Request');
        assertLabAccess(req.user!, pr.laboratoryId);
        assertValidRequestTransition(pr.status, 'SUBMITTED', pr.requestType);

        const saved = await tx.purchaseRequest.update({
          where: { id: pr.id },
          data: { status: 'SUBMITTED', submittedAt: new Date(), version: { increment: 1 } },
        });
        await tx.requestStatusHistory.create({
          data: {
            requestId: pr.id,
            previousStatus: pr.status,
            newStatus: 'SUBMITTED',
            performedById: req.user!.id,
            comments: req.body.comments || 'Resubmitted by laboratory',
          },
        });
        await createNotification(
          {
            notifyAdmins: true,
            type: 'REQUEST_SUBMITTED',
            title: `Request Resubmitted: ${pr.requestNumber}`,
            message: req.body.comments || 'Clarification provided and resubmitted for review.',
            entityType: 'PURCHASE_REQUEST',
            entityId: pr.id,
          },
          tx,
        );
        return saved;
      });
      sendSuccess(res, updated);
    } catch (err) {
      next(err);
    }
  },
);

export default router;
