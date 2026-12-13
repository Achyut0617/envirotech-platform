import { Router } from 'express';
import multer from 'multer';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import type { Request } from 'express';
import { prisma } from '../../lib/prisma.js';
import { env } from '../../config/env.js';
import { badRequest, forbidden, notFound } from '../../lib/errors.js';
import { makeStorageKey, storage } from '../../lib/storage.js';
import { logger } from '../../lib/logger.js';
import { authenticate, currentUser, requirePermission } from '../../middleware/auth.js';

export const filesRouter = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.MAX_UPLOAD_MB * 1024 * 1024, files: 10 },
});

// Types the browser may show inline. Everything else downloads (prevents HTML/SVG script injection).
const INLINE_TYPES = /^(image\/(png|jpe?g|gif|webp)|application\/pdf|text\/plain|video\/(mp4|webm))$/;

async function loadFileForUser(req: Request, id: string) {
  const file = await prisma.fileObject.findUnique({
    where: { id },
    include: { project: { select: { clientId: true } }, task: { select: { project: { select: { clientId: true } } } }, plant: { select: { clientId: true } } },
  });
  if (!file) throw notFound('File');
  const user = currentUser(req);
  if (user.role === 'CLIENT') {
    const owner = file.project?.clientId ?? file.task?.project.clientId ?? file.plant?.clientId;
    if (!owner || owner !== user.clientId) throw notFound('File');
  }
  return file;
}

// Raw download for local storage, authorised by a 5-minute signed token in the URL
// (lets the browser open the file in a new tab without an Authorization header).
filesRouter.get('/:id/raw', async (req, res) => {
  const token = String(req.query.token ?? '');
  let payload: { fid: string };
  try {
    payload = jwt.verify(token, env.JWT_ACCESS_SECRET) as { fid: string };
  } catch {
    throw forbidden('This download link has expired');
  }
  if (payload.fid !== req.params.id) throw forbidden('Invalid download link');
  const file = await prisma.fileObject.findUnique({ where: { id: String(req.params.id) } });
  if (!file) throw notFound('File');
  const result = await storage.download(file.storageKey, file.name, file.mimeType);
  if (result.kind === 'redirect') return res.redirect(result.url);
  const inline = INLINE_TYPES.test(file.mimeType);
  res.setHeader('Content-Type', inline ? file.mimeType : 'application/octet-stream');
  res.setHeader('Content-Disposition', `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(file.name)}`);
  res.setHeader('Cache-Control', 'private, max-age=300');
  result.stream.pipe(res);
});

filesRouter.use(authenticate);

filesRouter.get('/:id/link', async (req, res) => {
  const file = await loadFileForUser(req, String(req.params.id));
  if (env.STORAGE_DRIVER === 's3') {
    const result = await storage.download(file.storageKey, file.name, file.mimeType);
    if (result.kind === 'redirect') return res.json({ url: result.url });
  }
  const token = jwt.sign({ fid: file.id }, env.JWT_ACCESS_SECRET, { expiresIn: '5m' });
  res.json({ url: `${req.baseUrl}/${file.id}/raw?token=${token}` });
});

filesRouter.post('/', requirePermission('files:write'), upload.array('files', 10), async (req, res) => {
  const target = z
    .object({ projectId: z.string().optional(), taskId: z.string().optional(), plantId: z.string().optional() })
    .parse(req.body);
  const files = (req.files as Express.Multer.File[] | undefined) ?? [];
  if (files.length === 0) throw badRequest('Choose at least one file');
  if (!target.projectId && !target.taskId && !target.plantId) throw badRequest('Files must belong to a project, task or plant');

  // A task file also belongs to its project, so it shows up in project-level views and exports.
  let projectId = target.projectId;
  if (target.taskId && !projectId) {
    projectId = (await prisma.task.findUniqueOrThrow({ where: { id: target.taskId }, select: { projectId: true } })).projectId;
  }

  const created = [];
  for (const f of files) {
    const key = makeStorageKey(f.originalname);
    await storage.put(key, f.buffer, f.mimetype);
    try {
      created.push(
        await prisma.fileObject.create({
          data: {
            storageKey: key, name: f.originalname.slice(0, 255), size: f.size, mimeType: f.mimetype || 'application/octet-stream',
            projectId, taskId: target.taskId, plantId: target.plantId, uploadedById: currentUser(req).sub,
          },
        }),
      );
    } catch (err) {
      await storage.remove(key).catch(() => undefined); // don't leave orphaned objects
      throw err;
    }
  }
  res.status(201).json(created);
});

filesRouter.delete('/:id', requirePermission('files:write'), async (req, res) => {
  const file = await loadFileForUser(req, String(req.params.id));
  await prisma.fileObject.delete({ where: { id: file.id } });
  await storage.remove(file.storageKey).catch((err) => logger.warn({ err, key: file.storageKey }, 'file object delete failed'));
  res.status(204).end();
});
