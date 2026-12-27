import { PurchaseRequestStatus, RequestType } from '@prisma/client';
import { ConflictError } from '../../common/errors';

/**
 * Simplified Material Request lifecycle:
 * DRAFT → SUBMITTED → UNDER_REVIEW → APPROVED / PARTIALLY_APPROVED / REJECTED / CLARIFICATION_REQUIRED
 *       → ORDERED → PARTIALLY_DELIVERED / DELIVERED → COMPLETED
 *
 * Simplified Repair Request lifecycle:
 * SUBMITTED → UNDER_REVIEW → APPROVED → UNDER_REPAIR → REPAIR_COMPLETED
 */
export const MATERIAL_TRANSITIONS: Record<PurchaseRequestStatus, PurchaseRequestStatus[]> = {
  DRAFT: ['SUBMITTED', 'CANCELLED'],
  SUBMITTED: ['UNDER_REVIEW', 'CANCELLED'],
  UNDER_REVIEW: ['APPROVED', 'PARTIALLY_APPROVED', 'REJECTED', 'CLARIFICATION_REQUIRED', 'CANCELLED'],
  CLARIFICATION_REQUIRED: ['SUBMITTED', 'CANCELLED'],
  APPROVED: ['ORDERED', 'CANCELLED'],
  PARTIALLY_APPROVED: ['ORDERED', 'CANCELLED'],
  REJECTED: [],
  ORDERED: ['PARTIALLY_DELIVERED', 'DELIVERED', 'CANCELLED'],
  PARTIALLY_DELIVERED: ['PARTIALLY_DELIVERED', 'DELIVERED'],
  DELIVERED: ['COMPLETED'],
  UNDER_REPAIR: [],
  REPAIR_COMPLETED: [],
  COMPLETED: [],
  CANCELLED: [],
};

export const REPAIR_TRANSITIONS: Record<PurchaseRequestStatus, PurchaseRequestStatus[]> = {
  DRAFT: ['SUBMITTED', 'CANCELLED'],
  SUBMITTED: ['UNDER_REVIEW', 'CANCELLED'],
  UNDER_REVIEW: ['APPROVED', 'REJECTED', 'CLARIFICATION_REQUIRED', 'CANCELLED'],
  CLARIFICATION_REQUIRED: ['SUBMITTED', 'CANCELLED'],
  APPROVED: ['UNDER_REPAIR', 'CANCELLED'],
  PARTIALLY_APPROVED: [],
  REJECTED: [],
  ORDERED: [],
  PARTIALLY_DELIVERED: [],
  DELIVERED: [],
  UNDER_REPAIR: ['REPAIR_COMPLETED'],
  REPAIR_COMPLETED: ['COMPLETED'],
  COMPLETED: [],
  CANCELLED: [],
};

export function canTransitionRequest(
  from: PurchaseRequestStatus,
  to: PurchaseRequestStatus,
  requestType: RequestType = 'NEW_EQUIPMENT',
): boolean {
  const map = requestType === 'REPAIR' ? REPAIR_TRANSITIONS : MATERIAL_TRANSITIONS;
  return map[from]?.includes(to) ?? false;
}

export function assertValidRequestTransition(
  from: PurchaseRequestStatus,
  to: PurchaseRequestStatus,
  requestType: RequestType = 'NEW_EQUIPMENT',
): void {
  if (!canTransitionRequest(from, to, requestType)) {
    throw new ConflictError(
      `Invalid ${requestType === 'REPAIR' ? 'repair' : 'material'} request transition from ${from} to ${to}`,
    );
  }
}

export const ACTIVE_REQUEST_STATUSES: PurchaseRequestStatus[] = [
  'DRAFT',
  'SUBMITTED',
  'UNDER_REVIEW',
  'CLARIFICATION_REQUIRED',
  'APPROVED',
  'PARTIALLY_APPROVED',
  'ORDERED',
  'PARTIALLY_DELIVERED',
  'UNDER_REPAIR',
];
