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

// ─── Brute force protection for PIN login ───
interface LockoutTracker {
  failedAttempts: number;
  lockedUntil?: number;
}
const ipLockouts = new Map<string, LockoutTracker>();

export function checkPinLockout(ip: string): { locked: boolean; remainingMinutes?: number } {
  const tracker = ipLockouts.get(ip);
  if (!tracker) return { locked: false };

  if (tracker.lockedUntil && Date.now() < tracker.lockedUntil) {
    const remainingMs = tracker.lockedUntil - Date.now();
    return { locked: true, remainingMinutes: Math.ceil(remainingMs / 60000) };
  }

  if (tracker.lockedUntil && Date.now() >= tracker.lockedUntil) {
    ipLockouts.delete(ip);
  }
  return { locked: false };
}

export function recordFailedPinAttempt(ip: string) {
  const tracker = ipLockouts.get(ip) || { failedAttempts: 0 };
  tracker.failedAttempts++;
  if (tracker.failedAttempts >= 5) {
    tracker.lockedUntil = Date.now() + 15 * 60 * 1000; // 15 minutes lockout
    console.warn(`[Security] IP ${ip} locked out after 5 failed PIN attempts.`);
  }
  ipLockouts.set(ip, tracker);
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
