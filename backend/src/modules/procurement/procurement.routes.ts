import { Router } from 'express';
import { BudgetTransactionType, PurchaseOrderStatus } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../config/prisma';
import { authenticate } from '../../middleware/auth';
import { requireAdmin } from '../../middleware/rbac';
import { validate } from '../../middleware/validate';
import { buildPaginationMeta, getSkipTake, paginationQuerySchema } from '../../common/pagination';
import { sendCreated, sendSuccess } from '../../common/response';
import { generateDocNumber } from '../../common/generators';
import { writeAuditLog } from '../../common/audit';
import { createNotification } from '../../common/notify';
import {
  calculateOutstandingQty,
  calculatePurchaseLine,
  calculatePurchaseOrderTotals,
  D,
  round2,
} from '../../common/decimal';
import { ConflictError, NotFoundError } from '../../common/errors';
import { assertValidPOTransition } from '../purchaseOrders/poStateMachine';

const router = Router();
router.use(authenticate);

// ---- VENDORS (ADMIN only) ----
router.get('/vendors', requireAdmin, validate({ query: paginationQuerySchema }), async (req, res, next) => {
  try {
    const { page, limit, search } = req.query as unknown as { page: number; limit: number; search?: string };
    const where = {
      deletedAt: null,
      ...(search
        ? { OR: [{ companyName: { contains: search } }, { vendorCode: { contains: search } }, { contactPerson: { contains: search } }] }
        : {}),
    };
    const [total, vendors] = await prisma.$transaction([
      prisma.vendor.count({ where }),
      prisma.vendor.findMany({
        where,
        ...getSkipTake(page, limit),
        include: { _count: { select: { purchaseOrders: true, invoices: true } } },
        orderBy: { companyName: 'asc' },
      }),
    ]);
    sendSuccess(res, vendors, 200, buildPaginationMeta(page, limit, total));
  } catch (err) {
    next(err);
  }
});

router.post(
  '/vendors',
  requireAdmin,
  validate({
    body: z.object({
      vendorCode: z.string().min(2).max(40).optional(),
      companyName: z.string().min(2).max(180),
      contactPerson: z.string().min(2).max(120),
      email: z.string().email(),
      phone: z.string().min(6).max(40),
      address: z.string().min(5),
      gstin: z.string().max(20).optional().nullable(),
      paymentTerms: z.string().max(160).optional(),
      warrantyTerms: z.string().max(160).optional(),
      rating: z.coerce.number().min(1).max(5).default(4),
    }),
  }),
  async (req, res, next) => {
    try {
      const vendor = await prisma.vendor.create({
        data: { ...req.body, vendorCode: req.body.vendorCode?.toUpperCase() || generateDocNumber('VND') },
      });
      await writeAuditLog({ actorId: req.user!.id, action: 'VENDOR_CREATED', entityType: 'VENDOR', entityId: vendor.id });
      sendCreated(res, vendor);
    } catch (err) {
      next(err);
    }
  },
);

router.patch(
  '/vendors/:id',
  requireAdmin,
  validate({
    body: z.object({
      companyName: z.string().min(2).max(180).optional(),
      contactPerson: z.string().min(2).max(120).optional(),
      email: z.string().email().optional(),
      phone: z.string().min(6).max(40).optional(),
      address: z.string().optional(),
      gstin: z.string().max(20).optional().nullable(),
      paymentTerms: z.string().max(160).optional(),
      rating: z.coerce.number().min(1).max(5).optional(),
      isActive: z.boolean().optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      sendSuccess(res, await prisma.vendor.update({ where: { id: req.params.id }, data: req.body }));
    } catch (err) {
      next(err);
    }
  },
);

// ---- PURCHASE ORDERS (ADMIN manages all; LAB_INCHARGE sees POs containing their lab items for delivery confirmation) ----
router.get('/purchase-orders', validate({ query: paginationQuerySchema.extend({ status: z.nativeEnum(PurchaseOrderStatus).optional() }) }), async (req, res, next) => {
  try {
    const { page, limit, search, status } = req.query as unknown as {
      page: number;
      limit: number;
      search?: string;
      status?: PurchaseOrderStatus;
    };
    const labFilter = req.user!.isAdmin
      ? {}
      : { items: { some: { laboratoryId: req.user!.laboratoryId ?? '__UNASSIGNED__' } } };
    const where = {
      ...labFilter,
      ...(status ? { status } : {}),
      ...(search ? { OR: [{ poNumber: { contains: search } }, { vendor: { companyName: { contains: search } } }] } : {}),
    };
    const [total, orders] = await prisma.$transaction([
      prisma.purchaseOrder.count({ where }),
      prisma.purchaseOrder.findMany({
        where,
        ...getSkipTake(page, limit),
        include: {
          vendor: { select: { id: true, vendorCode: true, companyName: true } },
          request: { select: { id: true, requestNumber: true, title: true } },
          budget: { select: { id: true, code: true, name: true } },
          items: {
            include: {
              laboratory: { select: { id: true, code: true, shortName: true } },
            },
          },
          _count: { select: { goodsReceipts: true, invoices: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    const enriched = orders.map((po) => ({
      ...po,
      items: po.items.map((item) => ({
        ...item,
        outstandingQty: calculateOutstandingQty(item.orderedQty, item.acceptedReceivedQty, item.cancelledQty).toFixed(3),
      })),
    }));
    sendSuccess(res, enriched, 200, buildPaginationMeta(page, limit, total));
  } catch (err) {
    next(err);
  }
});

// Create Purchase Order (optionally directly from an APPROVED / PARTIALLY_APPROVED request)
router.post(
  '/purchase-orders',
  requireAdmin,
  validate({
    body: z.object({
      vendorId: z.string().uuid(),
      requestId: z.string().uuid().optional().nullable(),
      budgetId: z.string().uuid().optional().nullable(),
      additionalCharges: z.coerce.number().min(0).default(0),
      expectedDelivery: z.string().datetime().optional().nullable(),
      paymentTerms: z.string().max(160).optional(),
      notes: z.string().optional(),
      issueImmediately: z.boolean().default(true),
      items: z
        .array(
          z.object({
            requestItemId: z.string().uuid().optional().nullable(),
            laboratoryId: z.string().uuid(),
            equipmentId: z.string().uuid().optional().nullable(),
            itemName: z.string().min(2).max(180),
            unitOfMeasurement: z.string().max(30).default('UNIT'),
            orderedQty: z.coerce.number().positive(),
            unitPrice: z.coerce.number().min(0),
            discountPercent: z.coerce.number().min(0).max(100).default(0),
            taxRate: z.coerce.number().min(0).max(100).default(18),
          }),
        )
        .min(1),
    }),
  }),
  async (req, res, next) => {
    try {
      const calcs = req.body.items.map((i: { orderedQty: number; unitPrice: number; discountPercent: number; taxRate: number }) =>
        calculatePurchaseLine({ quantity: i.orderedQty, unitPrice: i.unitPrice, discountPercent: i.discountPercent, taxRate: i.taxRate }),
      );
      const totals = calculatePurchaseOrderTotals(calcs, req.body.additionalCharges);

      const po = await prisma.$transaction(async (tx) => {
        if (req.body.requestId) {
          const existingPo = await tx.purchaseOrder.findFirst({
            where: { requestId: req.body.requestId, status: { not: 'CANCELLED' } },
          });
          if (existingPo) {
            throw new ConflictError(`Active purchase order ${existingPo.poNumber} already exists for this request.`);
          }
        }

        const initialStatus: PurchaseOrderStatus = req.body.issueImmediately ? 'ISSUED' : 'DRAFT';
        let committedAmount = D(0);

        if (req.body.issueImmediately && req.body.budgetId) {
          const amount = round2(totals.totalAmount);
          const bRows = await tx.$queryRaw<Array<{ id: string; allocatedAmount: string; reservedAmount: string; committedAmount: string; spentAmount: string; name: string }>>`
            SELECT id, allocatedAmount, reservedAmount, committedAmount, spentAmount, name
            FROM budgets WHERE id = ${req.body.budgetId} FOR UPDATE
          `;
          if (!bRows.length) throw new NotFoundError('Budget');
          const b = bRows[0];

          let releaseReserve = D(0);
          if (req.body.requestId) {
            const pr = await tx.purchaseRequest.findUnique({ where: { id: req.body.requestId } });
            if (pr) releaseReserve = D(pr.reservedAmount);
          }
          const actualRelease = D(b.reservedAmount).gte(releaseReserve) ? releaseReserve : D(b.reservedAmount);
          const extraNeeded = round2(amount.sub(actualRelease));
          const available = round2(D(b.allocatedAmount).sub(D(b.reservedAmount)).sub(D(b.committedAmount)).sub(D(b.spentAmount)));
          if (extraNeeded.gt(0) && available.lt(extraNeeded)) {
            throw new ConflictError(`Insufficient available budget in ${b.name}. Available: INR ${available.toFixed(2)}`);
          }

          await tx.budget.update({
            where: { id: b.id },
            data: {
              reservedAmount: { decrement: actualRelease.toNumber() },
              committedAmount: { increment: amount.toNumber() },
              version: { increment: 1 },
            },
          });
          committedAmount = amount;
        }

        const created = await tx.purchaseOrder.create({
          data: {
            poNumber: generateDocNumber('PO'),
            vendorId: req.body.vendorId,
            requestId: req.body.requestId ?? null,
            budgetId: req.body.budgetId ?? null,
            status: initialStatus,
            subtotalAmount: totals.subtotalAmount.toFixed(2),
            discountTotal: totals.discountTotal.toFixed(2),
            taxTotal: totals.taxTotal.toFixed(2),
            additionalCharges: totals.additionalCharges.toFixed(2),
            totalAmount: totals.totalAmount.toFixed(2),
            committedAmount: committedAmount.toFixed(2),
            expectedDelivery: req.body.expectedDelivery ? new Date(req.body.expectedDelivery) : null,
            paymentTerms: req.body.paymentTerms ?? null,
            notes: req.body.notes ?? null,
            issuedAt: req.body.issueImmediately ? new Date() : null,
            items: {
              create: req.body.items.map((item: {
                requestItemId?: string | null;
                laboratoryId: string;
                equipmentId?: string | null;
                itemName: string;
                unitOfMeasurement: string;
                orderedQty: number;
                unitPrice: number;
                discountPercent: number;
                taxRate: number;
              }, idx: number) => ({
                requestItemId: item.requestItemId ?? null,
                laboratoryId: item.laboratoryId,
                equipmentId: item.equipmentId ?? null,
                itemName: item.itemName,
                unitOfMeasurement: item.unitOfMeasurement,
                orderedQty: item.orderedQty,
                unitPrice: round2(item.unitPrice).toFixed(2),
                discountPercent: item.discountPercent,
                taxRate: item.taxRate,
                taxableAmount: calcs[idx].taxableAmount.toFixed(2),
                taxAmount: calcs[idx].taxAmount.toFixed(2),
                lineTotal: calcs[idx].lineTotal.toFixed(2),
              })),
            },
          },
          include: { items: true },
        });

        if (req.body.budgetId && committedAmount.gt(0)) {
          await tx.budgetTransaction.create({
            data: {
              budgetId: req.body.budgetId,
              transactionType: BudgetTransactionType.COMMIT,
              amount: committedAmount.toFixed(2),
              referenceType: 'PURCHASE_ORDER',
              referenceId: created.id,
              description: `Committed on issuance of ${created.poNumber}`,
              performedById: req.user!.id,
            },
          });
        }

        // Update linked request & request items orderedQty
        if (req.body.requestId) {
          for (const item of req.body.items) {
            if (item.requestItemId) {
              await tx.purchaseRequestItem.update({
                where: { id: item.requestItemId },
                data: { orderedQty: { increment: item.orderedQty } },
              });
            }
          }
          const pr = await tx.purchaseRequest.update({
            where: { id: req.body.requestId },
            data: { status: 'ORDERED', reservedAmount: '0.00', version: { increment: 1 } },
          });
          await tx.requestStatusHistory.create({
            data: {
              requestId: pr.id,
              newStatus: 'ORDERED',
              performedById: req.user!.id,
              comments: `Purchase order ${created.poNumber} issued.`,
            },
          });
          await createNotification(
            {
              laboratoryId: pr.laboratoryId,
              type: 'PO_ISSUED',
              title: `Purchase Order Issued: ${created.poNumber}`,
              message: `Order placed for request ${pr.requestNumber}.`,
              entityType: 'PURCHASE_ORDER',
              entityId: created.id,
            },
            tx,
          );
        }

        await writeAuditLog(
          { actorId: req.user!.id, action: 'PO_CREATED', entityType: 'PURCHASE_ORDER', entityId: created.id, metadata: { poNumber: created.poNumber, total: created.totalAmount } },
          tx,
        );
        return created;
      });
      sendCreated(res, po);
    } catch (err) {
      next(err);
    }
  },
);

router.post(
  '/purchase-orders/:id/status',
  requireAdmin,
  validate({ body: z.object({ targetStatus: z.nativeEnum(PurchaseOrderStatus) }) }),
  async (req, res, next) => {
    try {
      const targetStatus = req.body.targetStatus as PurchaseOrderStatus;
      const updated = await prisma.$transaction(async (tx) => {
        const rows = await tx.$queryRaw<Array<{ id: string; poNumber: string; status: PurchaseOrderStatus; budgetId: string | null; totalAmount: string; committedAmount: string }>>`
          SELECT id, poNumber, status, budgetId, totalAmount, committedAmount FROM purchase_orders WHERE id = ${req.params.id} FOR UPDATE
        `;
        if (!rows.length) throw new NotFoundError('Purchase order');
        const po = rows[0];
        assertValidPOTransition(po.status, targetStatus);

        let nextCommitted = D(po.committedAmount);
        if (targetStatus === 'CANCELLED' && po.budgetId && nextCommitted.gt(0)) {
          await tx.budget.update({
            where: { id: po.budgetId },
            data: { committedAmount: { decrement: nextCommitted.toNumber() }, version: { increment: 1 } },
          });
          await tx.budgetTransaction.create({
            data: {
              budgetId: po.budgetId,
              transactionType: BudgetTransactionType.RELEASE_COMMITMENT,
              amount: nextCommitted.toFixed(2),
              referenceType: 'PURCHASE_ORDER',
              referenceId: po.id,
              description: `Released commitment on cancel of ${po.poNumber}`,
              performedById: req.user!.id,
            },
          });
          nextCommitted = D(0);
        }

        return tx.purchaseOrder.update({
          where: { id: po.id },
          data: {
            status: targetStatus,
            committedAmount: nextCommitted.toFixed(2),
            issuedAt: targetStatus === 'ISSUED' ? new Date() : undefined,
            version: { increment: 1 },
          },
        });
      });
      sendSuccess(res, updated);
    } catch (err) {
      next(err);
    }
  },
);

export default router;
