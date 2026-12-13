import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import type { Role } from '@prisma/client';
import { env } from '../config/env.js';
import { prisma } from './prisma.js';

// Access token: short-lived JWT sent in the Authorization header. Stateless, so any
//   API replica can verify it without a shared session store (horizontal scaling).
// Refresh token: random value in an httpOnly cookie, stored hashed in the database,
//   rotated on every use and revocable (logout, deactivated user).

export interface AccessPayload {
  sub: string;
  role: Role;
  clientId: string | null;
  name: string;
}

export const REFRESH_COOKIE = 'et_refresh';

export function signAccessToken(payload: AccessPayload) {
  return jwt.sign(payload, env.JWT_ACCESS_SECRET, { expiresIn: `${env.ACCESS_TOKEN_TTL_MIN}m` });
}

export function verifyAccessToken(token: string): AccessPayload {
  return jwt.verify(token, env.JWT_ACCESS_SECRET) as AccessPayload;
}

const hash = (value: string) => crypto.createHmac('sha256', env.JWT_REFRESH_SECRET).update(value).digest('hex');

export async function issueRefreshToken(userId: string) {
  const raw = crypto.randomBytes(48).toString('base64url');
  const expiresAt = new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 86_400_000);
  await prisma.refreshToken.create({ data: { tokenHash: hash(raw), userId, expiresAt } });
  return { raw, expiresAt };
}

/** Returns the user id if the token is valid, and revokes it (rotation). */
export async function consumeRefreshToken(raw: string) {
  const record = await prisma.refreshToken.findUnique({ where: { tokenHash: hash(raw) } });
  if (!record || record.revokedAt || record.expiresAt < new Date()) {
    // Reuse of a revoked token suggests theft: revoke every session of that user.
    if (record?.revokedAt) {
      await prisma.refreshToken.updateMany({ where: { userId: record.userId, revokedAt: null }, data: { revokedAt: new Date() } });
    }
    return null;
  }
  await prisma.refreshToken.update({ where: { id: record.id }, data: { revokedAt: new Date() } });
  return record.userId;
}

export async function revokeRefreshToken(raw: string) {
  await prisma.refreshToken.updateMany({ where: { tokenHash: hash(raw), revokedAt: null }, data: { revokedAt: new Date() } });
}

export const refreshCookieOptions = () => ({
  httpOnly: true,
  secure: env.COOKIE_SECURE,
  sameSite: env.COOKIE_SAMESITE,
  path: '/api/auth',
  maxAge: env.REFRESH_TOKEN_TTL_DAYS * 86_400_000,
});
