import { Router } from 'express';
import { BudgetTransactionType, InvoiceStatus } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../config/prisma';
import { authenticate } from '../../middleware/auth';
import { requireAdmin } from '../../middleware/rbac';
import { validate } from '../../middleware/validate';
import { sendCreated, sendSuccess } from '../../common/response';
import { calculateBudgetSummary, D, round2 } from '../../common/decimal';
import { writeAuditLog } from '../../common/audit';
import { createNotification } from '../../common/notify';
import { ConflictError, NotFoundError } from '../../common/errors';

const router = Router();
router.use(authenticate);

// ---- BUDGETS (Central Admin only) ----
router.get('/budgets', requireAdmin, async (req, res, next) => {
  try {
    const financialYear = typeof req.query.financialYear === 'string' ? req.query.financialYear : undefined;
    const budgets = await prisma.budget.findMany({
      where: { isActive: true, ...(financialYear ? { financialYear } : {}) },
      include: {
        laboratory: { select: { id: true, code: true, shortName: true, name: true } },
        _count: { select: { transactions: true } },
      },
      orderBy: { code: 'asc' },
    });
    sendSuccess(
      res,
      budgets.map((b) => ({ ...b, summary: calculateBudgetSummary(b) })),
    );
  } catch (err) {
    next(err);
  }
});

router.post(
  '/budgets',
  requireAdmin,
  validate({
    body: z.object({
      code: z.string().min(2).max(50),
      financialYear: z.string().min(4).max(20).default('2026-27'),
      laboratoryId: z.string().uuid().optional().nullable(),
      name: z.string().min(3).max(180),
      allocatedAmount: z.coerce.number().min(0),
      alertThreshold: z.coerce.number().min(1).max(100).default(80),
    }),
  }),
  async (req, res, next) => {
    try {
      const budget = await prisma.$transaction(async (tx) => {
        const created = await tx.budget.create({
          data: { ...req.body, code: req.body.code.toUpperCase(), allocatedAmount: round2(req.body.allocatedAmount).toFixed(2) },
        });
        await tx.budgetTransaction.create({
          data: {
            budgetId: created.id,
            transactionType: BudgetTransactionType.ALLOCATION,
            amount: round2(req.body.allocatedAmount).toFixed(2),
            description: `Initial allocation for ${created.name}`,
            performedById: req.user!.id,
          },
        });
        return created;
      });
      sendCreated(res, { ...budget, summary: calculateBudgetSummary(budget) });
    } catch (err) {
      next(err);
    }
  },
);

router.patch(
  '/budgets/:id',
  requireAdmin,
  validate({
    body: z.object({
      allocatedAmount: z.coerce.number().min(0),
      reason: z.string().min(3).max(300),
    }),
  }),
  async (req, res, next) => {
    try {
      const updated = await prisma.$transaction(async (tx) => {
        const rows = await tx.$queryRaw<Array<{ id: string; allocatedAmount: string }>>`
          SELECT id, allocatedAmount FROM budgets WHERE id = ${req.params.id} FOR UPDATE
        `;
        if (!rows.length) throw new NotFoundError('Budget');
        const diff = round2(D(req.body.allocatedAmount).sub(D(rows[0].allocatedAmount)));
        const saved = await tx.budget.update({
          where: { id: rows[0].id },
          data: { allocatedAmount: round2(req.body.allocatedAmount).toFixed(2), version: { increment: 1 } },
        });
        await tx.budgetTransaction.create({
          data: {
            budgetId: saved.id,
            transactionType: BudgetTransactionType.ALLOCATION_ADJUSTMENT,
            amount: diff.toFixed(2),
            description: req.body.reason,
            performedById: req.user!.id,
          },
        });
        return saved;
      });
      sendSuccess(res, { ...updated, summary: calculateBudgetSummary(updated) });
    } catch (err) {
      next(err);
    }
  },
);

router.get('/budgets/:id/transactions', requireAdmin, async (req, res, next) => {
  try {
    const txns = await prisma.budgetTransaction.findMany({
      where: { budgetId: req.params.id },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    sendSuccess(res, txns);
  } catch (err) {
    next(err);
  }
});

// ---- INVOICES & PAYMENT STATUS (Central Admin only) ----
router.get('/invoices', requireAdmin, async (_req, res, next) => {
  try {
    const invoices = await prisma.invoice.findMany({
      include: {
        purchaseOrder: { select: { id: true, poNumber: true, totalAmount: true } },
        vendor: { select: { id: true, companyName: true } },
        budget: { select: { id: true, code: true, name: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    sendSuccess(res, invoices);
  } catch (err) {
    next(err);
  }
});

router.post(
  '/invoices',
  requireAdmin,
  validate({
    body: z.object({
      invoiceNumber: z.string().min(2).max(60),
      purchaseOrderId: z.string().uuid(),
      invoiceDate: z.string().datetime().optional(),
      subtotalAmount: z.coerce.number().min(0),
      discountAmount: z.coerce.number().min(0).default(0),
      taxAmount: z.coerce.number().min(0),
      additionalCost: z.coerce.number().min(0).default(0),
      notes: z.string().optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      const po = await prisma.purchaseOrder.findUnique({ where: { id: req.body.purchaseOrderId } });
      if (!po) throw new NotFoundError('Purchase order');
      const total = round2(
        D(req.body.subtotalAmount)
          .sub(D(req.body.discountAmount))
          .add(D(req.body.taxAmount))
          .add(D(req.body.additionalCost)),
      );

      const invoice = await prisma.$transaction(async (tx) => {
        const created = await tx.invoice.create({
          data: {
            invoiceNumber: req.body.invoiceNumber,
            purchaseOrderId: po.id,
            vendorId: po.vendorId,
            budgetId: po.budgetId,
            status: InvoiceStatus.UNPAID,
            invoiceDate: req.body.invoiceDate ? new Date(req.body.invoiceDate) : new Date(),
            subtotalAmount: round2(req.body.subtotalAmount).toFixed(2),
            discountAmount: round2(req.body.discountAmount).toFixed(2),
            taxAmount: round2(req.body.taxAmount).toFixed(2),
            additionalCost: round2(req.body.additionalCost).toFixed(2),
            totalAmount: total.toFixed(2),
            notes: req.body.notes ?? null,
            expendRecorded: false,
          },
        });

        // Convert PO commitment -> actual expenditure ONCE on invoice recording
        if (po.budgetId && total.gt(0)) {
          const bRows = await tx.$queryRaw<Array<{ id: string; committedAmount: string; allocatedAmount: string; spentAmount: string; alertThreshold: string; name: string }>>`
            SELECT id, committedAmount, allocatedAmount, spentAmount, alertThreshold, name
            FROM budgets WHERE id = ${po.budgetId} FOR UPDATE
          `;
          if (bRows.length) {
            const b = bRows[0];
            const commitDec = D(b.committedAmount).gte(total) ? total : D(b.committedAmount);
            await tx.budget.update({
              where: { id: b.id },
              data: {
                committedAmount: { decrement: commitDec.toNumber() },
                spentAmount: { increment: total.toNumber() },
                version: { increment: 1 },
              },
            });
            await tx.purchaseOrder.update({
              where: { id: po.id },
              data: { committedAmount: { decrement: commitDec.toNumber() } },
            });
            await tx.budgetTransaction.create({
              data: {
                budgetId: b.id,
                transactionType: BudgetTransactionType.EXPEND,
                amount: total.toFixed(2),
                referenceType: 'INVOICE',
                referenceId: created.id,
                description: `Actual expenditure recorded for invoice ${created.invoiceNumber}`,
                performedById: req.user!.id,
              },
            });
            await tx.invoice.update({ where: { id: created.id }, data: { expendRecorded: true } });

            const util = D(b.allocatedAmount).gt(0)
              ? D(b.spentAmount).add(total).div(D(b.allocatedAmount)).mul(100)
              : D(0);
            if (util.gte(D(b.alertThreshold))) {
              await createNotification(
                {
                  notifyAdmins: true,
                  type: 'BUDGET_THRESHOLD',
                  title: `Budget Alert: ${b.name}`,
                  message: `Budget utilization reached ${util.toFixed(1)}%.`,
                  entityType: 'BUDGET',
                  entityId: b.id,
                },
                tx,
              );
            }
          }
        }
        await writeAuditLog({ actorId: req.user!.id, action: 'INVOICE_RECORDED', entityType: 'INVOICE', entityId: created.id }, tx);
        return created;
      });
      sendCreated(res, invoice);
    } catch (err) {
      next(err);
    }
  },
);

router.post(
  '/invoices/:id/pay',
  requireAdmin,
  validate({
    body: z.object({
      amount: z.coerce.number().positive(),
      paymentMethod: z.string().min(2).max(40).default('NEFT'),
      paymentRef: z.string().max(100).optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      const updated = await prisma.$transaction(async (tx) => {
        const rows = await tx.$queryRaw<Array<{ id: string; status: InvoiceStatus; totalAmount: string; paidAmount: string }>>`
          SELECT id, status, totalAmount, paidAmount FROM invoices WHERE id = ${req.params.id} FOR UPDATE
        `;
        if (!rows.length) throw new NotFoundError('Invoice');
        const inv = rows[0];
        if (inv.status === 'PAID' || inv.status === 'CANCELLED') {
          throw new ConflictError(`Invoice is already ${inv.status}`);
        }
        const newPaid = round2(D(inv.paidAmount).add(D(req.body.amount)));
        if (newPaid.gt(D(inv.totalAmount))) {
          throw new ConflictError('Payment amount exceeds remaining invoice balance.');
        }
        const nextStatus: InvoiceStatus = newPaid.eq(D(inv.totalAmount)) ? 'PAID' : 'PARTIALLY_PAID';
        return tx.invoice.update({
          where: { id: inv.id },
          data: {
            paidAmount: newPaid.toFixed(2),
            status: nextStatus,
            paymentMethod: req.body.paymentMethod,
            paymentRef: req.body.paymentRef ?? null,
            paidAt: new Date(),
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
