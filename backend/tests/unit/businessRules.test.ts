import {
  calculateBudgetSummary,
  calculateConsumableClosingStock,
  calculateInventoryBalances,
  calculateOutstandingQty,
  calculatePurchaseLine,
  calculatePurchaseOrderTotals,
} from '../../src/common/decimal';
import { analyzeRepairVsReplace } from '../../src/modules/maintenance/repairAnalysis';

describe('LabSphere Decimal-Safe Financial & Inventory Calculations', () => {
  test('calculates purchase line subtotal, discount, tax, and total accurately without float drift', () => {
    const res = calculatePurchaseLine({
      quantity: 3,
      unitPrice: '333.33',
      discountPercent: 10,
      taxRate: 18,
    });
    expect(res.lineSubtotal.toFixed(2)).toBe('999.99');
    expect(res.discountAmount.toFixed(2)).toBe('100.00');
    expect(res.taxableAmount.toFixed(2)).toBe('899.99');
    expect(res.taxAmount.toFixed(2)).toBe('162.00');
    expect(res.lineTotal.toFixed(2)).toBe('1061.99');
  });

  test('caps fixed discount at line subtotal and rejects negative values', () => {
    const capped = calculatePurchaseLine({ quantity: 2, unitPrice: 100, discountAmount: 500, taxRate: 18 });
    expect(capped.taxableAmount.toFixed(2)).toBe('0.00');
    expect(capped.lineTotal.toFixed(2)).toBe('0.00');
    expect(() => calculatePurchaseLine({ quantity: -1, unitPrice: 10 })).toThrow();
  });

  test('calculates purchase order totals with additional charges', () => {
    const l1 = calculatePurchaseLine({ quantity: 5, unitPrice: 40000, discountPercent: 5, taxRate: 18 });
    const l2 = calculatePurchaseLine({ quantity: 10, unitPrice: 1200, discountPercent: 0, taxRate: 12 });
    const totals = calculatePurchaseOrderTotals([l1, l2], 2500);
    expect(totals.subtotalAmount.toFixed(2)).toBe('212000.00');
    expect(totals.discountTotal.toFixed(2)).toBe('10000.00');
    expect(totals.taxTotal.toFixed(2)).toBe('35640.00');
    expect(totals.totalAmount.toFixed(2)).toBe('240140.00');
  });

  test('calculates outstanding delivery quantity safely', () => {
    expect(calculateOutstandingQty(10, 4, 2).toFixed(3)).toBe('4.000');
    expect(calculateOutstandingQty(10, 10, 0).toFixed(3)).toBe('0.000');
    expect(calculateOutstandingQty(5, 6, 0).toFixed(3)).toBe('0.000');
  });

  test('calculates inventory physical, accounted active, and inactive quantities separately', () => {
    const b = calculateInventoryBalances({
      availableQty: 12,
      inUseQty: 8,
      damagedQty: 2,
      underRepairQty: 1,
      missingQty: 1,
      retiredQty: 4,
      disposedQty: 2,
    });
    expect(b.physicalQty.toFixed(3)).toBe('23.000');
    expect(b.accountedActiveQty.toFixed(3)).toBe('24.000');
    expect(b.inactiveQty.toFixed(3)).toBe('6.000');
  });

  test('calculates consumable closing stock correctly', () => {
    const closing = calculateConsumableClosingStock({
      openingStock: 10,
      receivedQty: 40,
      positiveAdjustments: 2,
      consumedQty: 17.5,
      negativeAdjustments: 1.5,
    });
    expect(closing.toFixed(3)).toBe('33.000');
  });

  test('calculates budget summary without double counting and handles zero allocation safely', () => {
    const summary = calculateBudgetSummary({
      allocatedAmount: 1000000,
      reservedAmount: 150000,
      committedAmount: 200000,
      spentAmount: 450000,
      alertThreshold: 80,
    });
    expect(summary.availableAmount).toBe('200000.00');
    expect(summary.utilizationPercent).toBe('45.00');
    expect(summary.status).toBe('WARNING'); // exposure is 80%

    const zero = calculateBudgetSummary({
      allocatedAmount: 0,
      reservedAmount: 0,
      committedAmount: 0,
      spentAmount: 0,
    });
    expect(zero.utilizationPercent).toBeNull();
    expect(zero.status).toBe('NOT_ALLOCATED');
  });

  test('flags over-budget status when exposure exceeds allocation', () => {
    const over = calculateBudgetSummary({
      allocatedAmount: 100000,
      reservedAmount: 40000,
      committedAmount: 40000,
      spentAmount: 30000,
    });
    expect(over.availableAmount).toBe('-10000.00');
    expect(over.status).toBe('OVER_BUDGET');
  });

  test('repair vs replace advisory favors warranty claim, replace >=60%, and repair otherwise', () => {
    const now = new Date('2026-12-25T00:00:00Z');
    const warranty = analyzeRepairVsReplace({
      estimatedRepairCost: 15000,
      replacementCost: 50000,
      warrantyExpiry: new Date('2027-06-01T00:00:00Z'),
      now,
    });
    expect(warranty.recommendation).toBe('WARRANTY_CLAIM');

    const replace = analyzeRepairVsReplace({
      estimatedRepairCost: 32000,
      replacementCost: 50000,
      purchaseDate: new Date('2023-01-01T00:00:00Z'),
      now,
    });
    expect(replace.recommendation).toBe('REPLACE');

    const repair = analyzeRepairVsReplace({
      estimatedRepairCost: 8000,
      replacementCost: 50000,
      purchaseDate: new Date('2024-01-01T00:00:00Z'),
      now,
    });
    expect(repair.recommendation).toBe('REPAIR');
  });
});
