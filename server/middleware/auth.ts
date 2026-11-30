import type { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../config';
import { db, hashKey, type ApiKeyRecord } from '../db';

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

const ipLockouts = new Map<string, LockoutTracker>();

export function getClientIp(req: Request): string {
  const raw = req.ip || req.socket.remoteAddress || 'unknown';
  return raw.replace(/^::ffff:/, '').trim() || 'unknown';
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

export function checkPinLockout(ip: string): PinLockoutStatus {
  const now = Date.now();
  const tracker = ipLockouts.get(ip);

  if (!tracker) {
    return {
      locked: false,
      remainingSeconds: 0,
      remainingMinutes: 0,
      failedAttempts: 0,
      attemptsRemaining: LOGIN_MAX_ATTEMPTS,
      maxAttempts: LOGIN_MAX_ATTEMPTS,
    };
  }

  if (tracker.lockedUntil !== undefined) {
    if (now < tracker.lockedUntil) {
      const remainingMs = tracker.lockedUntil - now;
      return {
        locked: true,
        remainingSeconds: Math.ceil(remainingMs / 1000),
        remainingMinutes: Math.ceil(remainingMs / 60000),
        lockedUntil: tracker.lockedUntil,
        failedAttempts: tracker.failedAttempts,
        attemptsRemaining: 0,
        maxAttempts: LOGIN_MAX_ATTEMPTS,
      };
    }
    ipLockouts.delete(ip);
    return {
      locked: false,
      remainingSeconds: 0,
      remainingMinutes: 0,
      failedAttempts: 0,
      attemptsRemaining: LOGIN_MAX_ATTEMPTS,
      maxAttempts: LOGIN_MAX_ATTEMPTS,
    };
  }

  if (now - tracker.lastAttemptAt > ATTEMPT_WINDOW_MS) {
    ipLockouts.delete(ip);
    return {
      locked: false,
      remainingSeconds: 0,
      remainingMinutes: 0,
      failedAttempts: 0,
      attemptsRemaining: LOGIN_MAX_ATTEMPTS,
      maxAttempts: LOGIN_MAX_ATTEMPTS,
    };
  }

  return {
    locked: false,
    remainingSeconds: 0,
    remainingMinutes: 0,
    failedAttempts: tracker.failedAttempts,
    attemptsRemaining: Math.max(0, LOGIN_MAX_ATTEMPTS - tracker.failedAttempts),
    maxAttempts: LOGIN_MAX_ATTEMPTS,
  };
}

export function recordFailedPinAttempt(ip: string): PinLockoutStatus {
  const now = Date.now();
  pruneExpiredLockouts(now);

  const current = checkPinLockout(ip);
  if (current.locked) {
    return current;
  }

  const failedAttempts = current.failedAttempts + 1;
  const tracker: LockoutTracker = {
    failedAttempts,
    lastAttemptAt: now,
  };

  if (failedAttempts >= LOGIN_MAX_ATTEMPTS) {
    tracker.lockedUntil = now + LOGIN_LOCKOUT_MS;
    ipLockouts.set(ip, tracker);
    console.warn(`[Security] IP ${ip} locked out for 3 minutes after ${LOGIN_MAX_ATTEMPTS} failed PIN attempts.`);
    return {
      locked: true,
      remainingSeconds: Math.ceil(LOGIN_LOCKOUT_MS / 1000),
      remainingMinutes: Math.ceil(LOGIN_LOCKOUT_MS / 60000),
      lockedUntil: tracker.lockedUntil,
      failedAttempts,
      attemptsRemaining: 0,
      maxAttempts: LOGIN_MAX_ATTEMPTS,
    };
  }

  ipLockouts.set(ip, tracker);
  return {
    locked: false,
    remainingSeconds: 0,
    remainingMinutes: 0,
    failedAttempts,
    attemptsRemaining: LOGIN_MAX_ATTEMPTS - failedAttempts,
    maxAttempts: LOGIN_MAX_ATTEMPTS,
  };
}

export function clearPinLockout(ip: string) {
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

    const ip = req.ip || req.socket.remoteAddress || 'unknown';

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
