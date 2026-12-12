import type { NextFunction, Request, Response } from 'express';
import { createCsrfToken, requireCsrf } from './csrf';
import { getSessionCookie } from './sessions';
import type { SessionManager } from './sessions';
import { isApprovedAdminEmail } from '../adminAllowlist';
import type { AuthConfig, AuthenticatedRequest, AuthRole } from './types';

export function requireAuth(sessions: SessionManager, config: AuthConfig) {
  return async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
    const sessionToken = getSessionCookie(req);
    if (!sessionToken) {
      res.status(401).json({ error: 'authentication_required' });
      return;
    }
    try {
      const user = await sessions.validate(sessionToken);
      if (!user) {
        res.status(401).json({ error: 'authentication_required' });
        return;
      }
      req.authUser = user;
      req.sessionToken = sessionToken;
      req.csrfToken = createCsrfToken(sessionToken, config.sessionSecret);
      next();
    } catch {
      res.status(503).json({ error: 'authentication_unavailable' });
    }
  };
}

export function requireRole(role: AuthRole) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.authUser) {
      res.status(401).json({ error: 'authentication_required' });
      return;
    }
    if (req.authUser.role !== role) {
      res.status(403).json({ error: 'forbidden' });
      return;
    }
    if (role === 'admin' && !isApprovedAdminEmail(req.authUser.loginId)) {
      res.status(403).json({ error: 'forbidden' });
      return;
    }
    if (req.authUser.mustChangePassword) {
      res.status(403).json({ error: 'password_change_required' });
      return;
    }
    next();
  };
}

export { requireCsrf };

export function requireSameOriginRequest(req: Request, res: Response, next: NextFunction): void {
  const origin = req.get('origin');
  if (!origin) {
    next();
    return;
  }
  try {
    if (new URL(origin).host === req.get('host')) {
      next();
      return;
    }
  } catch {
    // Invalid Origin values are rejected below.
  }
  res.status(403).json({ error: 'origin_not_allowed' });
}
