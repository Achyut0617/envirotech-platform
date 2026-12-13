import type { NextFunction, Request, Response } from 'express';
import { forbidden, unauthorized } from '../lib/errors.js';
import { can, type Permission } from '../lib/permissions.js';
import { verifyAccessToken, type AccessPayload } from '../lib/tokens.js';

export function authenticate(req: Request, _res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) return next(unauthorized());
  try {
    req.user = verifyAccessToken(header.slice(7));
    next();
  } catch {
    next(unauthorized('Your session has expired, please sign in again'));
  }
}

export const requirePermission =
  (...permissions: Permission[]) =>
  (req: Request, _res: Response, next: NextFunction) => {
    const user = req.user;
    if (!user) return next(unauthorized());
    if (!permissions.every((p) => can(user.role, p))) return next(forbidden());
    next();
  };

/** The signed-in user (route must be behind `authenticate`). */
export function currentUser(req: Request): AccessPayload {
  if (!req.user) throw unauthorized();
  return req.user;
}

/**
 * Prisma `where` fragment that limits CLIENT users to their own company's records.
 * Staff roles get an empty filter (see everything).
 */
export function clientScope(req: Request): { clientId?: string } {
  const user = currentUser(req);
  if (user.role !== 'CLIENT') return {};
  if (!user.clientId) throw forbidden('Your account is not linked to a client');
  return { clientId: user.clientId };
}
