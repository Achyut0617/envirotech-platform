import { Router } from 'express';
import { z } from 'zod';
import { ComplianceStatus, ComplianceType, type ComplianceItem, type Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma.js';
import { dateField, listQuery, optText, pageArgs, paged, parsePatch } from '../../lib/http.js';
import { authenticate, clientScope, requirePermission } from '../../middleware/auth.js';

export const complianceRouter = Router();
complianceRouter.use(authenticate);

const DAY = 86_400_000;

export type DueState = 'DONE' | 'OVERDUE' | 'DUE_SOON' | 'UPCOMING';

export function dueState(item: Pick<ComplianceItem, 'status' | 'dueDate' | 'remindDaysBefore'>, now = new Date()): DueState {
  if (item.status !== 'PENDING') return 'DONE';
  const days = (item.dueDate.getTime() - now.getTime()) / DAY;
  if (days < 0) return 'OVERDUE';
  if (days <= item.remindDaysBefore) return 'DUE_SOON';
  return 'UPCOMING';
}

const body = z.object({
  clientId: z.string().min(1, 'Choose a client'),
  type: z.nativeEnum(ComplianceType),
  title: z.string().trim().min(1, 'Title is required').max(200),
  authority: optText(120),
  referenceNo: optText(120),
  dueDate: dateField,
  remindDaysBefore: z.coerce.number().int().min(0).max(365).default(30),
  status: z.nativeEnum(ComplianceStatus).default('PENDING'),
  notes: optText(),
});

complianceRouter.get('/', requirePermission('compliance:read'), async (req, res) => {
  const q = listQuery
    .extend({
      clientId: z.string().optional(),
      state: z.enum(['OPEN', 'OVERDUE', 'DUE_SOON', 'DONE']).optional(),
    })
    .parse(req.query);
  const now = new Date();
  const stateFilter: Prisma.ComplianceItemWhereInput =
    q.state === 'DONE' ? { status: { not: 'PENDING' } }
    : q.state === 'OVERDUE' ? { status: 'PENDING', dueDate: { lt: now } }
    : q.state === 'OPEN' ? { status: 'PENDING' }
    : q.state === 'DUE_SOON' ? { status: 'PENDING', dueDate: { gte: now, lte: new Date(now.getTime() + 90 * DAY) } }
    : {};
  const where: Prisma.ComplianceItemWhereInput = {
    ...stateFilter,
    ...(q.clientId ? { clientId: q.clientId } : {}),
    ...clientScope(req), // last, so a CLIENT user can't widen it
    ...(q.search ? { OR: [{ title: { contains: q.search, mode: 'insensitive' } }, { referenceNo: { contains: q.search, mode: 'insensitive' } }] } : {}),
  };
  const [rows, total] = await Promise.all([
    prisma.complianceItem.findMany({ where, ...pageArgs(q), orderBy: { dueDate: 'asc' }, include: { client: { select: { id: true, name: true } } } }),
    prisma.complianceItem.count({ where }),
  ]);
  let items = rows.map((r) => ({ ...r, state: dueState(r, now) }));
  // DUE_SOON uses each item's own reminder window, which SQL above only approximates.
  if (q.state === 'DUE_SOON') items = items.filter((i) => i.state === 'DUE_SOON');
  res.json(paged(items, total, q));
});

complianceRouter.post('/', requirePermission('compliance:write'), async (req, res) => {
  res.status(201).json(await prisma.complianceItem.create({ data: body.parse(req.body) }));
});

complianceRouter.patch('/:id', requirePermission('compliance:write'), async (req, res) => {
  const data = parsePatch(body, req.body);
  // A new due date restarts reminders.
  res.json(await prisma.complianceItem.update({ where: { id: String(req.params.id) }, data: { ...data, ...(data.dueDate ? { lastRemindedAt: null } : {}) } }));
});

complianceRouter.delete('/:id', requirePermission('compliance:write'), async (req, res) => {
  await prisma.complianceItem.delete({ where: { id: String(req.params.id) } });
  res.status(204).end();
});

// Mark done and create next year's item in one step (most returns and renewals are yearly).
complianceRouter.post('/:id/renew', requirePermission('compliance:write'), async (req, res) => {
  const { nextDueDate } = z.object({ nextDueDate: dateField.optional() }).parse(req.body ?? {});
  const next = await prisma.$transaction(async (tx) => {
    const item = await tx.complianceItem.update({ where: { id: String(req.params.id) }, data: { status: 'DONE' } });
    const due = nextDueDate ?? new Date(new Date(item.dueDate).setFullYear(item.dueDate.getFullYear() + 1));
    return tx.complianceItem.create({
      data: {
        clientId: item.clientId, type: item.type, title: item.title, authority: item.authority,
        referenceNo: item.referenceNo, dueDate: due, remindDaysBefore: item.remindDaysBefore, notes: item.notes,
      },
    });
  });
  res.status(201).json(next);
});
