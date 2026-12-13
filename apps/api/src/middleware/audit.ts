import type { NextFunction, Request, Response } from 'express';
import { prisma } from '../lib/prisma.js';
import { logger } from '../lib/logger.js';

// Records every successful change (POST/PUT/PATCH/DELETE) for the admin audit page.
// Written after the response is sent, so it never slows a request down.
export function auditTrail(req: Request, res: Response, next: NextFunction) {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return next();
  res.on('finish', () => {
    if (res.statusCode >= 400 || req.path.startsWith('/api/auth/refresh')) return;
    prisma.auditLog
      .create({
        data: {
          userId: req.user?.sub ?? null,
          method: req.method,
          path: req.originalUrl.slice(0, 300),
          statusCode: res.statusCode,
          ip: req.ip ?? null,
        },
      })
      .catch((err) => logger.warn({ err }, 'audit log write failed'));
  });
  next();
}
