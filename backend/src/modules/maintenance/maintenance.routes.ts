import { Router } from 'express';
import { AssetCondition, MaintenanceStatus, StockMovementType } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../config/prisma';
import { authenticate } from '../../middleware/auth';
import { assertLabAccess, buildLabScopeWhere, requireAdmin } from '../../middleware/rbac';
import { validate } from '../../middleware/validate';
import { sendCreated, sendSuccess } from '../../common/response';
import { generateDocNumber } from '../../common/generators';
import { createNotification } from '../../common/notify';
import { NotFoundError } from '../../common/errors';
import { analyzeRepairVsReplace } from './repairAnalysis';

const router = Router();
router.use(authenticate);

router.get('/', async (req, res, next) => {
  try {
    const labId = typeof req.query.laboratoryId === 'string' && req.query.laboratoryId ? req.query.laboratoryId : undefined;
    const records = await prisma.maintenanceRecord.findMany({
      where: buildLabScopeWhere(req.user!, labId),
      include: {
        laboratory: { select: { id: true, code: true, shortName: true, name: true } },
        asset: { select: { id: true, assetTag: true, condition: true, warrantyExpiry: true } },
        incident: { select: { id: true, incidentNumber: true } },
      },
      orderBy: { serviceDate: 'desc' },
    });
    sendSuccess(res, records);
  } catch (err) {
    next(err);
  }
});

router.post(
  '/',
  requireAdmin,
  validate({
    body: z.object({
      laboratoryId: z.string().uuid(),
      assetId: z.string().uuid().optional().nullable(),
      incidentId: z.string().uuid().optional().nullable(),
      technicianName: z.string().min(2).max(120),
      vendorName: z.string().max(140).optional(),
      issueSummary: z.string().min(5),
      estimatedCost: z.coerce.number().min(0).default(0),
      isWarrantyClaim: z.boolean().default(false),
    }),
  }),
  async (req, res, next) => {
    try {
      const rec = await prisma.$transaction(async (tx) => {
        const created = await tx.maintenanceRecord.create({
          data: {
            recordNumber: generateDocNumber('MNT'),
            ...req.body,
            serviceDate: new Date(),
            status: MaintenanceStatus.IN_PROGRESS,
          },
        });
        if (req.body.assetId) {
          const asset = await tx.individualAsset.findUnique({ where: { id: req.body.assetId } });
          if (asset && asset.condition === AssetCondition.DAMAGED) {
            await tx.individualAsset.update({ where: { id: asset.id }, data: { condition: AssetCondition.UNDER_REPAIR } });
            await tx.laboratoryInventory.update({
              where: { id: asset.inventoryId },
              data: { damagedQty: { decrement: 1 }, underRepairQty: { increment: 1 }, version: { increment: 1 } },
            });
          }
        }
        return created;
      });
      sendCreated(res, rec);
    } catch (err) {
      next(err);
    }
  },
);

router.patch(
  '/:id',
  requireAdmin,
  validate({
    body: z.object({
      status: z.nativeEnum(MaintenanceStatus).optional(),
      workPerformed: z.string().optional(),
      actualCost: z.coerce.number().min(0).optional(),
      downtimeHours: z.coerce.number().min(0).optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      const updated = await prisma.$transaction(async (tx) => {
        const existing = await tx.maintenanceRecord.findUnique({ where: { id: req.params.id } });
        if (!existing) throw new NotFoundError('Maintenance record');

        const rec = await tx.maintenanceRecord.update({
          where: { id: existing.id },
          data: {
            ...req.body,
            completedDate: req.body.status === MaintenanceStatus.COMPLETED ? new Date() : undefined,
          },
        });
        if (req.body.status === MaintenanceStatus.COMPLETED && existing.assetId) {
          const asset = await tx.individualAsset.findUnique({ where: { id: existing.assetId } });
          if (asset && asset.condition === AssetCondition.UNDER_REPAIR) {
            await tx.individualAsset.update({
              where: { id: asset.id },
              data: { condition: AssetCondition.AVAILABLE, lastMaintenanceDate: new Date() },
            });
            await tx.laboratoryInventory.update({
              where: { id: asset.inventoryId },
              data: { underRepairQty: { decrement: 1 }, availableQty: { increment: 1 }, version: { increment: 1 } },
            });
            await tx.stockMovement.create({
              data: {
                inventoryId: asset.inventoryId,
                laboratoryId: asset.laboratoryId,
                assetId: asset.id,
                movementType: StockMovementType.CONDITION_CHANGE,
                quantityDelta: 1,
                balanceAfter: 1,
                fromCondition: AssetCondition.UNDER_REPAIR,
                toCondition: AssetCondition.AVAILABLE,
                referenceType: 'MAINTENANCE_RECORD',
                referenceId: rec.id,
                reason: `Repair completed (${rec.recordNumber})`,
                performedById: req.user!.id,
              },
            });
          }
          await createNotification(
            {
              laboratoryId: existing.laboratoryId,
              type: 'REPAIR_COMPLETED',
              title: `Repair Completed: ${rec.recordNumber}`,
              message: `Equipment repair completed and returned to available stock.`,
              entityType: 'MAINTENANCE_RECORD',
              entityId: rec.id,
            },
            tx,
          );
        }
        return rec;
      });
      sendSuccess(res, updated);
    } catch (err) {
      next(err);
    }
  },
);

router.get('/warranties', async (req, res, next) => {
  try {
    const days = Number(req.query.days ?? 180);
    const labId = typeof req.query.laboratoryId === 'string' && req.query.laboratoryId ? req.query.laboratoryId : undefined;
    const assets = await prisma.individualAsset.findMany({
      where: {
        ...buildLabScopeWhere(req.user!, labId),
        warrantyExpiry: { not: null, lte: new Date(Date.now() + days * 24 * 3600 * 1000) },
        condition: { notIn: [AssetCondition.RETIRED, AssetCondition.DISPOSED] },
      },
      include: {
        laboratory: { select: { id: true, code: true, shortName: true } },
        equipment: { select: { id: true, sku: true, name: true } },
        supplier: { select: { id: true, companyName: true } },
      },
      orderBy: { warrantyExpiry: 'asc' },
      take: 150,
    });
    sendSuccess(res, assets);
  } catch (err) {
    next(err);
  }
});

router.post(
  '/analysis',
  validate({
    body: z.object({
      assetId: z.string().uuid().optional(),
      estimatedRepairCost: z.coerce.number().min(0),
      replacementCost: z.coerce.number().min(0).optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      let purchaseDate: Date | null = null;
      let warrantyExpiry: Date | null = null;
      let replacementCost = req.body.replacementCost ?? 0;

      if (req.body.assetId) {
        const asset = await prisma.individualAsset.findUnique({ where: { id: req.body.assetId }, include: { equipment: true } });
        if (!asset) throw new NotFoundError('Asset');
        assertLabAccess(req.user!, asset.laboratoryId);
        purchaseDate = asset.purchaseDate;
        warrantyExpiry = asset.warrantyExpiry;
        if (!replacementCost) replacementCost = Number(asset.equipment.referencePrice || asset.purchasePrice || 0);
      }
      sendSuccess(res, analyzeRepairVsReplace({ estimatedRepairCost: req.body.estimatedRepairCost, replacementCost, purchaseDate, warrantyExpiry }));
    } catch (err) {
      next(err);
    }
  },
);

export default router;
