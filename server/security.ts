import crypto from 'node:crypto';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import type { Request, Response, NextFunction } from 'express';
import { db } from './db.ts';

// Ephemeral in-memory fallback when JWT_SECRET is not set in environment (never hardcoded)
const EPHEMERAL_SECRET = crypto.randomBytes(32).toString('hex');

function getJwtSecret(): string {
  return process.env.JWT_SECRET && process.env.JWT_SECRET.trim().length >= 16
    ? process.env.JWT_SECRET.trim()
    : EPHEMERAL_SECRET;
}

export interface AuthPayload {
  sub: number;
  email: string;
  role: 'farmer' | 'admin';
  type: 'access' | 'refresh';
}

export interface AuthenticatedRequest extends Request {
  user?: {
    id: number;
    email: string;
    role: 'farmer' | 'admin';
    full_name: string;
    state: string;
    district: string;
    village: string;
  };
}

export function hashPassword(password: string): string {
  return bcrypt.hashSync(password, 10);
}

export function verifyPassword(password: string, hash: string): boolean {
  return bcrypt.compareSync(password, hash);
}

export function signAccessToken(user: { id: number; email: string; role: 'farmer' | 'admin' }): string {
  return jwt.sign(
    { sub: user.id, email: user.email, role: user.role, type: 'access' },
    getJwtSecret(),
    { expiresIn: '2h' }
  );
}

export function signRefreshToken(user: { id: number; email: string; role: 'farmer' | 'admin' }): string {
  return jwt.sign(
    { sub: user.id, email: user.email, role: user.role, type: 'refresh' },
    getJwtSecret(),
    { expiresIn: '7d' }
  );
}

export function verifyToken(token: string): AuthPayload {
  const decoded = jwt.verify(token, getJwtSecret()) as unknown as AuthPayload;
  return decoded;
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Missing Bearer token.' });
    return;
  }

  const token = authHeader.slice(7).trim();
  try {
    const payload = verifyToken(token);
    if (payload.type !== 'access') {
      res.status(401).json({ error: 'Invalid token type.' });
      return;
    }
    const row = db
      .prepare('SELECT id, email, role, full_name, state, district, village, is_active FROM users WHERE id = ?')
      .get(payload.sub) as
      | {
          id: number;
          email: string;
          role: 'farmer' | 'admin';
          full_name: string;
          state: string;
          district: string;
          village: string;
          is_active: number;
        }
      | undefined;

    if (!row || row.is_active !== 1) {
      res.status(401).json({ error: 'Account inactive or not found.' });
      return;
    }

    req.user = {
      id: row.id,
      email: row.email,
      role: row.role,
      full_name: row.full_name,
      state: row.state,
      district: row.district,
      village: row.village,
    };
    next();
  } catch {
    res.status(401).json({ error: 'Session expired or invalid token.' });
  }
}

export function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  if (!req.user || req.user.role !== 'admin') {
    res.status(403).json({ error: 'Administrator privileges required.' });
    return;
  }
  next();
}

// Simple sliding-window rate limiter per IP
const rateBuckets = new Map<string, number[]>();

export function rateLimit(maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const key = `${req.ip || 'local'}:${req.baseUrl}${req.path}`;
    const now = Date.now();
    const hits = (rateBuckets.get(key) || []).filter((ts) => now - ts < windowMs);
    if (hits.length >= maxRequests) {
      res.status(429).json({ error: 'Too many requests. Please wait a moment and try again.' });
      return;
    }
    hits.push(now);
    rateBuckets.set(key, hits);
    next();
  };
}

export function isAllowedImageMime(mime: string): boolean {
  return ['image/jpeg', 'image/png', 'image/webp'].includes(mime.toLowerCase());
}

export function isAllowedDocumentMime(mime: string, originalName: string): boolean {
  const lowerName = originalName.toLowerCase();
  const allowedMimes = [
    'text/plain',
    'text/markdown',
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  ];
  const allowedExts = ['.txt', '.md', '.pdf', '.docx'];
  return allowedMimes.includes(mime.toLowerCase()) || allowedExts.some((ext) => lowerName.endsWith(ext));
}

export function sanitizeFilename(name: string): string {
  return path.basename(name).replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 100);
}
