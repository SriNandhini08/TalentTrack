import { createHmac, timingSafeEqual } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import type { AuthConfig, AuthenticatedRequest } from './types';
import { getSessionCookie } from './sessions';

export function createCsrfToken(sessionToken: string, secret: string): string {
  return createHmac('sha256', secret)
    .update(`csrf:${sessionToken}`)
    .digest('base64url');
}

export function isValidCsrfToken(
  sessionToken: string,
  suppliedToken: string | undefined,
  secret: string,
): boolean {
  if (!suppliedToken || !/^[A-Za-z0-9_-]{43}$/.test(suppliedToken)) return false;
  const expectedToken = createCsrfToken(sessionToken, secret);
  return timingSafeEqual(Buffer.from(expectedToken), Buffer.from(suppliedToken));
}

export function requireCsrf(config: AuthConfig) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
      next();
      return;
    }

    const sessionToken = req.sessionToken ?? getSessionCookie(req);
    if (!sessionToken || !isValidCsrfToken(sessionToken, req.get('x-csrf-token'), config.sessionSecret)) {
      res.status(403).json({ error: 'csrf_validation_failed' });
      return;
    }
    next();
  };
}

export function requireSameOrigin(req: Request, res: Response): boolean {
  const origin = req.get('origin');
  if (!origin) return true;
  try {
    if (new URL(origin).host === req.get('host')) return true;
  } catch {
    // Invalid Origin values are rejected below.
  }
  res.status(403).json({ error: 'origin_not_allowed' });
  return false;
}
