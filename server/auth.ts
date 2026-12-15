import crypto from 'crypto';
import type { Request, Response, NextFunction } from 'express';
import { db } from './db';
import type { UserRole } from '../src/types';

const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16
    ? process.env.SESSION_SECRET.trim()
    : crypto.randomBytes(32).toString('hex');

const TOKEN_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours session timeout

export interface AuthUserPayload {
  id: number;
  username: string;
  nama_lengkap: string;
  jabatan: string;
  role: UserRole;
  foto_profil: string;
}

export interface AuthenticatedRequest extends Request {
  user?: AuthUserPayload;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, originalHex] = parts;
  if (!salt || !originalHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const original = Buffer.from(originalHex, 'hex');
  if (derived.length !== original.length) return false;
  return crypto.timingSafeEqual(derived, original);
}

export function signSessionToken(user: AuthUserPayload): string {
  const payload = {
    uid: user.id,
    username: user.username,
    role: user.role,
    exp: Date.now() + TOKEN_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(
  token: string
): { uid: number; username: string; role: UserRole; exp: number } | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (!parsed || typeof parsed.uid !== 'number' || typeof parsed.exp !== 'number') {
      return null;
    }
    if (Date.now() > parsed.exp) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

// Login rate limiter (max 5 failed attempts in 15 minutes per IP + username)
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const MAX_LOGIN_ATTEMPTS = 5;
const failedAttempts = new Map<string, { count: number; resetAt: number }>();

export function getRateLimitKey(req: Request, username: string): string {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  return `${ip}:${username.toLowerCase()}`;
}

export function isLoginBlocked(key: string): { blocked: boolean; retryMinutes: number } {
  const rec = failedAttempts.get(key);
  if (!rec) return { blocked: false, retryMinutes: 0 };
  if (Date.now() > rec.resetAt) {
    failedAttempts.delete(key);
    return { blocked: false, retryMinutes: 0 };
  }
  if (rec.count >= MAX_LOGIN_ATTEMPTS) {
    return {
      blocked: true,
      retryMinutes: Math.max(1, Math.ceil((rec.resetAt - Date.now()) / 60000)),
    };
  }
  return { blocked: false, retryMinutes: 0 };
}

export function recordFailedLogin(key: string): void {
  const now = Date.now();
  const rec = failedAttempts.get(key);
  if (!rec || now > rec.resetAt) {
    failedAttempts.set(key, { count: 1, resetAt: now + LOGIN_WINDOW_MS });
  } else {
    rec.count += 1;
  }
}

export function clearFailedLogins(key: string): void {
  failedAttempts.delete(key);
}

export function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Sesi tidak ditemukan. Silakan masuk kembali.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  const decoded = verifySessionToken(token);
  if (!decoded) {
    res.status(401).json({ error: 'Sesi kedaluwarsa atau tidak valid. Silakan masuk ulang.' });
    return;
  }

  const user = db
    .prepare(
      `SELECT id, username, nama_lengkap, jabatan, role, foto_profil, is_active
       FROM pengguna WHERE id = ?`
    )
    .get(decoded.uid) as (AuthUserPayload & { is_active: number }) | undefined;

  if (!user || !user.is_active) {
    res.status(401).json({ error: 'Akun tidak aktif atau tidak ditemukan.' });
    return;
  }

  req.user = {
    id: user.id,
    username: user.username,
    nama_lengkap: user.nama_lengkap,
    jabatan: user.jabatan,
    role: user.role,
    foto_profil: user.foto_profil,
  };
  next();
}

export function requireRole(allowedRoles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Autentikasi diperlukan.' });
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      res.status(403).json({
        error: 'Akses ditolak. Peran akun Anda tidak memiliki izin untuk tindakan ini.',
      });
      return;
    }
    next();
  };
}

export function writeAuditLog(params: {
  user?: AuthUserPayload | null;
  username?: string;
  nama_lengkap?: string;
  role?: string;
  aksi: string;
  modul: string;
  entitas_kode?: string;
  deskripsi: string;
  ip_address?: string;
}): void {
  db.prepare(
    `INSERT INTO audit_log (user_id, username, nama_lengkap, role, aksi, modul, entitas_kode, deskripsi, ip_address)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    params.user?.id ?? null,
    params.user?.username ?? params.username ?? 'sistem',
    params.user?.nama_lengkap ?? params.nama_lengkap ?? 'Sistem',
    params.user?.role ?? params.role ?? 'guest',
    params.aksi,
    params.modul,
    params.entitas_kode ?? '',
    params.deskripsi,
    params.ip_address ?? ''
  );
}
