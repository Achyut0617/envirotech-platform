import { Router } from 'express';
import { z } from 'zod';
import type { Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma.js';
import { listQuery, optText, pageArgs, paged, parsePatch } from '../../lib/http.js';
import { authenticate, requirePermission } from '../../middleware/auth.js';

export const clientsRouter = Router();
clientsRouter.use(authenticate);

const clientBody = z.object({
  name: z.string().trim().min(1, 'Name is required').max(200),
  contactPerson: optText(120),
  phone: optText(40),
  email: z.union([z.literal(''), z.null(), z.string().trim().email()]).optional().transform((v) => v || null),
  address: optText(500),
  industry: optText(120),
  notes: optText(),
});

// Small list for dropdowns.
clientsRouter.get('/options', requirePermission('clients:read'), async (_req, res) => {
  res.json(await prisma.client.findMany({ select: { id: true, name: true }, orderBy: { name: 'asc' } }));
});

clientsRouter.get('/', requirePermission('clients:read'), async (req, res) => {
  const q = listQuery.parse(req.query);
  const where: Prisma.ClientWhereInput = q.search
    ? { OR: [{ name: { contains: q.search, mode: 'insensitive' } }, { contactPerson: { contains: q.search, mode: 'insensitive' } }] }
    : {};
  const [items, total] = await Promise.all([
    prisma.client.findMany({
      where, ...pageArgs(q), orderBy: { name: 'asc' },
      include: { _count: { select: { projects: true, plants: true, compliance: true } } },
    }),
    prisma.client.count({ where }),
  ]);
  res.json(paged(items, total, q));
});

clientsRouter.get('/:id', requirePermission('clients:read'), async (req, res) => {
  const client = await prisma.client.findUniqueOrThrow({
    where: { id: String(req.params.id) },
    include: {
      projects: { select: { id: true, name: true, status: true, startDate: true }, orderBy: { startDate: 'desc' } },
      plants: { select: { id: true, name: true, type: true, capacityKld: true } },
      compliance: { select: { id: true, title: true, dueDate: true, status: true }, orderBy: { dueDate: 'asc' } },
      enquiries: { select: { id: true, title: true, status: true, createdAt: true }, orderBy: { createdAt: 'desc' } },
    },
  });
  res.json(client);
});

clientsRouter.post('/', requirePermission('clients:write'), async (req, res) => {
  res.status(201).json(await prisma.client.create({ data: clientBody.parse(req.body) }));
});

clientsRouter.patch('/:id', requirePermission('clients:write'), async (req, res) => {
  res.json(await prisma.client.update({ where: { id: String(req.params.id) }, data: parsePatch(clientBody, req.body) }));
});

clientsRouter.delete('/:id', requirePermission('clients:write'), async (req, res) => {
  await prisma.client.delete({ where: { id: String(req.params.id) } });
  res.status(204).end();
});
