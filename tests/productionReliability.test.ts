import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import test from 'node:test';
import 'express-async-errors';
import express, { ErrorRequestHandler } from 'express';
import { Pool, PoolClient } from 'pg';
import { regenerateStudentReport } from '../src/server/assessmentRoutes';
import { revokeActiveStudentSessions } from '../src/server/adminRoutes';
import { apiService } from '../src/services/apiService';

test('Express 4 forwards rejected async route handlers to error middleware', async () => {
  const app = express();
  app.get('/failure', async () => {
    throw new Error('simulated route failure');
  });
  app.use(((error, _req, res, _next) => {
    assert.match(error.message, /simulated route failure/);
    res.status(500).json({ error: 'internal_server_error' });
  }) as ErrorRequestHandler);

  const server = createServer(app);
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    const response = await fetch(`http://127.0.0.1:${address.port}/failure`);
    assert.equal(response.status, 500);
    assert.deepEqual(await response.json(), { error: 'internal_server_error' });
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close(error => error ? reject(error) : resolve());
    });
  }
});

test('stored result recovery creates a missing PDF report', async () => {
  const calls: string[] = [];
  let generatedBytes: Buffer | null = null;
  const client = {
    async query(sql: string, values?: unknown[]) {
      calls.push(sql);
      if (sql.includes('SELECT 1 FROM talenttrack.assessment_attempts')) {
        return { rows: [{}], rowCount: 1 };
      }
      if (sql.includes('SELECT report_id, generation_status')) {
        return { rows: [], rowCount: 0 };
      }
      if (sql.includes("SET generation_status = 'generated'")) {
        generatedBytes = values?.[1] as Buffer;
      }
      return { rows: [], rowCount: 1 };
    },
    release() {},
  };
  const pool = {
    async connect() {
      return client;
    },
    async query(sql: string) {
      calls.push(sql);
      if (sql.includes('SELECT COALESCE(p.preferred_name')) {
        return { rows: [{ student_name: 'Student Example' }], rowCount: 1 };
      }
      if (sql.includes('SELECT result.result_id')) {
        return {
          rows: [{
            result_id: 'result-1',
            student_ref: 'student-1',
            response_set_id: 'attempt-1',
            education_context: null,
            career_recommendation_status: 'ready',
            career_recommendation_message: null,
            eligible_career_count: 0,
            pathway_recommendations: null,
            scoring_key_status: 'draft',
            scoring_key_version: 'v1',
            question_bank_version: 'v1',
          }],
          rowCount: 1,
        };
      }
      return { rows: [], rowCount: 0 };
    },
  } as unknown as Pool;

  const report = await regenerateStudentReport(pool, 'attempt-1', []);

  assert.equal(report.status, 'generated');
  assert.ok(calls.some(sql => sql.includes('INSERT INTO talenttrack.student_reports')));
  assert.ok(generatedBytes);
  assert.equal(generatedBytes?.subarray(0, 4).toString(), '%PDF');
  assert.equal(calls.some(sql => sql.includes('INSERT INTO talenttrack.assessment_results')), false);
  assert.equal(calls.some(sql => sql.includes('INSERT INTO talenttrack.career_recommendations')), false);
});

test('stored result recovery preserves an existing generated PDF', async () => {
  const calls: string[] = [];
  const client = {
    async query(sql: string) {
      calls.push(sql);
      if (sql.includes('SELECT 1 FROM talenttrack.assessment_attempts')) {
        return { rows: [{}], rowCount: 1 };
      }
      if (sql.includes('SELECT report_id, generation_status')) {
        return {
          rows: [{ report_id: 'report-existing', generation_status: 'generated' }],
          rowCount: 1,
        };
      }
      return { rows: [], rowCount: 1 };
    },
    release() {},
  };
  const pool = {
    async connect() {
      return client;
    },
    async query(sql: string) {
      if (sql.includes('SELECT COALESCE(p.preferred_name')) {
        return { rows: [{ student_name: 'Student Example' }], rowCount: 1 };
      }
      if (sql.includes('SELECT result.result_id')) {
        return {
          rows: [{
            result_id: 'result-1',
            student_ref: 'student-1',
            response_set_id: 'attempt-1',
            education_context: null,
            career_recommendation_status: 'ready',
            career_recommendation_message: null,
            eligible_career_count: 0,
            pathway_recommendations: null,
            scoring_key_status: 'valid',
            scoring_key_version: 'v1',
            question_bank_version: 'v1',
          }],
          rowCount: 1,
        };
      }
      return { rows: [], rowCount: 0 };
    },
  } as unknown as Pool;

  const report = await regenerateStudentReport(pool, 'attempt-1', []);

  assert.deepEqual(report, { reportId: 'report-existing', status: 'generated' });
  assert.equal(calls.some(sql => sql.includes('INSERT INTO talenttrack.student_reports')), false);
  assert.equal(calls.some(sql => sql.includes("SET generation_status = 'generated'")), false);
});

test('student session revocation targets every session not already revoked', async () => {
  let statement = '';
  let parameters: unknown[] | undefined;
  const client = {
    async query(sql: string, values?: unknown[]) {
      statement = sql;
      parameters = values;
      return { rows: [], rowCount: 2 };
    },
  } as unknown as PoolClient;

  await revokeActiveStudentSessions(client, 'student-user-1');

  assert.match(statement, /UPDATE talenttrack\.auth_sessions/);
  assert.match(statement, /revoked_at IS NULL/);
  assert.deepEqual(parameters, ['student-user-1']);
});

test('admin retry feedback treats HTTP 200 failed outcomes as failures', async () => {
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = async () => new Response(JSON.stringify({
      processingStatus: 'failed',
      report: { status: 'failed' },
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });

    await assert.rejects(
      apiService.retryAssessmentProcessing('attempt-1'),
      /processing or PDF generation failed/,
    );

    globalThis.fetch = async () => new Response(JSON.stringify({ status: 'failed' }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
    await assert.rejects(
      apiService.retryAdminReport('report-1'),
      /PDF generation failed/,
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});
