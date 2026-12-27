import { Request, Response, NextFunction } from 'express';
import { RoleCode } from '@prisma/client';
import { ForbiddenError, UnauthorizedError } from '../common/errors';
import { AuthUser } from './auth';
import { writeAuditLog } from '../common/audit';

export function requireAdmin(req: Request, _res: Response, next: NextFunction): void {
  if (!req.user) {
    next(new UnauthorizedError());
    return;
  }
  if (req.user.role !== RoleCode.ADMIN) {
    writeAuditLog({
      actorId: req.user.id,
      action: 'ACCESS_DENIED',
      entityType: 'ENDPOINT',
      entityId: req.originalUrl,
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
      metadata: { requiredRole: RoleCode.ADMIN, method: req.method },
    }).catch(() => undefined);
    next(new ForbiddenError('Central Admin access is required for this action'));
    return;
  }
  next();
}

export function requireLabIncharge(req: Request, _res: Response, next: NextFunction): void {
  if (!req.user) {
    next(new UnauthorizedError());
    return;
  }
  if (req.user.role !== RoleCode.LAB_INCHARGE || !req.user.laboratoryId) {
    writeAuditLog({
      actorId: req.user.id,
      action: 'ACCESS_DENIED',
      entityType: 'ENDPOINT',
      entityId: req.originalUrl,
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
      metadata: { requiredRole: RoleCode.LAB_INCHARGE, method: req.method },
    }).catch(() => undefined);
    next(new ForbiddenError('This action is restricted to assigned Laboratory In-charges'));
    return;
  }
  next();
}

/**
 * Enforces strict laboratory-level data isolation for LAB_INCHARGE accounts.
 * Manipulated laboratoryId parameters or payloads return 403 Forbidden.
 */
export function assertLabAccess(user: AuthUser, laboratoryId: string): void {
  if (user.role === RoleCode.ADMIN) return;
  if (!user.laboratoryId || user.laboratoryId !== laboratoryId) {
    writeAuditLog({
      actorId: user.id,
      action: 'CROSS_LAB_ACCESS_BLOCKED',
      entityType: 'LABORATORY',
      entityId: laboratoryId,
      metadata: { assignedLaboratoryId: user.laboratoryId },
    }).catch(() => undefined);
    throw new ForbiddenError('You are not authorized to access another laboratory');
  }
}

export function buildLabScopeWhere(
  user: AuthUser,
  requestedLabId?: string,
): { laboratoryId?: string } {
  if (requestedLabId) {
    assertLabAccess(user, requestedLabId);
    return { laboratoryId: requestedLabId };
  }
  if (user.role === RoleCode.ADMIN) {
    return {};
  }
  return { laboratoryId: user.laboratoryId ?? '__UNASSIGNED__' };
}
