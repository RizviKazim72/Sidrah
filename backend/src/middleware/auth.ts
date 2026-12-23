/**
 * @file auth.ts
 * @description JWT authentication helpers and Express middleware for SIDRA.
 * Validates Bearer tokens from the mobile app and attaches `req.userId`.
 */

import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { ENV } from '../config/env';

export interface AuthRequest extends Request {
  userId?: string;
}

interface TokenPayload {
  userId: string;
}

/**
 * Signs a 30-day JWT for an authenticated SIDRA user.
 */
export function signAuthToken(userId: string): string {
  return jwt.sign({ userId }, ENV.JWT_SECRET, { expiresIn: '30d' });
}

/**
 * Express middleware that requires a valid Bearer JWT in the Authorization header.
 */
export function requireAuth(req: AuthRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }

  const token = authHeader.slice(7).trim();
  try {
    const decoded = jwt.verify(token, ENV.JWT_SECRET) as TokenPayload;
    req.userId = decoded.userId;
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired session token.' });
  }
}
