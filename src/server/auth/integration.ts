import { Router } from 'express';
import type { Pool } from 'pg';
import { createLegacyCompatibilityAuthRouter } from '../authRoutes';
import type { FirebaseAdminTokenVerifier } from '../firebaseAdmin';
import { createPostgresAuthRepository } from './repository';
import { createAuthRouter, type AuthRouterOptions } from './routes';
import type { AuthConfig, AuthRepository } from './types';

export function createIntegratedAuthRouter(
  repository: AuthRepository,
  pool: Pool,
  config: AuthConfig,
  firebaseVerifier?: FirebaseAdminTokenVerifier,
  options: AuthRouterOptions = {},
): Router {
  const router = Router();
  router.use(createAuthRouter(repository, config, options));
  router.use(createLegacyCompatibilityAuthRouter(pool, config, firebaseVerifier));
  return router;
}

export function createPostgresIntegratedAuthRouter(
  pool: Pool,
  config: AuthConfig,
  firebaseVerifier?: FirebaseAdminTokenVerifier,
): Router {
  return createIntegratedAuthRouter(
    createPostgresAuthRepository(pool),
    pool,
    config,
    firebaseVerifier,
  );
}
