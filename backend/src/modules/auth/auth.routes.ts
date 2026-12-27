import { Router } from 'express';
import { z } from 'zod';
import { env } from '../../config/env';
import { validate } from '../../middleware/validate';
import { authenticate } from '../../middleware/auth';
import { authRateLimiter } from '../../middleware/rateLimiter';
import { sendSuccess } from '../../common/response';
import { prisma } from '../../config/prisma';
import { NotFoundError } from '../../common/errors';
import * as authService from './auth.service';

const router = Router();
const REFRESH_COOKIE = 'labsphere_refresh';

const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .regex(/[A-Z]/, 'Password must contain an uppercase letter')
  .regex(/[a-z]/, 'Password must contain a lowercase letter')
  .regex(/[0-9]/, 'Password must contain a digit');

const cookieOptions = {
  httpOnly: true,
  secure: env.COOKIE_SECURE,
  sameSite: env.COOKIE_SAME_SITE,
  maxAge: 7 * 24 * 3600 * 1000,
  path: '/api/v1/auth',
};

router.post(
  '/login',
  authRateLimiter,
  validate({
    body: z.object({
      identifier: z.string().min(2, 'Email or Employee ID is required'),
      password: z.string().min(1, 'Password is required'),
    }),
  }),
  async (req, res, next) => {
    try {
      const result = await authService.loginUser({
        identifier: req.body.identifier,
        password: req.body.password,
        ipAddress: req.ip,
        userAgent: req.get('user-agent'),
      });
      res.cookie(REFRESH_COOKIE, result.refreshToken, cookieOptions);
      sendSuccess(res, { accessToken: result.accessToken, user: result.user });
    } catch (err) {
      next(err);
    }
  },
);

router.post('/refresh', async (req, res, next) => {
  try {
    const rawToken = req.cookies?.[REFRESH_COOKIE] as string | undefined;
    const result = await authService.rotateRefreshToken({
      rawToken: rawToken ?? '',
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.cookie(REFRESH_COOKIE, result.refreshToken, cookieOptions);
    sendSuccess(res, { accessToken: result.accessToken, user: result.user });
  } catch (err) {
    next(err);
  }
});

router.post('/logout', authenticate, async (req, res, next) => {
  try {
    const rawToken = req.cookies?.[REFRESH_COOKIE] as string | undefined;
    await authService.logoutSession(rawToken, req.user);
    res.clearCookie(REFRESH_COOKIE, { path: '/api/v1/auth' });
    sendSuccess(res, { message: 'Signed out successfully' });
  } catch (err) {
    next(err);
  }
});

router.get('/me', authenticate, async (req, res, next) => {
  try {
    const profile = await authService.buildAuthUserPayload(req.user!.id);
    sendSuccess(res, profile);
  } catch (err) {
    next(err);
  }
});

router.post(
  '/change-password',
  authenticate,
  validate({
    body: z.object({
      currentPassword: z.string().min(1),
      newPassword: passwordSchema,
    }),
  }),
  async (req, res, next) => {
    try {
      await authService.changePassword({
        userId: req.user!.id,
        currentPassword: req.body.currentPassword,
        newPassword: req.body.newPassword,
      });
      res.clearCookie(REFRESH_COOKIE, { path: '/api/v1/auth' });
      sendSuccess(res, { message: 'Password updated. Please sign in with your new password.' });
    } catch (err) {
      next(err);
    }
  },
);

router.post(
  '/forgot-password',
  authRateLimiter,
  validate({ body: z.object({ email: z.string().email() }) }),
  async (req, res, next) => {
    try {
      const result = await authService.requestPasswordReset(req.body.email);
      sendSuccess(res, result);
    } catch (err) {
      next(err);
    }
  },
);

router.post(
  '/reset-password',
  authRateLimiter,
  validate({
    body: z.object({
      token: z.string().min(16),
      newPassword: passwordSchema,
    }),
  }),
  async (req, res, next) => {
    try {
      await authService.resetPassword(req.body.token, req.body.newPassword);
      sendSuccess(res, { message: 'Password reset successfully. You may now sign in.' });
    } catch (err) {
      next(err);
    }
  },
);

router.get('/sessions', authenticate, async (req, res, next) => {
  try {
    const sessions = await prisma.refreshToken.findMany({
      where: { userId: req.user!.id, revokedAt: null, expiresAt: { gt: new Date() } },
      select: { id: true, ipAddress: true, userAgent: true, createdAt: true, expiresAt: true },
      orderBy: { createdAt: 'desc' },
    });
    sendSuccess(res, sessions);
  } catch (err) {
    next(err);
  }
});

router.delete('/sessions/:id', authenticate, async (req, res, next) => {
  try {
    const session = await prisma.refreshToken.findFirst({
      where: { id: req.params.id, userId: req.user!.id },
    });
    if (!session) throw new NotFoundError('Session');
    await prisma.refreshToken.update({
      where: { id: session.id },
      data: { revokedAt: new Date() },
    });
    sendSuccess(res, { message: 'Session revoked' });
  } catch (err) {
    next(err);
  }
});

export default router;
