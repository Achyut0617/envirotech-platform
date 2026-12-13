import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { Role } from '@prisma/client';
import { prisma } from '../../lib/prisma.js';
import { parsePatch } from '../../lib/http.js';
import { badRequest } from '../../lib/errors.js';
import { authenticate, currentUser, requirePermission } from '../../middleware/auth.js';

export const usersRouter = Router();
usersRouter.use(authenticate);

const publicFields = {
  id: true, email: true, name: true, role: true, active: true, clientId: true, lastLoginAt: true, createdAt: true,
  client: { select: { id: true, name: true } },
} as const;

// Lightweight list for "assign to" dropdowns: any staff member can read it.
usersRouter.get('/options', async (_req, res) => {
  const users = await prisma.user.findMany({
    where: { active: true, role: { in: ['ADMIN', 'MANAGER', 'STAFF'] } },
    select: { id: true, name: true, role: true },
    orderBy: { name: 'asc' },
  });
  res.json(users);
});

usersRouter.get('/', requirePermission('users:manage'), async (_req, res) => {
  res.json(await prisma.user.findMany({ select: publicFields, orderBy: { createdAt: 'asc' } }));
});

const userBody = z.object({
  email: z.string().trim().toLowerCase().email(),
  name: z.string().trim().min(1).max(120),
  role: z.nativeEnum(Role),
  clientId: z.string().nullish(),
  active: z.boolean().optional(),
  password: z.string().min(8, 'Use at least 8 characters').max(200).optional(),
});

usersRouter.post('/', requirePermission('users:manage'), async (req, res) => {
  const body = userBody.extend({ password: z.string().min(8, 'Use at least 8 characters').max(200) }).parse(req.body);
  if (body.role === 'CLIENT' && !body.clientId) throw badRequest('Client users must be linked to a client');
  const user = await prisma.user.create({
    data: {
      email: body.email, name: body.name, role: body.role, active: body.active ?? true,
      clientId: body.role === 'CLIENT' ? body.clientId : null,
      passwordHash: await bcrypt.hash(body.password, 12),
    },
    select: publicFields,
  });
  res.status(201).json(user);
});

usersRouter.patch('/:id', requirePermission('users:manage'), async (req, res) => {
  const id = String(req.params.id);
  const body = parsePatch(userBody, req.body);
  const me = currentUser(req);
  if (id === me.sub && (body.active === false || (body.role && body.role !== 'ADMIN'))) {
    throw badRequest('You cannot deactivate or demote your own account');
  }
  if (body.role === 'CLIENT' && !body.clientId) throw badRequest('Client users must be linked to a client');
  const { password, ...rest } = body;
  const user = await prisma.user.update({
    where: { id },
    data: {
      ...rest,
      ...(body.role && body.role !== 'CLIENT' ? { clientId: null } : {}),
      ...(password ? { passwordHash: await bcrypt.hash(password, 12) } : {}),
    },
    select: publicFields,
  });
  if (body.active === false || password) {
    await prisma.refreshToken.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } });
  }
  res.json(user);
});
