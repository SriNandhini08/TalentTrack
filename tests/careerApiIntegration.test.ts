import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import express from 'express';
import { parse } from 'csv-parse/sync';
import { Pool } from 'pg';
import {
  Question,
  TestId,
} from '../src/types';
import {
  ASSESSMENT_SCORING_KEY_EXPECTATION,
  scoreAssessmentAnswers,
} from '../src/lib/assessmentScoring';
import { getRiasecV2QuestionIdentity } from '../src/lib/riasecScoring';
import { validateAssessmentScoringKey } from '../src/lib/assessmentScoringKey';
import { getCareerRecommendations } from '../src/lib/careerRecommendations';
import { createAssessmentApiRouter } from '../src/server/apiRoutes';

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

const rawScoringKey: unknown = JSON.parse(
  readFileSync(new URL('../data/scoring-key-v2.json', import.meta.url), 'utf8'),
);
const draftScoringKey = {
  ...(rawScoringKey as Record<string, unknown>),
  status: 'draft',
};
const draftKeyValidation = validateAssessmentScoringKey(
  draftScoringKey,
  questions,
  ASSESSMENT_SCORING_KEY_EXPECTATION,
);
if (!draftKeyValidation.valid) {
  throw new Error(draftKeyValidation.issues.map(issue => issue.message).join('; '));
}
const approvedTestKey = {
  ...(rawScoringKey as Record<string, unknown>),
  status: 'approved',
  review: {
    reviewerRole: 'Synthetic test fixture',
    reviewedAt: '2026-01-01T00:00:00.000Z',
    evidenceRefs: ['synthetic-test-fixture'],
  },
};
const keyValidation = validateAssessmentScoringKey(
  approvedTestKey,
  questions,
  ASSESSMENT_SCORING_KEY_EXPECTATION,
);
if (!keyValidation.valid || !keyValidation.value.readyForScoring) {
  throw new Error('Synthetic approved scoring-key fixture must be ready for scoring.');
}
const scoringKey = keyValidation.value.key;

function completeAnswers() {
  const skills: unknown[] = Array.from({ length: 30 }, () => 0);
  const adaptability: unknown[] = Array.from({ length: 30 }, () => 0);
  const softSkills: unknown[] = Array.from({ length: 30 }, () => 0);
  for (const item of scoringKey.items) {
    if (item.status === 'scored' && item.testId === 'skills' && item.method === 'correct_option') {
      skills[item.questionId - 1] = item.correctOptionIndex;
    } else if (item.status === 'scored' && item.method === 'option_contributions') {
      const maxOption = item.optionScores.reduce((best, option) =>
        option.values[0] > best.values[0] ? option : best,
      item.optionScores[0]);
      if (item.testId === 'adaptability') adaptability[item.questionId - 1] = maxOption.optionIndex;
      if (item.testId === 'soft-skills') softSkills[item.questionId - 1] = maxOption.optionIndex;
    }
  }
  return {
    interest: Array.from({ length: 30 }, (_, index) => {
      const identity = getRiasecV2QuestionIdentity(index + 1);
      return { questionId: identity.questionId, optionId: identity.optionIds[0] };
    }),
    skills,
    personality: Array.from({ length: 30 }, () => 3),
    adaptability,
    'soft-skills': softSkills,
  };
}

test('assessment API returns the same 27 scores used for backend career matches without exposing the key', async () => {
  const answers = completeAnswers();
  const scoring = scoreAssessmentAnswers(answers, questions, keyValidation);
  const educationContext = {
    stage: 'class12' as const,
    class12Subjects: ['Physics', 'Chemistry', 'Mathematics'],
  };
  const expectedCareers = getCareerRecommendations(scoring.featureScores, undefined, educationContext);
  const app = express();
  app.use(express.json());
  let databaseAvailable = true;
  app.use(createAssessmentApiRouter(questions, keyValidation, async () => {
    if (!databaseAvailable) throw new Error('Simulated database outage');
  }));
  const server = createServer(app);

  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    const response = await fetch(`http://127.0.0.1:${address.port}/api/predict`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        guest: true,
        answers,
        studentRef: 'local-development-session',
        responseSetId: 'attempt-test',
        educationContext,
      }),
    });
    assert.equal(response.status, 200);
    const payload = await response.json() as Record<string, unknown>;

    assert.equal(payload.studentRef, 'local-development-session');
    assert.equal(payload.responseSetId, 'attempt-test');
    assert.deepEqual(payload.educationContext, educationContext);
    assert.deepEqual(payload.featureScores, scoring.featureScores);
    assert.equal(Object.keys(payload.featureScores as object).length, 27);
    assert.deepEqual(payload.topCareers, expectedCareers.recommendations);
    const topCareers = payload.topCareers as Array<{
      match: number;
      routeStatus?: { status: string; explanation: string };
    }>;
    assert.ok(topCareers.every((career, index) =>
      index === 0 || topCareers[index - 1].match >= career.match,
    ));
    assert.ok(topCareers.every(career => career.routeStatus));
    assert.deepEqual(payload.pathwayRecommendations, expectedCareers.pathwayRecommendations);
    assert.equal(payload.careerRecommendationStatus, expectedCareers.status);
    assert.deepEqual(payload.riasecTopDimensions, scoring.riasecTopDimensions);
    assert.equal(JSON.stringify(payload).includes('correctOptionIndex'), false);
    assert.equal(JSON.stringify(payload).includes('optionScores'), false);
    assert.equal(JSON.stringify(payload).includes('targetFeature'), false);
    assert.equal(JSON.stringify(payload).includes('"weight"'), false);
    assert.equal(JSON.stringify(payload).includes('"fit"'), false);
    assert.equal(JSON.stringify(payload).includes('"contribution"'), false);

    const databaseHealthResponse = await fetch(`http://127.0.0.1:${address.port}/api/health/database`);
    assert.equal(databaseHealthResponse.status, 200);
    assert.deepEqual(await databaseHealthResponse.json(), { status: 'ok', database: 'connected' });

    databaseAvailable = false;
    const unavailableDatabaseResponse = await fetch(`http://127.0.0.1:${address.port}/api/health/database`);
    assert.equal(unavailableDatabaseResponse.status, 503);
    assert.deepEqual(await unavailableDatabaseResponse.json(), { status: 'error', database: 'unavailable' });
    const healthResponse = await fetch(`http://127.0.0.1:${address.port}/api/health`);
    const healthPayload = await healthResponse.json() as { scoringAvailable: boolean };
    assert.equal(healthPayload.scoringAvailable, true);

    const invalidIdentityResponse = await fetch(`http://127.0.0.1:${address.port}/api/predict`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ guest: true, answers, studentRef: 'invalid reference', responseSetId: 'attempt-test' }),
    });

    test('stateless prediction rejects a draft scoring key with a safe response', async () => {
      const app = express();
      app.use(express.json());
      app.use(createAssessmentApiRouter(questions, draftKeyValidation, async () => {}));
      const server = createServer(app);

      await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
      try {
        const address = server.address();
        assert.ok(address && typeof address !== 'string');
        const response = await fetch(`http://127.0.0.1:${address.port}/api/predict`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            guest: true,
            answers: completeAnswers(),
            studentRef: 'student-test',
            responseSetId: 'attempt-test',
          }),
        });
        assert.equal(response.status, 503);
        assert.deepEqual(await response.json(), {
          error: 'scoring_unavailable',
          message: 'Assessment scoring is currently unavailable. Please contact an administrator.',
        });
        const healthResponse = await fetch(`http://127.0.0.1:${address.port}/api/health`);
        const healthPayload = await healthResponse.json() as { scoringAvailable: boolean };
        assert.equal(healthPayload.scoringAvailable, false);
      } finally {
        await new Promise<void>((resolve, reject) => {
          server.close(error => error ? reject(error) : resolve());
        });
      }
    });
    assert.equal(invalidIdentityResponse.status, 400);

    const incompleteAnswers = completeAnswers();
    incompleteAnswers.interest = incompleteAnswers.interest.slice(0, 23);
    const incompletePredictionResponse = await fetch(`http://127.0.0.1:${address.port}/api/predict`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        guest: true,
        answers: incompleteAnswers,
        studentRef: 'local-development-session',
        responseSetId: 'attempt-test',
      }),
    });
    assert.equal(incompletePredictionResponse.status, 422);
    assert.deepEqual(await incompletePredictionResponse.json(), {
      error: 'insufficient_interest_answers',
      message: 'At least 24 valid RIASEC responses are required; received 23.',
    });

    const invalidEducationResponse = await fetch(`http://127.0.0.1:${address.port}/api/predict`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        guest: true,
        answers,
        studentRef: 'local-development-session',
        responseSetId: 'attempt-test',
        educationContext: { stage: 'class12', class12Subjects: ['Not a valid subject'] },
      }),
    });
    assert.equal(invalidEducationResponse.status, 400);
  } finally {
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
});

test('prediction endpoint rejects authenticated student and admin sessions while allowing anonymous guests', async () => {
  const mockPool = {
    async query() {
      return { rows: [{ 1: 1 }], rowCount: 1 };
    },
  } as unknown as Pool;
  const app = express();
  app.use(express.json());
  app.use(createAssessmentApiRouter(
    questions,
    keyValidation,
    async () => {},
    mockPool,
  ));
  const server = createServer(app);

  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    const body = JSON.stringify({
      guest: true,
      answers: completeAnswers(),
      studentRef: 'guest-anonymous',
      responseSetId: 'guest-attempt',
    });

    const anonymous = await fetch(`http://127.0.0.1:${address.port}/api/predict`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
    });
    assert.equal(anonymous.status, 200);

    for (const cookieName of ['a'.repeat(43), 'b'.repeat(43)]) {
      const authenticated = await fetch(`http://127.0.0.1:${address.port}/api/predict`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: `tt_session=${cookieName}`,
        },
        body,
      });
      assert.equal(authenticated.status, 403);
      assert.deepEqual(await authenticated.json(), { error: 'authenticated_assessment_required' });
    }
  } finally {
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
});
