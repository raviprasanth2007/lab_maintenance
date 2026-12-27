import { NotificationType, Prisma, RoleCode } from '@prisma/client';
import { prisma } from '../config/prisma';

export interface NotifyParams {
  userIds?: string[];
  notifyAdmins?: boolean;
  laboratoryId?: string;
  type: NotificationType;
  title: string;
  message: string;
  entityType?: string;
  entityId?: string;
}

/**
 * Persists notifications reliably inside the caller's MySQL transaction (or immediately).
 */
export async function createNotification(
  params: NotifyParams,
  tx?: Prisma.TransactionClient,
): Promise<void> {
  const client = tx ?? prisma;
  const recipients = new Set<string>(params.userIds ?? []);

  if (params.notifyAdmins) {
    const admins = await client.user.findMany({
      where: { role: RoleCode.ADMIN, isActive: true, deletedAt: null },
      select: { id: true },
    });
    for (const a of admins) recipients.add(a.id);
  }

  if (params.laboratoryId) {
    const labUsers = await client.user.findMany({
      where: { laboratoryId: params.laboratoryId, isActive: true, deletedAt: null },
      select: { id: true },
    });
    for (const lu of labUsers) recipients.add(lu.id);
  }

  if (recipients.size === 0) return;

  await client.notification.createMany({
    data: Array.from(recipients).map((userId) => ({
      userId,
      type: params.type,
      title: params.title.slice(0, 180),
      message: params.message,
      entityType: params.entityType ?? null,
      entityId: params.entityId ?? null,
    })),
  });
}
