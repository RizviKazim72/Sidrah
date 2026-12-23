import { NextFunction, Request, Response } from 'express';

// A bounded, per-process safeguard. Deployments with multiple instances should
// also enforce rate limits at the trusted edge.
const attempts = new Map<string, { count: number; reset: number }>();
const windowMs = 15 * 60 * 1000;

export function limitAuthAttempts(req: Request, res: Response, next: NextFunction): void {
  const key = req.ip || req.socket.remoteAddress || 'unknown';
  const now = Date.now();
  let entry = attempts.get(key);
  if (!entry || entry.reset <= now) {
    if (attempts.size >= 10000) {
      for (const [ip, value] of attempts) if (value.reset <= now) attempts.delete(ip);
      if (attempts.size >= 10000) {
        res.status(429).json({ error: 'Too many sign-in attempts. Try again later.' });
        return;
      }
    }
    entry = { count: 0, reset: now + windowMs };
    attempts.set(key, entry);
  }
  entry.count++;
  if (entry.count > 30) {
    res.setHeader('Retry-After', String(Math.ceil((entry.reset - now) / 1000)));
    res.status(429).json({ error: 'Too many sign-in attempts. Try again later.' });
    return;
  }
  next();
}
