/**
 * @file authRoutes.ts
 * @description Authentication and User Profile routes for SIDRA.
 * Supports:
 * - Phone number sign-in / registration
 * - Google account sign-in / registration
 * - Email & password registration / login
 * - Profile retrieval, display name / skip-interval updates, and avatar upload
 */

import bcrypt from 'bcryptjs';
import { Router, Response } from 'express';
import { AuthRequest, requireAuth, signAuthToken } from '../middleware/auth';
import { uploadCover } from '../middleware/upload';
import { User } from '../models/User';
import { ENV } from '../config/env';
import { limitAuthAttempts } from '../middleware/authRateLimit';
import { persistUploadedFile } from '../services/storageService';

const router = Router();

// These development-only endpoints do not verify identity. Never expose them
// in production or link them to an existing account.
router.use(['/phone', '/google'], (_req, res, next) => {
  if (!ENV.ENABLE_DEMO_AUTH) {
    res.status(503).json({ error: 'This sign-in method is unavailable until identity verification is configured.' });
    return;
  }
  next();
});

/**
 * POST /api/auth/phone
 * Signs in or creates an account using a phone number.
 */
router.post('/phone', async (req, res: Response) => {
  try {
    const { phone, displayName } = req.body as { phone?: string; displayName?: string };
    if (!phone || phone.trim().length < 6) {
      res.status(400).json({ error: 'Please provide a valid phone number.' });
      return;
    }

    const normalizedPhone = phone.trim();
    let user = await User.findOne({ phone: normalizedPhone });

    if (!user) {
      user = await User.create({
        phone: normalizedPhone,
        displayName: displayName?.trim() || `Listener ${normalizedPhone.slice(-4)}`,
        authProvider: 'phone',
      });
    }

    const token = signAuthToken(String(user._id));
    res.json({ token, user });
  } catch (error) {
    res.status(500).json({ error: 'Phone authentication failed.', details: String(error) });
  }
});

/**
 * POST /api/auth/google
 * Signs in or creates an account from Google Sign-In payload (email, googleId, displayName, avatarUrl).
 */
router.post('/google', async (req, res: Response) => {
  try {
    const { googleId, email, displayName, avatarUrl } = req.body as {
      googleId?: string;
      email?: string;
      displayName?: string;
      avatarUrl?: string;
    };

    if (!email || !googleId) {
      res.status(400).json({ error: 'Google email and googleId are required.' });
      return;
    }

    let user = await User.findOne({ googleId });

    if (!user) {
      if (await User.exists({ email: email.toLowerCase() })) {
        res.status(409).json({ error: 'This email already belongs to another account.' });
        return;
      }
      user = await User.create({
        googleId,
        email: email.toLowerCase(),
        displayName: displayName?.trim() || email.split('@')[0],
        avatarUrl: avatarUrl || '',
        authProvider: 'google',
      });
    }

    const token = signAuthToken(String(user._id));
    res.json({ token, user });
  } catch (error) {
    res.status(500).json({ error: 'Google authentication failed.', details: String(error) });
  }
});

/**
 * POST /api/auth/register
 * Registers a new user with email and password.
 */
router.post('/register', limitAuthAttempts, async (req, res: Response) => {
  try {
    const { email, password, displayName } = req.body as {
      email?: string;
      password?: string;
      displayName?: string;
    };

    if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
        typeof password !== 'string' || password.length < 8 || Buffer.byteLength(password, 'utf8') > 72) {
      res.status(400).json({ error: 'Enter a valid email and a password of at least 8 characters (maximum 72 bytes).' });
      return;
    }

    const normalizedEmail = email.trim().toLowerCase();
    const existing = await User.findOne({ email: normalizedEmail });
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.create({
      email: normalizedEmail,
      passwordHash,
      displayName: displayName?.trim() || normalizedEmail.split('@')[0],
      authProvider: 'email',
    });

    const token = signAuthToken(String(user._id));
    res.status(201).json({ token, user });
  } catch (error) {
    res.status(500).json({ error: 'Registration failed.', details: String(error) });
  }
});

/**
 * POST /api/auth/login
 * Logs in an existing user with email and password.
 */
router.post('/login', limitAuthAttempts, async (req, res: Response) => {
  try {
    const { email, password } = req.body as { email?: string; password?: string };
    if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    const user = await User.findOne({ email: email.trim().toLowerCase() }).select('+passwordHash');
    if (!user || !user.passwordHash) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const matches = await bcrypt.compare(password, user.passwordHash);
    if (!matches) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const token = signAuthToken(String(user._id));
    res.json({ token, user });
  } catch (error) {
    res.status(500).json({ error: 'Login failed.', details: String(error) });
  }
});

/**
 * GET /api/auth/me
 * Returns the authenticated user's profile.
 */
router.get('/me', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = await User.findById(req.userId);
    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    res.json({ user });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch profile.', details: String(error) });
  }
});

/**
 * PATCH /api/auth/profile
 * Updates display name or preferred skip interval (5s / 10s / 15s).
 */
router.patch('/profile', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { displayName, preferredSkipSeconds } = req.body as {
      displayName?: string;
      preferredSkipSeconds?: 5 | 10 | 15;
    };

    const updates: Record<string, unknown> = {};
    if (displayName?.trim()) updates.displayName = displayName.trim();
    if (preferredSkipSeconds && [5, 10, 15].includes(preferredSkipSeconds)) {
      updates.preferredSkipSeconds = preferredSkipSeconds;
    }

    const user = await User.findByIdAndUpdate(req.userId, updates, { new: true });
    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    res.json({ user });
  } catch (error) {
    res.status(500).json({ error: 'Failed to update profile.', details: String(error) });
  }
});

/**
 * POST /api/auth/avatar
 * Uploads a new profile avatar image.
 */
router.post(
  '/avatar',
  requireAuth,
  uploadCover.single('avatar'),
  async (req: AuthRequest, res: Response) => {
    try {
      if (!req.file) {
        res.status(400).json({ error: 'Avatar image file is required.' });
        return;
      }

      const avatarUrl = await persistUploadedFile(
        req.file.path,
        'covers',
        req.file.filename,
        req.file.mimetype
      );
      const user = await User.findByIdAndUpdate(req.userId, { avatarUrl }, { new: true });
      res.json({ user });
    } catch (error) {
      res.status(500).json({ error: 'Failed to upload avatar.', details: String(error) });
    }
  }
);

export default router;
