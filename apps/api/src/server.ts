import cluster from 'node:cluster';
import os from 'node:os';
import { env } from './config/env.js';
import { logger } from './lib/logger.js';
import { prisma } from './lib/prisma.js';
import { createApp } from './app.js';
import { startJobs } from './jobs/reminders.js';

// Scaling:
//  - vertical:   WEB_CONCURRENCY=auto (or a number) runs that many worker processes per container,
//                so a bigger machine is used fully.
//  - horizontal: run more containers (API_REPLICAS / Render instances) behind nginx. The API keeps no
//                state in memory (JWT auth, files in R2, jobs guarded by a DB lock), so any replica
//                can serve any request.

const workers = env.WEB_CONCURRENCY === 'auto' ? os.availableParallelism() : Math.max(1, Number(env.WEB_CONCURRENCY) || 1);

if (workers > 1 && cluster.isPrimary) {
  logger.info({ workers }, 'starting worker processes');
  for (let i = 0; i < workers; i++) cluster.fork();
  let shuttingDown = false;
  cluster.on('exit', (worker, code) => {
    if (shuttingDown) return;
    logger.error({ pid: worker.process.pid, code }, 'worker died, starting a new one');
    cluster.fork();
  });
  const stop = () => {
    shuttingDown = true;
    for (const w of Object.values(cluster.workers ?? {})) w?.process.kill('SIGTERM');
  };
  process.on('SIGTERM', stop);
  process.on('SIGINT', stop);
} else {
  const app = createApp();
  const server = app.listen(env.PORT, () => logger.info({ port: env.PORT, pid: process.pid }, 'API listening'));
  // Slightly longer than nginx's keepalive_timeout (65s) so nginx never reuses a closed connection.
  server.keepAliveTimeout = 70_000;
  server.headersTimeout = 75_000;

  // Only one process per container runs the scheduler; the DB lock covers multiple containers.
  const stopJobs = !cluster.isWorker || cluster.worker?.id === 1 ? startJobs() : () => undefined;

  let closing = false;
  const shutdown = (signal: string) => {
    if (closing) return;
    closing = true;
    logger.info({ signal }, 'shutting down: finishing in-flight requests');
    stopJobs();
    server.close(async () => {
      await prisma.$disconnect();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 15_000).unref(); // hard stop if something hangs
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('unhandledRejection', (err) => logger.error({ err }, 'unhandled promise rejection'));
  process.on('uncaughtException', (err) => {
    logger.fatal({ err }, 'uncaught exception: restarting');
    shutdown('uncaughtException');
  });
}
