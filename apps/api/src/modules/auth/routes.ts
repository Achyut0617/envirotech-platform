import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { badRequest, unauthorized } from '../../lib/errors.js';
import { ROLE_PERMISSIONS } from '../../lib/permissions.js';
import {
  REFRESH_COOKIE,
  consumeRefreshToken,
  issueRefreshToken,
  refreshCookieOptions,
  revokeRefreshToken,
  signAccessToken,
} from '../../lib/tokens.js';
import { authenticate, currentUser } from '../../middleware/auth.js';
import { env } from '../../config/env.js';

export const authRouter = Router();

// Per-replica limit; nginx adds a global limit in front (deploy/nginx).
const loginLimiter = rateLimit({
  windowMs: 15 * 60_000,
  limit: env.isTest ? 1000 : 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: { code: 'TOO_MANY_ATTEMPTS', message: 'Too many sign-in attempts. Try again in 15 minutes.' } },
});

type SessionUser = { id: string; email: string; name: string; role: import('@prisma/client').Role; clientId: string | null };

async function startSession(res: import('express').Response, user: SessionUser) {
  const accessToken = signAccessToken({ sub: user.id, role: user.role, clientId: user.clientId, name: user.name });
  const refresh = await issueRefreshToken(user.id);
  res.cookie(REFRESH_COOKIE, refresh.raw, refreshCookieOptions());
  return {
    accessToken,
    user: { id: user.id, email: user.email, name: user.name, role: user.role, clientId: user.clientId, permissions: ROLE_PERMISSIONS[user.role] },
  };
}

authRouter.post('/login', loginLimiter, async (req, res) => {
  const { email, password } = z
    .object({ email: z.string().trim().toLowerCase().email(), password: z.string().min(1).max(200) })
    .parse(req.body);
  const user = await prisma.user.findUnique({ where: { email } });
  // Same message for unknown email and wrong password, so accounts can't be discovered.
  if (!user || !user.active || !(await bcrypt.compare(password, user.passwordHash))) {
    throw unauthorized('Email or password is incorrect');
  }
  await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  res.json(await startSession(res, user));
});

authRouter.post('/refresh', async (req, res) => {
  const raw = req.cookies?.[REFRESH_COOKIE];
  if (!raw) throw unauthorized('No session');
  const userId = await consumeRefreshToken(raw);
  const user = userId ? await prisma.user.findUnique({ where: { id: userId } }) : null;
  if (!user || !user.active) {
    res.clearCookie(REFRESH_COOKIE, { path: '/api/auth' });
    throw unauthorized('Your session has ended, please sign in again');
  }
  res.json(await startSession(res, user));
});

authRouter.post('/logout', async (req, res) => {
  const raw = req.cookies?.[REFRESH_COOKIE];
  if (raw) await revokeRefreshToken(raw);
  res.clearCookie(REFRESH_COOKIE, { path: '/api/auth' });
  res.status(204).end();
});

authRouter.get('/me', authenticate, async (req, res) => {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: currentUser(req).sub } });
  res.json({ id: user.id, email: user.email, name: user.name, role: user.role, clientId: user.clientId, permissions: ROLE_PERMISSIONS[user.role] });
});

authRouter.post('/change-password', authenticate, async (req, res) => {
  const { currentPassword, newPassword } = z
    .object({ currentPassword: z.string().min(1), newPassword: z.string().min(8, 'Use at least 8 characters').max(200) })
    .parse(req.body);
  const user = await prisma.user.findUniqueOrThrow({ where: { id: currentUser(req).sub } });
  if (!(await bcrypt.compare(currentPassword, user.passwordHash))) throw badRequest('Current password is incorrect');
  await prisma.user.update({ where: { id: user.id }, data: { passwordHash: await bcrypt.hash(newPassword, 12) } });
  // Sign out other devices.
  await prisma.refreshToken.updateMany({ where: { userId: user.id, revokedAt: null }, data: { revokedAt: new Date() } });
  res.json(await startSession(res, user));
});
