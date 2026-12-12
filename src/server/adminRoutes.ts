import { randomBytes, randomUUID } from 'node:crypto';
import { Response, Router } from 'express';
import { Pool, PoolClient } from 'pg';
import { Question } from '../types';
import {
  AssessmentScoringKeyValidationResult,
  AssessmentScoringUnavailableError,
  requireReadyAssessmentScoringKey,
} from '../lib/assessmentScoringKey';
import {
  AssessmentContentVersionMismatchError,
  attemptHasCurrentContentVersions,
  processSubmittedAssessment,
  regenerateStudentReport,
} from './assessmentRoutes';
import {
  AuthConfig,
  AuthenticatedRequest,
  hashPassword,
  requireAuthenticatedUser,
  requireCsrf,
} from './security';
import { requireRole } from './auth/middleware';

const STUDENT_ID_PATTERN = /^[A-Za-z0-9._:-]{1,128}$/;
const MAX_ATTEMPTS = 5;
const DEFAULT_ATTEMPTS = 1;
const PAGE_SIZE_MAX = 200;

interface AdminRequest extends AuthenticatedRequest {
  authUser: NonNullable<AuthenticatedRequest['authUser']>;
}

function normalizedStudentId(value: string): string {
  return value.trim().normalize('NFKC').toLocaleUpperCase('en-US');
}

function sendDatabaseError(res: Response): void {
  res.status(503).json({ error: 'database_unavailable' });
}

function writeAuditEvent(
  client: PoolClient,
  actorId: string,
  actionCode: string,
  subjectType: string,
  subjectId: string | null,
  details: Record<string, unknown>,
) {
  return client.query(
    `INSERT INTO talenttrack.admin_audit_events
       (event_id, actor_user_id, action_code, subject_type, subject_id, details)
     VALUES ($1, $2, $3, $4, $5, $6::jsonb)`,
    [randomUUID(), actorId, actionCode, subjectType, subjectId, JSON.stringify(details)],
  );
}

export async function revokeActiveStudentSessions(client: PoolClient, userId: string): Promise<void> {
  await client.query(
    `UPDATE talenttrack.auth_sessions
        SET revoked_at = CURRENT_TIMESTAMP
      WHERE user_id = $1 AND revoked_at IS NULL`,
    [userId],
  );
}

function publicStudentName(givenName: string, familyName: string, preferredName: string | null): string {
  return preferredName || [givenName, familyName].filter(Boolean).join(' ');
}

export function createAdminApiRouter(
  pool: Pool,
  authConfig: AuthConfig,
  checkDatabase: () => Promise<void>,
  questions: readonly Question[],
  scoringKeyValidation: AssessmentScoringKeyValidationResult,
): Router {
  const router = Router();
  const authenticate = requireAuthenticatedUser(pool, authConfig);
  const authorizeAdmin = [authenticate, requireRole('admin'), requireCsrf(authConfig)] as const;

  router.get('/api/admin/dashboard', authenticate, requireRole('admin'), async (_req, res) => {
    try {
      const [studentsResult, attemptsResult, reportsResult, diagnosticsResult, activityResult, healthResult] =
        await Promise.all([
          pool.query<{
            user_id: string;
            student_id: string;
            student_name: string;
            account_status: string;
            account_created_at: Date;
            attempts_allowed: number;
            attempts_used: number;
            current_attempt_id: string | null;
            current_attempt_status: string | null;
            first_started_at: Date | null;
            last_activity_at: Date | null;
            submitted_at: Date | null;
            report_status: string | null;
            last_login_at: Date | null;
            login_history: unknown;
            attempt_authorizations: unknown;
          }>(
            `SELECT u.user_id,
                    u.login_id AS student_id,
                    COALESCE(p.preferred_name, concat_ws(' ', p.given_name, p.family_name)) AS student_name,
                    u.account_status,
                    u.created_at AS account_created_at,
                    COALESCE((
                      SELECT MAX(a.attempts_allowed)::int
                        FROM talenttrack.assessment_assignments a
                       WHERE a.student_user_id = u.user_id AND a.status = 'open'
                    ), 1)::int AS attempts_allowed,
                    (SELECT COUNT(*)::int
                       FROM talenttrack.assessment_attempts at
                      WHERE at.student_user_id = u.user_id AND at.status <> 'voided') AS attempts_used,
                    latest.attempt_id AS current_attempt_id,
                    latest.status AS current_attempt_status,
                    latest.started_at AS first_started_at,
                    latest.updated_at AS last_activity_at,
                    latest.submitted_at,
                    report.generation_status AS report_status,
                    (SELECT MAX(s.created_at) FROM talenttrack.auth_sessions s
                      WHERE s.user_id = u.user_id) AS last_login_at,
                    COALESCE((
                      SELECT json_agg(json_build_object(
                        'id', s.session_id, 'timestamp', s.created_at,
                        'outcome', CASE WHEN s.expires_at <= CURRENT_TIMESTAMP THEN 'Session expired'
                                        WHEN s.revoked_at IS NOT NULL THEN 'Session expired'
                                        ELSE 'Success' END,
                        'clientContext', 'Authenticated session'
                      ) ORDER BY s.created_at DESC)
                        FROM talenttrack.auth_sessions s WHERE s.user_id = u.user_id
                    ), '[]'::json) AS login_history,
                    COALESCE((
                      SELECT json_agg(json_build_object(
                        'id', event.event_id,
                        'attemptNumber', (event.details->>'newAllowed')::int,
                        'authorizedBy', actor.login_id,
                        'authorizedAt', event.occurred_at,
                        'reason', event.details->>'reason'
                      ) ORDER BY event.occurred_at)
                        FROM talenttrack.admin_audit_events event
                        JOIN talenttrack.app_users actor ON actor.user_id = event.actor_user_id
                       WHERE event.action_code = 'assessment.attempt_authorized'
                         AND event.subject_id = u.user_id
                    ), '[]'::json) AS attempt_authorizations
               FROM talenttrack.app_users u
               JOIN talenttrack.student_profiles p ON p.user_id = u.user_id
               LEFT JOIN LATERAL (
                 SELECT at.attempt_id, at.status, at.started_at, at.updated_at, at.submitted_at
                   FROM talenttrack.assessment_attempts at
                  WHERE at.student_user_id = u.user_id AND at.status <> 'voided'
                  ORDER BY at.started_at DESC LIMIT 1
               ) latest ON TRUE
               LEFT JOIN talenttrack.student_reports report ON report.attempt_id = latest.attempt_id
              WHERE u.role = 'student'
              ORDER BY u.created_at DESC
              LIMIT $1`,
            [PAGE_SIZE_MAX],
          ),
          pool.query<{
            attempt_id: string;
            attempt_number: number;
            student_id: string;
            student_name: string;
            status: string;
            active_session_id: string | null;
            started_at: Date;
            updated_at: Date;
            submitted_at: Date | null;
            completed_modules: number;
            total_responses: number;
            last_response_at: Date | null;
            current_module: string | null;
            report_status: string | null;
            modules: unknown;
            processing_status: string;
            processing_failure_stage: string | null;
            processing_error_code: string | null;
            processing_retry_count: number;
            recovery_authorized: boolean;
          }>(
            `SELECT at.attempt_id, at.attempt_number, u.login_id AS student_id,
                    COALESCE(p.preferred_name, concat_ws(' ', p.given_name, p.family_name)) AS student_name,
                    at.status, at.active_session_id, at.started_at, at.updated_at, at.submitted_at,
                    (SELECT COUNT(*)::int FROM talenttrack.assessment_attempt_modules m
                      WHERE m.attempt_id = at.attempt_id AND m.status = 'completed') AS completed_modules,
                    (SELECT COUNT(*)::int FROM talenttrack.assessment_responses r
                      WHERE r.attempt_id = at.attempt_id AND r.response_state = 'answered') AS total_responses,
                    (SELECT MAX(r.updated_at) FROM talenttrack.assessment_responses r
                      WHERE r.attempt_id = at.attempt_id) AS last_response_at,
                    (SELECT m.module_code FROM talenttrack.assessment_attempt_modules m
                      WHERE m.attempt_id = at.attempt_id AND m.status = 'in_progress'
                      ORDER BY m.started_at DESC NULLS LAST LIMIT 1) AS current_module,
                    report.generation_status AS report_status,
                    at.processing_status, at.processing_failure_stage, at.processing_error_code,
                    at.processing_retry_count,
                    EXISTS (
                      SELECT 1 FROM talenttrack.assessment_recovery_authorizations recovery
                       WHERE recovery.attempt_id = at.attempt_id AND recovery.status = 'authorized'
                    ) AS recovery_authorized,
                    COALESCE((
                      SELECT json_agg(json_build_object(
                        'moduleCode', m.module_code, 'status', m.status,
                        'startedAt', m.started_at, 'completedAt', m.completed_at,
                        'durationMs', m.duration_ms,
                        'answersSaved', (SELECT COUNT(*)::int FROM talenttrack.assessment_responses r
                                         WHERE r.attempt_id = m.attempt_id
                                           AND r.module_code = m.module_code
                                           AND r.response_state = 'answered')
                      ) ORDER BY array_position(ARRAY['interest', 'skills', 'personality', 'adaptability', 'soft-skills'], m.module_code))
                        FROM talenttrack.assessment_attempt_modules m WHERE m.attempt_id = at.attempt_id
                    ), '[]'::json) AS modules
               FROM talenttrack.assessment_attempts at
               JOIN talenttrack.app_users u ON u.user_id = at.student_user_id
               JOIN talenttrack.student_profiles p ON p.user_id = u.user_id
               LEFT JOIN talenttrack.student_reports report ON report.attempt_id = at.attempt_id
              WHERE at.status <> 'voided'
              ORDER BY at.started_at DESC
              LIMIT $1`,
            [PAGE_SIZE_MAX],
          ),
          pool.query(
            `SELECT report.report_id, report.attempt_id, report.generation_status,
                    report.file_name, report.generated_at, report.failure_code,
                    report.failure_message, at.attempt_number, u.login_id AS student_id,
                    COALESCE(p.preferred_name, concat_ws(' ', p.given_name, p.family_name)) AS student_name,
                    result.career_recommendation_status, result.generated_at AS result_generated_at,
                    COALESCE((
                      SELECT json_agg(json_build_object(
                        'rank', career.rank, 'careerTitle', career.career_name,
                        'domain', career.cluster_code, 'matchScore', career.match_score,
                        'explanation', career.recommendation_details->>'description'
                      ) ORDER BY career.rank)
                        FROM talenttrack.career_recommendations career
                       WHERE career.result_id = result.result_id
                    ), '[]'::json) AS top_careers,
                    COALESCE((
                      SELECT json_agg(json_build_object(
                        'dimension', score.feature_code, 'score', score.score,
                        'rawScore', score.raw_value
                      ) ORDER BY score.feature_code)
                        FROM talenttrack.assessment_dimension_scores score
                       WHERE score.attempt_id = at.attempt_id
                    ), '[]'::json) AS dimension_scores
               FROM talenttrack.student_reports report
               JOIN talenttrack.assessment_attempts at ON at.attempt_id = report.attempt_id
               JOIN talenttrack.app_users u ON u.user_id = at.student_user_id
               JOIN talenttrack.student_profiles p ON p.user_id = u.user_id
               LEFT JOIN talenttrack.assessment_results result ON result.attempt_id = at.attempt_id
              ORDER BY report.created_at DESC LIMIT $1`,
            [PAGE_SIZE_MAX],
          ),
          pool.query(
            `SELECT event_id, service, category, severity, error_code, affected_user_id,
                    affected_attempt_id, safe_message, resolution_status,
                    occurred_at, resolved_at
               FROM talenttrack.system_diagnostic_events
              ORDER BY occurred_at DESC LIMIT $1`,
            [PAGE_SIZE_MAX],
          ),
          pool.query(
            `SELECT event.event_id, event.attempt_id, event.event_code, event.module_code,
                    event.details, event.occurred_at, u.login_id AS student_id,
                    COALESCE(p.preferred_name, concat_ws(' ', p.given_name, p.family_name)) AS student_name
               FROM talenttrack.assessment_attempt_events event
               JOIN talenttrack.assessment_attempts at ON at.attempt_id = event.attempt_id
               JOIN talenttrack.app_users u ON u.user_id = at.student_user_id
               JOIN talenttrack.student_profiles p ON p.user_id = u.user_id
              ORDER BY event.occurred_at DESC LIMIT $1`,
            [PAGE_SIZE_MAX],
          ),
          checkDatabase().then(() => 'Operational').catch(() => 'Unavailable'),
        ]);

      const [studentCounts, completedAttempts, pendingReports] = await Promise.all([
        pool.query<{ total: number; active: number }>(
          `SELECT COUNT(*)::int AS total,
                  COUNT(*) FILTER (WHERE account_status = 'active')::int AS active
             FROM talenttrack.app_users WHERE role = 'student'`,
        ),
        pool.query<{ count: number }>(
          `SELECT COUNT(*)::int AS count FROM talenttrack.assessment_attempts WHERE status = 'scored'`,
        ),
        pool.query<{ count: number }>(
          `SELECT COUNT(*)::int AS count FROM talenttrack.student_reports
            WHERE generation_status IN ('generating', 'failed')`,
        ),
      ]);

      res.set('Cache-Control', 'no-store');
      res.json({
        summary: {
          totalStudents: studentCounts.rows[0]?.total ?? 0,
          activeStudents: studentCounts.rows[0]?.active ?? 0,
          completedAssessments: completedAttempts.rows[0]?.count ?? 0,
          pendingReports: pendingReports.rows[0]?.count ?? 0,
        },
        students: studentsResult.rows,
        attempts: attemptsResult.rows,
        reports: reportsResult.rows,
        diagnostics: diagnosticsResult.rows,
        activity: activityResult.rows,
        databaseHealth: healthResult,
      });
    } catch {
      console.error('Could not load admin dashboard records.');
      res.status(503).json({ error: 'admin_dashboard_unavailable' });
    }
  });

  router.post('/api/admin/students', ...authorizeAdmin, async (req: AdminRequest, res) => {
    const body = req.body;
    const studentId = typeof body?.studentId === 'string' ? body.studentId.trim() : '';
    const name = typeof body?.studentName === 'string' ? body.studentName.trim() : '';
    const password = typeof body?.initialPassword === 'string' ? body.initialPassword : '';
    const studentIdNormalized = normalizedStudentId(studentId);
    if (
      !STUDENT_ID_PATTERN.test(studentIdNormalized)
      || name.length < 2
      || name.length > 120
      || password.length < 12
      || password.length > 1024
    ) {
      res.status(400).json({ error: 'invalid_student_details' });
      return;
    }

    const nameParts = name.split(/\s+/);
    const givenName = nameParts.shift() ?? '';
    const familyName = nameParts.join(' ') || givenName;
    let passwordHash: string;
    try {
      passwordHash = await hashPassword(password);
    } catch {
      console.error('Could not hash the initial student password.');
      res.status(503).json({ error: 'account_creation_unavailable' });
      return;
    }

    const client = await pool.connect();
    const studentUserId = randomUUID();
    const assignmentId = randomUUID();
    try {
      await client.query('BEGIN');
      await client.query(
        `INSERT INTO talenttrack.app_users
           (user_id, login_id, login_id_normalized, password_hash, role,
            must_change_password, created_by_user_id)
         VALUES ($1, $2, $3, $4, 'student', TRUE, $5)`,
        [studentUserId, studentId, studentIdNormalized, passwordHash, req.authUser.id],
      );
      await client.query(
        `INSERT INTO talenttrack.student_profiles
           (user_id, given_name, family_name, enrollment_status, enrolled_at, created_by_admin_user_id)
         VALUES ($1, $2, $3, 'enrolled', CURRENT_TIMESTAMP, $4)`,
        [studentUserId, givenName, familyName, req.authUser.id],
      );
      await client.query(
        `INSERT INTO talenttrack.assessment_assignments
           (assignment_id, student_user_id, assigned_by_admin_user_id, attempts_allowed)
         VALUES ($1, $2, $3, $4)`,
        [assignmentId, studentUserId, req.authUser.id, DEFAULT_ATTEMPTS],
      );
      await writeAuditEvent(
        client,
        req.authUser.id,
        'student.created',
        'student',
        studentUserId,
        { studentId, attemptsAllowed: DEFAULT_ATTEMPTS },
      );
      await client.query('COMMIT');
      res.status(201).json({
        studentId,
        studentName: publicStudentName(givenName, familyName, null),
        accountStatus: 'active',
        attemptsAllowed: DEFAULT_ATTEMPTS,
        attemptsUsed: 0,
      });
    } catch (error) {
      await client.query('ROLLBACK');
      if (typeof error === 'object' && error !== null && 'code' in error && error.code === '23505') {
        res.status(409).json({ error: 'student_id_already_exists' });
        return;
      }
      console.error('Student account creation failed.');
      sendDatabaseError(res);
    } finally {
      client.release();
    }
  });

  router.patch('/api/admin/students/:studentId/status', ...authorizeAdmin, async (req: AdminRequest, res) => {
    const studentId = normalizedStudentId(req.params.studentId);
    const status = req.body?.status;
    if (!STUDENT_ID_PATTERN.test(studentId) || !['active', 'disabled'].includes(status)) {
      res.status(400).json({ error: 'invalid_account_status' });
      return;
    }
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const updated = await client.query<{ user_id: string; account_status: string }>(
        `UPDATE talenttrack.app_users
            SET account_status = $2, updated_at = CURRENT_TIMESTAMP
          WHERE login_id_normalized = $1 AND role = 'student'
          RETURNING user_id, account_status`,
        [studentId, status],
      );
      const student = updated.rows[0];
      if (!student) {
        await client.query('ROLLBACK');
        res.status(404).json({ error: 'student_not_found' });
        return;
      }
      if (status === 'disabled') {
        await revokeActiveStudentSessions(client, student.user_id);
      }
      await writeAuditEvent(
        client,
        req.authUser.id,
        status === 'disabled' ? 'student.disabled' : 'student.enabled',
        'student',
        student.user_id,
        { studentId, status },
      );
      await client.query('COMMIT');
      res.json({ studentId, status: student.account_status });
    } catch {
      await client.query('ROLLBACK');
      console.error('Student account status update failed.');
      sendDatabaseError(res);
    } finally {
      client.release();
    }
  });

  router.post('/api/admin/students/:studentId/reset-password', ...authorizeAdmin, async (req: AdminRequest, res) => {
    res.set('Cache-Control', 'no-store');
    const studentId = normalizedStudentId(req.params.studentId);
    if (!STUDENT_ID_PATTERN.test(studentId)) {
      res.status(400).json({ error: 'invalid_student_id' });
      return;
    }
    const temporaryPassword = randomBytes(24).toString('base64url');
    let passwordHash: string;
    try {
      passwordHash = await hashPassword(temporaryPassword);
    } catch {
      console.error('Could not hash the reset student password.');
      res.status(503).json({ error: 'password_reset_unavailable' });
      return;
    }

    let client: PoolClient | undefined;
    let transactionStarted = false;
    let discardClient = false;
    try {
      client = await pool.connect();
      await client.query('BEGIN');
      transactionStarted = true;
      const updated = await client.query<{ user_id: string }>(
        `UPDATE talenttrack.app_users
            SET password_hash = $2, must_change_password = TRUE,
                password_changed_at = CURRENT_TIMESTAMP,
                failed_login_count = 0, failed_login_window_started_at = NULL,
                locked_until = NULL, updated_at = CURRENT_TIMESTAMP
          WHERE login_id_normalized = $1 AND role = 'student'
          RETURNING user_id`,
        [studentId, passwordHash],
      );
      const student = updated.rows[0];
      if (!student) {
        await client.query('ROLLBACK');
        transactionStarted = false;
        res.status(404).json({ error: 'student_not_found' });
        return;
      }
      await client.query(
        `UPDATE talenttrack.auth_sessions
            SET revoked_at = CURRENT_TIMESTAMP
          WHERE user_id = $1 AND revoked_at IS NULL`,
        [student.user_id],
      );
      await writeAuditEvent(
        client,
        req.authUser.id,
        'student.password_reset',
        'student',
        student.user_id,
        { studentId },
      );
      await client.query('COMMIT');
      transactionStarted = false;
      res.status(200).json({ temporaryPassword });
    } catch {
      if (client && transactionStarted) {
        try {
          await client.query('ROLLBACK');
        } catch {
          discardClient = true;
          console.error('Student password reset rollback failed.');
        }
      }
      console.error('Student password reset failed.');
      sendDatabaseError(res);
    } finally {
      client?.release(discardClient ? new Error('Student password reset rollback failed.') : undefined);
    }
  });

  router.post('/api/admin/students/:studentId/authorize-attempt', ...authorizeAdmin, async (req: AdminRequest, res) => {
    const studentId = normalizedStudentId(req.params.studentId);
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
    if (!STUDENT_ID_PATTERN.test(studentId) || reason.length < 10 || reason.length > 500) {
      res.status(400).json({ error: 'invalid_attempt_authorization' });
      return;
    }

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const studentResult = await client.query<{ user_id: string }>(
        `SELECT user_id FROM talenttrack.app_users
          WHERE login_id_normalized = $1 AND role = 'student' FOR UPDATE`,
        [studentId],
      );
      const student = studentResult.rows[0];
      if (!student) {
        await client.query('ROLLBACK');
        res.status(404).json({ error: 'student_not_found' });
        return;
      }
      let assignment = (await client.query<{ assignment_id: string; attempts_allowed: number }>(
        `SELECT assignment_id, attempts_allowed
           FROM talenttrack.assessment_assignments
          WHERE student_user_id = $1 AND status = 'open'
          ORDER BY assigned_at DESC LIMIT 1 FOR UPDATE`,
        [student.user_id],
      )).rows[0];
      if (!assignment) {
        const assignmentId = randomUUID();
        await client.query(
          `INSERT INTO talenttrack.assessment_assignments
             (assignment_id, student_user_id, assigned_by_admin_user_id, attempts_allowed)
           VALUES ($1, $2, $3, $4)`,
          [assignmentId, student.user_id, req.authUser.id, DEFAULT_ATTEMPTS],
        );
        assignment = { assignment_id: assignmentId, attempts_allowed: DEFAULT_ATTEMPTS };
      }
      const attemptsUsed = await client.query<{ count: number }>(
        `SELECT COUNT(*)::int AS count
           FROM talenttrack.assessment_attempts
          WHERE assignment_id = $1 AND status <> 'voided'`,
        [assignment.assignment_id],
      );
      if (assignment.attempts_allowed >= MAX_ATTEMPTS) {
        await client.query('ROLLBACK');
        res.status(409).json({ error: 'maximum_attempts_reached', maxAttempts: MAX_ATTEMPTS });
        return;
      }
      const previousAllowed = assignment.attempts_allowed;
      const newAllowed = previousAllowed + 1;
      await client.query(
        `UPDATE talenttrack.assessment_assignments
            SET attempts_allowed = $2
          WHERE assignment_id = $1`,
        [assignment.assignment_id, newAllowed],
      );
      await writeAuditEvent(
        client,
        req.authUser.id,
        'assessment.attempt_authorized',
        'student',
        student.user_id,
        {
          studentId,
          assignmentId: assignment.assignment_id,
          previousAllowed,
          newAllowed,
          attemptsUsed: attemptsUsed.rows[0]?.count ?? 0,
          reason,
        },
      );
      await client.query('COMMIT');
      res.json({
        studentId,
        previousAllowed,
        newAllowed,
        attemptsUsed: attemptsUsed.rows[0]?.count ?? 0,
        remainingAttempts: Math.max(0, newAllowed - (attemptsUsed.rows[0]?.count ?? 0)),
      });
    } catch {
      await client.query('ROLLBACK');
      console.error('Additional assessment attempt authorization failed.');
      sendDatabaseError(res);
    } finally {
      client.release();
    }
  });

  router.get('/api/admin/reports/:reportId/pdf', authenticate, requireRole('admin'), async (req, res) => {
    try {
      const report = await pool.query<{ file_name: string; pdf_bytes: Buffer }>(
        `SELECT report.file_name, report.pdf_bytes
           FROM talenttrack.student_reports report
           JOIN talenttrack.assessment_attempts at ON at.attempt_id = report.attempt_id
          WHERE report.report_id = $1 AND report.generation_status = 'generated'`,
        [req.params.reportId],
      );
      const row = report.rows[0];
      if (!row) {
        res.status(404).json({ error: 'report_not_found' });
        return;
      }
      res.set({
        'Content-Type': 'application/pdf',
        'Content-Disposition': `inline; filename="${row.file_name.replace(/["\\]/g, '_')}"`,
        'Cache-Control': 'private, no-store',
      });
      res.send(row.pdf_bytes);
    } catch {
      console.error('Admin report download failed.');
      sendDatabaseError(res);
    }
  });

  router.post('/api/admin/reports/:reportId/retry', ...authorizeAdmin, async (req: AdminRequest, res) => {
    try {
      const report = await pool.query<{ attempt_id: string }>(
        `SELECT attempt_id FROM talenttrack.student_reports WHERE report_id = $1`,
        [req.params.reportId],
      );
      const attemptId = report.rows[0]?.attempt_id;
      if (!attemptId) {
        res.status(404).json({ error: 'report_not_found' });
        return;
      }
      const generated = await regenerateStudentReport(pool, attemptId, questions);
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await writeAuditEvent(
          client,
          req.authUser.id,
          'report.generation_retried',
          'assessment_attempt',
          attemptId,
          { reportId: req.params.reportId, status: generated.status },
        );
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally {
        client.release();
      }
      res.json(generated);
    } catch {
      console.error('Administrator report regeneration failed.');
      sendDatabaseError(res);
    }
  });

  router.post('/api/admin/attempts/:attemptId/recovery-action', ...authorizeAdmin, async (req: AdminRequest, res) => {
    const action = req.body?.action;
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
    const eventCode = action === 'resume'
      ? 'recovery_authorized'
      : action === 'investigate'
        ? 'marked_for_investigation'
        : null;
    if (!eventCode || (action === 'resume' && (reason.length < 10 || reason.length > 500))) {
      res.status(400).json({ error: 'invalid_recovery_action' });
      return;
    }
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const attempt = await client.query<{
        student_user_id: string;
        student_login_id: string;
        status: string;
      }>(
        `SELECT at.student_user_id, u.login_id AS student_login_id, at.status
           FROM talenttrack.assessment_attempts at
           JOIN talenttrack.app_users u ON u.user_id = at.student_user_id
          WHERE at.attempt_id = $1 FOR UPDATE OF at`,
        [req.params.attemptId],
      );
      if (!attempt.rows[0]) {
        await client.query('ROLLBACK');
        res.status(404).json({ error: 'assessment_attempt_not_found' });
        return;
      }
      if (action === 'resume' && attempt.rows[0].status !== 'in_progress') {
        await client.query('ROLLBACK');
        res.status(409).json({ error: 'assessment_attempt_not_resumable' });
        return;
      }
      if (action === 'resume') {
        const existingGrant = await client.query(
          `SELECT 1 FROM talenttrack.assessment_recovery_authorizations
            WHERE attempt_id = $1 AND status = 'authorized'`,
          [req.params.attemptId],
        );
        if (existingGrant.rowCount > 0) {
          await client.query('ROLLBACK');
          res.status(409).json({ error: 'recovery_already_authorized' });
          return;
        }
        await client.query(
          `INSERT INTO talenttrack.assessment_recovery_authorizations
             (recovery_id, attempt_id, student_user_id, student_login_id, admin_user_id, reason)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [
            randomUUID(),
            req.params.attemptId,
            attempt.rows[0].student_user_id,
            attempt.rows[0].student_login_id,
            req.authUser.id,
            reason,
          ],
        );
      }
      await client.query(
        `INSERT INTO talenttrack.assessment_attempt_events
           (event_id, attempt_id, actor_user_id, event_code, details)
         VALUES ($1, $2, $3, $4, $5::jsonb)`,
        [
          randomUUID(),
          req.params.attemptId,
          req.authUser.id,
          eventCode,
          JSON.stringify(action === 'resume' ? {
            studentId: attempt.rows[0].student_login_id,
            adminId: req.authUser.id,
            reason,
            outcome: 'authorized',
          } : {}),
        ],
      );
      await writeAuditEvent(
        client,
        req.authUser.id,
        `assessment.${action}`,
        'assessment_attempt',
        req.params.attemptId,
        { studentUserId: attempt.rows[0].student_user_id, ...(action === 'resume' ? { reason } : {}) },
      );
      await client.query('COMMIT');
      res.json({ attemptId: req.params.attemptId, action, authorized: action === 'resume' });
    } catch {
      await client.query('ROLLBACK');
      console.error('Assessment recovery action could not be recorded.');
      sendDatabaseError(res);
    } finally {
      client.release();
    }
  });

  router.post('/api/admin/attempts/:attemptId/processing-retry', ...authorizeAdmin, async (req: AdminRequest, res) => {
    const attemptId = req.params.attemptId;
    const client = await pool.connect();
    let clientReleased = false;
    try {
      await client.query('BEGIN');
      const attempt = await client.query<{
        status: string;
        processing_status: string;
        processing_failure_stage: string | null;
        student_user_id: string;
      }>(
        `SELECT status, processing_status, processing_failure_stage, student_user_id
           FROM talenttrack.assessment_attempts WHERE attempt_id = $1 FOR UPDATE`,
        [attemptId],
      );
      if (!attempt.rows[0]) {
        await client.query('ROLLBACK');
        res.status(404).json({ error: 'assessment_attempt_not_found' });
        return;
      }
      const record = attempt.rows[0];
      if (!['submitted', 'scored'].includes(record.status)
        || (record.status === 'scored' && !['failed', 'completed'].includes(record.processing_status))) {
        await client.query('ROLLBACK');
        res.status(409).json({ error: 'assessment_processing_not_retryable' });
        return;
      }
      if (record.status === 'submitted') {
        let scoringKey: ReturnType<typeof requireReadyAssessmentScoringKey>;
        try {
          scoringKey = requireReadyAssessmentScoringKey(scoringKeyValidation);
        } catch (error) {
          if (!(error instanceof AssessmentScoringUnavailableError)) throw error;
          await client.query('ROLLBACK');
          res.status(503).json({ error: error.code, message: error.message });
          return;
        }
        if (!await attemptHasCurrentContentVersions(
          client,
          attemptId,
          record.student_user_id,
          scoringKey.questionBankVersion,
          scoringKey.keyVersion,
        )) {
          await client.query('ROLLBACK');
          res.status(409).json({ error: 'assessment_content_version_mismatch' });
          return;
        }
      }
      await client.query(
        `INSERT INTO talenttrack.assessment_attempt_events
           (event_id, attempt_id, actor_user_id, event_code, details)
         VALUES ($1, $2, $3, 'processing_retry', $4::jsonb)`,
        [
          randomUUID(),
          attemptId,
          req.authUser.id,
          JSON.stringify({ outcome: 'started', previousStage: record.processing_failure_stage }),
        ],
      );
      await writeAuditEvent(
        client,
        req.authUser.id,
        'assessment.processing_retry',
        'assessment_attempt',
        attemptId,
        { previousStage: record.processing_failure_stage },
      );
      await client.query('COMMIT');
      client.release();
      clientReleased = true;
      const report = record.status === 'scored'
        ? await regenerateStudentReport(pool, attemptId, questions)
        : (await processSubmittedAssessment(
          pool,
          attemptId,
          req.authUser.id,
          questions,
          scoringKeyValidation,
        )).report;
      if (record.status === 'scored') {
        await pool.query(
          `UPDATE talenttrack.assessment_attempts
              SET processing_status = $2,
                  processing_failure_stage = CASE WHEN $2 = 'failed' THEN 'report_generation' ELSE NULL END,
                  processing_error_code = CASE WHEN $2 = 'failed' THEN $3 ELSE NULL END,
                  updated_at = CURRENT_TIMESTAMP
            WHERE attempt_id = $1 AND status = 'scored'`,
          [
            attemptId,
            report.status === 'generated' ? 'completed' : 'failed',
            report.error ?? 'report_generation_failed',
          ],
        );
      }
      await pool.query(
        `INSERT INTO talenttrack.assessment_attempt_events
           (event_id, attempt_id, actor_user_id, event_code, details)
         VALUES ($1, $2, $3, 'processing_retry', $4::jsonb)`,
        [
          randomUUID(),
          attemptId,
          req.authUser.id,
          JSON.stringify({
            outcome: report.status === 'generated' ? 'completed' : 'report_failed',
            reportStatus: report.status,
          }),
        ],
      );
      res.json({
        attemptId,
        processingStatus: report.status === 'generated' ? 'completed' : 'failed',
        report,
      });
    } catch (error) {
      if (!clientReleased) {
        try {
          await client.query('ROLLBACK');
        } catch {
          console.error('Processing retry transaction rollback failed.');
        }
      }
      try {
        await pool.query(
          `INSERT INTO talenttrack.assessment_attempt_events
             (event_id, attempt_id, actor_user_id, event_code, details)
           VALUES ($1, $2, $3, 'processing_retry', $4::jsonb)`,
          [
            randomUUID(),
            attemptId,
            req.authUser.id,
            JSON.stringify({ outcome: 'failed' }),
          ],
        );
      } catch {
        console.error('Processing retry outcome could not be recorded.');
      }
      if (error instanceof AssessmentScoringUnavailableError) {
        res.status(503).json({ error: error.code, message: error.message });
        return;
      }
      if (error instanceof AssessmentContentVersionMismatchError) {
        res.status(409).json({ error: error.code });
        return;
      }
      console.error('Assessment processing retry failed.');
      sendDatabaseError(res);
    } finally {
      if (!clientReleased) client.release();
    }
  });

  router.post('/api/admin/diagnostics/:eventId/status', ...authorizeAdmin, async (req: AdminRequest, res) => {
    const status = req.body?.status;
    if (!['open', 'investigating', 'resolved'].includes(status)) {
      res.status(400).json({ error: 'invalid_resolution_status' });
      return;
    }
    try {
      const updated = await pool.query(
        `UPDATE talenttrack.system_diagnostic_events
            SET resolution_status = $2,
                resolved_by_user_id = CASE WHEN $2 = 'resolved' THEN $3 ELSE NULL END,
                resolved_at = CASE WHEN $2 = 'resolved' THEN CURRENT_TIMESTAMP ELSE NULL END
          WHERE event_id = $1`,
        [req.params.eventId, status, req.authUser.id],
      );
      if (updated.rowCount === 0) {
        res.status(404).json({ error: 'diagnostic_event_not_found' });
        return;
      }
      res.json({ eventId: req.params.eventId, resolutionStatus: status });
    } catch {
      console.error('Diagnostic event status update failed.');
      sendDatabaseError(res);
    }
  });

  router.get('/api/admin/database-health', authenticate, requireRole('admin'), async (_req, res) => {
    try {
      await checkDatabase();
      res.json({ status: 'Operational', checkedAt: new Date().toISOString() });
    } catch {
      res.status(503).json({ status: 'Unavailable', checkedAt: new Date().toISOString() });
    }
  });

  router.get('/api/admin/audit-events', authenticate, requireRole('admin'), async (req, res) => {
    const studentId = typeof req.query.studentId === 'string' ? normalizedStudentId(req.query.studentId) : null;
    if (studentId && !STUDENT_ID_PATTERN.test(studentId)) {
      res.status(400).json({ error: 'invalid_student_id' });
      return;
    }
    try {
      const result = await pool.query(
        `SELECT event.event_id, event.action_code, event.subject_type, event.subject_id,
                event.details, event.occurred_at, actor.login_id AS actor_login_id
           FROM talenttrack.admin_audit_events event
           JOIN talenttrack.app_users actor ON actor.user_id = event.actor_user_id
          WHERE ($1::text IS NULL OR event.details->>'studentId' = $1)
          ORDER BY event.occurred_at DESC LIMIT $2`,
        [studentId, PAGE_SIZE_MAX],
      );
      res.json(result.rows);
    } catch {
      console.error('Admin audit events could not be loaded.');
      sendDatabaseError(res);
    }
  });

  router.get('/api/admin/whoami', authenticate, requireRole('admin'), (req: AdminRequest, res) => {
    const user = req.authUser;
    res.json({ id: user.id, loginId: user.loginId, name: user.name, role: user.role });
  });

  return router;
}
