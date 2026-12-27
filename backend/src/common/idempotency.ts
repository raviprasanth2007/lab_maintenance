import crypto from 'crypto';
import { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { ConflictError } from './errors';

export function hashRequestPayload(payload: unknown): string {
  return crypto.createHash('sha256').update(JSON.stringify(payload ?? {})).digest('hex');
}

export async function checkIdempotency(
  key: string | undefined,
  scope: string,
  payload: unknown,
): Promise<{ statusCode: number; responseBody: unknown } | null> {
  if (!key) return null;
  const existing = await prisma.idempotencyKey.findUnique({ where: { key } });
  if (!existing) return null;
  if (existing.expiresAt < new Date()) {
    await prisma.idempotencyKey.delete({ where: { id: existing.id } }).catch(() => undefined);
    return null;
  }
  const reqHash = hashRequestPayload(payload);
  if (existing.scope !== scope || existing.requestHash !== reqHash) {
    throw new ConflictError('Idempotency-Key already used with a different request payload');
  }
  return {
    statusCode: existing.statusCode,
    responseBody: existing.responseBody,
  };
}

export async function saveIdempotency(
  params: {
    key: string | undefined;
    scope: string;
    actorId?: string;
    payload: unknown;
    statusCode: number;
    responseBody: unknown;
    ttlHours?: number;
  },
  tx?: Prisma.TransactionClient,
): Promise<void> {
  if (!params.key) return;
  const client = tx ?? prisma;
  const expiresAt = new Date(Date.now() + (params.ttlHours ?? 24) * 3600 * 1000);
  await client.idempotencyKey.create({
    data: {
      key: params.key,
      scope: params.scope,
      actorId: params.actorId ?? null,
      requestHash: hashRequestPayload(params.payload),
      statusCode: params.statusCode,
      responseBody: params.responseBody as Prisma.InputJsonValue,
      expiresAt,
    },
  });
}
