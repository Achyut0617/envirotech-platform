import { Router } from 'express';
import { z } from 'zod';
import { EnquirySource, EnquiryStatus, type Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma.js';
import { badRequest } from '../../lib/errors.js';
import { listQuery, optDate, optNumber, optText, pageArgs, paged, parsePatch } from '../../lib/http.js';
import { authenticate, requirePermission } from '../../middleware/auth.js';

export const enquiriesRouter = Router();
enquiriesRouter.use(authenticate);

const body = z.object({
  title: z.string().trim().min(1, 'Title is required').max(200),
  clientId: z.string().nullish().transform((v) => v || null),
  contactName: optText(120),
  contactPhone: optText(40),
  source: z.nativeEnum(EnquirySource).default('OTHER'),
  service: optText(120),
  capacityKld: optNumber,
  status: z.nativeEnum(EnquiryStatus).default('NEW'),
  quoteAmount: optNumber,
  followUpDate: optDate,
  notes: optText(),
});

enquiriesRouter.get('/', requirePermission('enquiries:read'), async (req, res) => {
  const q = listQuery.extend({ status: z.nativeEnum(EnquiryStatus).optional() }).parse(req.query);
  const where: Prisma.EnquiryWhereInput = {
    ...(q.status ? { status: q.status } : {}),
    ...(q.search ? { OR: [{ title: { contains: q.search, mode: 'insensitive' } }, { contactName: { contains: q.search, mode: 'insensitive' } }] } : {}),
  };
  const [items, total, byStatus] = await Promise.all([
    prisma.enquiry.findMany({ where, ...pageArgs(q), orderBy: { createdAt: 'desc' }, include: { client: { select: { id: true, name: true } } } }),
    prisma.enquiry.count({ where }),
    prisma.enquiry.groupBy({ by: ['status'], _count: true, _sum: { quoteAmount: true } }),
  ]);
  res.json({ ...paged(items, total, q), summary: byStatus.map((s) => ({ status: s.status, count: s._count, value: s._sum.quoteAmount ?? 0 })) });
});

enquiriesRouter.post('/', requirePermission('enquiries:write'), async (req, res) => {
  res.status(201).json(await prisma.enquiry.create({ data: body.parse(req.body) }));
});

enquiriesRouter.patch('/:id', requirePermission('enquiries:write'), async (req, res) => {
  res.json(await prisma.enquiry.update({ where: { id: String(req.params.id) }, data: parsePatch(body, req.body) }));
});

enquiriesRouter.delete('/:id', requirePermission('enquiries:write'), async (req, res) => {
  await prisma.enquiry.delete({ where: { id: String(req.params.id) } });
  res.status(204).end();
});

// Won enquiry → new project, linked both ways. Idempotent: returns the existing project if already converted.
enquiriesRouter.post('/:id/convert', requirePermission('enquiries:write', 'projects:write'), async (req, res) => {
  const result = await prisma.$transaction(async (tx) => {
    const enquiry = await tx.enquiry.findUniqueOrThrow({ where: { id: String(req.params.id) } });
    if (enquiry.projectId) return tx.project.findUniqueOrThrow({ where: { id: enquiry.projectId } });
    if (enquiry.status !== 'WON') throw badRequest('Mark the enquiry as WON before creating a project');
    const project = await tx.project.create({
      data: {
        name: enquiry.title,
        description: [enquiry.service, enquiry.capacityKld ? `${enquiry.capacityKld} KLD` : null, enquiry.notes].filter(Boolean).join(' · ') || null,
        clientId: enquiry.clientId,
        startDate: new Date(),
        budget: enquiry.quoteAmount ?? 0,
      },
    });
    await tx.enquiry.update({ where: { id: enquiry.id }, data: { projectId: project.id } });
    return project;
  });
  res.status(201).json(result);
});
