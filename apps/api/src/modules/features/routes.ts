import { Router } from 'express';
import { z } from 'zod';
import { authenticate, requirePermission } from '../../middleware/auth.js';
import { notFound } from '../../lib/errors.js';
import { MODULES } from '../catalog.js';
import { getFlags, setFlag } from './service.js';

export const featuresRouter = Router();

featuresRouter.use(authenticate);

// Any signed-in user: the web app uses this to build its menu.
featuresRouter.get('/', async (_req, res) => {
  const flags = await getFlags();
  res.json(MODULES.map((m) => ({ ...m, enabled: flags[m.key] })));
});

featuresRouter.patch('/:key', requirePermission('features:manage'), async (req, res) => {
  const key = String(req.params.key);
  if (!MODULES.some((m) => m.key === key)) throw notFound('Module');
  const { enabled } = z.object({ enabled: z.boolean() }).parse(req.body);
  await setFlag(key, enabled);
  res.json({ key, enabled });
});
