import { Router } from 'express';
import { z } from 'zod';
import ExcelJS from 'exceljs';
import { ProjectStatus, TaskType, type Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma.js';
import { forbidden } from '../../lib/errors.js';
import { can } from '../../lib/permissions.js';
import { dateField, listQuery, optDate, optText, pageArgs, paged, parsePatch } from '../../lib/http.js';
import { authenticate, clientScope, currentUser, requirePermission } from '../../middleware/auth.js';
import { collectStoredFiles } from '../files/cleanup.js';

export const projectsRouter = Router();
projectsRouter.use(authenticate);

// ---------------------------------------------------------------- helpers

type ProgressInput = { tasks: { completed: boolean; subtasks: { completed: boolean }[] }[]; expenses: { amount: number }[] };

function summarize(p: ProgressInput) {
  const items = p.tasks.flatMap((t) => [t.completed, ...t.subtasks.map((s) => s.completed)]);
  const done = items.filter(Boolean).length;
  return {
    progress: items.length ? Math.round((done / items.length) * 100) : 0,
    taskCount: p.tasks.length,
    tasksDone: p.tasks.filter((t) => t.completed).length,
    spent: p.expenses.reduce((sum, e) => sum + e.amount, 0),
  };
}

const progressSelect = {
  tasks: { select: { completed: true, subtasks: { select: { completed: true } } } },
  expenses: { select: { amount: true } },
} as const;

const projectBody = z.object({
  name: z.string().trim().min(1, 'Name is required').max(200),
  description: optText(),
  clientId: z.string().nullish().transform((v) => v || null),
  location: optText(200),
  status: z.nativeEnum(ProjectStatus).default('ACTIVE'),
  startDate: dateField,
  endDate: optDate,
  budget: z.coerce.number().min(0).default(0),
});

// ---------------------------------------------------------------- export (before /:id)

projectsRouter.get('/export.xlsx', requirePermission('projects:read'), async (req, res) => {
  const projects = await prisma.project.findMany({
    where: clientScope(req),
    orderBy: { startDate: 'desc' },
    include: {
      client: { select: { name: true } },
      tasks: { include: { subtasks: true, assignee: { select: { name: true } } } },
      expenses: { include: { task: { select: { title: true } } } },
    },
  });

  const wb = new ExcelJS.Workbook();
  wb.creator = 'Envirotech Platform';
  const header = (ws: ExcelJS.Worksheet) => {
    ws.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF047857' } };
    ws.views = [{ state: 'frozen', ySplit: 1 }];
  };

  const overview = wb.addWorksheet('Projects');
  overview.columns = [
    { header: 'Project', key: 'name', width: 32 }, { header: 'Client', key: 'client', width: 24 },
    { header: 'Location', key: 'location', width: 18 }, { header: 'Status', key: 'status', width: 12 },
    { header: 'Start', key: 'start', width: 12 }, { header: 'End', key: 'end', width: 12 },
    { header: 'Budget (₹)', key: 'budget', width: 14 }, { header: 'Spent (₹)', key: 'spent', width: 14 },
    { header: 'Remaining (₹)', key: 'remaining', width: 14 }, { header: 'Progress %', key: 'progress', width: 11 },
  ];
  for (const p of projects) {
    const s = summarize(p);
    overview.addRow({
      name: p.name, client: p.client?.name ?? '', location: p.location ?? '', status: p.status,
      start: p.startDate, end: p.endDate ?? '', budget: p.budget, spent: s.spent, remaining: p.budget - s.spent, progress: s.progress,
    });
  }
  header(overview);

  const tasks = wb.addWorksheet('Tasks');
  tasks.columns = [
    { header: 'Project', key: 'project', width: 28 }, { header: 'Task', key: 'task', width: 36 },
    { header: 'Type', key: 'type', width: 10 }, { header: 'Assignee', key: 'assignee', width: 18 },
    { header: 'Due', key: 'due', width: 12 }, { header: 'Done', key: 'done', width: 8 },
    { header: 'Checklist', key: 'checklist', width: 12 }, { header: 'Note', key: 'note', width: 40 },
  ];
  for (const p of projects) for (const t of p.tasks) {
    tasks.addRow({
      project: p.name, task: t.title, type: t.type, assignee: t.assignee?.name ?? '', due: t.dueDate ?? '',
      done: t.completed ? 'Yes' : 'No', checklist: `${t.subtasks.filter((s) => s.completed).length}/${t.subtasks.length}`, note: t.note ?? '',
    });
  }
  header(tasks);

  const expenses = wb.addWorksheet('Expenses');
  expenses.columns = [
    { header: 'Project', key: 'project', width: 28 }, { header: 'Date', key: 'date', width: 12 },
    { header: 'Description', key: 'description', width: 40 }, { header: 'Task', key: 'task', width: 28 },
    { header: 'Amount (₹)', key: 'amount', width: 14 },
  ];
  for (const p of projects) for (const e of p.expenses) {
    expenses.addRow({ project: p.name, date: e.date, description: e.description, task: e.task?.title ?? '', amount: e.amount });
  }
  header(expenses);

  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="envirotech-projects-${new Date().toISOString().slice(0, 10)}.xlsx"`);
  await wb.xlsx.write(res);
  res.end();
});

// ---------------------------------------------------------------- projects

projectsRouter.get('/', requirePermission('projects:read'), async (req, res) => {
  const q = listQuery.extend({ status: z.nativeEnum(ProjectStatus).optional() }).parse(req.query);
  const where: Prisma.ProjectWhereInput = {
    ...clientScope(req),
    ...(q.status ? { status: q.status } : {}),
    ...(q.search ? { OR: [{ name: { contains: q.search, mode: 'insensitive' } }, { location: { contains: q.search, mode: 'insensitive' } }] } : {}),
  };
  const [rows, total] = await Promise.all([
    prisma.project.findMany({ where, ...pageArgs(q), orderBy: { startDate: 'desc' }, include: { client: { select: { id: true, name: true } }, ...progressSelect } }),
    prisma.project.count({ where }),
  ]);
  const items = rows.map(({ tasks, expenses, ...p }) => ({ ...p, ...summarize({ tasks, expenses }) }));
  res.json(paged(items, total, q));
});

projectsRouter.get('/:id', requirePermission('projects:read'), async (req, res) => {
  const project = await prisma.project.findFirstOrThrow({
    where: { id: String(req.params.id), ...clientScope(req) },
    include: {
      client: { select: { id: true, name: true } },
      tasks: {
        orderBy: { createdAt: 'asc' },
        include: {
          subtasks: { orderBy: { createdAt: 'asc' } },
          assignee: { select: { id: true, name: true } },
          files: { orderBy: { createdAt: 'desc' } },
        },
      },
      expenses: { orderBy: { date: 'desc' }, include: { task: { select: { id: true, title: true } } } },
      files: { where: { taskId: null }, orderBy: { createdAt: 'desc' } },
    },
  });
  res.json({ ...project, ...summarize(project) });
});

projectsRouter.post('/', requirePermission('projects:write'), async (req, res) => {
  res.status(201).json(await prisma.project.create({ data: projectBody.parse(req.body) }));
});

projectsRouter.patch('/:id', requirePermission('projects:write'), async (req, res) => {
  res.json(await prisma.project.update({ where: { id: String(req.params.id) }, data: parsePatch(projectBody, req.body) }));
});

projectsRouter.delete('/:id', requirePermission('projects:write'), async (req, res) => {
  const id = String(req.params.id);
  const cleanup = await collectStoredFiles({ projectId: id });
  await prisma.project.delete({ where: { id } });
  await cleanup();
  res.status(204).end();
});

// ---------------------------------------------------------------- tasks

const taskBody = z.object({
  title: z.string().trim().min(1, 'Title is required').max(300),
  type: z.nativeEnum(TaskType).default('PAPER'),
  note: optText(),
  dueDate: optDate,
  completed: z.boolean().optional(),
  assigneeId: z.string().nullish().transform((v) => v || null),
});

projectsRouter.post('/:id/tasks', requirePermission('projects:write'), async (req, res) => {
  const data = taskBody.parse(req.body);
  res.status(201).json(await prisma.task.create({ data: { ...data, projectId: String(req.params.id) } }));
});

projectsRouter.patch('/tasks/:taskId', requirePermission('tasks:update'), async (req, res) => {
  const data = parsePatch(taskBody, req.body);
  // Field staff may only tick a task done and edit its note; anything else needs projects:write.
  const fieldOnly = Object.keys(data).every((k) => k === 'completed' || k === 'note');
  if (!fieldOnly && !can(currentUser(req).role, 'projects:write')) throw forbidden('You can only mark tasks done or edit notes');
  res.json(await prisma.task.update({ where: { id: String(req.params.taskId) }, data }));
});

projectsRouter.delete('/tasks/:taskId', requirePermission('projects:write'), async (req, res) => {
  const id = String(req.params.taskId);
  const cleanup = await collectStoredFiles({ taskId: id });
  await prisma.task.delete({ where: { id } });
  await cleanup();
  res.status(204).end();
});

// ---------------------------------------------------------------- checklist (subtasks)

projectsRouter.post('/tasks/:taskId/subtasks', requirePermission('tasks:update'), async (req, res) => {
  const { title } = z.object({ title: z.string().trim().min(1).max(300) }).parse(req.body);
  res.status(201).json(await prisma.subtask.create({ data: { title, taskId: String(req.params.taskId) } }));
});

projectsRouter.patch('/subtasks/:id', requirePermission('tasks:update'), async (req, res) => {
  const data = z.object({ title: z.string().trim().min(1).max(300).optional(), completed: z.boolean().optional() }).parse(req.body);
  res.json(await prisma.subtask.update({ where: { id: String(req.params.id) }, data }));
});

projectsRouter.delete('/subtasks/:id', requirePermission('tasks:update'), async (req, res) => {
  await prisma.subtask.delete({ where: { id: String(req.params.id) } });
  res.status(204).end();
});

// ---------------------------------------------------------------- expenses

projectsRouter.post('/:id/expenses', requirePermission('expenses:write'), async (req, res) => {
  const data = z
    .object({
      date: dateField,
      description: z.string().trim().min(1, 'Description is required').max(300),
      amount: z.coerce.number().positive('Amount must be more than 0'),
      taskId: z.string().nullish().transform((v) => v || null),
    })
    .parse(req.body);
  res.status(201).json(await prisma.expense.create({ data: { ...data, projectId: String(req.params.id) } }));
});

projectsRouter.delete('/expenses/:id', requirePermission('expenses:write'), async (req, res) => {
  await prisma.expense.delete({ where: { id: String(req.params.id) } });
  res.status(204).end();
});
