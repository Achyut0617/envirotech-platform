import { PrismaClient } from '@prisma/client';
import { env } from '../config/env.js';

// One client per process. Pool size is controlled by `connection_limit` in DATABASE_URL,
// so total connections = replicas x workers x connection_limit (keep under the DB's max).
export const prisma = new PrismaClient({
  // Query errors are logged once by the central error handler (with request id), not here.
  log: env.isProd ? [] : ['warn'],
});
