import { assertValidRequestTransition, canTransitionRequest } from '../../src/modules/requests/requestStateMachine';
import { assertValidPOTransition, canTransitionPO } from '../../src/modules/purchaseOrders/poStateMachine';

describe('Simplified Material & Repair Workflow State Machines', () => {
  test('enforces material request transitions including partial approval', () => {
    expect(canTransitionRequest('DRAFT', 'SUBMITTED', 'NEW_EQUIPMENT')).toBe(true);
    expect(canTransitionRequest('SUBMITTED', 'UNDER_REVIEW', 'NEW_EQUIPMENT')).toBe(true);
    expect(canTransitionRequest('UNDER_REVIEW', 'APPROVED', 'NEW_EQUIPMENT')).toBe(true);
    expect(canTransitionRequest('UNDER_REVIEW', 'PARTIALLY_APPROVED', 'NEW_EQUIPMENT')).toBe(true);
    expect(canTransitionRequest('UNDER_REVIEW', 'REJECTED', 'NEW_EQUIPMENT')).toBe(true);
    expect(canTransitionRequest('PARTIALLY_APPROVED', 'ORDERED', 'NEW_EQUIPMENT')).toBe(true);
    expect(canTransitionRequest('ORDERED', 'PARTIALLY_DELIVERED', 'NEW_EQUIPMENT')).toBe(true);
    expect(canTransitionRequest('DELIVERED', 'COMPLETED', 'NEW_EQUIPMENT')).toBe(true);

    expect(() => assertValidRequestTransition('DRAFT', 'COMPLETED', 'NEW_EQUIPMENT')).toThrow();
    expect(() => assertValidRequestTransition('REJECTED', 'ORDERED', 'NEW_EQUIPMENT')).toThrow();
  });

  test('enforces repair request lifecycle', () => {
    expect(canTransitionRequest('SUBMITTED', 'UNDER_REVIEW', 'REPAIR')).toBe(true);
    expect(canTransitionRequest('UNDER_REVIEW', 'APPROVED', 'REPAIR')).toBe(true);
    expect(canTransitionRequest('APPROVED', 'UNDER_REPAIR', 'REPAIR')).toBe(true);
    expect(canTransitionRequest('UNDER_REPAIR', 'REPAIR_COMPLETED', 'REPAIR')).toBe(true);

    expect(() => assertValidRequestTransition('APPROVED', 'ORDERED', 'REPAIR')).toThrow();
  });

  test('enforces simplified purchase order transitions', () => {
    expect(canTransitionPO('DRAFT', 'ISSUED')).toBe(true);
    expect(canTransitionPO('ISSUED', 'PARTIALLY_RECEIVED')).toBe(true);
    expect(canTransitionPO('PARTIALLY_RECEIVED', 'RECEIVED')).toBe(true);
    expect(() => assertValidPOTransition('CANCELLED', 'ISSUED')).toThrow();
  });
});
