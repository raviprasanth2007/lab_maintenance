import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { RoleCode } from '@prisma/client';
import { env } from '../config/env';
import { prisma } from '../config/prisma';
import { ForbiddenError, UnauthorizedError } from '../common/errors';

export interface AuthUser {
  id: string;
  email: string;
  employeeId: string;
  fullName: string;
  role: RoleCode;
  isAdmin: boolean;
  laboratoryId: string | null;
  laboratoryName: string | null;
  laboratoryCode: string | null;
  mustChangePassword: boolean;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
      requestId?: string;
    }
  }
}

export function authenticate(req: Request, _res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    next(new UnauthorizedError('Missing or invalid Authorization header'));
    return;
  }

  const token = header.slice(7).trim();
  if (!token) {
    next(new UnauthorizedError('Missing access token'));
    return;
  }

  let payload: jwt.JwtPayload;
  try {
    payload = jwt.verify(token, env.JWT_ACCESS_SECRET) as jwt.JwtPayload;
  } catch {
    next(new UnauthorizedError('Access token expired or invalid'));
    return;
  }

  if (payload.type !== 'access' || typeof payload.sub !== 'string') {
    next(new UnauthorizedError('Invalid token payload'));
    return;
  }

  prisma.user
    .findUnique({
      where: { id: payload.sub },
      include: {
        laboratory: { select: { id: true, code: true, name: true } },
      },
    })
    .then((user) => {
      if (!user || !user.isActive || user.deletedAt) {
        next(new UnauthorizedError('Account inactive or not found'));
        return;
      }

      req.user = {
        id: user.id,
        email: user.email,
        employeeId: user.employeeId,
        fullName: user.fullName,
        role: user.role,
        isAdmin: user.role === RoleCode.ADMIN,
        laboratoryId: user.laboratoryId,
        laboratoryName: user.laboratory?.name ?? null,
        laboratoryCode: user.laboratory?.code ?? null,
        mustChangePassword: user.mustChangePassword,
      };

      const allowedDuringReset =
        req.path === '/auth/change-password' ||
        req.path === '/auth/logout' ||
        req.path === '/auth/me';

      if (user.mustChangePassword && !allowedDuringReset) {
        next(new ForbiddenError('Password change required before accessing this resource'));
        return;
      }

      next();
    })
    .catch(next);
}
