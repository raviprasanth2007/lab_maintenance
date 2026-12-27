import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';
import { prisma } from '../../config/prisma';
import { env } from '../../config/env';
import { sha256 } from '../../common/generators';
import { writeAuditLog } from '../../common/audit';
import { BadRequestError, ForbiddenError, UnauthorizedError } from '../../common/errors';
import { AuthUser } from '../../middleware/auth';

const REFRESH_TTL_MS = 7 * 24 * 3600 * 1000;

export function signAccessToken(userId: string): string {
  return jwt.sign({ sub: userId, type: 'access' }, env.JWT_ACCESS_SECRET, {
    expiresIn: env.JWT_ACCESS_EXPIRES_IN as jwt.SignOptions['expiresIn'],
  });
}

function generateRawRefreshToken(): string {
  return crypto.randomBytes(48).toString('base64url');
}

export async function buildAuthUserPayload(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      laboratory: { select: { id: true, code: true, name: true, shortName: true } },
    },
  });

  if (!user) throw new UnauthorizedError('User not found');

  return {
    id: user.id,
    employeeId: user.employeeId,
    email: user.email,
    fullName: user.fullName,
    phone: user.phone,
    designation: user.designation,
    role: user.role,
    isAdmin: user.role === 'ADMIN',
    laboratoryId: user.laboratoryId,
    laboratory: user.laboratory,
    mustChangePassword: user.mustChangePassword,
    lastLoginAt: user.lastLoginAt,
  };
}

export async function loginUser(params: {
  identifier: string;
  password: string;
  ipAddress?: string;
  userAgent?: string;
}) {
  const idClean = params.identifier.trim();
  const user = await prisma.user.findFirst({
    where: {
      deletedAt: null,
      OR: [{ email: idClean.toLowerCase() }, { employeeId: idClean }],
    },
  });

  if (!user) {
    await writeAuditLog({
      action: 'LOGIN_FAILED',
      entityType: 'AUTH',
      ipAddress: params.ipAddress,
      userAgent: params.userAgent,
      metadata: { identifier: idClean, reason: 'USER_NOT_FOUND' },
    });
    throw new UnauthorizedError('Invalid credentials');
  }

  if (!user.isActive) {
    await writeAuditLog({
      actorId: user.id,
      action: 'LOGIN_BLOCKED_INACTIVE',
      entityType: 'AUTH',
      ipAddress: params.ipAddress,
      userAgent: params.userAgent,
    });
    throw new ForbiddenError('Account has been deactivated. Contact the Central Admin.');
  }

  if (user.lockedUntil && user.lockedUntil > new Date()) {
    throw new ForbiddenError(
      `Account temporarily locked due to repeated failed attempts. Try again after ${user.lockedUntil.toISOString()}.`,
    );
  }

  const valid = await bcrypt.compare(params.password, user.passwordHash);
  if (!valid) {
    const attempts = user.failedLoginAttempts + 1;
    const lockedUntil =
      attempts >= env.MAX_LOGIN_ATTEMPTS
        ? new Date(Date.now() + env.LOCKOUT_MINUTES * 60 * 1000)
        : null;

    await prisma.user.update({
      where: { id: user.id },
      data: {
        failedLoginAttempts: lockedUntil ? 0 : attempts,
        lockedUntil,
      },
    });

    await writeAuditLog({
      actorId: user.id,
      action: lockedUntil ? 'ACCOUNT_LOCKED' : 'LOGIN_FAILED',
      entityType: 'AUTH',
      ipAddress: params.ipAddress,
      userAgent: params.userAgent,
      metadata: { attempts },
    });

    throw new UnauthorizedError('Invalid credentials');
  }

  const familyId = uuidv4();
  const rawRefresh = generateRawRefreshToken();
  const tokenHash = sha256(rawRefresh);

  await prisma.$transaction([
    prisma.user.update({
      where: { id: user.id },
      data: { failedLoginAttempts: 0, lockedUntil: null, lastLoginAt: new Date() },
    }),
    prisma.refreshToken.create({
      data: {
        userId: user.id,
        familyId,
        tokenHash,
        ipAddress: params.ipAddress ?? null,
        userAgent: params.userAgent?.slice(0, 255) ?? null,
        expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
      },
    }),
  ]);

  await writeAuditLog({
    actorId: user.id,
    action: 'LOGIN_SUCCESS',
    entityType: 'AUTH',
    ipAddress: params.ipAddress,
    userAgent: params.userAgent,
  });

  const accessToken = signAccessToken(user.id);
  const profile = await buildAuthUserPayload(user.id);

  return { accessToken, refreshToken: rawRefresh, user: profile };
}

export async function rotateRefreshToken(params: {
  rawToken: string;
  ipAddress?: string;
  userAgent?: string;
}) {
  if (!params.rawToken) throw new UnauthorizedError('Missing refresh token');
  const tokenHash = sha256(params.rawToken);

  const stored = await prisma.refreshToken.findUnique({ where: { tokenHash } });
  if (!stored) throw new UnauthorizedError('Invalid refresh token');

  if (stored.revokedAt) {
    await prisma.refreshToken.updateMany({
      where: { familyId: stored.familyId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    await writeAuditLog({
      actorId: stored.userId,
      action: 'REFRESH_TOKEN_REUSE_DETECTED',
      entityType: 'AUTH',
      ipAddress: params.ipAddress,
      metadata: { familyId: stored.familyId },
    });
    throw new UnauthorizedError('Session invalidated due to security event. Please sign in again.');
  }

  if (stored.expiresAt < new Date()) {
    throw new UnauthorizedError('Refresh token expired. Please sign in again.');
  }

  const user = await prisma.user.findUnique({ where: { id: stored.userId } });
  if (!user || !user.isActive || user.deletedAt) throw new UnauthorizedError('Account inactive');

  const newRaw = generateRawRefreshToken();
  const newHash = sha256(newRaw);

  await prisma.$transaction(async (tx) => {
    const nextToken = await tx.refreshToken.create({
      data: {
        userId: stored.userId,
        familyId: stored.familyId,
        tokenHash: newHash,
        ipAddress: params.ipAddress ?? null,
        userAgent: params.userAgent?.slice(0, 255) ?? null,
        expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
      },
    });
    await tx.refreshToken.update({
      where: { id: stored.id },
      data: { revokedAt: new Date(), replacedBy: nextToken.id },
    });
  });

  const accessToken = signAccessToken(user.id);
  const profile = await buildAuthUserPayload(user.id);
  return { accessToken, refreshToken: newRaw, user: profile };
}

export async function logoutSession(rawToken: string | undefined, user?: AuthUser) {
  if (rawToken) {
    await prisma.refreshToken.updateMany({
      where: { tokenHash: sha256(rawToken), revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }
  if (user) {
    await writeAuditLog({ actorId: user.id, action: 'LOGOUT', entityType: 'AUTH' });
  }
}

export async function changePassword(params: {
  userId: string;
  currentPassword: string;
  newPassword: string;
}) {
  const user = await prisma.user.findUnique({ where: { id: params.userId } });
  if (!user) throw new UnauthorizedError();

  const matches = await bcrypt.compare(params.currentPassword, user.passwordHash);
  if (!matches) throw new BadRequestError('Current password is incorrect');
  if (params.currentPassword === params.newPassword) {
    throw new BadRequestError('New password must be different from current password');
  }

  const newHash = await bcrypt.hash(params.newPassword, env.BCRYPT_ROUNDS);
  await prisma.$transaction([
    prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: newHash, mustChangePassword: false },
    }),
    prisma.refreshToken.updateMany({
      where: { userId: user.id, revokedAt: null },
      data: { revokedAt: new Date() },
    }),
  ]);
  await writeAuditLog({ actorId: user.id, action: 'PASSWORD_CHANGED', entityType: 'USER', entityId: user.id });
}

export async function requestPasswordReset(email: string) {
  const user = await prisma.user.findFirst({
    where: { email: email.trim().toLowerCase(), isActive: true, deletedAt: null },
  });
  if (!user) {
    return { message: 'If the account exists, password reset instructions have been issued.' };
  }
  const rawToken = crypto.randomBytes(32).toString('hex');
  await prisma.user.update({
    where: { id: user.id },
    data: {
      resetTokenHash: sha256(rawToken),
      resetTokenExpiresAt: new Date(Date.now() + 30 * 60 * 1000),
    },
  });
  await writeAuditLog({ actorId: user.id, action: 'PASSWORD_RESET_REQUESTED', entityType: 'USER', entityId: user.id });
  return {
    message: 'If the account exists, password reset instructions have been issued.',
    ...(env.NODE_ENV === 'development' ? { devResetToken: rawToken } : {}),
  };
}

export async function resetPassword(rawToken: string, newPassword: string) {
  const user = await prisma.user.findFirst({
    where: {
      resetTokenHash: sha256(rawToken),
      resetTokenExpiresAt: { gt: new Date() },
      isActive: true,
    },
  });
  if (!user) throw new BadRequestError('Reset token is invalid or has expired');

  const passwordHash = await bcrypt.hash(newPassword, env.BCRYPT_ROUNDS);
  await prisma.$transaction([
    prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash,
        resetTokenHash: null,
        resetTokenExpiresAt: null,
        mustChangePassword: false,
        failedLoginAttempts: 0,
        lockedUntil: null,
      },
    }),
    prisma.refreshToken.updateMany({
      where: { userId: user.id, revokedAt: null },
      data: { revokedAt: new Date() },
    }),
  ]);
  await writeAuditLog({ actorId: user.id, action: 'PASSWORD_RESET_COMPLETED', entityType: 'USER', entityId: user.id });
}
