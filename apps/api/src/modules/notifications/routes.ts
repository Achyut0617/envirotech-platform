import { Router } from 'express';
import { prisma } from '../../lib/prisma.js';
import { authenticate, currentUser, requirePermission } from '../../middleware/auth.js';
import { listQuery, pageArgs, paged } from '../../lib/http.js';

export const notificationsRouter = Router();
notificationsRouter.use(authenticate);

notificationsRouter.get('/', async (req, res) => {
  const userId = currentUser(req).sub;
  const [items, unread] = await Promise.all([
    prisma.notification.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, take: 30 }),
    prisma.notification.count({ where: { userId, readAt: null } }),
  ]);
  res.json({ items, unread });
});

notificationsRouter.post('/read-all', async (req, res) => {
  await prisma.notification.updateMany({ where: { userId: currentUser(req).sub, readAt: null }, data: { readAt: new Date() } });
  res.status(204).end();
});

export const auditRouter = Router();
auditRouter.use(authenticate, requirePermission('audit:read'));

auditRouter.get('/', async (req, res) => {
  const q = listQuery.parse(req.query);
  const [items, total] = await Promise.all([
    prisma.auditLog.findMany({ ...pageArgs(q), orderBy: { createdAt: 'desc' }, include: { user: { select: { name: true, email: true } } } }),
    prisma.auditLog.count(),
  ]);
  res.json(paged(items, total, q));
});
