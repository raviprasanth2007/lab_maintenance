import { PurchaseOrderStatus } from '@prisma/client';
import { ConflictError } from '../../common/errors';

export const ALLOWED_PO_TRANSITIONS: Record<PurchaseOrderStatus, PurchaseOrderStatus[]> = {
  DRAFT: ['ISSUED', 'CANCELLED'],
  ISSUED: ['PARTIALLY_RECEIVED', 'RECEIVED', 'CANCELLED'],
  PARTIALLY_RECEIVED: ['PARTIALLY_RECEIVED', 'RECEIVED', 'CLOSED'],
  RECEIVED: ['CLOSED'],
  CANCELLED: [],
  CLOSED: [],
};

export function canTransitionPO(from: PurchaseOrderStatus, to: PurchaseOrderStatus): boolean {
  return ALLOWED_PO_TRANSITIONS[from]?.includes(to) ?? false;
}

export function assertValidPOTransition(
  from: PurchaseOrderStatus,
  to: PurchaseOrderStatus,
): void {
  if (!canTransitionPO(from, to)) {
    throw new ConflictError(`Invalid purchase order transition from ${from} to ${to}`);
  }
}
