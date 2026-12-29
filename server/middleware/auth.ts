import type { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../config';
import { db, getSupabase, hashKey, type ApiKeyRecord } from '../db';
import { isCloudflareRuntime } from '../runtime';

export interface AuthenticatedRequest extends Request {
  user?: { role: string; authenticated: boolean };
  apiKey?: ApiKeyRecord;
  authOrigin?: 'crm_manual' | 'make_automated';
  isManualOwnerAction?: boolean;
}

// ─── Brute force protection for PIN login (5 failed attempts -> 3 minute lockout) ───
export const LOGIN_MAX_ATTEMPTS = 5;
export const LOGIN_LOCKOUT_MS = 3 * 60 * 1000; // 3 minutes
const ATTEMPT_WINDOW_MS = 15 * 60 * 1000; // reset stale failures after 15 minutes
const MAX_TRACKED_IPS = 10000;

export class PinLockoutUnavailableError extends Error {
  constructor(message = 'PIN lockout storage is unavailable.') {
    super(message);
    this.name = 'PinLockoutUnavailableError';
  }
}

interface LockoutTracker {
  failedAttempts: number;
  lastAttemptAt: number;
  lockedUntil?: number;
}

export interface PinLockoutStatus {
  locked: boolean;
  remainingSeconds: number;
  remainingMinutes: number;
  lockedUntil?: number;
  failedAttempts: number;
  attemptsRemaining: number;
  maxAttempts: number;
}

// Local dev fallback only (when no Supabase client is configured and not on Cloudflare)
const ipLockouts = new Map<string, LockoutTracker>();

export function getClientIp(req: Request): string {
  if (isCloudflareRuntime()) {
    const cfIp = req.headers['cf-connecting-ip'];
    const value = Array.isArray(cfIp) ? cfIp[0] : cfIp;
    if (value && typeof value === 'string' && value.trim()) {
      return value.trim().slice(0, 64);
    }
  }
  const raw = req.ip || req.socket?.remoteAddress || 'unknown';
  return raw.replace(/^::ffff:/, '').trim() || 'unknown';
}

function buildStatus(failedAttempts: number, lockedUntilMs?: number): PinLockoutStatus {
  const now = Date.now();
  if (lockedUntilMs !== undefined && now < lockedUntilMs) {
    const remainingMs = lockedUntilMs - now;
    return {
      locked: true,
      remainingSeconds: Math.ceil(remainingMs / 1000),
      remainingMinutes: Math.ceil(remainingMs / 60000),
      lockedUntil: lockedUntilMs,
      failedAttempts,
      attemptsRemaining: 0,
      maxAttempts: LOGIN_MAX_ATTEMPTS,
    };
  }
  return {
    locked: false,
    remainingSeconds: 0,
    remainingMinutes: 0,
    failedAttempts,
    attemptsRemaining: Math.max(0, LOGIN_MAX_ATTEMPTS - failedAttempts),
    maxAttempts: LOGIN_MAX_ATTEMPTS,
  };
}

function pruneExpiredLockouts(now: number) {
  if (ipLockouts.size < MAX_TRACKED_IPS) return;
  for (const [key, tracker] of ipLockouts.entries()) {
    const lockoutExpired = tracker.lockedUntil !== undefined && now >= tracker.lockedUntil;
    const windowExpired = tracker.lockedUntil === undefined && now - tracker.lastAttemptAt > ATTEMPT_WINDOW_MS;
    if (lockoutExpired || windowExpired) {
      ipLockouts.delete(key);
    }
  }
}

function checkPinLockoutLocal(ip: string): PinLockoutStatus {
  const now = Date.now();
  const tracker = ipLockouts.get(ip);

  if (!tracker) return buildStatus(0);

  if (tracker.lockedUntil !== undefined) {
    if (now < tracker.lockedUntil) {
      return buildStatus(tracker.failedAttempts, tracker.lockedUntil);
    }
    ipLockouts.delete(ip);
    return buildStatus(0);
  }

  if (now - tracker.lastAttemptAt > ATTEMPT_WINDOW_MS) {
    ipLockouts.delete(ip);
    return buildStatus(0);
  }

  return buildStatus(tracker.failedAttempts);
}

function recordFailedPinAttemptLocal(ip: string): PinLockoutStatus {
  const now = Date.now();
  pruneExpiredLockouts(now);

  const current = checkPinLockoutLocal(ip);
  if (current.locked) return current;

  const failedAttempts = current.failedAttempts + 1;
  const tracker: LockoutTracker = {
    failedAttempts,
    lastAttemptAt: now,
  };

  if (failedAttempts >= LOGIN_MAX_ATTEMPTS) {
    tracker.lockedUntil = now + LOGIN_LOCKOUT_MS;
    ipLockouts.set(ip, tracker);
    console.warn(`[Security] IP ${ip} locked out for 3 minutes after ${LOGIN_MAX_ATTEMPTS} failed PIN attempts.`);
    return buildStatus(failedAttempts, tracker.lockedUntil);
  }

  ipLockouts.set(ip, tracker);
  return buildStatus(failedAttempts);
}

export async function checkPinLockout(ip: string): Promise<PinLockoutStatus> {
  if (getSupabase()) {
    try {
      const row = await db.checkPinLockoutDb(ip, ATTEMPT_WINDOW_MS);
      const lockedUntilMs = row.lockedUntil ? Date.parse(row.lockedUntil) : undefined;
      return buildStatus(row.failedAttempts, Number.isFinite(lockedUntilMs) ? lockedUntilMs : undefined);
    } catch (err) {
      console.error('[Security] Persistent PIN lockout check failed:', err);
      throw new PinLockoutUnavailableError('Unable to verify login lockout status.');
    }
  }

  if (isCloudflareRuntime()) {
    throw new PinLockoutUnavailableError('Persistent lockout storage is not configured.');
  }

  return checkPinLockoutLocal(ip);
}

export async function recordFailedPinAttempt(ip: string): Promise<PinLockoutStatus> {
  if (getSupabase()) {
    try {
      const row = await db.recordFailedPinAttemptDb(
        ip,
        LOGIN_MAX_ATTEMPTS,
        LOGIN_LOCKOUT_MS,
        ATTEMPT_WINDOW_MS,
      );
      const lockedUntilMs = row.lockedUntil ? Date.parse(row.lockedUntil) : undefined;
      if (lockedUntilMs && Date.now() < lockedUntilMs) {
        console.warn(`[Security] IP ${ip} locked out for 3 minutes after ${LOGIN_MAX_ATTEMPTS} failed PIN attempts.`);
      }
      return buildStatus(row.failedAttempts, Number.isFinite(lockedUntilMs) ? lockedUntilMs : undefined);
    } catch (err) {
      console.error('[Security] Persistent PIN lockout update failed:', err);
      throw new PinLockoutUnavailableError('Unable to update login lockout status.');
    }
  }

  if (isCloudflareRuntime()) {
    throw new PinLockoutUnavailableError('Persistent lockout storage is not configured.');
  }

  return recordFailedPinAttemptLocal(ip);
}

export async function clearPinLockout(ip: string): Promise<void> {
  if (getSupabase()) {
    try {
      await db.clearPinLockoutDb(ip);
    } catch (err) {
      console.error('[Security] Failed to clear persistent PIN lockout:', err);
    }
    return;
  }
  ipLockouts.delete(ip);
}

// ─── API Key Authentication Middleware ───
export function requireApiKey(requiredScopes: string[] = ['all']) {
  return async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    let rawKey = req.headers['x-api-key'] as string | undefined;

    if (!rawKey) {
      const authHeader = req.headers['authorization'];
      if (authHeader && authHeader.startsWith('Bearer oli_')) {
        rawKey = authHeader.substring(7).trim();
      }
    }

    const ip = getClientIp(req);

    if (!rawKey) {
      return res.status(401).json({
        error: 'Missing API Key',
        message: 'Provide your API key in the X-API-Key header or Bearer header.',
      });
    }

    const keyHash = hashKey(rawKey);
    const keyRecord = await db.findApiKeyByHash(keyHash);

    if (!keyRecord) {
      await db.logApiKeyActivity({
        id: `log-${Date.now()}`,
        endpoint: req.originalUrl,
        method: req.method,
        statusCode: 401,
        action: 'auth_failed_invalid_key',
        ipAddress: ip,
        createdAt: new Date().toISOString(),
      });
      return res.status(401).json({
        error: 'Invalid API Key',
        message: 'The provided API key does not exist or has been revoked.',
      });
    }

    if (!keyRecord.isActive) {
      await db.logApiKeyActivity({
        id: `log-${Date.now()}`,
        apiKeyId: keyRecord.id,
        endpoint: req.originalUrl,
        method: req.method,
        statusCode: 403,
        action: 'auth_failed_inactive_key',
        ipAddress: ip,
        createdAt: new Date().toISOString(),
      });
      return res.status(403).json({
        error: 'Inactive API Key',
        message: 'This API key has been disabled.',
      });
    }

    // Check scopes
    const hasScope =
      keyRecord.scopes.includes('all') ||
      requiredScopes.some(s => keyRecord.scopes.includes(s));

    if (!hasScope) {
      await db.logApiKeyActivity({
        id: `log-${Date.now()}`,
        apiKeyId: keyRecord.id,
        endpoint: req.originalUrl,
        method: req.method,
        statusCode: 403,
        action: 'auth_failed_insufficient_scope',
        ipAddress: ip,
        payloadSummary: `Required: ${requiredScopes.join(', ')} | Has: ${keyRecord.scopes.join(', ')}`,
        createdAt: new Date().toISOString(),
      });
      return res.status(403).json({
        error: 'Insufficient Permissions',
        message: `API key requires one of the following scopes: [${requiredScopes.join(', ')}]. Key has: [${keyRecord.scopes.join(', ')}].`,
      });
    }

    // Success
    req.apiKey = keyRecord;
    req.authOrigin = 'make_automated';
    req.isManualOwnerAction = false;
    db.updateApiKeyUsage(keyRecord.id).catch(() => {});
    db.logApiKeyActivity({
      id: `log-${Date.now()}`,
      apiKeyId: keyRecord.id,
      endpoint: req.originalUrl,
      method: req.method,
      statusCode: 200,
      action: `${req.method}_${req.baseUrl || req.path}`,
      ipAddress: ip,
      createdAt: new Date().toISOString(),
    }).catch(() => {});

    next();
  };
}

// ─── Session Auth Middleware (for Dashboard JWT) ───
export function requireSessionAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers['authorization'];
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized', message: 'No session token provided.' });
  }

  const token = authHeader.substring(7).trim();
  try {
    const decoded = jwt.verify(token, config.jwtSecret) as { role: string; authenticated: boolean };
    req.user = decoded;
    req.authOrigin = 'crm_manual';
    req.isManualOwnerAction = true;
    next();
  } catch {
    return res.status(401).json({ error: 'Unauthorized', message: 'Invalid or expired session token.' });
  }
}

// ─── Any Auth (Session OR API Key) ───
export function requireAnyAuth(requiredScopes: string[] = ['all']) {
  return async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    // 1. Try session auth first (owner in CRM UI)
    const authHeader = req.headers['authorization'];
    if (authHeader && authHeader.startsWith('Bearer ') && !authHeader.startsWith('Bearer oli_')) {
      const token = authHeader.substring(7).trim();
      try {
        const decoded = jwt.verify(token, config.jwtSecret) as { role: string; authenticated: boolean };
        req.user = decoded;
        req.authOrigin = 'crm_manual';
        req.isManualOwnerAction = true;
        return next();
      } catch {
        // Fall through to API key check
      }
    }

    // 2. Try API key auth (Make.com or external integration)
    return requireApiKey(requiredScopes)(req, res, next);
  };
}
