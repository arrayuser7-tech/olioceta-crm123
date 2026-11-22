import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { db } from '../db';
import { config } from '../config';
import {
  checkPinLockout,
  recordFailedPinAttempt,
  clearPinLockout,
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
      logoUrl: settings.logoUrl || null,
    });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to fetch branding', message: err.message });
  }
});

// Login with PIN
router.post('/auth/login', async (req, res) => {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const { pin } = req.body;

  if (!pin || typeof pin !== 'string') {
    return res.status(400).json({ error: 'PIN Required', message: 'A 6-digit PIN is required.' });
  }

  // Check lockout
  const lockout = checkPinLockout(ip);
  if (lockout.locked) {
    return res.status(429).json({
      error: 'Account Temporarily Locked',
      message: `Too many failed attempts. Try again in ${lockout.remainingMinutes} minutes.`,
    });
  }

  try {
    const settings = await db.getSettings();
    let isMatch = false;

    if (settings.pinHash) {
      isMatch = await bcrypt.compare(pin, settings.pinHash);
    } else if (settings.pin) {
      isMatch = pin === settings.pin;
    }

    if (!isMatch) {
      recordFailedPinAttempt(ip);
      return res.status(401).json({
        error: 'Invalid PIN',
        message: 'The PIN entered is incorrect.',
      });
    }

    // Success
    clearPinLockout(ip);
    const token = jwt.sign(
      { role: 'admin', authenticated: true },
      config.jwtSecret,
      { expiresIn: '7d' }
    );

    return res.json({
      success: true,
      token,
      businessName: settings.businessName,
      logoUrl: settings.logoUrl,
    });
  } catch (err: any) {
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
    const settings = await db.getSettings();
    const isMatch = settings.pinHash
      ? await bcrypt.compare(currentPin, settings.pinHash)
      : currentPin === settings.pin;

    if (!isMatch) {
      return res.status(400).json({ error: 'Incorrect PIN', message: 'Current PIN is incorrect.' });
    }

    const newPinHash = await bcrypt.hash(newPin, 10);
    await db.updateSettings({ pinHash: newPinHash });

    return res.json({ success: true, message: 'PIN updated successfully.' });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to change PIN', message: err.message });
  }
});

export default router;
