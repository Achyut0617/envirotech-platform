import { Router } from 'express';
import { z } from 'zod';
import { PlantType, type Prisma, type Reading } from '@prisma/client';
import { prisma } from '../../lib/prisma.js';
import { dateField, listQuery, optNumber, optText, pageArgs, paged, parsePatch } from '../../lib/http.js';
import { authenticate, clientScope, currentUser, requirePermission } from '../../middleware/auth.js';
import { collectStoredFiles } from '../files/cleanup.js';

export const omRouter = Router();
omRouter.use(authenticate);

// ---------------------------------------------------------------- limits

export const PARAMETERS = ['flowKld', 'ph', 'cod', 'bod', 'tss', 'mlss', 'dissolvedO2', 'sludgeKg'] as const;
type Param = (typeof PARAMETERS)[number];
type Limit = { min?: number; max?: number };
export type Limits = Partial<Record<Param, Limit>>;

// Starting values for treated-water discharge (general standards for inland surface water).
// Each plant can override them; the plant's consent order is the real authority.
export const DEFAULT_LIMITS: Limits = {
  ph: { min: 5.5, max: 9 },
  bod: { max: 30 },
  cod: { max: 250 },
  tss: { max: 100 },
};

const limitSchema = z.object({ min: z.number().optional(), max: z.number().optional() });
const limitsSchema = z.partialRecord(z.enum(PARAMETERS), limitSchema).nullish();

export function flagReading(reading: Pick<Reading, Param>, limits: Limits | null | undefined) {
  const applied = { ...DEFAULT_LIMITS, ...(limits ?? {}) };
  const flags: { param: Param; value: number; limit: Limit }[] = [];
  for (const param of PARAMETERS) {
    const value = reading[param];
    const limit = applied[param];
    if (value == null || !limit) continue;
    if ((limit.min != null && value < limit.min) || (limit.max != null && value > limit.max)) flags.push({ param, value, limit });
  }
  return flags;
}

// ---------------------------------------------------------------- plants

const plantBody = z.object({
  name: z.string().trim().min(1, 'Name is required').max(200),
  type: z.nativeEnum(PlantType).default('ETP'),
  capacityKld: optNumber,
  location: optText(200),
  clientId: z.string().nullish().transform((v) => v || null),
  limits: limitsSchema,
  active: z.boolean().optional(),
});

omRouter.get('/plants', requirePermission('plants:read'), async (req, res) => {
  const q = listQuery.parse(req.query);
  const where: Prisma.PlantWhereInput = {
    ...clientScope(req),
    ...(q.search ? { name: { contains: q.search, mode: 'insensitive' } } : {}),
  };
  const [rows, total] = await Promise.all([
    prisma.plant.findMany({
      where, ...pageArgs(q), orderBy: { name: 'asc' },
      include: { client: { select: { id: true, name: true } }, readings: { orderBy: { takenAt: 'desc' }, take: 1 } },
    }),
    prisma.plant.count({ where }),
  ]);
  const items = rows.map(({ readings, ...p }) => {
    const last = readings[0] ?? null;
    return { ...p, lastReading: last, lastFlags: last ? flagReading(last, p.limits as Limits) : [] };
  });
  res.json(paged(items, total, q));
});

omRouter.get('/plants/:id', requirePermission('plants:read'), async (req, res) => {
  const plant = await prisma.plant.findFirstOrThrow({
    where: { id: String(req.params.id), ...clientScope(req) },
    include: { client: { select: { id: true, name: true } }, files: { orderBy: { createdAt: 'desc' } } },
  });
  res.json({ ...plant, defaultLimits: DEFAULT_LIMITS });
});

omRouter.post('/plants', requirePermission('plants:write'), async (req, res) => {
  const { limits, ...data } = plantBody.parse(req.body);
  res.status(201).json(await prisma.plant.create({ data: { ...data, limits: limits ?? undefined } }));
});

omRouter.patch('/plants/:id', requirePermission('plants:write'), async (req, res) => {
  const { limits, ...data } = parsePatch(plantBody, req.body);
  res.json(await prisma.plant.update({ where: { id: String(req.params.id) }, data: { ...data, ...(limits !== undefined ? { limits: limits ?? undefined } : {}) } }));
});

omRouter.delete('/plants/:id', requirePermission('plants:write'), async (req, res) => {
  const id = String(req.params.id);
  const cleanup = await collectStoredFiles({ plantId: id });
  await prisma.plant.delete({ where: { id } });
  await cleanup();
  res.status(204).end();
});

// ---------------------------------------------------------------- readings

const readingBody = z.object({
  takenAt: dateField,
  flowKld: optNumber, ph: optNumber, cod: optNumber, bod: optNumber, tss: optNumber,
  mlss: optNumber, dissolvedO2: optNumber, sludgeKg: optNumber,
  chemicals: optText(500), remarks: optText(1000),
});

omRouter.get('/plants/:id/readings', requirePermission('plants:read'), async (req, res) => {
  const q = listQuery.extend({ pageSize: z.coerce.number().int().min(1).max(366).default(30), days: z.coerce.number().int().min(1).max(3650).optional() }).parse(req.query);
  const plant = await prisma.plant.findFirstOrThrow({ where: { id: String(req.params.id), ...clientScope(req) }, select: { id: true, limits: true } });
  const where: Prisma.ReadingWhereInput = {
    plantId: plant.id,
    ...(q.days ? { takenAt: { gte: new Date(Date.now() - q.days * 86_400_000) } } : {}),
  };
  const [rows, total] = await Promise.all([
    prisma.reading.findMany({ where, ...pageArgs(q), orderBy: { takenAt: 'desc' }, include: { recordedBy: { select: { name: true } } } }),
    prisma.reading.count({ where }),
  ]);
  const items = rows.map((r) => ({ ...r, flags: flagReading(r, plant.limits as Limits) }));
  res.json(paged(items, total, q));
});

omRouter.post('/plants/:id/readings', requirePermission('readings:write'), async (req, res) => {
  const data = readingBody.parse(req.body);
  const plant = await prisma.plant.findUniqueOrThrow({ where: { id: String(req.params.id) }, select: { id: true, limits: true } });
  const reading = await prisma.reading.create({ data: { ...data, plantId: plant.id, recordedById: currentUser(req).sub } });
  res.status(201).json({ ...reading, flags: flagReading(reading, plant.limits as Limits) });
});

omRouter.delete('/readings/:id', requirePermission('plants:write'), async (req, res) => {
  await prisma.reading.delete({ where: { id: String(req.params.id) } });
  res.status(204).end();
});
