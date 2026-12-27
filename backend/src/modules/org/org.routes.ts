import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { RoleCode } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { env } from '../../config/env';
import { authenticate } from '../../middleware/auth';
import { requireAdmin } from '../../middleware/rbac';
import { validate } from '../../middleware/validate';
import { buildPaginationMeta, getSkipTake, paginationQuerySchema } from '../../common/pagination';
import { sendCreated, sendSuccess } from '../../common/response';
import { writeAuditLog } from '../../common/audit';
import { BadRequestError } from '../../common/errors';

const router = Router();
router.use(authenticate);

// ---- LABORATORIES ----
router.get('/laboratories', async (req, res, next) => {
  try {
    const includeInactive = req.query.includeInactive === 'true';
    const labWhere = req.user!.isAdmin
      ? {}
      : { id: req.user!.laboratoryId ?? '__UNASSIGNED__' };

    const labs = await prisma.laboratory.findMany({
      where: {
        deletedAt: null,
        ...labWhere,
        ...(includeInactive ? {} : { isActive: true }),
      },
      include: {
        users: {
          where: { isActive: true, deletedAt: null },
          select: { id: true, fullName: true, email: true, employeeId: true },
        },
        _count: { select: { inventory: true, assets: true, requests: true } },
      },
      orderBy: { name: 'asc' },
    });
    sendSuccess(res, labs);
  } catch (err) {
    next(err);
  }
});

router.post(
  '/laboratories',
  requireAdmin,
  validate({
    body: z.object({
      code: z.string().min(2).max(40),
      name: z.string().min(3).max(180),
      shortName: z.string().min(2).max(40),
      labType: z.string().max(60).default('GENERAL'),
      building: z.string().max(80).optional(),
      roomNumber: z.string().max(40).optional(),
      capacity: z.coerce.number().int().positive().optional(),
      description: z.string().optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      const lab = await prisma.laboratory.create({
        data: { ...req.body, code: req.body.code.toUpperCase() },
      });
      await writeAuditLog({
        actorId: req.user!.id,
        action: 'LABORATORY_CREATED',
        entityType: 'LABORATORY',
        entityId: lab.id,
        metadata: { code: lab.code, name: lab.name },
      });
      sendCreated(res, lab);
    } catch (err) {
      next(err);
    }
  },
);

router.patch(
  '/laboratories/:id',
  requireAdmin,
  validate({
    body: z.object({
      name: z.string().min(3).max(180).optional(),
      shortName: z.string().min(2).max(40).optional(),
      labType: z.string().max(60).optional(),
      building: z.string().max(80).optional(),
      roomNumber: z.string().max(40).optional(),
      capacity: z.coerce.number().int().positive().optional(),
      description: z.string().optional(),
      isActive: z.boolean().optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      const lab = await prisma.laboratory.update({
        where: { id: req.params.id },
        data: req.body,
      });
      await writeAuditLog({
        actorId: req.user!.id,
        action: 'LABORATORY_UPDATED',
        entityType: 'LABORATORY',
        entityId: lab.id,
        metadata: req.body,
      });
      sendSuccess(res, lab);
    } catch (err) {
      next(err);
    }
  },
);

// ---- USERS / LAB ACCOUNTS ----
router.get(
  '/users',
  requireAdmin,
  validate({ query: paginationQuerySchema }),
  async (req, res, next) => {
    try {
      const { page, limit, search } = req.query as unknown as {
        page: number;
        limit: number;
        search?: string;
      };
      const where = {
        deletedAt: null,
        ...(search
          ? {
              OR: [
                { fullName: { contains: search } },
                { email: { contains: search } },
                { employeeId: { contains: search } },
              ],
            }
          : {}),
      };
      const [total, users] = await prisma.$transaction([
        prisma.user.count({ where }),
        prisma.user.findMany({
          where,
          ...getSkipTake(page, limit),
          select: {
            id: true,
            employeeId: true,
            email: true,
            fullName: true,
            phone: true,
            designation: true,
            role: true,
            laboratoryId: true,
            laboratory: { select: { id: true, code: true, shortName: true, name: true } },
            isActive: true,
            lastLoginAt: true,
            createdAt: true,
          },
          orderBy: [{ role: 'asc' }, { fullName: 'asc' }],
        }),
      ]);
      sendSuccess(res, users, 200, buildPaginationMeta(page, limit, total));
    } catch (err) {
      next(err);
    }
  },
);

router.post(
  '/users',
  requireAdmin,
  validate({
    body: z.object({
      employeeId: z.string().min(2).max(40),
      email: z.string().email(),
      fullName: z.string().min(2).max(140),
      phone: z.string().max(40).optional(),
      designation: z.string().max(120).optional(),
      password: z.string().min(8),
      role: z.nativeEnum(RoleCode).default(RoleCode.LAB_INCHARGE),
      laboratoryId: z.string().uuid().optional().nullable(),
    }),
  }),
  async (req, res, next) => {
    try {
      if (req.body.role === RoleCode.LAB_INCHARGE && !req.body.laboratoryId) {
        throw new BadRequestError('A laboratory must be assigned to LAB_INCHARGE accounts');
      }
      const passwordHash = await bcrypt.hash(req.body.password, env.BCRYPT_ROUNDS);
      const user = await prisma.user.create({
        data: {
          employeeId: req.body.employeeId.toUpperCase(),
          email: req.body.email.toLowerCase(),
          fullName: req.body.fullName,
          phone: req.body.phone,
          designation: req.body.designation,
          role: req.body.role,
          laboratoryId: req.body.role === RoleCode.ADMIN ? null : req.body.laboratoryId,
          passwordHash,
          mustChangePassword: true,
        },
        select: { id: true, employeeId: true, email: true, fullName: true, role: true, laboratoryId: true },
      });
      await writeAuditLog({
        actorId: req.user!.id,
        action: 'USER_CREATED',
        entityType: 'USER',
        entityId: user.id,
        metadata: { email: user.email, role: user.role, laboratoryId: user.laboratoryId },
      });
      sendCreated(res, user);
    } catch (err) {
      next(err);
    }
  },
);

router.patch(
  '/users/:id',
  requireAdmin,
  validate({
    body: z.object({
      fullName: z.string().min(2).max(140).optional(),
      phone: z.string().max(40).optional(),
      designation: z.string().max(120).optional(),
      laboratoryId: z.string().uuid().optional().nullable(),
      isActive: z.boolean().optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      const updated = await prisma.user.update({
        where: { id: req.params.id },
        data: req.body,
        select: { id: true, email: true, fullName: true, role: true, laboratoryId: true, isActive: true },
      });
      await writeAuditLog({
        actorId: req.user!.id,
        action: 'USER_UPDATED',
        entityType: 'USER',
        entityId: updated.id,
        metadata: req.body,
      });
      sendSuccess(res, updated);
    } catch (err) {
      next(err);
    }
  },
);

// ---- SETTINGS ----
router.get('/settings', requireAdmin, async (_req, res, next) => {
  try {
    const settings = await prisma.systemSetting.findMany({ orderBy: [{ category: 'asc' }, { key: 'asc' }] });
    sendSuccess(res, settings);
  } catch (err) {
    next(err);
  }
});

router.put(
  '/settings/:key',
  requireAdmin,
  validate({
    body: z.object({
      value: z.string(),
      category: z.string().max(60).optional(),
      description: z.string().max(255).optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      const setting = await prisma.systemSetting.upsert({
        where: { key: req.params.key },
        update: { value: req.body.value, updatedBy: req.user!.id, description: req.body.description },
        create: {
          key: req.params.key,
          value: req.body.value,
          category: req.body.category ?? 'GENERAL',
          description: req.body.description,
          updatedBy: req.user!.id,
        },
      });
      await writeAuditLog({
        actorId: req.user!.id,
        action: 'SETTING_UPDATED',
        entityType: 'SETTING',
        entityId: setting.key,
        metadata: { value: setting.value },
      });
      sendSuccess(res, setting);
    } catch (err) {
      next(err);
    }
  },
);

// ---- AUDIT LOGS ----
router.get(
  '/audit-logs',
  requireAdmin,
  validate({
    query: paginationQuerySchema.extend({
      action: z.string().optional(),
      entityType: z.string().optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      const { page, limit, action, entityType, search } = req.query as unknown as {
        page: number;
        limit: number;
        action?: string;
        entityType?: string;
        search?: string;
      };
      const where = {
        ...(action ? { action } : {}),
        ...(entityType ? { entityType } : {}),
        ...(search
          ? {
              OR: [
                { action: { contains: search } },
                { entityType: { contains: search } },
                { entityId: { contains: search } },
              ],
            }
          : {}),
      };
      const [total, logs] = await prisma.$transaction([
        prisma.auditLog.count({ where }),
        prisma.auditLog.findMany({
          where,
          ...getSkipTake(page, limit),
          include: {
            actor: { select: { id: true, fullName: true, employeeId: true, role: true } },
          },
          orderBy: { createdAt: 'desc' },
        }),
      ]);
      sendSuccess(res, logs, 200, buildPaginationMeta(page, limit, total));
    } catch (err) {
      next(err);
    }
  },
);

export default router;
