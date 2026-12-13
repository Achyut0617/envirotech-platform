import type { Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma.js';
import { storage } from '../../lib/storage.js';
import { logger } from '../../lib/logger.js';

/**
 * Database cascades remove file rows when a project/task/plant is deleted, but not the
 * stored objects. Call this with the parent's filter *before* deleting the parent.
 * Returns a function that removes the objects; run it after the delete succeeds.
 */
export async function collectStoredFiles(where: Prisma.FileObjectWhereInput) {
  const keys = (await prisma.fileObject.findMany({ where, select: { storageKey: true } })).map((f) => f.storageKey);
  return async () => {
    for (const key of keys) await storage.remove(key).catch((err) => logger.warn({ err, key }, 'stored file cleanup failed'));
  };
}
