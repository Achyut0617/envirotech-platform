import type { NextFunction, Request, Response } from 'express';
import { Prisma } from '@prisma/client';
import { ZodError } from 'zod';
import multer from 'multer';
import { AppError } from '../lib/errors.js';
import { logger } from '../lib/logger.js';

// Every error ends up here and leaves as the same JSON shape. Unexpected errors are
// logged with the request id and the client sees a generic message (no stack traces).

function toAppError(err: unknown): AppError {
  if (err instanceof AppError) return err;
  if (err instanceof ZodError) {
    return new AppError(400, 'VALIDATION_ERROR', 'Some fields are invalid', err.issues.map((i) => ({ field: i.path.join('.'), message: i.message })));
  }
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') return new AppError(409, 'CONFLICT', 'A record with this value already exists', err.meta);
    if (err.code === 'P2025') return new AppError(404, 'NOT_FOUND', 'Record not found');
    if (err.code === 'P2003') return new AppError(400, 'BAD_REFERENCE', 'A linked record does not exist');
  }
  if (err instanceof multer.MulterError) {
    const message = err.code === 'LIMIT_FILE_SIZE' ? 'File is too large' : err.message;
    return new AppError(400, 'UPLOAD_ERROR', message);
  }
  if (err instanceof SyntaxError && 'body' in err) return new AppError(400, 'BAD_JSON', 'Request body is not valid JSON');
  // Errors from Express internals / static files carry an HTTP status (e.g. 404 missing asset).
  const status = (err as { status?: unknown })?.status;
  if (typeof status === 'number' && status >= 400 && status < 500) {
    return new AppError(status, status === 404 ? 'NOT_FOUND' : 'BAD_REQUEST', status === 404 ? 'Not found' : 'Bad request');
  }
  return new AppError(500, 'INTERNAL_ERROR', 'Something went wrong. Please try again.');
}

export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction) {
  const appError = toAppError(err);
  const requestId = String(req.id ?? '');
  if (appError.status >= 500) logger.error({ err, requestId, path: req.path }, 'unhandled error');
  if (res.headersSent) return;
  res.status(appError.status).json({
    error: { code: appError.code, message: appError.message, details: appError.details, requestId },
  });
}

export function notFoundHandler(req: Request, res: Response) {
  res.status(404).json({ error: { code: 'NOT_FOUND', message: `No route for ${req.method} ${req.path}`, requestId: String(req.id ?? '') } });
}
