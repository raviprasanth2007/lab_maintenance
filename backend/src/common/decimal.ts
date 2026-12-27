import Decimal from 'decimal.js';

// Global decimal precision & institutional INR rounding policy (HALF_UP)
Decimal.set({ precision: 20, rounding: Decimal.ROUND_HALF_UP });

export type DecimalInput = Decimal | string | number | { toString(): string };

export function D(value: DecimalInput | null | undefined): Decimal {
  if (value === null || value === undefined || value === '') return new Decimal(0);
  return new Decimal(value.toString());
}

export function round2(value: DecimalInput): Decimal {
  return D(value).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
}

export function round3(value: DecimalInput): Decimal {
  return D(value).toDecimalPlaces(3, Decimal.ROUND_HALF_UP);
}

export function toMoneyString(value: DecimalInput): string {
  return round2(value).toFixed(2);
}

export function toQtyString(value: DecimalInput): string {
  return round3(value).toFixed(3);
}

export function toMoneyNumber(value: DecimalInput): number {
  return round2(value).toNumber();
}

export interface LineCalcInput {
  quantity: DecimalInput;
  unitPrice: DecimalInput;
  discountPercent?: DecimalInput;
  discountAmount?: DecimalInput;
  taxRate?: DecimalInput;
}

export interface LineCalcResult {
  lineSubtotal: Decimal;
  discountAmount: Decimal;
  taxableAmount: Decimal;
  taxAmount: Decimal;
  lineTotal: Decimal;
}

/**
 * Authoritative purchase/quotation line calculation.
 * lineSubtotal  = round2(qty * unitPrice)
 * discountAmt   = fixed discount (capped at subtotal) OR round2(subtotal * discountPercent / 100)
 * taxableAmount = round2(subtotal - discountAmt)
 * taxAmount     = round2(taxableAmount * taxRate / 100)
 * lineTotal     = round2(taxableAmount + taxAmount)
 */
export function calculatePurchaseLine(input: LineCalcInput): LineCalcResult {
  const qty = D(input.quantity);
  const price = D(input.unitPrice);
  const taxRate = D(input.taxRate ?? 0);

  if (qty.isNegative()) throw new Error('Quantity cannot be negative');
  if (price.isNegative()) throw new Error('Unit price cannot be negative');
  if (taxRate.isNegative() || taxRate.gt(100)) throw new Error('Tax rate must be between 0 and 100');

  const lineSubtotal = round2(qty.mul(price));

  let discountAmount = new Decimal(0);
  if (input.discountAmount !== undefined) {
    discountAmount = round2(D(input.discountAmount));
    if (discountAmount.isNegative()) throw new Error('Discount amount cannot be negative');
    if (discountAmount.gt(lineSubtotal)) discountAmount = lineSubtotal;
  } else if (input.discountPercent !== undefined) {
    const pct = D(input.discountPercent);
    if (pct.isNegative() || pct.gt(100)) throw new Error('Discount percent must be between 0 and 100');
    discountAmount = round2(lineSubtotal.mul(pct).div(100));
  }

  const taxableAmount = round2(lineSubtotal.sub(discountAmount));
  const taxAmount = round2(taxableAmount.mul(taxRate).div(100));
  const lineTotal = round2(taxableAmount.add(taxAmount));

  return { lineSubtotal, discountAmount, taxableAmount, taxAmount, lineTotal };
}

export function calculatePurchaseOrderTotals(
  lines: LineCalcResult[],
  additionalCharges: DecimalInput = 0,
): {
  subtotalAmount: Decimal;
  discountTotal: Decimal;
  taxTotal: Decimal;
  additionalCharges: Decimal;
  totalAmount: Decimal;
} {
  let subtotalAmount = new Decimal(0);
  let discountTotal = new Decimal(0);
  let taxTotal = new Decimal(0);
  let linesTotal = new Decimal(0);

  for (const l of lines) {
    subtotalAmount = subtotalAmount.add(l.lineSubtotal);
    discountTotal = discountTotal.add(l.discountAmount);
    taxTotal = taxTotal.add(l.taxAmount);
    linesTotal = linesTotal.add(l.lineTotal);
  }

  const extra = round2(additionalCharges);
  if (extra.isNegative()) throw new Error('Additional charges cannot be negative');

  return {
    subtotalAmount: round2(subtotalAmount),
    discountTotal: round2(discountTotal),
    taxTotal: round2(taxTotal),
    additionalCharges: extra,
    totalAmount: round2(linesTotal.add(extra)),
  };
}

export function calculateOutstandingQty(
  orderedQty: DecimalInput,
  acceptedReceivedQty: DecimalInput,
  cancelledQty: DecimalInput = 0,
): Decimal {
  const result = D(orderedQty).sub(D(acceptedReceivedQty)).sub(D(cancelledQty));
  return round3(result.isNegative() ? 0 : result);
}

export interface InventoryCounts {
  availableQty: DecimalInput;
  inUseQty: DecimalInput;
  damagedQty: DecimalInput;
  underRepairQty: DecimalInput;
  missingQty: DecimalInput;
  retiredQty?: DecimalInput;
  disposedQty?: DecimalInput;
}

export function calculateInventoryBalances(c: InventoryCounts) {
  const physicalQty = round3(
    D(c.availableQty).add(D(c.inUseQty)).add(D(c.damagedQty)).add(D(c.underRepairQty)),
  );
  const accountedActiveQty = round3(physicalQty.add(D(c.missingQty)));
  const inactiveQty = round3(D(c.retiredQty ?? 0).add(D(c.disposedQty ?? 0)));
  return {
    physicalQty,
    accountedActiveQty,
    inactiveQty,
  };
}

export function calculateConsumableClosingStock(input: {
  openingStock: DecimalInput;
  receivedQty: DecimalInput;
  positiveAdjustments: DecimalInput;
  consumedQty: DecimalInput;
  negativeAdjustments: DecimalInput;
}): Decimal {
  return round3(
    D(input.openingStock)
      .add(D(input.receivedQty))
      .add(D(input.positiveAdjustments))
      .sub(D(input.consumedQty))
      .sub(D(input.negativeAdjustments)),
  );
}

export interface BudgetSummary {
  allocatedAmount: string;
  reservedAmount: string;
  committedAmount: string;
  spentAmount: string;
  availableAmount: string;
  utilizationPercent: string | null;
  status: 'HEALTHY' | 'WARNING' | 'CRITICAL' | 'NOT_ALLOCATED' | 'OVER_BUDGET';
}

export function calculateBudgetSummary(input: {
  allocatedAmount: DecimalInput;
  reservedAmount: DecimalInput;
  committedAmount: DecimalInput;
  spentAmount: DecimalInput;
  alertThreshold?: DecimalInput;
}): BudgetSummary {
  const allocated = round2(input.allocatedAmount);
  const reserved = round2(input.reservedAmount);
  const committed = round2(input.committedAmount);
  const spent = round2(input.spentAmount);
  const available = round2(allocated.sub(reserved).sub(committed).sub(spent));
  const threshold = D(input.alertThreshold ?? 80);

  if (allocated.isZero()) {
    return {
      allocatedAmount: allocated.toFixed(2),
      reservedAmount: reserved.toFixed(2),
      committedAmount: committed.toFixed(2),
      spentAmount: spent.toFixed(2),
      availableAmount: available.toFixed(2),
      utilizationPercent: null,
      status: 'NOT_ALLOCATED',
    };
  }

  const utilization = round2(spent.div(allocated).mul(100));
  const exposurePct = round2(reserved.add(committed).add(spent).div(allocated).mul(100));

  let status: BudgetSummary['status'] = 'HEALTHY';
  if (available.isNegative()) {
    status = 'OVER_BUDGET';
  } else if (exposurePct.gte(95)) {
    status = 'CRITICAL';
  } else if (exposurePct.gte(threshold)) {
    status = 'WARNING';
  }

  return {
    allocatedAmount: allocated.toFixed(2),
    reservedAmount: reserved.toFixed(2),
    committedAmount: committed.toFixed(2),
    spentAmount: spent.toFixed(2),
    availableAmount: available.toFixed(2),
    utilizationPercent: utilization.toFixed(2),
    status,
  };
}
