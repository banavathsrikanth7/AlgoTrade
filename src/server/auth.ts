import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { adminAuth } from '../lib/firebase-admin.ts';
import {
  findUserById,
  findUserByUid,
  upsertFirebaseUser,
  type DbUser,
} from '../db/repository.ts';

// Runtime JWT secret: prefer env var, fallback to cryptographically random in-memory secret
const JWT_SECRET =
  process.env.JWT_SECRET && process.env.JWT_SECRET.length >= 16
    ? process.env.JWT_SECRET
    : crypto.randomBytes(32).toString('hex');

export interface AuthRequest extends Request {
  dbUser?: DbUser;
  authProvider?: 'firebase' | 'jwt';
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export function signJwtToken(user: DbUser): string {
  return jwt.sign(
    {
      sub: String(user.id),
      uid: user.uid,
      email: user.email,
      role: user.role,
    },
    JWT_SECRET,
    { expiresIn: '24h' }
  );
}

export function sanitizeUser(user: DbUser) {
  return {
    id: user.id,
    uid: user.uid,
    email: user.email,
    fullName: user.fullName,
    role: user.role,
    riskProfile: user.riskProfile,
    defaultCapital: user.defaultCapital,
    commissionBps: user.commissionBps,
    createdAt: user.createdAt,
  };
}

async function resolveBearerUser(
  token: string
): Promise<{ user: DbUser; provider: 'firebase' | 'jwt' } | null> {
  // 1. Try server-signed JWT first (fast local verification)
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as { sub?: string; uid?: string };
    if (decoded.sub) {
      const user = await findUserById(Number(decoded.sub));
      if (user) return { user, provider: 'jwt' };
    }
  } catch {
    // Fall through to Firebase ID Token verification
  }

  // 2. Verify Firebase ID Token via Firebase Admin SDK
  try {
    const decodedFb = await adminAuth.verifyIdToken(token);
    let user = await findUserByUid(decodedFb.uid);
    if (!user) {
      user = await upsertFirebaseUser(
        decodedFb.uid,
        decodedFb.email || `${decodedFb.uid}@algotrade.local`,
        decodedFb.name || decodedFb.email?.split('@')[0] || 'Quant Analyst'
      );
    }
    return { user, provider: 'firebase' };
  } catch {
    return null;
  }
}

export async function requireAuth(req: AuthRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required. Please sign in.' });
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    return res.status(401).json({ error: 'Authentication token is empty.' });
  }

  try {
    const resolved = await resolveBearerUser(token);
    if (!resolved) {
      return res.status(401).json({ error: 'Invalid or expired authentication token.' });
    }
    req.dbUser = resolved.user;
    req.authProvider = resolved.provider;
    next();
  } catch (err) {
    console.error('Auth middleware error:', err);
    return res.status(500).json({ error: 'Authentication service temporarily unavailable.' });
  }
}

export async function optionalAuth(req: AuthRequest, _res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice('Bearer '.length).trim();
    if (token) {
      try {
        const resolved = await resolveBearerUser(token);
        if (resolved) {
          req.dbUser = resolved.user;
          req.authProvider = resolved.provider;
        }
      } catch {
        // Ignore optional auth failures
      }
    }
  }
  next();
}
