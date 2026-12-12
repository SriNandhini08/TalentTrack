import { Router } from 'express';
import type { Request, Response } from 'express';
import { requireCsrf } from './csrf';
import { requireAuth, requireSameOriginRequest } from './middleware';
import { createRateLimitMiddleware, type RateLimitOptions } from './rateLimit';
import {
  AuthService,
  AuthServiceError,
  isValidLoginId,
  normalizeAdminEmail,
  normalizeStudentId,
} from './service';
import type { AuthConfig, AuthRepository, AuthenticatedRequest } from './types';

export interface AuthRouterOptions {
  rateLimit?: RateLimitOptions;
  service?: ConstructorParameters<typeof AuthService>[2];
}

function handleError(error: unknown, res: Response): void {
  if (error instanceof AuthServiceError) {
    const status = error.code === 'invalid_credentials'
      ? 401
      : error.code === 'authentication_required'
        ? 401
        : error.code === 'current_password_incorrect'
          ? 401
          : error.code === 'invalid_new_password'
            ? 400
            : 503;
    res.status(status).json({ error: error.code });
    return;
  }
  res.status(503).json({ error: 'authentication_unavailable' });
}

function validString(value: unknown): value is string {
  return typeof value === 'string';
}

export function createAuthRouter(
  repository: AuthRepository,
  config: AuthConfig,
  options: AuthRouterOptions = {},
): Router {
  const router = Router();
  const service = new AuthService(repository, config, options.service);
  const authenticate = requireAuth(service.sessions, config);
  const requireAuthenticatedWriteCsrf = requireCsrf(config);
  const loginRateLimit = createRateLimitMiddleware(options.rateLimit);

  router.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  router.post(
    '/api/auth/admin/login',
    requireSameOriginRequest,
    loginRateLimit,
    async (req: Request, res: Response) => {
      const email = req.body?.email;
      const password = req.body?.password;
      if (
        !validString(email)
        || !validString(password)
        || !isValidLoginId(normalizeAdminEmail(email))
        || password.length === 0
        || password.length > 1024
      ) {
        res.status(400).json({ error: 'invalid_credentials' });
        return;
      }
      try {
        const result = await service.loginAdmin(email, password);
        service.sessions.setCookie(res, result.sessionToken);
        res.json({ user: result.user, csrfToken: result.csrfToken });
      } catch (error) {
        handleError(error, res);
      }
    },
  );

  router.post(
    '/api/auth/student/login',
    requireSameOriginRequest,
    loginRateLimit,
    async (req: Request, res: Response) => {
      const loginId = req.body?.loginId;
      const password = req.body?.password;
      if (
        !validString(loginId)
        || !validString(password)
        || !isValidLoginId(normalizeStudentId(loginId))
        || password.length === 0
        || password.length > 1024
      ) {
        res.status(400).json({ error: 'invalid_credentials' });
        return;
      }
      try {
        const result = await service.loginStudent(loginId, password);
        service.sessions.setCookie(res, result.sessionToken);
        res.json({ user: result.user, csrfToken: result.csrfToken });
      } catch (error) {
        handleError(error, res);
      }
    },
  );

  router.get('/api/auth/me', authenticate, (req: AuthenticatedRequest, res: Response) => {
    if (!req.authUser || !req.csrfToken) {
      res.status(401).json({ error: 'authentication_required' });
      return;
    }
    const { sessionId: _sessionId, ...user } = req.authUser;
    res.json({ user, csrfToken: req.csrfToken });
  });

  router.post('/api/auth/logout', authenticate, requireAuthenticatedWriteCsrf, async (req: AuthenticatedRequest, res: Response) => {
    if (!req.authUser) {
      res.status(401).json({ error: 'authentication_required' });
      return;
    }
    try {
      await service.logout(req.authUser.sessionId);
      service.sessions.clearCookie(res);
      res.status(204).end();
    } catch {
      res.status(503).json({ error: 'logout_unavailable' });
    }
  });

  router.post('/api/auth/change-password', authenticate, requireAuthenticatedWriteCsrf, async (req: AuthenticatedRequest, res: Response) => {
    if (!req.authUser) {
      res.status(401).json({ error: 'authentication_required' });
      return;
    }
    const currentPassword = req.body?.currentPassword;
    const newPassword = req.body?.newPassword;
    if (!validString(currentPassword) || !validString(newPassword)) {
      res.status(400).json({ error: 'invalid_new_password' });
      return;
    }
    try {
      await service.changePassword(req.authUser, currentPassword, newPassword);
      res.status(204).end();
    } catch (error) {
      if (error instanceof AuthServiceError) {
        handleError(error, res);
      } else {
        res.status(503).json({ error: 'password_change_unavailable' });
      }
    }
  });

  return router;
}
