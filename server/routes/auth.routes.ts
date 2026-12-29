import { Router } from 'express';
import jwt from 'jsonwebtoken';
import { db, PinServiceUnavailableError } from '../db';
import { config } from '../config';
import { DEFAULT_BUSINESS_LOGO_URL } from '../../src/types';
import {
  checkPinLockout,
  recordFailedPinAttempt,
  clearPinLockout,
  getClientIp,
  PinLockoutUnavailableError,
  requireSessionAuth,
  type AuthenticatedRequest,
} from '../middleware/auth';

const router = Router();

// Public branding endpoint (for PinScreen before login)
router.get('/branding', async (_req, res) => {
  try {
    const settings = await db.getSettings();
    return res.json({
      businessName: settings.businessName || 'Sunshine Dental Care',
      logoUrl: settings.logoUrl ?? DEFAULT_BUSINESS_LOGO_URL,
    });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to fetch branding', message: err.message });
  }
});

// Public login rate-limit status (so UI countdown survives page refresh)
router.get('/auth/login-status', async (req, res) => {
  const ip = getClientIp(req);
  try {
    const status = await checkPinLockout(ip);
    return res.json({
      locked: status.locked,
      remainingSeconds: status.remainingSeconds,
      remainingMinutes: status.remainingMinutes,
      lockedUntil: status.lockedUntil,
      attemptsRemaining: status.attemptsRemaining,
      maxAttempts: status.maxAttempts,
    });
  } catch (err) {
    if (err instanceof PinLockoutUnavailableError) {
      return res.status(503).json({
        error: 'Login Temporarily Unavailable',
        message: 'Security check failed. Please try again in a moment.',
      });
    }
    return res.status(503).json({
      error: 'Login Temporarily Unavailable',
      message: 'Security check failed. Please try again in a moment.',
    });
  }
});

// Login with PIN
router.post('/auth/login', async (req, res) => {
  const ip = getClientIp(req);

  // Check lockout before PIN verification (fail-closed if check fails)
  let lockout;
  try {
    lockout = await checkPinLockout(ip);
  } catch {
    return res.status(503).json({
      error: 'Login Temporarily Unavailable',
      message: 'Security check failed. Please try again in a moment.',
    });
  }

  if (lockout.locked) {
    res.setHeader('Retry-After', String(lockout.remainingSeconds));
    return res.status(429).json({
      error: 'Too Many Failed Attempts',
      message: `Too many failed login attempts. Try again in ${lockout.remainingMinutes} ${lockout.remainingMinutes === 1 ? 'minute' : 'minutes'}.`,
      locked: true,
      remainingSeconds: lockout.remainingSeconds,
      remainingMinutes: lockout.remainingMinutes,
      lockedUntil: lockout.lockedUntil,
      attemptsRemaining: 0,
      maxAttempts: lockout.maxAttempts,
    });
  }

  const { pin } = req.body;
  if (!pin || typeof pin !== 'string' || !/^\d{6}$/.test(pin)) {
    return res.status(400).json({ error: 'PIN Required', message: 'A valid 6-digit PIN is required.' });
  }

  try {
    let isMatch = false;
    try {
      isMatch = await db.verifyPinDb(pin);
    } catch (err) {
      if (err instanceof PinServiceUnavailableError) {
        return res.status(503).json({
          error: 'Login Temporarily Unavailable',
          message: 'Security check failed. Please try again in a moment.',
        });
      }
      return res.status(503).json({
        error: 'Login Temporarily Unavailable',
        message: 'Security check failed. Please try again in a moment.',
      });
    }

    if (!isMatch) {
      const status = await recordFailedPinAttempt(ip);
      if (status.locked) {
        res.setHeader('Retry-After', String(status.remainingSeconds));
        return res.status(429).json({
          error: 'Too Many Failed Attempts',
          message: 'Too many failed login attempts. Locked for 3 minutes.',
          locked: true,
          remainingSeconds: status.remainingSeconds,
          remainingMinutes: status.remainingMinutes,
          lockedUntil: status.lockedUntil,
          attemptsRemaining: 0,
          maxAttempts: status.maxAttempts,
        });
      }

      return res.status(401).json({
        error: 'Invalid PIN',
        message: `Incorrect PIN. ${status.attemptsRemaining} ${status.attemptsRemaining === 1 ? 'attempt' : 'attempts'} remaining.`,
        locked: false,
        attemptsRemaining: status.attemptsRemaining,
        maxAttempts: status.maxAttempts,
      });
    }

    // Success
    await clearPinLockout(ip);
    const settings = await db.getSettings();
    const token = jwt.sign(
      { role: 'admin', authenticated: true },
      config.jwtSecret,
      { expiresIn: '7d' }
    );

    return res.json({
      success: true,
      token,
      businessName: settings.businessName,
      logoUrl: settings.logoUrl ?? DEFAULT_BUSINESS_LOGO_URL,
    });
  } catch (err: any) {
    if (err instanceof PinLockoutUnavailableError || err instanceof PinServiceUnavailableError) {
      return res.status(503).json({
        error: 'Login Temporarily Unavailable',
        message: 'Security check failed. Please try again in a moment.',
      });
    }
    return res.status(500).json({ error: 'Login error', message: err.message });
  }
});

// Check Session
router.get('/auth/check', requireSessionAuth, async (req: AuthenticatedRequest, res) => {
  return res.json({
    authenticated: true,
    user: req.user,
  });
});

// Logout
router.post('/auth/logout', (_req, res) => {
  return res.json({ success: true, message: 'Logged out successfully.' });
});

// Change PIN
router.post('/auth/change-pin', requireSessionAuth, async (req, res) => {
  const { currentPin, newPin } = req.body;
  if (!currentPin || typeof currentPin !== 'string') {
    return res.status(400).json({ error: 'Current PIN Required', message: 'Current PIN is required.' });
  }
  if (!newPin || typeof newPin !== 'string' || newPin.length !== 6 || !/^\d+$/.test(newPin)) {
    return res.status(400).json({ error: 'Invalid PIN', message: 'New PIN must be exactly 6 digits.' });
  }

  try {
    const updated = await db.changePinDb(currentPin, newPin);

    if (!updated) {
      return res.status(400).json({ error: 'Incorrect PIN', message: 'Current PIN is incorrect.' });
    }

    return res.json({ success: true, message: 'PIN updated successfully.' });
  } catch (err: any) {
    if (err instanceof PinServiceUnavailableError) {
      return res.status(503).json({
        error: 'PIN Change Unavailable',
        message: 'Security service unavailable. Please try again in a moment.',
      });
    }
    return res.status(500).json({ error: 'Failed to change PIN', message: err.message });
  }
});

export default router;
