import { Router } from 'express';
import { prisma } from '../../lib/prisma.js';
import { can } from '../../lib/permissions.js';
import { authenticate, clientScope, currentUser } from '../../middleware/auth.js';
import { getFlags } from '../features/service.js';
import { dueState } from '../compliance/routes.js';
import { flagReading, type Limits } from '../om/routes.js';

export const dashboardRouter = Router();
dashboardRouter.use(authenticate);

// One call for the home page. Each block appears only if its module is on and the user may see it.
dashboardRouter.get('/', async (req, res) => {
  const user = currentUser(req);
  const flags = await getFlags();
  const scope = clientScope(req);
  const now = new Date();
  const out: Record<string, unknown> = {};

  if (flags.projects && can(user.role, 'projects:read')) {
    const projects = await prisma.project.findMany({
      where: { ...scope, status: { in: ['ACTIVE', 'PLANNED', 'ON_HOLD'] } },
      select: { id: true, name: true, budget: true, endDate: true, expenses: { select: { amount: true } }, tasks: { select: { completed: true } } },
    });
    out.projects = {
      active: projects.length,
      budget: projects.reduce((s, p) => s + p.budget, 0),
      spent: projects.reduce((s, p) => s + p.expenses.reduce((a, e) => a + e.amount, 0), 0),
      openTasks: projects.reduce((s, p) => s + p.tasks.filter((t) => !t.completed).length, 0),
      overdue: projects.filter((p) => p.endDate && p.endDate < now).map((p) => ({ id: p.id, name: p.name, endDate: p.endDate })),
    };
    out.myTasks = await prisma.task.findMany({
      where: { assigneeId: user.sub, completed: false },
      orderBy: [{ dueDate: 'asc' }, { createdAt: 'asc' }],
      take: 8,
      select: { id: true, title: true, dueDate: true, project: { select: { id: true, name: true } } },
    });
  }

  if (flags.compliance && can(user.role, 'compliance:read')) {
    const open = await prisma.complianceItem.findMany({
      where: { ...scope, status: 'PENDING' },
      orderBy: { dueDate: 'asc' },
      include: { client: { select: { name: true } } },
    });
    const withState = open.map((c) => ({ id: c.id, title: c.title, client: c.client.name, dueDate: c.dueDate, state: dueState(c, now) }));
    out.compliance = {
      overdue: withState.filter((c) => c.state === 'OVERDUE').length,
      dueSoon: withState.filter((c) => c.state === 'DUE_SOON').length,
      next: withState.filter((c) => c.state !== 'UPCOMING').slice(0, 6),
    };
  }

  if (flags.om && can(user.role, 'plants:read')) {
    const plants = await prisma.plant.findMany({
      where: { ...scope, active: true },
      select: { id: true, name: true, limits: true, readings: { orderBy: { takenAt: 'desc' }, take: 1 } },
    });
    const dayAgo = new Date(now.getTime() - 36 * 3_600_000);
    out.om = {
      plants: plants.length,
      missingToday: plants.filter((p) => !p.readings[0] || p.readings[0].takenAt < dayAgo).map((p) => ({ id: p.id, name: p.name })),
      outOfLimit: plants
        .filter((p) => p.readings[0] && flagReading(p.readings[0], p.limits as Limits).length > 0)
        .map((p) => ({ id: p.id, name: p.name, flags: flagReading(p.readings[0], p.limits as Limits).map((f) => f.param) })),
    };
  }

  if (flags.enquiries && can(user.role, 'enquiries:read')) {
    const [open, followUps] = await Promise.all([
      prisma.enquiry.groupBy({ by: ['status'], _count: true, _sum: { quoteAmount: true } }),
      prisma.enquiry.findMany({
        where: { status: { in: ['NEW', 'QUOTED'] }, followUpDate: { lte: new Date(now.getTime() + 3 * 86_400_000) } },
        orderBy: { followUpDate: 'asc' }, take: 6, select: { id: true, title: true, followUpDate: true, status: true },
      }),
    ]);
    out.enquiries = { byStatus: open.map((o) => ({ status: o.status, count: o._count, value: o._sum.quoteAmount ?? 0 })), followUps };
  }

  res.json(out);
});
