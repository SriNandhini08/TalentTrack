import assert from 'node:assert/strict';
import test from 'node:test';
import { AssessmentResult, CareerMatch } from '../src/types';
import { ApiRequestError, apiService, isAssessmentResultForAttempt } from '../src/services/apiService';
import { setAssessmentPerformanceReporter } from '../src/lib/assessmentPerformance';
import {
  clearActiveLocalAssessmentDraftForAttempt,
  createLocalAssessmentDraft,
  getLocalAssessmentDraftKey,
  inspectLocalAssessmentStartup,
  LOCAL_ASSESSMENT_DRAFT_ACTIVE_KEY,
  LocalAssessmentDraftStorage,
  persistInitialLocalAssessmentDraft,
  startNewLocalAssessmentAttempt,
} from '../src/lib/localAssessmentDraft';

function makeResult(responseSetId: string): AssessmentResult {
  return {
    studentRef: 'student-1',
    responseSetId,
    riasec: {
      Realistic: 50,
      Investigative: 50,
      Artistic: 50,
      Social: 50,
      Enterprising: 50,
      Conventional: 50,
    },
    skills: [],
    personality: [],
    adaptability: [],
    softSkills: [],
    topCareers: [],
    skillGaps: [],
  };
}

test('result validation requires all six normalized RIASEC scores in the 0-to-100 range', () => {
  const validResult = makeResult('attempt-riasec-validation');
  assert.equal(
    isAssessmentResultForAttempt(validResult, 'attempt-riasec-validation', 'student-1'),
    true,
  );
  assert.equal(
    isAssessmentResultForAttempt({
      ...validResult,
      riasec: { ...validResult.riasec, Realistic: 0, Conventional: 100 },
    }, 'attempt-riasec-validation', 'student-1'),
    true,
  );

  const missingScore = { ...validResult.riasec };
  delete missingScore.Realistic;
  const malformedExtraDimension = {
    ...validResult.riasec,
    Curiosity: 50,
  } as unknown as AssessmentResult['riasec'];
  const invalidScores: AssessmentResult['riasec'][] = [
    missingScore,
    { ...validResult.riasec, Realistic: null },
    { ...validResult.riasec, Realistic: Number.NaN },
    { ...validResult.riasec, Realistic: Number.POSITIVE_INFINITY },
    { ...validResult.riasec, Realistic: -0.01 },
    { ...validResult.riasec, Realistic: 100.01 },
    malformedExtraDimension,
    [] as unknown as AssessmentResult['riasec'],
  ];

  invalidScores.forEach(riasec => {
    assert.equal(
      isAssessmentResultForAttempt(
        { ...validResult, riasec },
        'attempt-riasec-validation',
        'student-1',
      ),
      false,
    );
  });
});

function makeCareerMatch(): CareerMatch {
  const evidence = {
    feature: 'aptitude_logical',
    dimension: 'Logical',
    score: 75,
    relativeStanding: 'above_midpoint',
    driverType: 'Aptitude gate',
    developmentAction: 'Practice structured problem solving.',
  } as const;
  return {
    id: 'career-1',
    rank: 1,
    sourceNumber: 1,
    name: 'Career One',
    cluster: 'cluster-one',
    clusterName: 'Cluster One',
    hollandCode: 'RIA',
    dominantInterest: 'interest_realistic',
    supportingInterests: ['interest_realistic'],
    studentTopInterests: [{
      feature: 'interest_realistic',
      dimension: 'Realistic',
      code: 'R',
      score: 75,
      tiedAtCutoff: false,
    }],
    aptitudeGates: [evidence],
    personalityDrivers: [],
    softSkillDrivers: [],
    adaptabilityDrivers: [],
    interestCongruence: 75,
    aptitudeCompatibility: 75,
    description: 'A representative career description.',
    profileStatus: 'REVIEWED',
    match: 75,
    moduleAlignments: [{ module: 'skills', score: 75, features: ['aptitude_logical'] }],
    drivingFactors: [evidence],
    reasons: ['A representative reason.'],
    workingAgainst: [],
    gapAnalysis: {
      currentStrengths: [evidence],
      aptitudeGaps: [],
      interestMismatchAlerts: [],
      personalityDevelopment: [],
      adaptabilityOpportunities: [],
      softSkillDevelopment: [],
      priority: 'Low',
      supportiveSummary: 'A representative summary.',
    },
    class10Pathways: ['S1'],
    typicalClass11Subjects: ['Mathematics'],
    educationRouteFromSource: 'Complete relevant school subjects.',
    postClass12Route: 'Continue to an appropriate qualification.',
    entranceQualifications: [],
    professionalSkillsToExplore: [],
    typicalResponsibilities: [],
    relatedRoles: [],
    developmentActivities: [],
    practicalProjects: [],
    mappingRationale: 'A representative mapping rationale.',
    mappingReviewNotes: [],
    sourceDocument: 'career-source.pdf',
    sourcePage: 1,
    verificationStatus: 'SOURCE_TRANSCRIBED; CURRENT_RULES_UNVERIFIED',
  };
}

test('development result storage keeps assessment attempts separately and retrieves the latest', async () => {
  const values = new Map<string, string>();
  const originalWindow = globalThis.window;
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: {
      localStorage: {
        getItem: (key: string) => values.get(key) ?? null,
        setItem: (key: string, value: string) => { values.set(key, value); },
      },
    },
  });

  try {
    const first = makeResult('attempt-1');
    const second = makeResult('attempt-2');
    await apiService.saveResults(first, 'attempt-1');
    await apiService.saveResults(second, 'attempt-2');

    assert.ok(values.has('talenttrack_development_results:student-1:attempt-1'));
    assert.ok(values.has('talenttrack_development_results:student-1:attempt-2'));
    assert.deepEqual(await apiService.getLatestResults(), second);
  } finally {
    if (originalWindow) {
      Object.defineProperty(globalThis, 'window', { configurable: true, value: originalWindow });
    } else {
      Reflect.deleteProperty(globalThis, 'window');
    }
  }
});

test('completed results are found by exact attempt after reload and repeated saves stay idempotent', async () => {
  const values = new Map<string, string>([
    ['talenttrack_assessment_draft_active', JSON.stringify('attempt-1')],
  ]);
  const originalWindow = globalThis.window;
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: {
      localStorage: {
        getItem: (key: string) => values.get(key) ?? null,
        setItem: (key: string, value: string) => { values.set(key, value); },
      },
    },
  });

  try {
    const first = makeResult('attempt-1');
    const second = makeResult('attempt-2');
    await apiService.saveResults(first, 'attempt-1');
    await apiService.saveResults(second, 'attempt-2');
    await apiService.saveResults(first, 'attempt-1');

    assert.deepEqual(apiService.getLocalResultForAttempt('student-1', 'attempt-1'), first);
    assert.deepEqual(apiService.getLocalResultForAttempt('student-1', 'attempt-2'), second);
    assert.equal(values.get('talenttrack_assessment_draft_active'), JSON.stringify('attempt-1'));
    assert.equal(values.size, 4);
  } finally {
    if (originalWindow) {
      Object.defineProperty(globalThis, 'window', { configurable: true, value: originalWindow });
    } else {
      Reflect.deleteProperty(globalThis, 'window');
    }
  }
});

test('new attempts ignore the global latest result and preserve exact historical results', async () => {
  const values = new Map<string, string>();
  const storage: LocalAssessmentDraftStorage = {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => { values.set(key, value); },
    removeItem: key => { values.delete(key); },
  };
  const originalWindow = globalThis.window;
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: { localStorage: storage },
  });

  try {
    const firstDraft = createLocalAssessmentDraft('attempt-A');
    persistInitialLocalAssessmentDraft(firstDraft, () => {}, storage);
    const firstResult = { ...makeResult('attempt-A'), studentRef: 'local-development-session' };
    await apiService.saveResults(firstResult, 'attempt-A');

    const restoredFirst = inspectLocalAssessmentStartup(
      storage,
      draft => apiService.getLocalResultForAttempt('local-development-session', draft.assessmentAttemptId),
    );
    assert.equal(restoredFirst.status, 'completed');
    if (restoredFirst.status !== 'completed') return;
    assert.equal(restoredFirst.result.responseSetId, restoredFirst.draft.assessmentAttemptId);
    assert.deepEqual(restoredFirst.result, firstResult);

    clearActiveLocalAssessmentDraftForAttempt('attempt-A', storage);
    startNewLocalAssessmentAttempt(
      inspectLocalAssessmentStartup(storage),
      'attempt-B',
      { stage: 'unspecified', class12Subjects: [] },
      () => {},
      storage,
    );
    const restoredSecond = inspectLocalAssessmentStartup(
      storage,
      draft => apiService.getLocalResultForAttempt('local-development-session', draft.assessmentAttemptId),
    );

    assert.equal(restoredSecond.status, 'restored');
    if (restoredSecond.status !== 'restored') return;
    assert.equal(restoredSecond.draft.assessmentAttemptId, 'attempt-B');
    assert.equal(apiService.getLocalResultForAttempt('local-development-session', 'attempt-B'), null);
    assert.deepEqual(await apiService.getLatestResults(), firstResult);
    assert.deepEqual(apiService.getLocalResultForAttempt('local-development-session', 'attempt-A'), firstResult);
    assert.notEqual(values.get(getLocalAssessmentDraftKey('attempt-A')), null);

    const secondResult = { ...makeResult('attempt-B'), studentRef: 'local-development-session' };
    await apiService.saveResults(secondResult, 'attempt-B');
    await apiService.saveResults({ ...secondResult }, 'attempt-B');

    assert.deepEqual(apiService.getLocalResultForAttempt('local-development-session', 'attempt-B'), secondResult);
    assert.deepEqual(apiService.getLocalResultForAttempt('local-development-session', 'attempt-A'), firstResult);
    assert.equal([...values.keys()].filter(key => key.startsWith('talenttrack_development_results:')).length, 2);
    assert.equal(values.get('talenttrack_development_latest_result'), 'talenttrack_development_results:local-development-session:attempt-B');

    const completedSecond = inspectLocalAssessmentStartup(
      storage,
      draft => apiService.getLocalResultForAttempt('local-development-session', draft.assessmentAttemptId),
    );
    assert.equal(completedSecond.status, 'completed');
    if (completedSecond.status !== 'completed') return;
    assert.equal(completedSecond.draft.assessmentAttemptId, 'attempt-B');
    assert.deepEqual(completedSecond.result, secondResult);

    values.set(LOCAL_ASSESSMENT_DRAFT_ACTIVE_KEY, JSON.stringify('attempt-A'));
    const reopenedFirst = inspectLocalAssessmentStartup(
      storage,
      draft => apiService.getLocalResultForAttempt('local-development-session', draft.assessmentAttemptId),
    );
    assert.equal(reopenedFirst.status, 'completed');
    if (reopenedFirst.status !== 'completed') return;
    assert.equal(reopenedFirst.draft.assessmentAttemptId, 'attempt-A');
    assert.deepEqual(reopenedFirst.result, firstResult);
  } finally {
    if (originalWindow) {
      Object.defineProperty(globalThis, 'window', { configurable: true, value: originalWindow });
    } else {
      Reflect.deleteProperty(globalThis, 'window');
    }
  }
});

test('a failed exact result lookup never substitutes the global latest result', async () => {
  const values = new Map<string, string>();
  const storage: LocalAssessmentDraftStorage = {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => { values.set(key, value); },
    removeItem: key => { values.delete(key); },
  };
  const originalWindow = globalThis.window;
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: { localStorage: storage },
  });

  try {
    const firstResult = { ...makeResult('attempt-A'), studentRef: 'local-development-session' };
    await apiService.saveResults(firstResult, 'attempt-A');
    const secondDraft = createLocalAssessmentDraft('attempt-B');
    persistInitialLocalAssessmentDraft(secondDraft, () => {}, storage);
    values.set(
      'talenttrack_development_results:local-development-session:attempt-B',
      '{malformed',
    );

    const startup = inspectLocalAssessmentStartup(
      storage,
      draft => apiService.getLocalResultForAttempt('local-development-session', draft.assessmentAttemptId),
    );

    assert.equal(startup.status, 'storage_error');
    if (startup.status !== 'storage_error') return;
    assert.equal(startup.draft?.assessmentAttemptId, 'attempt-B');
    assert.deepEqual(await apiService.getLatestResults(), firstResult);
    assert.deepEqual(apiService.getLocalResultForAttempt('local-development-session', 'attempt-A'), firstResult);
  } finally {
    if (originalWindow) {
      Object.defineProperty(globalThis, 'window', { configurable: true, value: originalWindow });
    } else {
      Reflect.deleteProperty(globalThis, 'window');
    }
  }
});

test('attempt result association rejects mismatched, missing, and malformed stored results', async () => {
  const values = new Map<string, string>();
  const storage: LocalAssessmentDraftStorage = {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => { values.set(key, value); },
    removeItem: key => { values.delete(key); },
  };
  const originalWindow = globalThis.window;
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: { localStorage: storage },
  });

  try {
    const mismatched = makeResult('attempt-A');
    values.set('talenttrack_development_results:student-1:attempt-B', JSON.stringify(mismatched));
    assert.throws(
      () => apiService.getLocalResultForAttempt('student-1', 'attempt-B'),
      /do not match this assessment attempt/,
    );
    await assert.rejects(
      apiService.saveResults(mismatched, 'attempt-B'),
      /does not match the active assessment attempt/,
    );

    const missingAttempt = makeResult('attempt-B');
    delete missingAttempt.responseSetId;
    values.set('talenttrack_development_results:student-1:attempt-B', JSON.stringify(missingAttempt));
    assert.throws(
      () => apiService.getLocalResultForAttempt('student-1', 'attempt-B'),
      /do not match this assessment attempt/,
    );
    assert.equal(isAssessmentResultForAttempt(missingAttempt, 'attempt-B', 'student-1'), false);

    const draft = createLocalAssessmentDraft('attempt-B');
    persistInitialLocalAssessmentDraft(draft, () => {}, storage);
    values.set('talenttrack_development_results:local-development-session:attempt-B', JSON.stringify({
      studentRef: 'local-development-session',
      responseSetId: 'attempt-B',
      riasec: {},
    }));
    const startup = inspectLocalAssessmentStartup(
      storage,
      savedDraft => apiService.getLocalResultForAttempt(
        'local-development-session',
        savedDraft.assessmentAttemptId,
      ),
    );
    assert.equal(startup.status, 'storage_error');
    if (startup.status === 'storage_error') {
      assert.equal(startup.draft?.assessmentAttemptId, 'attempt-B');
    }

    values.set('talenttrack_development_results:local-development-session:attempt-B', '{broken');
    const malformedStartup = inspectLocalAssessmentStartup(
      storage,
      savedDraft => apiService.getLocalResultForAttempt(
        'local-development-session',
        savedDraft.assessmentAttemptId,
      ),
    );
    assert.equal(malformedStartup.status, 'storage_error');
  } finally {
    if (originalWindow) {
      Object.defineProperty(globalThis, 'window', { configurable: true, value: originalWindow });
    } else {
      Reflect.deleteProperty(globalThis, 'window');
    }
  }
});

test('a complete result with a fully shaped career record is accepted and retrieved', async () => {
  const values = new Map<string, string>();
  const originalWindow = globalThis.window;
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: {
      localStorage: {
        getItem: (key: string) => values.get(key) ?? null,
        setItem: (key: string, value: string) => { values.set(key, value); },
      },
    },
  });

  try {
    const career = makeCareerMatch();
    career.id = ' career-1 ';
    career.name = ' Career One ';
    const result = { ...makeResult('attempt-valid'), topCareers: [career] };
    await apiService.saveResults(result, 'attempt-valid');
    const restored = apiService.getLocalResultForAttempt('student-1', 'attempt-valid');
    assert.deepEqual(restored, result);
    assert.equal(restored?.topCareers[0].id, ' career-1 ');
    assert.equal(restored?.topCareers[0].name, ' Career One ');
  } finally {
    if (originalWindow) {
      Object.defineProperty(globalThis, 'window', { configurable: true, value: originalWindow });
    } else {
      Reflect.deleteProperty(globalThis, 'window');
    }
  }
});

test('stored result retrieval rejects missing career arrays and malformed career records', () => {
  const values = new Map<string, string>();
  const originalWindow = globalThis.window;
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: {
      localStorage: {
        getItem: (key: string) => values.get(key) ?? null,
        setItem: (key: string, value: string) => { values.set(key, value); },
      },
    },
  });

  try {
    const completeResult = makeResult('attempt-malformed');
    const partialCareer = { ...makeCareerMatch() } as unknown as Record<string, unknown>;
    delete partialCareer.match;
    const incorrectlyTypedCareer = { ...makeCareerMatch(), match: '75' };
    const malformedResults: unknown[] = [
      Object.fromEntries(Object.entries(completeResult).filter(([key]) => key !== 'topCareers')),
      { ...completeResult, topCareers: {} },
      { ...completeResult, topCareers: [{ id: 'career-1', name: 'Career One' }] },
      { ...completeResult, topCareers: [partialCareer] },
      { ...completeResult, topCareers: [incorrectlyTypedCareer] },
      { ...completeResult, topCareers: [{}] },
      { ...completeResult, topCareers: [null] },
      { ...completeResult, topCareers: [{ ...makeCareerMatch(), id: '' }] },
      { ...completeResult, topCareers: [{ ...makeCareerMatch(), id: '   ' }] },
      { ...completeResult, topCareers: [{ ...makeCareerMatch(), name: '' }] },
      { ...completeResult, topCareers: [{ ...makeCareerMatch(), name: ' \t ' }] },
    ];

    malformedResults.forEach(result => {
      values.set(
        'talenttrack_development_results:student-1:attempt-malformed',
        JSON.stringify(result),
      );
      assert.throws(
        () => apiService.getLocalResultForAttempt('student-1', 'attempt-malformed'),
        /do not match this assessment attempt/,
      );
    });
  } finally {
    if (originalWindow) {
      Object.defineProperty(globalThis, 'window', { configurable: true, value: originalWindow });
    } else {
      Reflect.deleteProperty(globalThis, 'window');
    }
  }
});

test('development result storage rejects results without a student and attempt reference', async () => {
  const values = new Map<string, string>();
  const originalWindow = globalThis.window;
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: {
      localStorage: {
        getItem: (key: string) => values.get(key) ?? null,
        setItem: (key: string, value: string) => { values.set(key, value); },
      },
    },
  });
  try {
    const incomplete = makeResult('attempt-1');
    delete incomplete.studentRef;
    await assert.rejects(apiService.saveResults(incomplete, 'attempt-1'), /student reference and assessment attempt ID/);
  } finally {
    if (originalWindow) {
      Object.defineProperty(globalThis, 'window', { configurable: true, value: originalWindow });
    } else {
      Reflect.deleteProperty(globalThis, 'window');
    }
  }
});

test('question loads share a successful request and are refreshed after login', async () => {
  const originalFetch = globalThis.fetch;
  const questions = [{ id: 1, testId: 'interest', text: 'Question', options: ['A', 'B'] }];
  let questionRequests = 0;
  globalThis.fetch = async input => {
    if (String(input) === '/api/questions') {
      questionRequests += 1;
      if (questionRequests === 1) {
        return new Response(JSON.stringify({ error: 'questions_unavailable' }), {
          status: 503,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify(questions), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (String(input) === '/api/auth/student/login') {
      return new Response(JSON.stringify({
        csrfToken: 'synthetic-student-csrf-token',
        user: {
          id: 'student-1',
          loginId: 'student-1',
          role: 'student',
          name: 'Student',
          mustChangePassword: false,
        },
      }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    throw new Error('Unexpected API request.');
  };

  try {
    await assert.rejects(apiService.getQuestions(), /questions_unavailable/);
    assert.equal(questionRequests, 1);
    const [first, concurrent] = await Promise.all([
      apiService.getQuestions(),
      apiService.getQuestions(),
    ]);
    assert.deepEqual(first, questions);
    assert.deepEqual(concurrent, questions);
    assert.equal(questionRequests, 2);
    await apiService.getQuestions();
    assert.equal(questionRequests, 2);

    await apiService.loginStudent('student-1', 'synthetic-password');
    await apiService.getQuestions();
    assert.equal(questionRequests, 3);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('admin password login uses the admin endpoint and applies the returned CSRF token', async () => {
  const originalFetch = globalThis.fetch;
  const requests: Array<{ url: string; init?: RequestInit }> = [];
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    requests.push({ url, init });
    if (url === '/api/auth/admin/login') {
      return new Response(JSON.stringify({
        csrfToken: 'synthetic-admin-csrf-token',
        user: {
          id: 'admin-1',
          loginId: 'approved-admin@example.test',
          role: 'admin',
          name: 'Administrator',
          mustChangePassword: false,
        },
      }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    if (url === '/api/auth/change-password') {
      return new Response(null, { status: 204 });
    }
    if (url === '/api/auth/me') {
      return new Response(JSON.stringify({ error: 'authentication_required' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    throw new Error('Unexpected API request.');
  };

  try {
    const user = await apiService.loginAdmin('approved-admin@example.test', 'synthetic-password');
    assert.equal(user.role, 'admin');
    assert.equal(requests[0].url, '/api/auth/admin/login');
    assert.equal(requests[0].init?.credentials, 'same-origin');
    assert.deepEqual(JSON.parse(String(requests[0].init?.body)), {
      email: 'approved-admin@example.test',
      password: 'synthetic-password',
    });

    await apiService.changePassword('synthetic-password', 'synthetic-new-password');
    assert.equal(requests[1].url, '/api/auth/change-password');
    assert.equal(
      new Headers(requests[1].init?.headers).get('X-CSRF-Token'),
      'synthetic-admin-csrf-token',
    );

    assert.equal(await apiService.getCurrentUser(), null);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('assessment answer retries reuse the same request ID and expected revision', async () => {
  const originalFetch = globalThis.fetch;
  const requests: Array<{ body: string | null; headers: Headers }> = [];
  globalThis.fetch = async (_input, init) => {
    requests.push({
      body: typeof init?.body === 'string' ? init.body : null,
      headers: new Headers(init?.headers),
    });
    const status = requests.length === 1 ? 503 : 200;
    return new Response(
      JSON.stringify(status === 200 ? { revision: 3 } : { error: 'temporary_unavailable' }),
      { status, headers: { 'Content-Type': 'application/json' } },
    );
  };

  try {
    const revision = await apiService.saveAssessmentAnswer(
      'attempt-1',
      'skills',
      42,
      2,
      2,
      'b9a2c83f-95f2-4ed8-bc89-87ba93c672fb',
    );
    assert.equal(revision, 3);
    assert.equal(requests.length, 2);
    assert.equal(requests[0].body, requests[1].body);
    assert.equal(JSON.parse(requests[0].body ?? '{}').expectedRevision, 2);
    assert.equal(JSON.parse(requests[1].body ?? '{}').requestId, 'b9a2c83f-95f2-4ed8-bc89-87ba93c672fb');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('assessment answer saves retry network, rate-limit, and 5xx failures with a stable request body', async () => {
  const originalFetch = globalThis.fetch;
  const events: Array<{
    event: string;
    durationMs?: number;
    retryCount?: number;
    retryDelayMs?: number;
    status?: number;
    outcome?: string;
    serverTiming?: Record<string, number>;
  }> = [];
  setAssessmentPerformanceReporter(event => events.push(event));
  const bodies: string[] = [];
  let calls = 0;
  globalThis.fetch = async (_input, init) => {
    calls += 1;
    bodies.push(String(init?.body));
    if (calls === 1) throw new TypeError('temporary network failure');
    const status = calls === 2 ? 429 : calls === 3 ? 503 : 200;
    return new Response(
      JSON.stringify(status === 200 ? { revision: 3 } : { error: 'temporary_unavailable' }),
      {
        status,
        headers: {
          'Content-Type': 'application/json',
          ...(status === 503
            ? { 'Server-Timing': 'pool;dur=2, db;dur=3, transaction;dur=1, handler;dur=6' }
            : {}),
        },
      },
    );
  };

  try {
    const revision = await apiService.saveAssessmentAnswer(
      'attempt-network-retry',
      'skills',
      42,
      2,
      2,
      'b9a2c83f-95f2-4ed8-bc89-87ba93c672fb',
    );
    assert.equal(revision, 3);
    assert.equal(calls, 4);
    assert.equal(new Set(bodies).size, 1);
    const requestEvents = events.filter(event => event.event === 'http_request');
    assert.deepEqual(requestEvents.map(event => event.status), [0, 429, 503, 200]);
    assert.deepEqual(requestEvents[2].serverTiming, {
      pool: 2,
      db: 3,
      transaction: 1,
      handler: 6,
    });
    assert.equal(events.filter(event => event.event === 'save_retry').length, 3);
    const retrySummary = events.find(event => event.event === 'save_retry_total');
    assert.equal(retrySummary?.retryCount, 3);
    assert.equal(retrySummary?.outcome, 'success');
    assert.ok((retrySummary?.durationMs ?? 0) > 0);
  } finally {
    globalThis.fetch = originalFetch;
    setAssessmentPerformanceReporter(null);
  }
});

test('assessment requests tolerate absent and malformed Server-Timing headers', async () => {
  const originalFetch = globalThis.fetch;
  const events: Array<{ event: string; serverTiming?: Record<string, number> }> = [];
  let calls = 0;
  setAssessmentPerformanceReporter(event => events.push(event));
  globalThis.fetch = async () => {
    calls += 1;
    return new Response(JSON.stringify({
      attempt: null,
      resumeRequired: false,
      recoveryAuthorized: false,
      modules: [],
      answers: null,
      answerRevisions: null,
      result: null,
    }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        ...(calls === 1 ? {} : { 'Server-Timing': 'broken;dur=NaN, private;dur=4' }),
      },
    });
  };

  try {
    await apiService.getCurrentAssessmentAttempt();
    await apiService.getCurrentAssessmentAttempt();
    assert.equal(events.filter(event => event.event === 'http_request').length, 2);
    assert.ok(events.every(event => event.serverTiming === undefined));
  } finally {
    globalThis.fetch = originalFetch;
    setAssessmentPerformanceReporter(null);
  }
});

test('assessment answer saves do not retry permanent client errors', async () => {
  const originalFetch = globalThis.fetch;
  const events: Array<{ event: string; status?: number; outcome?: string; durationMs?: number }> = [];
  setAssessmentPerformanceReporter(event => events.push(event));
  let calls = 0;
  globalThis.fetch = async () => {
    calls += 1;
    return new Response(JSON.stringify({ error: 'invalid_assessment_response' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  };

  try {
    await assert.rejects(
      apiService.saveAssessmentAnswer(
        'attempt-permanent-error',
        'skills',
        42,
        2,
        2,
        'b9a2c83f-95f2-4ed8-bc89-87ba93c672fb',
      ),
      error => error instanceof ApiRequestError && error.status === 400,
    );
    assert.equal(calls, 1);
    const requestEvent = events.find(event => event.event === 'http_request');
    assert.equal(requestEvent?.status, 400);
    assert.equal(requestEvent?.outcome, 'failed');
    assert.ok(typeof requestEvent?.durationMs === 'number');
    assert.equal(events.some(event => event.event === 'save_retry'), false);
  } finally {
    globalThis.fetch = originalFetch;
    setAssessmentPerformanceReporter(null);
  }
});

test('assessment submission requests reuse the same attempt ID instead of starting another attempt', async () => {
  const originalFetch = globalThis.fetch;
  const urls: string[] = [];
  globalThis.fetch = async (input) => {
    urls.push(String(input));
    return new Response(JSON.stringify({
      status: 'completed',
      attemptId: 'attempt-1',
      reportPendingCounselling: true,
      message: 'Assessment completed.',
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };

  try {
    const result = await apiService.submitAssessmentAttempt('attempt-1');
    assert.equal(result.status, 'completed');
    assert.equal(result.attemptId, 'attempt-1');
    assert.equal(result.reportPendingCounselling, true);
    await apiService.submitAssessmentAttempt('attempt-1');
    assert.deepEqual(urls, [
      '/api/student/attempts/attempt-1/submit',
      '/api/student/attempts/attempt-1/submit',
    ]);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('assessment module-start requests are shared while pending and after success', async () => {
  const originalFetch = globalThis.fetch;
  let requestCount = 0;
  let resolveResponse!: (response: Response) => void;
  const responsePromise = new Promise<Response>(resolve => { resolveResponse = resolve; });
  globalThis.fetch = async () => {
    requestCount += 1;
    return responsePromise;
  };

  try {
    const first = apiService.startAssessmentModule('singleflight-attempt', 'skills');
    const second = apiService.startAssessmentModule('singleflight-attempt', 'skills');
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(requestCount, 1);

    resolveResponse(new Response(JSON.stringify({ status: 'in_progress' }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    }));
    await Promise.all([first, second]);
    await apiService.startAssessmentModule('singleflight-attempt', 'skills');
    assert.equal(requestCount, 1);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('failed module-start requests can be retried', async () => {
  const originalFetch = globalThis.fetch;
  let requestCount = 0;
  globalThis.fetch = async () => {
    requestCount += 1;
    return new Response(
      JSON.stringify(requestCount === 1 ? { error: 'temporary_unavailable' } : { status: 'in_progress' }),
      {
        status: requestCount === 1 ? 503 : 200,
        headers: { 'Content-Type': 'application/json' },
      },
    );
  };

  try {
    await assert.rejects(
      apiService.startAssessmentModule('retry-attempt', 'skills'),
      error => error instanceof ApiRequestError && error.status === 503,
    );
    await apiService.startAssessmentModule('retry-attempt', 'skills');
    assert.equal(requestCount, 2);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('API request errors preserve server status and machine-readable code', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(
    JSON.stringify({ error: 'assessment_processing_admin_retry_required' }),
    { status: 409, headers: { 'Content-Type': 'application/json' } },
  );

  try {
    await assert.rejects(
      apiService.submitAssessmentAttempt('attempt-1'),
      (error: unknown) => error instanceof ApiRequestError
        && error.status === 409
        && error.code === 'assessment_processing_admin_retry_required',
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('assessment save errors preserve the server conflict reason', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(
    JSON.stringify({
      error: 'assessment_response_conflict',
      reason: 'idempotency_mismatch',
    }),
    { status: 409, headers: { 'Content-Type': 'application/json' } },
  );

  try {
    await assert.rejects(
      apiService.saveAssessmentAnswer(
        'attempt-conflict',
        'skills',
        1,
        2,
        4,
        'b9a2c83f-95f2-4ed8-bc89-87ba93c672fb',
      ),
      (error: unknown) => error instanceof ApiRequestError
        && error.status === 409
        && error.code === 'assessment_response_conflict'
        && error.reason === 'idempotency_mismatch',
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});
