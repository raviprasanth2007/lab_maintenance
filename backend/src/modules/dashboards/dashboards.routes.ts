import { Router } from 'express';
import { AssetCondition, IncidentStatus, PurchaseOrderStatus } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { authenticate } from '../../middleware/auth';
import { buildLabScopeWhere, requireAdmin } from '../../middleware/rbac';
import { sendSuccess } from '../../common/response';
import { calculateBudgetSummary, D } from '../../common/decimal';

const router = Router();
router.use(authenticate);

// 1. CENTRAL ADMIN DASHBOARD (All 4 labs + budgets + requests + POs + analytics)
router.get('/admin', requireAdmin, async (_req, res, next) => {
  try {
    const [
      labs,
      assetConditionGroups,
      requestStatusGroups,
      activePOs,
      budgets,
      inventories,
      recentRequests,
      recentAudit,
      assetValAgg,
      invoices,
      pendingQueue,
    ] = await Promise.all([
      prisma.laboratory.findMany({ where: { isActive: true, deletedAt: null }, orderBy: { shortName: 'asc' } }),
      prisma.individualAsset.groupBy({ by: ['condition'], _count: { id: true } }),
      prisma.purchaseRequest.groupBy({ by: ['status'], _count: { id: true } }),
      prisma.purchaseOrder.count({ where: { status: { in: [PurchaseOrderStatus.DRAFT, PurchaseOrderStatus.ISSUED, PurchaseOrderStatus.PARTIALLY_RECEIVED] } } }),
      prisma.budget.findMany({ where: { isActive: true }, include: { laboratory: { select: { shortName: true } } } }),
      prisma.laboratoryInventory.findMany({ include: { laboratory: { select: { id: true, shortName: true, name: true } }, equipment: { select: { name: true, sku: true } } } }),
      prisma.purchaseRequest.findMany({
        take: 6,
        orderBy: { createdAt: 'desc' },
        include: { laboratory: { select: { shortName: true } } },
      }),
      prisma.auditLog.findMany({
        take: 8,
        orderBy: { createdAt: 'desc' },
        include: { actor: { select: { fullName: true } } },
      }),
      prisma.individualAsset.aggregate({
        _sum: { purchasePrice: true },
        where: { condition: { notIn: [AssetCondition.RETIRED, AssetCondition.DISPOSED] } },
      }),
      prisma.invoice.findMany({
        where: { status: { not: 'CANCELLED' } },
        select: { invoiceDate: true, totalAmount: true },
        orderBy: { invoiceDate: 'asc' },
      }),
      prisma.purchaseRequest.findMany({
        where: { status: { in: ['SUBMITTED', 'UNDER_REVIEW'] } },
        take: 6,
        orderBy: [{ priority: 'desc' }, { createdAt: 'asc' }],
        include: { laboratory: { select: { shortName: true } } },
      }),
    ]);

    const condMap: Record<string, number> = {};
    let totalEquipment = 0;
    for (const g of assetConditionGroups) {
      condMap[g.condition] = g._count.id;
      if (g.condition !== 'RETIRED' && g.condition !== 'DISPOSED') totalEquipment += g._count.id;
    }

    const reqMap: Record<string, number> = {};
    for (const r of requestStatusGroups) reqMap[r.status] = r._count.id;

    const budgetTotals = budgets.reduce(
      (acc, b) => ({
        allocated: acc.allocated.add(D(b.allocatedAmount)),
        reserved: acc.reserved.add(D(b.reservedAmount)),
        committed: acc.committed.add(D(b.committedAmount)),
        spent: acc.spent.add(D(b.spentAmount)),
      }),
      { allocated: D(0), reserved: D(0), committed: D(0), spent: D(0) },
    );

    const labDistMap = new Map<string, { laboratory: string; available: number; damaged: number; missing: number; total: number }>();
    for (const lab of labs) {
      labDistMap.set(lab.id, { laboratory: lab.shortName, available: 0, damaged: 0, missing: 0, total: 0 });
    }
    const lowStockAlerts: Array<{ id: string; laboratory: string; item: string; available: number; threshold: number }> = [];
    for (const inv of inventories) {
      const entry = labDistMap.get(inv.laboratory.id);
      if (entry) {
        const avail = Number(inv.availableQty) + Number(inv.inUseQty);
        entry.available += avail;
        entry.damaged += Number(inv.damagedQty) + Number(inv.underRepairQty);
        entry.missing += Number(inv.missingQty);
        entry.total += avail + Number(inv.damagedQty) + Number(inv.underRepairQty) + Number(inv.missingQty);
      }
      if (D(inv.availableQty).lte(D(inv.minStockThreshold))) {
        lowStockAlerts.push({
          id: inv.id,
          laboratory: inv.laboratory.shortName,
          item: inv.equipment.name,
          available: Number(inv.availableQty),
          threshold: Number(inv.minStockThreshold),
        });
      }
    }

    const monthlyMap = new Map<string, number>();
    for (const inv of invoices) {
      const key = inv.invoiceDate.toISOString().slice(0, 7);
      monthlyMap.set(key, (monthlyMap.get(key) ?? 0) + Number(inv.totalAmount));
    }

    sendSuccess(res, {
      kpis: {
        totalLaboratories: labs.length,
        totalEquipment,
        availableEquipment: (condMap.AVAILABLE ?? 0) + (condMap.IN_USE ?? 0),
        damagedEquipment: condMap.DAMAGED ?? 0,
        missingEquipment: condMap.MISSING ?? 0,
        underRepairEquipment: condMap.UNDER_REPAIR ?? 0,
        pendingRequests: (reqMap.SUBMITTED ?? 0) + (reqMap.UNDER_REVIEW ?? 0),
        approvedRequests: (reqMap.APPROVED ?? 0) + (reqMap.PARTIALLY_APPROVED ?? 0) + (reqMap.ORDERED ?? 0),
        rejectedRequests: reqMap.REJECTED ?? 0,
        activePurchaseOrders: activePOs,
        totalInventoryValue: D(assetValAgg._sum.purchasePrice ?? 0).toFixed(2),
        budget: calculateBudgetSummary({
          allocatedAmount: budgetTotals.allocated,
          reservedAmount: budgetTotals.reserved,
          committedAmount: budgetTotals.committed,
          spentAmount: budgetTotals.spent,
        }),
      },
      charts: {
        labEquipmentDistribution: Array.from(labDistMap.values()),
        conditionBreakdown: assetConditionGroups.map((g) => ({ condition: g.condition, count: g._count.id })),
        requestStatusDistribution: requestStatusGroups.map((r) => ({ status: r.status, count: r._count.id })),
        monthlyExpenditure: Array.from(monthlyMap.entries()).map(([month, amount]) => ({ month, amount })),
        labExpenditureComparison: budgets
          .filter((b) => b.laboratory)
          .map((b) => ({
            laboratory: b.laboratory!.shortName,
            allocated: Number(b.allocatedAmount),
            committed: Number(b.committedAmount),
            spent: Number(b.spentAmount),
          })),
      },
      recentRequests,
      pendingQueue,
      lowStockAlerts: lowStockAlerts.slice(0, 8),
      recentActivity: recentAudit,
    });
  } catch (err) {
    next(err);
  }
});

// 2. REUSABLE LABORATORY DASHBOARD (strictly scoped to authenticated user's assigned lab)
router.get('/lab', async (req, res, next) => {
  try {
    const requestedLabId = typeof req.query.laboratoryId === 'string' && req.query.laboratoryId ? req.query.laboratoryId : undefined;
    const scopeWhere = buildLabScopeWhere(req.user!, requestedLabId);
    const labId = scopeWhere.laboratoryId;

    const [lab, inventories, assetsByCond, reqGroups, openIncidents, recentRequests] = await Promise.all([
      labId ? prisma.laboratory.findUnique({ where: { id: labId } }) : Promise.resolve(null),
      prisma.laboratoryInventory.findMany({
        where: scopeWhere,
        include: { equipment: { select: { name: true, sku: true } } },
      }),
      prisma.individualAsset.groupBy({ by: ['condition'], where: scopeWhere, _count: { id: true } }),
      prisma.purchaseRequest.groupBy({ by: ['status'], where: scopeWhere, _count: { id: true } }),
      prisma.equipmentIncident.findMany({
        where: { ...scopeWhere, status: { notIn: [IncidentStatus.RESOLVED, IncidentStatus.CLOSED, IncidentStatus.REJECTED] } },
        take: 6,
        orderBy: { createdAt: 'desc' },
        include: { equipment: { select: { name: true } } },
      }),
      prisma.purchaseRequest.findMany({
        where: scopeWhere,
        take: 6,
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    const condMap: Record<string, number> = {};
    for (const a of assetsByCond) condMap[a.condition] = a._count.id;
    const reqMap: Record<string, number> = {};
    for (const r of reqGroups) reqMap[r.status] = r._count.id;

    const lowStockItems = inventories.filter((i) => D(i.availableQty).lte(D(i.minStockThreshold)));
    const totalUnits = inventories.reduce(
      (s, i) => s + Number(i.availableQty) + Number(i.inUseQty) + Number(i.damagedQty) + Number(i.underRepairQty) + Number(i.missingQty),
      0,
    );

    sendSuccess(res, {
      laboratory: lab,
      kpis: {
        totalEquipment: totalUnits,
        availableEquipment: condMap.AVAILABLE ?? 0,
        damagedEquipment: condMap.DAMAGED ?? 0,
        missingEquipment: condMap.MISSING ?? 0,
        underRepairEquipment: condMap.UNDER_REPAIR ?? 0,
        lowStockCount: lowStockItems.length,
        pendingRequests: (reqMap.SUBMITTED ?? 0) + (reqMap.UNDER_REVIEW ?? 0) + (reqMap.CLARIFICATION_REQUIRED ?? 0),
        approvedRequests: (reqMap.APPROVED ?? 0) + (reqMap.PARTIALLY_APPROVED ?? 0) + (reqMap.ORDERED ?? 0),
        completedRequests: (reqMap.COMPLETED ?? 0) + (reqMap.REPAIR_COMPLETED ?? 0),
      },
      conditionBreakdown: assetsByCond.map((a) => ({ condition: a.condition, count: a._count.id })),
      lowStockItems: lowStockItems.slice(0, 8),
      openIncidents,
      recentRequests,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
