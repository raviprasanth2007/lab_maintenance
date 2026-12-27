import { Router } from 'express';
import {
  AssetCondition,
  IncidentSeverity,
  IncidentStatus,
  IncidentType,
  MaintenanceClassification,
  PriorityLevel,
  RequestType,
  StockMovementType,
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
import { D, round2 } from '../../common/decimal';
import { BadRequestError, ConflictError, NotFoundError } from '../../common/errors';

const router = Router();
router.use(authenticate);

router.get(
  '/',
  validate({
    query: paginationQuerySchema.extend({
      laboratoryId: z.string().uuid().optional(),
      incidentType: z.nativeEnum(IncidentType).optional(),
      status: z.nativeEnum(IncidentStatus).optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      const { page, limit, search, laboratoryId, incidentType, status } = req.query as unknown as {
        page: number;
        limit: number;
        search?: string;
        laboratoryId?: string;
        incidentType?: IncidentType;
        status?: IncidentStatus;
      };
      const where = {
        ...buildLabScopeWhere(req.user!, laboratoryId),
        ...(incidentType ? { incidentType } : {}),
        ...(status ? { status } : {}),
        ...(search
          ? { OR: [{ incidentNumber: { contains: search } }, { description: { contains: search } }, { equipment: { name: { contains: search } } }] }
          : {}),
      };
      const [total, incidents] = await prisma.$transaction([
        prisma.equipmentIncident.count({ where }),
        prisma.equipmentIncident.findMany({
          where,
          ...getSkipTake(page, limit),
          include: {
            laboratory: { select: { id: true, code: true, shortName: true, name: true } },
            equipment: { select: { id: true, sku: true, name: true, referencePrice: true } },
            asset: { select: { id: true, assetTag: true, condition: true } },
            reportedBy: { select: { id: true, fullName: true } },
          },
          orderBy: { createdAt: 'desc' },
        }),
      ]);
      sendSuccess(res, incidents, 200, buildPaginationMeta(page, limit, total));
    } catch (err) {
      next(err);
    }
  },
);

router.post(
  '/',
  requireLabIncharge,
  validate({
    body: z.object({
      laboratoryId: z.string().uuid().optional(),
      equipmentId: z.string().uuid(),
      assetId: z.string().uuid().optional().nullable(),
      incidentType: z.nativeEnum(IncidentType),
      severity: z.nativeEnum(IncidentSeverity).default('MEDIUM'),
      affectedQty: z.coerce.number().positive().default(1),
      incidentDate: z.string().datetime().optional(),
      description: z.string().min(5),
      repairRecommendation: z.string().optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      const targetLabId = req.user!.isAdmin ? req.body.laboratoryId : req.user!.laboratoryId;
      if (!targetLabId) throw new BadRequestError('Laboratory is required');
      assertLabAccess(req.user!, targetLabId);

      const incident = await prisma.$transaction(async (tx) => {
        const created = await tx.equipmentIncident.create({
          data: {
            incidentNumber: generateDocNumber('INC'),
            laboratoryId: targetLabId,
            equipmentId: req.body.equipmentId,
            assetId: req.body.assetId ?? null,
            reportedById: req.user!.id,
            incidentType: req.body.incidentType,
            severity: req.body.severity,
            affectedQty: req.body.affectedQty,
            incidentDate: req.body.incidentDate ? new Date(req.body.incidentDate) : new Date(),
            description: req.body.description,
            repairRecommendation: req.body.repairRecommendation ?? null,
          },
        });
        await createNotification(
          {
            notifyAdmins: true,
            type: 'SYSTEM',
            title: `New Incident: ${created.incidentNumber}`,
            message: `${created.incidentType.replace(/_/g, ' ')} reported (${created.severity}).`,
            entityType: 'EQUIPMENT_INCIDENT',
            entityId: created.id,
          },
          tx,
        );
        await writeAuditLog(
          { actorId: req.user!.id, action: 'INCIDENT_REPORTED', entityType: 'EQUIPMENT_INCIDENT', entityId: created.id },
          tx,
        );
        return created;
      });
      sendCreated(res, incident);
    } catch (err) {
      next(err);
    }
  },
);

router.post(
  '/:id/confirm',
  requireAdmin,
  validate({
    body: z.object({
      classification: z.nativeEnum(MaintenanceClassification).optional(),
      inspectionNotes: z.string().optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      const updated = await prisma.$transaction(async (tx) => {
        const incident = await tx.equipmentIncident.findUnique({ where: { id: req.params.id } });
        if (!incident) throw new NotFoundError('Incident');
        if (incident.stockAdjusted) throw new ConflictError('Incident stock adjustment already applied.');

        const targetCondition: AssetCondition =
          incident.incidentType === 'MISSING' ? AssetCondition.MISSING : AssetCondition.DAMAGED;
        const targetBucket = targetCondition === AssetCondition.MISSING ? 'missingQty' : 'damagedQty';

        const invRows = await tx.$queryRaw<Array<{ id: string; availableQty: string; inUseQty: string }>>`
          SELECT id, availableQty, inUseQty FROM laboratory_inventory
          WHERE laboratoryId = ${incident.laboratoryId} AND equipmentId = ${incident.equipmentId}
          FOR UPDATE
        `;
        if (invRows.length) {
          const inv = invRows[0];
          const qty = D(incident.affectedQty);
          const avail = D(inv.availableQty);
          const srcField = avail.gte(qty) ? 'availableQty' : 'inUseQty';
          if (srcField === 'inUseQty' && D(inv.inUseQty).lt(qty)) {
            throw new ConflictError('Insufficient active stock to confirm this incident.');
          }
          await tx.laboratoryInventory.update({
            where: { id: inv.id },
            data: { [srcField]: { decrement: qty.toNumber() }, [targetBucket]: { increment: qty.toNumber() }, version: { increment: 1 } },
          });
          if (incident.assetId) {
            await tx.individualAsset.update({ where: { id: incident.assetId }, data: { condition: targetCondition } });
          }
          await tx.stockMovement.create({
            data: {
              inventoryId: inv.id,
              laboratoryId: incident.laboratoryId,
              assetId: incident.assetId,
              movementType: StockMovementType.CONDITION_CHANGE,
              quantityDelta: -qty.toNumber(),
              balanceAfter: avail.sub(srcField === 'availableQty' ? qty : 0).toFixed(3),
              fromCondition: srcField === 'availableQty' ? AssetCondition.AVAILABLE : AssetCondition.IN_USE,
              toCondition: targetCondition,
              referenceType: 'EQUIPMENT_INCIDENT',
              referenceId: incident.id,
              reason: `Confirmed incident ${incident.incidentNumber}`,
              performedById: req.user!.id,
            },
          });
        }

        const confirmed = await tx.equipmentIncident.update({
          where: { id: incident.id },
          data: {
            status: IncidentStatus.CONFIRMED,
            classification: req.body.classification ?? incident.classification,
            inspectionNotes: req.body.inspectionNotes ?? incident.inspectionNotes,
            stockAdjusted: true,
          },
        });
        await createNotification(
          {
            laboratoryId: incident.laboratoryId,
            type: 'SYSTEM',
            title: `Incident Confirmed: ${incident.incidentNumber}`,
            message: `Admin confirmed incident (${req.body.classification || 'under evaluation'}).`,
            entityType: 'EQUIPMENT_INCIDENT',
            entityId: incident.id,
          },
          tx,
        );
        return confirmed;
      });
      sendSuccess(res, updated);
    } catch (err) {
      next(err);
    }
  },
);

router.post(
  '/:id/convert-to-request',
  requireLabIncharge,
  validate({
    body: z.object({
      requestType: z.enum(['DAMAGED_REPLACEMENT', 'MISSING_REPLACEMENT', 'REPAIR']).optional(),
      priority: z.nativeEnum(PriorityLevel).default('HIGH'),
      justification: z.string().optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      const pr = await prisma.$transaction(async (tx) => {
        const incident = await tx.equipmentIncident.findUnique({
          where: { id: req.params.id },
          include: { equipment: true },
        });
        if (!incident) throw new NotFoundError('Incident');
        assertLabAccess(req.user!, incident.laboratoryId);
        if (incident.convertedRequestId) throw new ConflictError('Incident already converted to a request.');

        const inv = await tx.laboratoryInventory.findUnique({
          where: { laboratoryId_equipmentId: { laboratoryId: incident.laboratoryId, equipmentId: incident.equipmentId } },
        });
        const unitPrice = round2(incident.equipment.referencePrice);
        const total = round2(unitPrice.mul(D(incident.affectedQty)));
        const reqType: RequestType =
          req.body.requestType ??
          (incident.incidentType === 'MISSING' ? 'MISSING_REPLACEMENT' : 'DAMAGED_REPLACEMENT');

        const created = await tx.purchaseRequest.create({
          data: {
            requestNumber: generateDocNumber('REQ'),
            laboratoryId: incident.laboratoryId,
            requestedById: req.user!.id,
            requestType: reqType,
            priority: req.body.priority,
            status: 'SUBMITTED',
            submittedAt: new Date(),
            title: `${reqType === 'REPAIR' ? 'Repair' : 'Replacement'}: ${incident.equipment.name} (${incident.incidentNumber})`,
            justification: req.body.justification || `Converted from incident ${incident.incidentNumber}: ${incident.description}`,
            totalEstimatedAmount: total.toFixed(2),
            items: {
              create: [
                {
                  equipmentId: incident.equipmentId,
                  incidentId: incident.id,
                  itemName: incident.equipment.name,
                  currentStockSnapshot: inv?.availableQty ?? 0,
                  damagedOrMissingQty: incident.affectedQty,
                  requestedQty: incident.affectedQty,
                  estimatedUnitPrice: unitPrice.toFixed(2),
                  estimatedTotalPrice: total.toFixed(2),
                  unitOfMeasurement: incident.equipment.unitOfMeasurement,
                },
              ],
            },
            statusHistory: {
              create: [
                {
                  previousStatus: null,
                  newStatus: 'SUBMITTED',
                  performedById: req.user!.id,
                  comments: `Created from incident ${incident.incidentNumber} (no duplicate stock deduction).`,
                },
              ],
            },
          },
          include: { items: true },
        });

        await tx.equipmentIncident.update({
          where: { id: incident.id },
          data: { status: IncidentStatus.CONVERTED_TO_REQUEST, convertedRequestId: created.id },
        });
        await createNotification(
          {
            notifyAdmins: true,
            type: 'REQUEST_SUBMITTED',
            title: `New ${reqType === 'REPAIR' ? 'Repair' : 'Replacement'} Request: ${created.requestNumber}`,
            message: `From incident ${incident.incidentNumber}.`,
            entityType: 'PURCHASE_REQUEST',
            entityId: created.id,
          },
          tx,
        );
        return created;
      });
      sendCreated(res, pr);
    } catch (err) {
      next(err);
    }
  },
);

export default router;
