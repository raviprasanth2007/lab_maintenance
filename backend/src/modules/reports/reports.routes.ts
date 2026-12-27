import { Router } from 'express';
import ExcelJS from 'exceljs';
import { prisma } from '../../config/prisma';
import { authenticate } from '../../middleware/auth';
import { buildLabScopeWhere } from '../../middleware/rbac';
import { sendSuccess } from '../../common/response';
import { calculateBudgetSummary, calculateInventoryBalances } from '../../common/decimal';
import { rowsToCsv } from '../../common/generators';
import { BadRequestError, ForbiddenError } from '../../common/errors';

const router = Router();
router.use(authenticate);

async function buildReport(type: string, user: Express.Request['user'], query: Record<string, unknown>) {
  const labId = typeof query.laboratoryId === 'string' && query.laboratoryId ? query.laboratoryId : undefined;
  const scopeWhere = buildLabScopeWhere(user!, labId);

  const adminOnly = new Set(['procurement', 'vendors', 'budgets']);
  if (adminOnly.has(type) && !user!.isAdmin) {
    throw new ForbiddenError('Only Central Admin can access institutional financial/vendor reports.');
  }

  switch (type) {
    case 'inventory': {
      const rows = await prisma.laboratoryInventory.findMany({
        where: scopeWhere,
        include: { laboratory: true, equipment: { include: { category: true } } },
        orderBy: [{ laboratory: { code: 'asc' } }, { equipment: { name: 'asc' } }],
      });
      return {
        title: 'Laboratory Inventory Report',
        headers: ['Laboratory', 'SKU', 'Equipment', 'Category', 'Available', 'InUse', 'Damaged', 'UnderRepair', 'Missing', 'PhysicalQty', 'ActiveQty'],
        rows: rows.map((r) => {
          const b = calculateInventoryBalances(r);
          return {
            Laboratory: r.laboratory.name,
            SKU: r.equipment.sku,
            Equipment: r.equipment.name,
            Category: r.equipment.category.name,
            Available: r.availableQty.toString(),
            InUse: r.inUseQty.toString(),
            Damaged: r.damagedQty.toString(),
            UnderRepair: r.underRepairQty.toString(),
            Missing: r.missingQty.toString(),
            PhysicalQty: b.physicalQty.toFixed(3),
            ActiveQty: b.accountedActiveQty.toFixed(3),
          };
        }),
      };
    }
    case 'damaged':
    case 'missing': {
      const rows = await prisma.equipmentIncident.findMany({
        where: { ...scopeWhere, ...(type === 'missing' ? { incidentType: 'MISSING' } : { incidentType: { not: 'MISSING' } }) },
        include: { laboratory: true, equipment: true, reportedBy: true },
        orderBy: { createdAt: 'desc' },
      });
      return {
        title: type === 'missing' ? 'Missing Equipment Report' : 'Damaged Equipment Report',
        headers: ['IncidentNo', 'Laboratory', 'Equipment', 'Type', 'Severity', 'Status', 'Qty', 'ReportedBy', 'Date'],
        rows: rows.map((r) => ({
          IncidentNo: r.incidentNumber,
          Laboratory: r.laboratory.name,
          Equipment: r.equipment.name,
          Type: r.incidentType,
          Severity: r.severity,
          Status: r.status,
          Qty: r.affectedQty.toString(),
          ReportedBy: r.reportedBy.fullName,
          Date: r.incidentDate.toISOString().slice(0, 10),
        })),
      };
    }
    case 'requests': {
      const rows = await prisma.purchaseRequest.findMany({
        where: scopeWhere,
        include: { laboratory: true, requestedBy: true },
        orderBy: { createdAt: 'desc' },
      });
      return {
        title: 'Material & Repair Requests Report',
        headers: ['RequestNo', 'Laboratory', 'Type', 'Priority', 'Status', 'EstimatedINR', 'ApprovedINR', 'RequestedBy', 'Date'],
        rows: rows.map((r) => ({
          RequestNo: r.requestNumber,
          Laboratory: r.laboratory.name,
          Type: r.requestType,
          Priority: r.priority,
          Status: r.status,
          EstimatedINR: r.totalEstimatedAmount.toString(),
          ApprovedINR: r.totalApprovedAmount.toString(),
          RequestedBy: r.requestedBy.fullName,
          Date: r.createdAt.toISOString().slice(0, 10),
        })),
      };
    }
    case 'procurement': {
      const rows = await prisma.purchaseOrder.findMany({ include: { vendor: true, budget: true }, orderBy: { createdAt: 'desc' } });
      return {
        title: 'Purchase Orders Report',
        headers: ['PONumber', 'Vendor', 'Budget', 'Status', 'TotalINR', 'IssuedAt'],
        rows: rows.map((p) => ({
          PONumber: p.poNumber,
          Vendor: p.vendor.companyName,
          Budget: p.budget?.code ?? 'N/A',
          Status: p.status,
          TotalINR: p.totalAmount.toString(),
          IssuedAt: p.issuedAt ? p.issuedAt.toISOString().slice(0, 10) : '',
        })),
      };
    }
    case 'vendors': {
      const rows = await prisma.vendor.findMany({ where: { deletedAt: null }, include: { _count: { select: { purchaseOrders: true } } } });
      return {
        title: 'Vendor Directory Report',
        headers: ['Code', 'Company', 'Contact', 'Email', 'GSTIN', 'Rating', 'Orders'],
        rows: rows.map((v) => ({
          Code: v.vendorCode,
          Company: v.companyName,
          Contact: v.contactPerson,
          Email: v.email,
          GSTIN: v.gstin ?? '',
          Rating: v.rating.toString(),
          Orders: v._count.purchaseOrders,
        })),
      };
    }
    case 'budgets': {
      const rows = await prisma.budget.findMany({ include: { laboratory: true }, orderBy: { code: 'asc' } });
      return {
        title: 'Laboratory Budget Report',
        headers: ['Code', 'Name', 'FY', 'AllocatedINR', 'ReservedINR', 'CommittedINR', 'SpentINR', 'AvailableINR', 'Status'],
        rows: rows.map((b) => {
          const s = calculateBudgetSummary(b);
          return {
            Code: b.code,
            Name: b.name,
            FY: b.financialYear,
            AllocatedINR: s.allocatedAmount,
            ReservedINR: s.reservedAmount,
            CommittedINR: s.committedAmount,
            SpentINR: s.spentAmount,
            AvailableINR: s.availableAmount,
            Status: s.status,
          };
        }),
      };
    }
    default:
      throw new BadRequestError(`Unsupported report type: ${type}`);
  }
}

router.get('/:type', async (req, res, next) => {
  try {
    sendSuccess(res, await buildReport(req.params.type, req.user, req.query as Record<string, unknown>));
  } catch (err) {
    next(err);
  }
});

router.get('/:type/export', async (req, res, next) => {
  try {
    const format = req.query.format === 'xlsx' ? 'xlsx' : 'csv';
    const report = await buildReport(req.params.type, req.user, req.query as Record<string, unknown>);
    if (format === 'xlsx') {
      const wb = new ExcelJS.Workbook();
      const sheet = wb.addWorksheet(report.title.slice(0, 31));
      sheet.columns = report.headers.map((h) => ({ header: h, key: h, width: 20 }));
      sheet.addRows(report.rows);
      sheet.getRow(1).font = { bold: true };
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename="labsphere-${req.params.type}.xlsx"`);
      await wb.xlsx.write(res);
      res.end();
      return;
    }
    const csv = rowsToCsv(report.headers, report.rows);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="labsphere-${req.params.type}.csv"`);
    res.send(csv);
  } catch (err) {
    next(err);
  }
});

export default router;
