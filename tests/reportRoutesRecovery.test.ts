import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import express from 'express';
import { parse } from 'csv-parse/sync';
import { Pool } from 'pg';
import { ASSESSMENT_SCORING_KEY_EXPECTATION } from '../src/lib/assessmentScoring';
import { validateAssessmentScoringKey } from '../src/lib/assessmentScoringKey';
import { getRiasecV2QuestionIdentity } from '../src/lib/riasecScoring';
import { CareerMatch, Question, TestId } from '../src/types';
import { createAdminApiRouter } from '../src/server/adminRoutes';
import {
  createAssessmentWorkflowRouter,
  regenerateStudentReport,
  ResponseRow,
} from '../src/server/assessmentRoutes';
import {
  AppRole,
  AuthConfig,
  createSessionToken,
  digestSessionToken,
} from '../src/server/security';

const SESSION_SECRET = 'synthetic-report-route-session-secret';
const AUTH_CONFIG: AuthConfig = { sessionSecret: SESSION_SECRET, secureCookies: false };

const questionRows = parse(
  readFileSync(new URL('../data/questions.csv', import.meta.url)),
  { columns: true, skip_empty_lines: true },
) as Record<string, string>[];

const questions: Question[] = questionRows.map(row => {
  const question: Question = {
    id: Number(row.id),
    testId: row.testId as TestId,
    text: row.text,
    options: row.options.split(';'),
    category: row.category,
    image: row.image || undefined,
  };
  if (question.testId !== 'interest') return question;
  const identity = getRiasecV2QuestionIdentity(question.id);
  return { ...question, questionKey: identity.questionId, optionIds: identity.optionIds };
});

const scoringKeyData = JSON.parse(
  readFileSync(new URL('../data/scoring-key-v2.json', import.meta.url), 'utf8'),
) as Record<string, unknown>;
const scoringKeyValidation = validateAssessmentScoringKey(
  scoringKeyData,
  questions,
  ASSESSMENT_SCORING_KEY_EXPECTATION,
);
assert.equal(scoringKeyValidation.valid, true);

interface UserFixture {
  id: string;
  loginId: string;
  role: AppRole;
  sessionId: string;
}

interface SessionFixture {
  token: string;
  user: UserFixture;
}

interface ReportFixture {
  reportId: string;
  attemptId: string;
  ownerId: string;
  fileName: string;
  bytes: Buffer;
  generated: boolean;
}

const STUDENT_A: UserFixture = {
  id: '81000000-0000-4000-8000-000000000001',
  loginId: 'student.alpha',
  role: 'student',
  sessionId: '82000000-0000-4000-8000-000000000001',
};
const STUDENT_B: UserFixture = {
  id: '81000000-0000-4000-8000-000000000002',
  loginId: 'student.bravo',
  role: 'student',
  sessionId: '82000000-0000-4000-8000-000000000002',
};
const ADMIN: UserFixture = {
  id: '81000000-0000-4000-8000-000000000003',
  loginId: 'srinandhinigovindan@gmail.com',
  role: 'admin',
  sessionId: '82000000-0000-4000-8000-000000000003',
};
const ATTEMPT_A = '83000000-0000-4000-8000-000000000001';
const ATTEMPT_B = '83000000-0000-4000-8000-000000000002';

interface ReportDatabase {
  pool: Pool;
  queries: { sql: string; values: readonly unknown[] }[];
}

function createReportRoutePool(
  sessions: readonly SessionFixture[],
  reports: readonly ReportFixture[],
): ReportDatabase {
  const queries: { sql: string; values: readonly unknown[] }[] = [];
  const sessionByDigest = new Map(
    sessions.map(session => [digestSessionToken(session.token).toString('hex'), session]),
  );
  const pool = {
    async query(sql: string, values: readonly unknown[] = []) {
      queries.push({ sql, values });
      if (sql.includes('FROM talenttrack.auth_sessions s')) {
        const digest = Buffer.isBuffer(values[0]) ? values[0].toString('hex') : '';
        const session = sessionByDigest.get(digest);
        if (!session) return { rows: [], rowCount: 0 };
        return {
          rows: [{
            session_id: session.user.sessionId,
            user_id: session.user.id,
            login_id: session.user.loginId,
            role: session.user.role,
            must_change_password: false,
            given_name: session.user.role === 'student' ? 'Ari' : null,
            family_name: session.user.role === 'student' ? 'Example' : null,
            preferred_name: null,
          }],
          rowCount: 1,
        };
      }
      if (sql.includes('FROM talenttrack.student_reports report')) {
        if (sql.includes('WHERE report.report_id = $1')) {
          const report = reports.find(item =>
            item.reportId === String(values[0]) && item.generated,
          );
          return {
            rows: report ? [{ file_name: report.fileName, pdf_bytes: report.bytes }] : [],
            rowCount: report ? 1 : 0,
          };
        }
        const report = reports.find(item =>
          item.attemptId === String(values[0])
          && item.ownerId === String(values[1])
          && item.generated,
        );
        return {
          rows: report ? [{ file_name: report.fileName, pdf_bytes: report.bytes }] : [],
          rowCount: report ? 1 : 0,
        };
      }
      return { rows: [], rowCount: 0 };
    },
    async connect() {
      throw new Error('Report download routes must not open a database client.');
    },
  };
  return { pool: pool as unknown as Pool, queries };
}

async function withReportServer(
  database: ReportDatabase,
  run: (baseUrl: string) => Promise<void>,
): Promise<void> {
  const app = express();
  app.use(express.json());
  app.use(createAdminApiRouter(database.pool, AUTH_CONFIG, async () => {}, questions, scoringKeyValidation));
  app.use(createAssessmentWorkflowRouter(database.pool, AUTH_CONFIG, questions, scoringKeyValidation));
  const server = createServer(app);
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  try {
    await run(`http://127.0.0.1:${address.port}`);
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close(error => error ? reject(error) : resolve());
    });
  }
}

function careerDetails(rank: number): CareerMatch {
  return {
    id: `stored-career-${rank}`,
    rank,
    sourceNumber: rank,
    name: `Stored Ranked Career ${rank}`,
    cluster: 'SYN',
    clusterName: 'Synthetic Careers',
    hollandCode: 'RIA',
    dominantInterest: 'interest_realistic',
    supportingInterests: [],
    studentTopInterests: [],
    aptitudeGates: [],
    personalityDrivers: [],
    softSkillDrivers: [],
    adaptabilityDrivers: [],
    interestCongruence: 90 - rank,
    aptitudeCompatibility: 80 - rank,
    description: `Synthetic description for career ${rank}.`,
    profileStatus: 'REVIEWED',
    match: 99 - rank,
    moduleAlignments: [],
    drivingFactors: [],
    reasons: [],
    workingAgainst: [],
    gapAnalysis: {
      currentStrengths: [],
      aptitudeGaps: [],
      personalityDevelopment: [],
      adaptabilityOpportunities: [],
      softSkillDevelopment: [],
      interestMismatchAlerts: [],
      priority: 'Low',
      supportiveSummary: '',
    },
    class10Pathways: [],
    typicalClass11Subjects: [],
    educationRouteFromSource: '',
    postClass12Route: '',
    entranceQualifications: [],
    professionalSkillsToExplore: [],
    typicalResponsibilities: [],
    relatedRoles: [],
    developmentActivities: [],
    practicalProjects: [],
    mappingRationale: '',
    mappingReviewNotes: [],
    sourceDocument: 'synthetic-fixture',
    sourcePage: 1,
    verificationStatus: 'SOURCE_TRANSCRIBED; CURRENT_RULES_UNVERIFIED',
  };
}

interface RecoveryOptions {
  attemptExists?: boolean;
  resultRow?: Record<string, unknown> | null;
  careerRows?: { recommendation_details: CareerMatch }[];
  scoreRows?: {
    feature_code: string;
    score: string | number | null;
    raw_value: string | number | null;
    answered_count: number;
    unanswered_count: number;
    invalid_count: number;
  }[];
  responseRows?: ResponseRow[];
  existingReport?: { report_id: string; generation_status: 'generated' | 'failed' } | null;
}

function createRecoveryPool(options: RecoveryOptions = {}) {
  const poolQueries: { sql: string; values: readonly unknown[] }[] = [];
  const clientQueries: { sql: string; values: readonly unknown[] }[] = [];
  let connectCount = 0;
  let generatedBytes: Buffer | null = null;
  let reportInsertCount = 0;
  const reportId = '84000000-0000-4000-8000-000000000001';

  const client = {
    async query(sql: string, values: readonly unknown[] = []) {
      clientQueries.push({ sql, values });
      if (sql.includes('SELECT 1 FROM talenttrack.assessment_attempts')) {
        return { rows: options.attemptExists === false ? [] : [{}], rowCount: options.attemptExists === false ? 0 : 1 };
      }
      if (sql.includes('SELECT report_id, generation_status')) {
        return { rows: options.existingReport ? [options.existingReport] : [], rowCount: options.existingReport ? 1 : 0 };
      }
      if (sql.includes('INSERT INTO talenttrack.student_reports')) {
        reportInsertCount += 1;
        return { rows: [], rowCount: 1 };
      }
      if (sql.includes("SET generation_status = 'generated'")) {
        generatedBytes = values[1] as Buffer;
        return { rows: [], rowCount: 1 };
      }
      return { rows: [], rowCount: 1 };
    },
    release() {},
  };

  const pool = {
    async query(sql: string, values: readonly unknown[] = []) {
      poolQueries.push({ sql, values });
      if (sql.includes('SELECT COALESCE(p.preferred_name')) {
        return {
          rows: options.attemptExists === false ? [] : [{ student_name: 'Synthetic Student' }],
          rowCount: options.attemptExists === false ? 0 : 1,
        };
      }
      if (sql.includes('SELECT result.result_id')) {
        return { rows: options.resultRow ? [options.resultRow] : [], rowCount: options.resultRow ? 1 : 0 };
      }
      if (sql.includes('FROM talenttrack.career_recommendations')) {
        return { rows: options.careerRows ?? [], rowCount: options.careerRows?.length ?? 0 };
      }
      if (sql.includes('FROM talenttrack.assessment_dimension_scores')) {
        return { rows: options.scoreRows ?? [], rowCount: options.scoreRows?.length ?? 0 };
      }
      if (sql.includes('FROM talenttrack.assessment_responses')) {
        return { rows: options.responseRows ?? [], rowCount: options.responseRows?.length ?? 0 };
      }
      return { rows: [], rowCount: 0 };
    },
    async connect() {
      connectCount += 1;
      return client;
    },
  };

  return {
    pool: pool as unknown as Pool,
    poolQueries,
    clientQueries,
    connectCount: () => connectCount,
    generatedBytes: () => generatedBytes,
    reportInsertCount: () => reportInsertCount,
    reportId,
  };
}

function storedResultRow(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    result_id: '85000000-0000-4000-8000-000000000001',
    student_ref: 'student.synthetic',
    response_set_id: ATTEMPT_A,
    education_context: null,
    career_recommendation_status: 'ready',
    career_recommendation_message: null,
    eligible_career_count: 6,
    pathway_recommendations: null,
    scoring_key_status: 'draft',
    scoring_key_version: 'draft-fixture',
    question_bank_version: 'question-fixture',
    ...overrides,
  };
}

function completeInterestResponseRows(): ResponseRow[] {
  return questions.filter(question => question.testId === 'interest').map(question => {
    const identity = getRiasecV2QuestionIdentity(question.id);
    return {
      module_code: 'interest',
      question_id: question.id,
      response_state: 'answered',
      selected_option_index: null,
      selected_likert_value: null,
      question_key: identity.questionId,
      option_key: identity.optionIds[0],
    };
  });
}

test('student report routes enforce ownership, return PDFs, and handle missing reports', async () => {
  const studentAToken = createSessionToken();
  const studentBToken = createSessionToken();
  const adminToken = createSessionToken();
  const bytes = Buffer.from('%PDF-1.4 synthetic route report');
  const database = createReportRoutePool(
    [
      { token: studentAToken, user: STUDENT_A },
      { token: studentBToken, user: STUDENT_B },
      { token: adminToken, user: ADMIN },
    ],
    [
      {
        reportId: 'report-a',
        attemptId: ATTEMPT_A,
        ownerId: STUDENT_A.id,
        fileName: 'student-a.pdf',
        bytes,
        generated: true,
      },
      {
        reportId: 'report-b',
        attemptId: ATTEMPT_B,
        ownerId: STUDENT_B.id,
        fileName: 'student-b.pdf',
        bytes,
        generated: true,
      },
    ],
  );

  await withReportServer(database, async baseUrl => {
    const ownReport = await fetch(`${baseUrl}/api/student/attempts/${ATTEMPT_A}/report.pdf`, {
      headers: { Cookie: `tt_session=${studentAToken}` },
    });
    assert.equal(ownReport.status, 403);
    assert.deepEqual(await ownReport.json(), { error: 'student_report_access_denied' });

    const otherStudentReport = await fetch(`${baseUrl}/api/student/attempts/${ATTEMPT_B}/report.pdf`, {
      headers: { Cookie: `tt_session=${studentAToken}` },
    });
    assert.equal(otherStudentReport.status, 403);
    assert.deepEqual(await otherStudentReport.json(), { error: 'student_report_access_denied' });

    const missingReport = await fetch(`${baseUrl}/api/student/attempts/${ATTEMPT_A}/report.pdf`, {
      headers: { Cookie: `tt_session=${studentBToken}` },
    });
    assert.equal(missingReport.status, 403);
    assert.deepEqual(await missingReport.json(), { error: 'student_report_access_denied' });
  });
});

test('admin report retrieval requires an admin session and returns generated PDFs', async () => {
  const studentToken = createSessionToken();
  const adminToken = createSessionToken();
  const reportBytes = Buffer.from('%PDF-1.4 synthetic admin report');
  const database = createReportRoutePool(
    [
      { token: studentToken, user: STUDENT_A },
      { token: adminToken, user: ADMIN },
    ],
    [{
      reportId: 'report-a',
      attemptId: ATTEMPT_A,
      ownerId: STUDENT_A.id,
      fileName: 'student-a.pdf',
      bytes: reportBytes,
      generated: true,
    }],
  );

  await withReportServer(database, async baseUrl => {
    const unauthenticated = await fetch(`${baseUrl}/api/admin/reports/report-a/pdf`);
    assert.equal(unauthenticated.status, 401);

    const student = await fetch(`${baseUrl}/api/admin/reports/report-a/pdf`, {
      headers: { Cookie: `tt_session=${studentToken}` },
    });
    assert.equal(student.status, 403);

    const admin = await fetch(`${baseUrl}/api/admin/reports/report-a/pdf`, {
      headers: { Cookie: `tt_session=${adminToken}` },
    });
    assert.equal(admin.status, 200);
    assert.match(admin.headers.get('content-type') ?? '', /application\/pdf/);
    assert.match(admin.headers.get('content-disposition') ?? '', /inline/);
    assert.equal(Buffer.from(await admin.arrayBuffer()).toString(), reportBytes.toString());

    const missing = await fetch(`${baseUrl}/api/admin/reports/missing-report/pdf`, {
      headers: { Cookie: `tt_session=${adminToken}` },
    });
    assert.equal(missing.status, 404);
    assert.deepEqual(await missing.json(), { error: 'report_not_found' });
  });
});

test('report recovery uses stored recommendation ranking and includes only the top five', async () => {
  const careerRows = Array.from({ length: 6 }, (_, index) => ({
    recommendation_details: careerDetails(index + 1),
  }));
  const recovery = createRecoveryPool({
    resultRow: storedResultRow(),
    careerRows,
    scoreRows: ['realistic', 'investigative', 'artistic', 'social', 'enterprising', 'conventional']
      .map(dimension => ({
        feature_code: `interest_${dimension}`,
        score: 50,
        raw_value: 10,
        answered_count: 20,
        unanswered_count: 0,
        invalid_count: 0,
      })),
    responseRows: completeInterestResponseRows(),
  });

  const report = await regenerateStudentReport(recovery.pool, ATTEMPT_A, questions);

  assert.equal(report.status, 'generated');
  assert.equal(recovery.reportInsertCount(), 1);
  const generated = recovery.generatedBytes();
  assert.ok(generated);
  assert.equal(generated.subarray(0, 4).toString(), '%PDF');
  const pdfText = generated.toString('latin1');
  const rankedCareers = Array.from({ length: 5 }, (_, index) => `Stored Ranked Career ${index + 1}`);
  for (const careerName of rankedCareers) assert.ok(pdfText.includes(careerName));
  assert.ok(!pdfText.includes('Stored Ranked Career 6'));
  for (let index = 0; index < rankedCareers.length - 1; index += 1) {
    assert.ok(pdfText.indexOf(rankedCareers[index]) < pdfText.indexOf(rankedCareers[index + 1]));
  }
});

test('report recovery rejects missing attempts and missing or invalid stored results safely', async t => {
  await t.test('missing completed attempt', async () => {
    const recovery = createRecoveryPool({ attemptExists: false });
    await assert.rejects(
      regenerateStudentReport(recovery.pool, ATTEMPT_A, questions),
      /A completed assessment attempt was not found/,
    );
    assert.equal(recovery.connectCount(), 0);
  });

  await t.test('missing result row', async () => {
    const recovery = createRecoveryPool({ resultRow: null });
    await assert.rejects(
      regenerateStudentReport(recovery.pool, ATTEMPT_A, questions),
      /Saved assessment results were not found/,
    );
    assert.equal(recovery.connectCount(), 0);
  });

  await t.test('stored result without an attempt reference', async () => {
    const recovery = createRecoveryPool({
      resultRow: storedResultRow({ response_set_id: null }),
    });
    await assert.rejects(
      regenerateStudentReport(recovery.pool, ATTEMPT_A, questions),
      /Assessment report requires a saved attempt ID/,
    );
    assert.equal(recovery.connectCount(), 0);
    assert.equal(recovery.reportInsertCount(), 0);
  });
});
