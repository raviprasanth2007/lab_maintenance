import { Router } from 'express';
import { ApprovalStatus, AssetCondition, StockMovementType, TrackingMode } from '@prisma/client';
import { parse } from 'csv-parse/sync';
import QRCode from 'qrcode';
import { v4 as uuidv4 } from 'uuid';
import { z } from 'zod';
import { prisma } from '../../config/prisma';
import { env } from '../../config/env';
import { authenticate } from '../../middleware/auth';
import { assertLabAccess, buildLabScopeWhere, requireAdmin, requireLabIncharge } from '../../middleware/rbac';
import { validate } from '../../middleware/validate';
import { uploadCsv } from '../../middleware/upload';
import { buildPaginationMeta, getSkipTake, paginationQuerySchema } from '../../common/pagination';
import { sendCreated, sendSuccess } from '../../common/response';
import { writeAuditLog } from '../../common/audit';
import { createNotification } from '../../common/notify';
import { calculateInventoryBalances, D, round3 } from '../../common/decimal';
import { generateAssetTag, rowsToCsv } from '../../common/generators';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from '../../common/errors';

const router = Router();
router.use(authenticate);

// ---- CATEGORIES (Lab-scoped + Approval Workflow) ----
router.get('/categories', async (req, res, next) => {
  try {
    let where: Record<string, unknown> = { isActive: true, approvalStatus: ApprovalStatus.APPROVED };
    if (!req.user!.isAdmin) {
      const ownLab = req.user!.laboratoryId
        ? await prisma.laboratory.findUnique({ where: { id: req.user!.laboratoryId }, select: { id: true, labType: true } })
        : null;
      if (!ownLab) {
        sendSuccess(res, []);
        return;
      }
      where = {
        isActive: true,
        approvalStatus: ApprovalStatus.APPROVED,
        OR: [
          { laboratoryId: ownLab.id },
          { laboratoryId: null, labType: ownLab.labType },
        ],
      };
    }

    const categories = await prisma.equipmentCategory.findMany({
      where,
      include: {
        laboratory: { select: { id: true, code: true, shortName: true } },
        _count: { select: { catalog: true } },
      },
      orderBy: { name: 'asc' },
    });
    sendSuccess(res, categories);
  } catch (err) {
    next(err);
  }
});

// List category requests (ADMIN sees all lab-requested categories; LAB_INCHARGE sees only own lab)
router.get('/categories/requests', async (req, res, next) => {
  try {
    const statusParam = typeof req.query.status === 'string' ? req.query.status : undefined;
    const validStatus = statusParam && Object.values(ApprovalStatus).includes(statusParam as ApprovalStatus)
      ? (statusParam as ApprovalStatus)
      : undefined;

    const where = req.user!.isAdmin
      ? {
          laboratoryId: { not: null },
          ...(validStatus ? { approvalStatus: validStatus } : {}),
        }
      : {
          laboratoryId: req.user!.laboratoryId ?? '__UNASSIGNED__',
          ...(validStatus ? { approvalStatus: validStatus } : {}),
        };

    const requests = await prisma.equipmentCategory.findMany({
      where,
      include: {
        laboratory: { select: { id: true, code: true, shortName: true, name: true } },
        requestedBy: { select: { id: true, fullName: true, employeeId: true } },
        reviewedBy: { select: { id: true, fullName: true } },
      },
      orderBy: [{ approvalStatus: 'asc' }, { createdAt: 'desc' }],
    });
    sendSuccess(res, requests);
  } catch (err) {
    next(err);
  }
});

// Lab In-charge submits a new category request (requires Central Admin approval)
router.post(
  '/categories/request',
  requireLabIncharge,
  validate({
    body: z.object({
      code: z.string().min(2).max(40),
      name: z.string().min(2).max(120),
      description: z.string().max(500).optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      const ownLabId = req.user!.laboratoryId!;
      const ownLab = await prisma.laboratory.findUnique({ where: { id: ownLabId } });
      if (!ownLab) throw new NotFoundError('Laboratory');

      const code = req.body.code.trim().toUpperCase().replace(/\s+/g, '_');
      const existing = await prisma.equipmentCategory.findUnique({ where: { code } });
      if (existing) {
        throw new ConflictError(`Category code "${code}" already exists or is pending review.`);
      }

      const cat = await prisma.$transaction(async (tx) => {
        const created = await tx.equipmentCategory.create({
          data: {
            code,
            name: req.body.name.trim(),
            description: req.body.description?.trim() || null,
            laboratoryId: ownLab.id,
            labType: null,
            approvalStatus: ApprovalStatus.PENDING,
            isActive: false,
            requestedById: req.user!.id,
          },
          include: { laboratory: { select: { id: true, code: true, shortName: true } } },
        });
        await createNotification(
          {
            notifyAdmins: true,
            type: 'SYSTEM',
            title: `Category Request: ${created.name} (${ownLab.shortName})`,
            message: `${req.user!.fullName} requested a new material category (${created.code}) for ${ownLab.name}.`,
            entityType: 'EQUIPMENT_CATEGORY',
            entityId: created.id,
          },
          tx,
        );
        await writeAuditLog(
          {
            actorId: req.user!.id,
            action: 'CATEGORY_REQUESTED',
            entityType: 'EQUIPMENT_CATEGORY',
            entityId: created.id,
            metadata: { code: created.code, name: created.name, laboratoryId: ownLab.id },
          },
          tx,
        );
        return created;
      });
      sendCreated(res, cat);
    } catch (err) {
      next(err);
    }
  },
);

// Central Admin approves or rejects a lab-requested category
router.post(
  '/categories/:id/review',
  requireAdmin,
  validate({
    body: z.object({
      action: z.enum(['APPROVE', 'REJECT']),
      rejectionReason: z.string().max(500).optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      const { action, rejectionReason } = req.body;
      if (action === 'REJECT' && !rejectionReason?.trim()) {
        throw new BadRequestError('A rejection reason is mandatory when rejecting a category request.');
      }

      const updated = await prisma.$transaction(async (tx) => {
        const cat = await tx.equipmentCategory.findUnique({ where: { id: req.params.id } });
        if (!cat) throw new NotFoundError('Category request');
        if (cat.approvalStatus !== ApprovalStatus.PENDING) {
          throw new ConflictError(`Category request is already ${cat.approvalStatus}.`);
        }

        const isApprove = action === 'APPROVE';
        const saved = await tx.equipmentCategory.update({
          where: { id: cat.id },
          data: {
            approvalStatus: isApprove ? ApprovalStatus.APPROVED : ApprovalStatus.REJECTED,
            isActive: isApprove,
            reviewedById: req.user!.id,
            reviewedAt: new Date(),
            rejectionReason: isApprove ? null : rejectionReason!.trim(),
          },
          include: { laboratory: { select: { id: true, code: true, shortName: true } } },
        });

        if (cat.laboratoryId) {
          await createNotification(
            {
              laboratoryId: cat.laboratoryId,
              type: isApprove ? 'REQUEST_APPROVED' : 'REQUEST_REJECTED',
              title: `Category ${isApprove ? 'Approved' : 'Rejected'}: ${cat.name}`,
              message: isApprove
                ? `Your requested category "${cat.name}" is now active and available in your laboratory.`
                : `Category "${cat.name}" was rejected: ${rejectionReason!.trim()}`,
              entityType: 'EQUIPMENT_CATEGORY',
              entityId: cat.id,
            },
            tx,
          );
        }

        await writeAuditLog(
          {
            actorId: req.user!.id,
            action: isApprove ? 'CATEGORY_APPROVED' : 'CATEGORY_REJECTED',
            entityType: 'EQUIPMENT_CATEGORY',
            entityId: cat.id,
            metadata: { code: cat.code, laboratoryId: cat.laboratoryId, rejectionReason: isApprove ? null : rejectionReason },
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

router.post(
  '/categories',
  requireAdmin,
  validate({
    body: z.object({
      code: z.string().min(2).max(40),
      name: z.string().min(2).max(120),
      description: z.string().optional(),
      labType: z.string().max(60).optional().nullable(),
      laboratoryId: z.string().uuid().optional().nullable(),
    }),
  }),
  async (req, res, next) => {
    try {
      const cat = await prisma.equipmentCategory.create({
        data: {
          code: req.body.code.toUpperCase(),
          name: req.body.name,
          description: req.body.description ?? null,
          labType: req.body.laboratoryId ? null : req.body.labType ?? null,
          laboratoryId: req.body.laboratoryId ?? null,
          approvalStatus: ApprovalStatus.APPROVED,
          isActive: true,
        },
      });
      await writeAuditLog({
        actorId: req.user!.id,
        action: 'CATEGORY_CREATED',
        entityType: 'EQUIPMENT_CATEGORY',
        entityId: cat.id,
      });
      sendCreated(res, cat);
    } catch (err) {
      next(err);
    }
  },
);

// ---- EQUIPMENT CATALOG (Strictly lab-scoped for LAB_INCHARGE) ----
router.get(
  '/equipment-catalog',
  validate({
    query: paginationQuerySchema.extend({
      categoryId: z.string().uuid().optional(),
      laboratoryId: z.string().uuid().optional(),
      trackingMode: z.nativeEnum(TrackingMode).optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      const { page, limit, search, categoryId, laboratoryId, trackingMode } = req.query as unknown as {
        page: number;
        limit: number;
        search?: string;
        categoryId?: string;
        laboratoryId?: string;
        trackingMode?: TrackingMode;
      };
      const labScope = req.user!.isAdmin
        ? laboratoryId
          ? { OR: [{ laboratoryId }, { labInventory: { some: { laboratoryId } } }] }
          : {}
        : {
            OR: [
              { laboratoryId: req.user!.laboratoryId ?? '__UNASSIGNED__' },
              { labInventory: { some: { laboratoryId: req.user!.laboratoryId ?? '__UNASSIGNED__' } } },
            ],
          };
      const where = {
        deletedAt: null,
        isActive: true,
        ...labScope,
        ...(categoryId ? { categoryId } : {}),
        ...(trackingMode ? { trackingMode } : {}),
        ...(search
          ? {
              AND: [
                {
                  OR: [
                    { name: { contains: search } },
                    { sku: { contains: search } },
                    { manufacturer: { contains: search } },
                  ],
                },
              ],
            }
          : {}),
      };
      const [total, items] = await prisma.$transaction([
        prisma.equipmentCatalog.count({ where }),
        prisma.equipmentCatalog.findMany({
          where,
          ...getSkipTake(page, limit),
          include: { category: { select: { id: true, code: true, name: true } } },
          orderBy: { name: 'asc' },
        }),
      ]);
      sendSuccess(res, items, 200, buildPaginationMeta(page, limit, total));
    } catch (err) {
      next(err);
    }
  },
);

router.post(
  '/equipment-catalog',
  requireLabIncharge,
  validate({
    body: z.object({
      sku: z.string().min(2).max(60),
      name: z.string().min(2).max(180),
      categoryId: z.string().uuid(),
      trackingMode: z.nativeEnum(TrackingMode).default('INDIVIDUAL'),
      description: z.string().optional(),
      manufacturer: z.string().max(120).optional(),
      model: z.string().max(120).optional(),
      unitOfMeasurement: z.string().max(30).default('UNIT'),
      referencePrice: z.coerce.number().min(0).default(0),
      defaultMinThreshold: z.coerce.number().min(0).default(2),
      defaultWarrantyMos: z.coerce.number().int().min(0).default(12),
      isChemical: z.boolean().default(false),
      storageClass: z.string().max(80).optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      const ownLabId = req.user!.laboratoryId!;
      const [ownLab, cat] = await Promise.all([
        prisma.laboratory.findUnique({ where: { id: ownLabId }, select: { id: true, labType: true } }),
        prisma.equipmentCategory.findUnique({ where: { id: req.body.categoryId } }),
      ]);
      if (!ownLab) throw new NotFoundError('Laboratory');
      if (!cat) throw new NotFoundError('Category');
      if (!cat.isActive || cat.approvalStatus !== ApprovalStatus.APPROVED) {
        throw new ForbiddenError('This category is not yet approved by Central Admin.');
      }
      const allowedForLab =
        cat.laboratoryId === ownLab.id || (cat.laboratoryId === null && cat.labType === ownLab.labType);
      if (!allowedForLab) {
        throw new ForbiddenError('You are not authorized to use another laboratory’s material category.');
      }

      const item = await prisma.equipmentCatalog.create({
        data: { ...req.body, sku: req.body.sku.toUpperCase(), laboratoryId: ownLab.id },
        include: { category: { select: { id: true, code: true, name: true } } },
      });
      await writeAuditLog({
        actorId: req.user!.id,
        action: 'CATALOG_ITEM_CREATED',
        entityType: 'EQUIPMENT_CATALOG',
        entityId: item.id,
        metadata: { laboratoryId: ownLab.id, categoryId: cat.id },
      });
      sendCreated(res, item);
    } catch (err) {
      next(err);
    }
  },
);

// ---- LABORATORY INVENTORY (Strictly isolated per lab for LAB_INCHARGE) ----
router.get(
  '/inventory',
  validate({
    query: paginationQuerySchema.extend({
      laboratoryId: z.string().uuid().optional(),
      categoryId: z.string().uuid().optional(),
      trackingMode: z.nativeEnum(TrackingMode).optional(),
      lowStockOnly: z.string().optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      const { page, limit, search, laboratoryId, categoryId, trackingMode, lowStockOnly } =
        req.query as unknown as {
          page: number;
          limit: number;
          search?: string;
          laboratoryId?: string;
          categoryId?: string;
          trackingMode?: TrackingMode;
          lowStockOnly?: string;
        };

      const scopeWhere = buildLabScopeWhere(req.user!, laboratoryId);
      const where = {
        ...scopeWhere,
        equipment: {
          ...(categoryId ? { categoryId } : {}),
          ...(trackingMode ? { trackingMode } : {}),
          ...(search
            ? {
                OR: [
                  { name: { contains: search } },
                  { sku: { contains: search } },
                  { manufacturer: { contains: search } },
                ],
              }
            : {}),
        },
      };

      const [total, records] = await prisma.$transaction([
        prisma.laboratoryInventory.count({ where }),
        prisma.laboratoryInventory.findMany({
          where,
          ...getSkipTake(page, limit),
          include: {
            laboratory: { select: { id: true, code: true, shortName: true, name: true } },
            equipment: { include: { category: { select: { id: true, code: true, name: true } } } },
            _count: { select: { assets: true, batches: true } },
          },
          orderBy: { updatedAt: 'desc' },
        }),
      ]);

      let enriched = records.map((r) => {
        const balances = calculateInventoryBalances(r);
        const isLowStock = D(r.availableQty).lte(D(r.minStockThreshold));
        return {
          ...r,
          physicalQty: balances.physicalQty.toFixed(3),
          accountedActiveQty: balances.accountedActiveQty.toFixed(3),
          inactiveQty: balances.inactiveQty.toFixed(3),
          isLowStock,
        };
      });

      if (lowStockOnly === 'true') {
        enriched = enriched.filter((e) => e.isLowStock);
      }

      sendSuccess(res, enriched, 200, buildPaginationMeta(page, limit, total));
    } catch (err) {
      next(err);
    }
  },
);

router.get('/inventory/export', async (req, res, next) => {
  try {
    const labId = typeof req.query.laboratoryId === 'string' && req.query.laboratoryId ? req.query.laboratoryId : undefined;
    const scopeWhere = buildLabScopeWhere(req.user!, labId);
    const records = await prisma.laboratoryInventory.findMany({
      where: scopeWhere,
      include: { laboratory: true, equipment: { include: { category: true } } },
      orderBy: [{ laboratory: { code: 'asc' } }, { equipment: { name: 'asc' } }],
    });

    const csv = rowsToCsv(
      ['Laboratory', 'SKU', 'Equipment', 'Category', 'Mode', 'Available', 'InUse', 'Damaged', 'UnderRepair', 'Missing', 'PhysicalQty', 'AccountedActiveQty', 'MinThreshold', 'Location'],
      records.map((r) => {
        const b = calculateInventoryBalances(r);
        return {
          Laboratory: r.laboratory.name,
          SKU: r.equipment.sku,
          Equipment: r.equipment.name,
          Category: r.equipment.category.name,
          Mode: r.equipment.trackingMode,
          Available: r.availableQty.toString(),
          InUse: r.inUseQty.toString(),
          Damaged: r.damagedQty.toString(),
          UnderRepair: r.underRepairQty.toString(),
          Missing: r.missingQty.toString(),
          PhysicalQty: b.physicalQty.toFixed(3),
          AccountedActiveQty: b.accountedActiveQty.toFixed(3),
          MinThreshold: r.minStockThreshold.toString(),
          Location: r.storageLocation ?? '',
        };
      }),
    );

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="labsphere-inventory.csv"');
    res.send(csv);
  } catch (err) {
    next(err);
  }
});

router.post('/inventory/import', requireLabIncharge, uploadCsv.single('file'), async (req, res, next) => {
  try {
    if (!req.file) throw new BadRequestError('CSV file is required');
    const rows = parse(req.file.buffer.toString('utf-8'), {
      columns: true,
      skip_empty_lines: true,
      trim: true,
    }) as Array<Record<string, string>>;

    let imported = 0;
    const errors: string[] = [];
    for (let idx = 0; idx < rows.length; idx += 1) {
      const row = rows[idx];
      try {
        const lab = await prisma.laboratory.findUnique({ where: { code: row.labCode?.toUpperCase() } });
        if (!lab) throw new Error(`Lab code ${row.labCode} not found`);
        assertLabAccess(req.user!, lab.id);
        const equip = await prisma.equipmentCatalog.findUnique({ where: { sku: row.sku?.toUpperCase() } });
        if (!equip) throw new Error(`SKU ${row.sku} not found`);
        const qty = Math.max(0, Number(row.quantity ?? 0));
        await prisma.$transaction(async (tx) => {
          const inv = await tx.laboratoryInventory.upsert({
            where: { laboratoryId_equipmentId: { laboratoryId: lab.id, equipmentId: equip.id } },
            update: { availableQty: { increment: qty }, version: { increment: 1 } },
            create: { laboratoryId: lab.id, equipmentId: equip.id, availableQty: qty, minStockThreshold: equip.defaultMinThreshold },
          });
          await tx.stockMovement.create({
            data: {
              inventoryId: inv.id,
              laboratoryId: lab.id,
              movementType: StockMovementType.OPENING_BALANCE,
              quantityDelta: qty,
              balanceAfter: inv.availableQty,
              reason: 'Bulk CSV import',
              performedById: req.user!.id,
            },
          });
        });
        imported += 1;
      } catch (err) {
        errors.push(`Row ${idx + 2}: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
    sendSuccess(res, { imported, failed: errors.length, errors: errors.slice(0, 20) });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/inventory',
  requireLabIncharge,
  validate({
    body: z.object({
      laboratoryId: z.string().uuid().optional(),
      equipmentId: z.string().uuid(),
      quantity: z.coerce.number().min(0),
      unitPrice: z.coerce.number().min(0).default(0),
      minStockThreshold: z.coerce.number().min(0).optional(),
      storageLocation: z.string().max(120).optional(),
      batchNumber: z.string().max(80).optional(),
      expiryDate: z.string().datetime().optional().nullable(),
      remarks: z.string().optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      // Strictly bind to the authenticated LAB_INCHARGE's own assigned laboratory
      const ownLabId = req.user!.laboratoryId!;
      if (req.body.laboratoryId && req.body.laboratoryId !== ownLabId) {
        assertLabAccess(req.user!, req.body.laboratoryId);
      }
      const [lab, equip] = await Promise.all([
        prisma.laboratory.findUnique({ where: { id: ownLabId } }),
        prisma.equipmentCatalog.findUnique({ where: { id: req.body.equipmentId } }),
      ]);
      if (!lab) throw new NotFoundError('Laboratory');
      if (!equip) throw new NotFoundError('Equipment');

      const result = await prisma.$transaction(async (tx) => {
        const inv = await tx.laboratoryInventory.upsert({
          where: { laboratoryId_equipmentId: { laboratoryId: lab.id, equipmentId: equip.id } },
          update: {
            availableQty: { increment: req.body.quantity },
            minStockThreshold: req.body.minStockThreshold ?? undefined,
            storageLocation: req.body.storageLocation ?? undefined,
            version: { increment: 1 },
          },
          create: {
            laboratoryId: lab.id,
            equipmentId: equip.id,
            availableQty: req.body.quantity,
            minStockThreshold: req.body.minStockThreshold ?? equip.defaultMinThreshold,
            storageLocation: req.body.storageLocation ?? null,
          },
        });

        if (equip.trackingMode === TrackingMode.INDIVIDUAL && req.body.quantity > 0) {
          for (let i = 0; i < Math.floor(req.body.quantity); i += 1) {
            await tx.individualAsset.create({
              data: {
                inventoryId: inv.id,
                laboratoryId: lab.id,
                equipmentId: equip.id,
                assetTag: generateAssetTag(lab.code, equip.sku),
                qrToken: uuidv4(),
                condition: AssetCondition.AVAILABLE,
                purchaseDate: new Date(),
                purchasePrice: req.body.unitPrice || equip.referencePrice,
                storageLocation: req.body.storageLocation ?? null,
              },
            });
          }
        } else if (equip.trackingMode === TrackingMode.CONSUMABLE && req.body.quantity > 0) {
          await tx.consumableBatch.create({
            data: {
              inventoryId: inv.id,
              laboratoryId: lab.id,
              equipmentId: equip.id,
              batchNumber: req.body.batchNumber || `B-${Date.now().toString(36).toUpperCase()}`,
              expiryDate: req.body.expiryDate ? new Date(req.body.expiryDate) : null,
              quantityReceived: req.body.quantity,
              quantityRemaining: req.body.quantity,
              unitOfMeasurement: equip.unitOfMeasurement,
              unitPrice: req.body.unitPrice || equip.referencePrice,
              reorderThreshold: req.body.minStockThreshold ?? equip.defaultMinThreshold,
            },
          });
        }

        await tx.stockMovement.create({
          data: {
            inventoryId: inv.id,
            laboratoryId: lab.id,
            movementType: StockMovementType.OPENING_BALANCE,
            quantityDelta: req.body.quantity,
            balanceAfter: inv.availableQty,
            reason: req.body.remarks || 'Stock registered by Central Admin',
            performedById: req.user!.id,
          },
        });
        return inv;
      });
      sendCreated(res, result);
    } catch (err) {
      next(err);
    }
  },
);

router.post(
  '/inventory/:id/adjust',
  requireLabIncharge,
  validate({
    body: z.object({
      delta: z.coerce.number().refine((v) => v !== 0, 'Delta cannot be zero'),
      reason: z.string().min(5).max(500),
      conditionBucket: z
        .enum(['availableQty', 'inUseQty', 'damagedQty', 'underRepairQty', 'missingQty', 'retiredQty', 'disposedQty'])
        .default('availableQty'),
    }),
  }),
  async (req, res, next) => {
    try {
      const updated = await prisma.$transaction(async (tx) => {
        const rows = await tx.$queryRaw<Array<Record<string, string>>>`
          SELECT * FROM laboratory_inventory WHERE id = ${req.params.id} FOR UPDATE
        `;
        if (!rows.length) throw new NotFoundError('Inventory record');
        const current = rows[0];
        assertLabAccess(req.user!, current.laboratoryId);
        const bucket = req.body.conditionBucket as string;
        const nextVal = round3(D(current[bucket]).add(D(req.body.delta)));
        if (nextVal.isNegative()) {
          throw new ConflictError(`Adjustment would result in negative ${bucket}`);
        }

        const inv = await tx.laboratoryInventory.update({
          where: { id: current.id },
          data: { [bucket]: nextVal.toFixed(3), version: { increment: 1 } },
        });
        await tx.stockMovement.create({
          data: {
            inventoryId: inv.id,
            laboratoryId: inv.laboratoryId,
            movementType: req.body.delta > 0 ? StockMovementType.ADJUSTMENT_POSITIVE : StockMovementType.ADJUSTMENT_NEGATIVE,
            quantityDelta: req.body.delta,
            balanceAfter: nextVal.toFixed(3),
            reason: req.body.reason,
            performedById: req.user!.id,
          },
        });
        if (bucket === 'availableQty' && nextVal.lte(D(inv.minStockThreshold))) {
          await createNotification(
            {
              notifyAdmins: true,
              laboratoryId: inv.laboratoryId,
              type: 'LOW_STOCK',
              title: 'Low Stock Alert',
              message: `Available stock dropped to ${nextVal.toFixed(2)} (min threshold: ${inv.minStockThreshold}).`,
              entityType: 'LABORATORY_INVENTORY',
              entityId: inv.id,
            },
            tx,
          );
        }
        return inv;
      });
      sendSuccess(res, updated);
    } catch (err) {
      next(err);
    }
  },
);

// ---- ASSETS & QR ----
router.get(
  '/assets',
  validate({
    query: paginationQuerySchema.extend({
      laboratoryId: z.string().uuid().optional(),
      condition: z.nativeEnum(AssetCondition).optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      const { page, limit, search, laboratoryId, condition } = req.query as unknown as {
        page: number;
        limit: number;
        search?: string;
        laboratoryId?: string;
        condition?: AssetCondition;
      };
      const where = {
        ...buildLabScopeWhere(req.user!, laboratoryId),
        ...(condition ? { condition } : {}),
        ...(search
          ? { OR: [{ assetTag: { contains: search } }, { serialNumber: { contains: search } }, { equipment: { name: { contains: search } } }] }
          : {}),
      };
      const [total, assets] = await prisma.$transaction([
        prisma.individualAsset.count({ where }),
        prisma.individualAsset.findMany({
          where,
          ...getSkipTake(page, limit),
          include: {
            laboratory: { select: { id: true, code: true, shortName: true, name: true } },
            equipment: { select: { id: true, sku: true, name: true } },
            supplier: { select: { id: true, companyName: true } },
          },
          orderBy: { createdAt: 'desc' },
        }),
      ]);
      sendSuccess(res, assets, 200, buildPaginationMeta(page, limit, total));
    } catch (err) {
      next(err);
    }
  },
);

router.get('/assets/qr/:token', async (req, res, next) => {
  try {
    const asset = await prisma.individualAsset.findUnique({
      where: { qrToken: req.params.token },
      include: {
        laboratory: true,
        equipment: { include: { category: true } },
        supplier: { select: { id: true, companyName: true } },
        incidents: { orderBy: { createdAt: 'desc' }, take: 10 },
        maintenance: { orderBy: { serviceDate: 'desc' }, take: 10 },
      },
    });
    if (!asset) throw new NotFoundError('Asset');
    assertLabAccess(req.user!, asset.laboratoryId);
    sendSuccess(res, asset);
  } catch (err) {
    next(err);
  }
});

router.get('/assets/:id/qr', async (req, res, next) => {
  try {
    const asset = await prisma.individualAsset.findUnique({ where: { id: req.params.id } });
    if (!asset) throw new NotFoundError('Asset');
    assertLabAccess(req.user!, asset.laboratoryId);
    const url = `${env.APP_URL}/inventory/qr/${asset.qrToken}`;
    const dataUrl = await QRCode.toDataURL(url, { width: 320, margin: 2 });
    sendSuccess(res, { assetTag: asset.assetTag, qrToken: asset.qrToken, url, qrDataUrl: dataUrl });
  } catch (err) {
    next(err);
  }
});

// ---- CONSUMABLES ----
router.get('/consumables', async (req, res, next) => {
  try {
    const labId = typeof req.query.laboratoryId === 'string' && req.query.laboratoryId ? req.query.laboratoryId : undefined;
    const batches = await prisma.consumableBatch.findMany({
      where: buildLabScopeWhere(req.user!, labId),
      include: {
        laboratory: { select: { id: true, code: true, shortName: true, name: true } },
        equipment: { select: { id: true, sku: true, name: true, isChemical: true } },
      },
      orderBy: { expiryDate: 'asc' },
    });
    sendSuccess(res, batches);
  } catch (err) {
    next(err);
  }
});

router.post(
  '/consumables/:id/consume',
  requireLabIncharge,
  validate({ body: z.object({ quantity: z.coerce.number().positive(), reason: z.string().min(3).max(500) }) }),
  async (req, res, next) => {
    try {
      const updated = await prisma.$transaction(async (tx) => {
        const rows = await tx.$queryRaw<Array<{ id: string; laboratoryId: string; inventoryId: string; quantityRemaining: string; reorderThreshold: string; batchNumber: string }>>`
          SELECT id, laboratoryId, inventoryId, quantityRemaining, reorderThreshold, batchNumber
          FROM consumable_batches WHERE id = ${req.params.id} FOR UPDATE
        `;
        if (!rows.length) throw new NotFoundError('Consumable batch');
        const batch = rows[0];
        assertLabAccess(req.user!, batch.laboratoryId);

        const nextRem = round3(D(batch.quantityRemaining).sub(D(req.body.quantity)));
        if (nextRem.isNegative()) throw new ConflictError('Insufficient batch quantity remaining.');

        const out = await tx.consumableBatch.update({
          where: { id: batch.id },
          data: { quantityConsumed: { increment: req.body.quantity }, quantityRemaining: nextRem.toFixed(3), version: { increment: 1 } },
        });
        await tx.laboratoryInventory.update({
          where: { id: batch.inventoryId },
          data: { availableQty: { decrement: req.body.quantity }, version: { increment: 1 } },
        });
        await tx.stockMovement.create({
          data: {
            inventoryId: batch.inventoryId,
            laboratoryId: batch.laboratoryId,
            batchId: batch.id,
            movementType: StockMovementType.CONSUMPTION,
            quantityDelta: -req.body.quantity,
            balanceAfter: nextRem.toFixed(3),
            reason: req.body.reason,
            performedById: req.user!.id,
          },
        });
        if (nextRem.lte(D(batch.reorderThreshold))) {
          await createNotification(
            {
              notifyAdmins: true,
              laboratoryId: batch.laboratoryId,
              type: 'LOW_STOCK',
              title: `Low Consumable: ${batch.batchNumber}`,
              message: `Remaining quantity is ${nextRem.toFixed(2)}.`,
              entityType: 'CONSUMABLE_BATCH',
              entityId: batch.id,
            },
            tx,
          );
        }
        return out;
      });
      sendSuccess(res, updated);
    } catch (err) {
      next(err);
    }
  },
);

// ---- STOCK MOVEMENTS ----
router.get('/stock-movements', async (req, res, next) => {
  try {
    const labId = typeof req.query.laboratoryId === 'string' && req.query.laboratoryId ? req.query.laboratoryId : undefined;
    const movements = await prisma.stockMovement.findMany({
      where: buildLabScopeWhere(req.user!, labId),
      take: 150,
      include: {
        laboratory: { select: { id: true, code: true, shortName: true } },
        inventory: { include: { equipment: { select: { id: true, sku: true, name: true } } } },
        performedBy: { select: { id: true, fullName: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    sendSuccess(res, movements);
  } catch (err) {
    next(err);
  }
});

export default router;
