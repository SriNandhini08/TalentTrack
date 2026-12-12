import { createHash, randomUUID } from 'node:crypto';
import { NextFunction, Request, Response } from 'express';
import { Pool } from 'pg';
import { AuthenticatedRequest } from './security';

export type DiagnosticSeverity = 'info' | 'warning' | 'critical';

export interface DiagnosticInput {
  service: string;
  category: string;
  severity: DiagnosticSeverity;
  errorCode: string;
  safeMessage: string;
  affectedUserId?: string | null;
  affectedAttemptId?: string | null;
  details?: Record<string, string | number | boolean | null>;
}

export async function recordDiagnosticEvent(pool: Pool, input: DiagnosticInput): Promise<void> {
  const bucket = Math.floor(Date.now() / (5 * 60_000));
  const dedupeKey = createHash('sha256')
    .update([
      input.service,
      input.category,
      input.errorCode,
      input.affectedUserId ?? '',
      input.affectedAttemptId ?? '',
      bucket,
    ].join('|'))
    .digest('hex');
  try {
    await pool.query(
      `INSERT INTO talenttrack.system_diagnostic_events
         (event_id, service, category, severity, affected_user_id, affected_attempt_id,
          safe_message, error_code, dedupe_key, details)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb)
       ON CONFLICT (dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING`,
      [
        randomUUID(),
        input.service,
        input.category,
        input.severity,
        input.affectedUserId ?? null,
        input.affectedAttemptId ?? null,
        input.safeMessage,
        input.errorCode,
        dedupeKey,
        JSON.stringify(input.details ?? {}),
      ],
    );
  } catch {
    console.error('A system diagnostic event could not be persisted.');
  }
}

function requestCategory(path: string): string {
  if (path.startsWith('/api/auth/')) return 'Authentication';
  if (path.includes('/responses/')) return 'Assessment answer saving';
  if (path.endsWith('/submit')) return 'Assessment submission';
  if (path.includes('/processing-retry')) return 'Assessment processing';
  if (path.includes('/recovery-action')) return 'Session recovery';
  if (path.includes('/report')) return 'Report generation';
  if (path.includes('/recovery')) return 'Session recovery';
  if (path.startsWith('/api/admin/')) return 'Admin operations';
  if (path.startsWith('/api/student/')) return 'Assessment';
  if (path.includes('/health')) return 'Database';
  return 'API';
}

function diagnosticRoute(path: string): string {
  return path
    .replace(/\/attempts\/[^/]+/, '/attempts/:attemptId')
    .replace(/\/students\/[^/]+/, '/students/:studentId')
    .replace(/\/reports\/[^/]+/, '/reports/:reportId')
    .replace(/\/diagnostics\/[^/]+/, '/diagnostics/:eventId')
    .replace(/\/modules\/[^/]+/, '/modules/:moduleCode')
    .replace(/\/responses\/\d+/, '/responses/:questionId');
}

export function attachApiDiagnostics(pool: Pool) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.path.startsWith('/api/')) {
      next();
      return;
    }

    const startedAt = Date.now();
    const requestRoute = diagnosticRoute(req.path);
    const category = requestCategory(requestRoute);
    const attemptMatch = req.path.match(/^\/api\/(?:student|admin)\/attempts\/([0-9a-f-]{36})(?:\/|$)/i);
    const affectedAttemptId = attemptMatch?.[1];
    const logTimeout = () => {
      const authenticated = req as AuthenticatedRequest;
      void recordDiagnosticEvent(pool, {
        service: 'api',
        category,
        severity: 'warning',
        errorCode: 'api_request_timeout',
        safeMessage: 'An API request exceeded the response time threshold.',
        affectedUserId: authenticated.authUser?.id,
        affectedAttemptId,
        details: {
          method: req.method,
          route: requestRoute,
          durationMs: Date.now() - startedAt,
        },
      });
    };
    const timeout = setTimeout(() => {
      if (!res.writableEnded) logTimeout();
    }, 30_000);
    timeout.unref?.();

    res.once('finish', () => {
      clearTimeout(timeout);
      if (res.statusCode < 500 && res.statusCode !== 401 && res.statusCode !== 403) return;
      if (requestRoute === '/api/auth/login' && (res.statusCode === 401 || res.statusCode === 403)) return;
      const authenticated = req as AuthenticatedRequest;
      void recordDiagnosticEvent(pool, {
        service: 'api',
        category,
        severity: res.statusCode >= 500 ? 'critical' : 'warning',
        errorCode: typeof res.locals.diagnosticCode === 'string'
          ? res.locals.diagnosticCode
          : `api_http_${res.statusCode}`,
        safeMessage: res.statusCode >= 500
          ? 'An API operation failed.'
          : 'An API authentication or authorization check failed.',
        affectedUserId: authenticated.authUser?.id,
        affectedAttemptId,
        details: {
          method: req.method,
          route: requestRoute,
          responseStatus: res.statusCode,
        },
      });
    });

    res.once('close', () => {
      clearTimeout(timeout);
      if (res.writableFinished || Date.now() - startedAt < 30_000) return;
      logTimeout();
    });

    next();
  };
}
