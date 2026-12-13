import type { NextFunction, Request, Response } from 'express';
import { prisma } from '../../lib/prisma.js';
import { featureDisabled } from '../../lib/errors.js';
import { MODULES } from '../catalog.js';

// Flags are cached per process for a few seconds. With several replicas a switch
// reaches every replica within CACHE_MS without needing Redis or pub/sub.
const CACHE_MS = 10_000;
let cache: { at: number; flags: Record<string, boolean> } | null = null;

export async function getFlags(): Promise<Record<string, boolean>> {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache.flags;
  const rows = await prisma.featureFlag.findMany();
  const stored = Object.fromEntries(rows.map((r) => [r.key, r.enabled]));
  const flags = Object.fromEntries(MODULES.map((m) => [m.key, stored[m.key] ?? m.defaultEnabled]));
  cache = { at: Date.now(), flags };
  return flags;
}

export async function setFlag(key: string, enabled: boolean) {
  await prisma.featureFlag.upsert({ where: { key }, create: { key, enabled }, update: { enabled } });
  cache = null;
}

export const requireFeature = (key: string) => async (_req: Request, _res: Response, next: NextFunction) => {
  const flags = await getFlags();
  if (!flags[key]) return next(featureDisabled(key));
  next();
};
