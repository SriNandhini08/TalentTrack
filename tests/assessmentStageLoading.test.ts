import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { ApiRequestError, apiService } from '../src/services/apiService';
import {
  getAssessmentCurrentQuestionIndex,
  getAssessmentStageLoadInputs,
  getFirstUnresolvedAssessmentQuestionIndex,
  loadAssessmentStage,
  mergePendingAssessmentAnswers,
  restoreLocalAssessmentAnswers,
} from '../src/lib/assessmentStageLoader';
import { AssessmentAnswers, Question, TestId, UserSession } from '../src/types';

const attemptId = 'c0000000-0000-4000-8000-000000000001';
const questions: Question[] = [
  {
    id: 1,
    testId: 'interest',
    text: 'Question one',
    options: ['A', 'B'],
    questionKey: 'RIASEC-1',
    optionIds: ['RIASEC-1-A', 'RIASEC-1-B'],
  },
  {
    id: 2,
    testId: 'interest',
    text: 'Question two',
    options: ['A', 'B'],
    questionKey: 'RIASEC-2',
    optionIds: ['RIASEC-2-A', 'RIASEC-2-B'],
  },
];

function makeCurrent(
  statuses: Partial<Record<TestId, string>> = {},
): Awaited<ReturnType<typeof apiService.getCurrentAssessmentAttempt>> {
  const moduleCodes: TestId[] = ['interest', 'skills', 'personality', 'adaptability', 'soft-skills'];
  return {
    attempt: {
      attemptId,
      attemptNumber: 1,
      status: 'in_progress',
      educationContext: null,
      startedAt: '2026-01-01T00:00:00.000Z',
      submittedAt: null,
    },
    resumeRequired: false,
    recoveryAuthorized: false,
    modules: moduleCodes.map(module_code => ({
      module_code,
      status: statuses[module_code] ?? 'pending',
      started_at: null,
      completed_at: null,
    })),
    answers: { interest: [1, null] },
    answerRevisions: { interest: [2, 0] },
    result: null,
  };
}

const localApi = {
  getQuestions: async () => questions,
  getCurrentAssessmentAttempt: async () => makeCurrent({ interest: 'in_progress' }),
  startAssessmentModule: async (_attemptId: string, moduleCode: string) => ({
    status: 'in_progress' as const,
    moduleCode,
    answers: [1, null],
    answerRevisions: [2, 0],
  }),
};

test('stage inputs stay stable when only the mutable session object changes', () => {
  const session: UserSession = {
    id: 'student',
    assessmentAttemptId: attemptId,
    persisted: true,
    name: 'Student',
    currentTest: 'interest',
    answers: {
      interest: [],
      skills: [],
      personality: [],
      adaptability: [],
      'soft-skills': [],
    },
  };
  const before = getAssessmentStageLoadInputs('interest', session);
  const updatedSession: UserSession = {
    ...session,
    answers: { ...session.answers, interest: [{ questionId: 'RIASEC-1', optionId: 'RIASEC-1-A' }] },
  };
  const after = getAssessmentStageLoadInputs('interest', updatedSession);

  assert.deepEqual(after, before);
  const source = readFileSync(new URL('../src/pages/Assessment.tsx', import.meta.url), 'utf8');
  assert.match(source, /}, \[stageTestId, persisted, attemptId, navigate, location\.state\]\);/);
  assert.doesNotMatch(source, /}, \[[^\]]*\bsession\b[^\]]*\]\);/);
});

test('stage completion keeps its success transition but bounds the navigation wait', () => {
  const source = readFileSync(new URL('../src/pages/Assessment.tsx', import.meta.url), 'utf8');
  const finish = source.slice(source.indexOf('const finish = async'), source.indexOf('const goTo ='));

  assert.match(finish, /await apiService\.completeAssessmentModule/);
  assert.match(finish, /setIsTransitioning\(true\)/);
  assert.match(finish, /\}, 300\);/);
  assert.doesNotMatch(finish, /\}, 1100\);/);
});

test('a completed module redirects without sending another start request', async () => {
  let startCount = 0;
  const api = {
    ...localApi,
    getCurrentAssessmentAttempt: async () => makeCurrent({
      interest: 'completed',
      skills: 'pending',
    }),
    startAssessmentModule: async (_attemptId: string, moduleCode: string) => {
      startCount += 1;
      return {
        status: 'in_progress' as const,
        moduleCode,
        answers: [1, null],
        answerRevisions: [2, 0],
      };
    },
  };

  const result = await loadAssessmentStage(api, 'interest', true, attemptId, () => true);

  assert.equal(result?.redirectTo, '/assessment/skills');
  assert.equal(startCount, 0);
});

test('a stale module response is ignored before it can load or start the module', async () => {
  let resolveCurrent!: (value: Awaited<ReturnType<typeof apiService.getCurrentAssessmentAttempt>>) => void;
  let currentReads = 0;
  let startCount = 0;
  let current = true;
  const api = {
    ...localApi,
    getCurrentAssessmentAttempt: () => {
      currentReads += 1;
      return new Promise<Awaited<ReturnType<typeof apiService.getCurrentAssessmentAttempt>>>(resolve => {
        resolveCurrent = resolve;
      });
    },
    startAssessmentModule: async (_attemptId: string, moduleCode: string) => {
      startCount += 1;
      return {
        status: 'in_progress' as const,
        moduleCode,
        answers: [1, null],
        answerRevisions: [2, 0],
      };
    },
  };

  const pending = loadAssessmentStage(api, 'interest', true, attemptId, () => current);
  while (currentReads === 0) await new Promise(resolve => setImmediate(resolve));
  current = false;
  resolveCurrent(makeCurrent({ interest: 'pending' }));

  assert.equal(await pending, null);
  assert.equal(startCount, 0);
});

test('current-stage answers and revisions are restored and genuine load errors propagate', async () => {
  const restored = await loadAssessmentStage(
    localApi,
    'interest',
    true,
    attemptId,
    () => true,
  );
  assert.deepEqual(restored?.answers, [1]);
  assert.equal(restored?.currentQuestionIndex, 1);
  assert.equal(restored?.started, true);
  assert.equal(restored?.answerRevisions.get(1), 2);

  const failingApi = {
    ...localApi,
    getQuestions: async () => { throw new Error('questions unavailable'); },
  };
  await assert.rejects(
    loadAssessmentStage(failingApi, 'interest', true, attemptId, () => true),
    /questions unavailable/,
  );
});

test('resume cursor uses server answers plus valid pending answers and never skips an earlier unanswered question', () => {
  const pendingFirst = mergePendingAssessmentAnswers(
    questions,
    [],
    [{ questionId: 1, answer: 0 }],
  );
  assert.deepEqual(pendingFirst, [0]);
  assert.equal(getAssessmentCurrentQuestionIndex(questions, pendingFirst), 1);

  const pendingLater = mergePendingAssessmentAnswers(
    questions,
    [],
    [{ questionId: 2, answer: 1 }],
  );
  assert.deepEqual(pendingLater, [, 1]);
  assert.equal(getAssessmentCurrentQuestionIndex(questions, pendingLater), 0);

  const recoveredAfterRemount = mergePendingAssessmentAnswers(
    questions,
    [],
    [{ questionId: 2, answer: 1 }],
  );
  assert.deepEqual(recoveredAfterRemount, pendingLater);
  assert.equal(getAssessmentCurrentQuestionIndex(questions, recoveredAfterRemount), 0);

  const allAnswered = mergePendingAssessmentAnswers(
    questions,
    [1, 0],
    [],
  );
  assert.equal(getAssessmentCurrentQuestionIndex(questions, allAnswered), 1);
});

test('invalid pending answers do not overlay server answers or move the resume cursor', () => {
  const merged = mergePendingAssessmentAnswers(
    questions,
    [],
    [{ questionId: 1, answer: 7 }],
  );
  assert.deepEqual(merged, []);
  assert.equal(getAssessmentCurrentQuestionIndex(questions, merged), 0);
});

test('invalid restored server answers remain identified and the cursor returns to the affected question', async () => {
  const skillQuestions: Question[] = [
    { id: 31, testId: 'skills', text: 'Skill one', options: ['A', 'B', 'C', 'D'] },
    { id: 32, testId: 'skills', text: 'Skill two', options: ['A', 'B', 'C', 'D'] },
    { id: 33, testId: 'skills', text: 'Skill three', options: ['A', 'B', 'C', 'D'] },
  ];
  const current = {
    ...makeCurrent({ skills: 'in_progress' }),
    answers: { skills: [2, 8, null] },
    answerRevisions: { skills: [1, 2, 3] },
    invalidAnswerQuestionIds: { skills: [32] },
  };
  const api = {
    ...localApi,
    getQuestions: async () => skillQuestions,
    getCurrentAssessmentAttempt: async () => current,
  };

  const restored = await loadAssessmentStage(api, 'skills', true, attemptId, () => true);

  assert.deepEqual(restored?.answers, [2]);
  assert.deepEqual(restored?.invalidQuestionIds, [32]);
  assert.equal(restored?.currentQuestionIndex, 1);
  assert.equal(restored?.started, true);
});

test('local session restoration preserves completed Adaptability selections', () => {
  const adaptabilityQuestions: Question[] = [
    { id: 91, testId: 'adaptability', text: 'Adaptability one', options: ['A', 'B', 'C', 'D'] },
    { id: 92, testId: 'adaptability', text: 'Adaptability two', options: ['A', 'B', 'C', 'D'] },
  ];
  const session: UserSession = {
    id: 'local',
    assessmentAttemptId: attemptId,
    name: 'Local',
    currentTest: 'adaptability',
    answers: {
      interest: [],
      skills: [],
      personality: [],
      adaptability: [2, 3],
      'soft-skills': [],
    },
  };

  assert.deepEqual(
    restoreLocalAssessmentAnswers('adaptability', adaptabilityQuestions, session.answers),
    { answers: [2, 3], issues: [] },
  );
});

test('local restoration validates all five module encodings and preserves valid choices', () => {
  const localQuestions: Question[] = [
    { id: 1, testId: 'interest', text: 'Interest one', options: ['A', 'B'], questionKey: 'RIASEC-1', optionIds: ['RIASEC-1-A', 'RIASEC-1-B'] },
    { id: 2, testId: 'interest', text: 'Interest two', options: ['A', 'B'], questionKey: 'RIASEC-2', optionIds: ['RIASEC-2-A', 'RIASEC-2-B'] },
    { id: 1, testId: 'skills', text: 'Skill one', options: ['A', 'B', 'C', 'D'] },
    { id: 2, testId: 'skills', text: 'Skill two', options: ['A', 'B', 'C', 'D'] },
    { id: 1, testId: 'personality', text: 'Personality one', options: ['A', 'B', 'C', 'D', 'E'] },
    { id: 2, testId: 'personality', text: 'Personality two', options: ['A', 'B', 'C', 'D', 'E'] },
    { id: 1, testId: 'adaptability', text: 'Adaptability one', options: ['A', 'B', 'C', 'D'] },
    { id: 2, testId: 'adaptability', text: 'Adaptability two', options: ['A', 'B', 'C', 'D'] },
    { id: 1, testId: 'soft-skills', text: 'Soft skill one', options: ['A', 'B', 'C', 'D'] },
    { id: 2, testId: 'soft-skills', text: 'Soft skill two', options: ['A', 'B', 'C', 'D'] },
  ];
  const savedAnswers: AssessmentAnswers = {
    interest: [
      { questionId: 'RIASEC-1', optionId: 'RIASEC-1-B' },
      { questionId: 'RIASEC-2', optionId: 'RIASEC-2-A' },
    ],
    skills: [0, 3],
    personality: [1, 5],
    adaptability: [3, 0],
    'soft-skills': [1, 2],
  };
  const original = JSON.parse(JSON.stringify(savedAnswers)) as AssessmentAnswers;

  assert.deepEqual(
    restoreLocalAssessmentAnswers('interest', localQuestions.filter(question => question.testId === 'interest'), savedAnswers),
    { answers: [1, 0], issues: [] },
  );
  assert.deepEqual(
    restoreLocalAssessmentAnswers('skills', localQuestions.filter(question => question.testId === 'skills'), savedAnswers),
    { answers: [0, 3], issues: [] },
  );
  assert.deepEqual(
    restoreLocalAssessmentAnswers('personality', localQuestions.filter(question => question.testId === 'personality'), savedAnswers),
    { answers: [4, 0], issues: [] },
  );
  assert.deepEqual(
    restoreLocalAssessmentAnswers('adaptability', localQuestions.filter(question => question.testId === 'adaptability'), savedAnswers),
    { answers: [3, 0], issues: [] },
  );
  assert.deepEqual(
    restoreLocalAssessmentAnswers('soft-skills', localQuestions.filter(question => question.testId === 'soft-skills'), savedAnswers),
    { answers: [1, 2], issues: [] },
  );
  assert.deepEqual(savedAnswers, original);
});

test('local restoration keeps valid values and identifies missing, explicit-invalid and out-of-range positions', () => {
  const questions: Question[] = [
    { id: 91, testId: 'adaptability', text: 'First', options: ['A', 'B', 'C', 'D'] },
    { id: 92, testId: 'adaptability', text: 'Second', options: ['A', 'B', 'C', 'D'] },
    { id: 93, testId: 'adaptability', text: 'Third', options: ['A', 'B', 'C', 'D'] },
  ];
  const sessionAnswers = {
    interest: [],
    skills: [],
    personality: [],
    adaptability: [2, null, 8],
    'soft-skills': [],
  } as unknown as AssessmentAnswers;
  const restored = restoreLocalAssessmentAnswers('adaptability', questions, sessionAnswers);

  assert.deepEqual(restored.answers, [2]);
  assert.deepEqual(
    restored.issues.map(issue => [issue.questionId, issue.status, issue.category]),
    [
      [92, 'invalid', 'invalid_type'],
      [93, 'invalid', 'out_of_range'],
    ],
  );
  assert.deepEqual(sessionAnswers.adaptability, [2, null, 8]);

  const sparse: number[] = [];
  sparse[0] = 2;
  sparse.length = 3;
  const missing = restoreLocalAssessmentAnswers('adaptability', questions, {
    ...sessionAnswers,
    adaptability: sparse,
  });
  assert.deepEqual(missing.issues, [
    { module: 'adaptability', questionId: 92, status: 'missing', category: 'missing_answer' },
    { module: 'adaptability', questionId: 93, status: 'missing', category: 'missing_answer' },
  ]);

  const missingModule = restoreLocalAssessmentAnswers('adaptability', questions, {
    interest: [],
    skills: [],
    personality: [],
    'soft-skills': [],
  } as unknown as AssessmentAnswers);
  assert.ok(missingModule.issues.every(issue => issue.status === 'missing'));

  const malformedModule = restoreLocalAssessmentAnswers('adaptability', questions, {
    interest: [],
    skills: [],
    personality: [],
    adaptability: null,
    'soft-skills': [],
  } as unknown as AssessmentAnswers);
  assert.ok(malformedModule.issues.every(issue => issue.status === 'invalid'));
});

test('local restoration rejects malformed numeric values and preserves exact valid options', () => {
  const question: Question = {
    id: 91,
    testId: 'adaptability',
    text: 'Adaptability',
    options: ['A', 'B', 'C', 'D'],
  };
  const invalidValues: Array<{ value: unknown; category: string }> = [
    { value: '2', category: 'invalid_type' },
    { value: undefined, category: 'invalid_type' },
    { value: Number.NaN, category: 'non_finite' },
    { value: Number.POSITIVE_INFINITY, category: 'non_finite' },
    { value: 1.5, category: 'non_integer' },
    { value: -1, category: 'negative_index' },
    { value: 4, category: 'out_of_range' },
  ];
  for (const invalid of invalidValues) {
    const restored = restoreLocalAssessmentAnswers('adaptability', [question], {
      interest: [],
      skills: [],
      personality: [],
      adaptability: [invalid.value],
      'soft-skills': [],
    } as unknown as AssessmentAnswers);
    assert.deepEqual(restored.answers, []);
    assert.equal(restored.issues[0]?.questionId, question.id);
    assert.equal(restored.issues[0]?.category, invalid.category);
  }

  assert.deepEqual(
    restoreLocalAssessmentAnswers('adaptability', [question], {
      interest: [],
      skills: [],
      personality: [],
      adaptability: [3],
      'soft-skills': [],
    }),
    { answers: [3], issues: [] },
  );
});

test('local restoration rejects malformed values in every indexed module', () => {
  const moduleCases: Array<{
    module: 'skills' | 'personality' | 'adaptability' | 'soft-skills';
    optionCount: number;
    validMinimum: number;
    validMaximum: number;
  }> = [
    { module: 'skills', optionCount: 4, validMinimum: 0, validMaximum: 3 },
    { module: 'personality', optionCount: 5, validMinimum: 1, validMaximum: 5 },
    { module: 'adaptability', optionCount: 4, validMinimum: 0, validMaximum: 3 },
    { module: 'soft-skills', optionCount: 4, validMinimum: 0, validMaximum: 3 },
  ];
  const invalidCases: Array<{ value: unknown; category: string }> = [
    { value: '1', category: 'invalid_type' },
    { value: null, category: 'invalid_type' },
    { value: Number.NaN, category: 'non_finite' },
    { value: Number.NEGATIVE_INFINITY, category: 'non_finite' },
    { value: 1.5, category: 'non_integer' },
  ];

  for (const { module, optionCount, validMinimum, validMaximum } of moduleCases) {
    const question: Question = {
      id: 1,
      testId: module,
      text: module,
      options: Array.from({ length: optionCount }, (_, index) => `Option ${index}`),
    };
    const baseAnswers = {
      interest: [],
      skills: [],
      personality: [],
      adaptability: [],
      'soft-skills': [],
    };
    for (const value of [validMinimum, validMaximum]) {
      const restored = restoreLocalAssessmentAnswers(module, [question], {
        ...baseAnswers,
        [module]: [value],
      } as AssessmentAnswers);
      assert.deepEqual(restored, {
        answers: [module === 'personality' ? optionCount - value : value],
        issues: [],
      });
    }

    const invalidForModule = [
      ...invalidCases,
      { value: module === 'personality' ? 0 : -1, category: module === 'personality' ? 'out_of_range' : 'negative_index' },
      { value: module === 'personality' ? optionCount + 1 : optionCount, category: 'out_of_range' },
    ];
    for (const invalid of invalidForModule) {
      const restored = restoreLocalAssessmentAnswers(module, [question], {
        ...baseAnswers,
        [module]: [invalid.value],
      } as unknown as AssessmentAnswers);
      assert.deepEqual(restored.answers, []);
      assert.equal(restored.issues[0]?.questionId, question.id);
      assert.equal(restored.issues[0]?.category, invalid.category);
    }
    const explicitUndefined = [undefined];
    assert.equal(Object.prototype.hasOwnProperty.call(explicitUndefined, 0), true);
    const undefinedAnswer = restoreLocalAssessmentAnswers(module, [question], {
      ...baseAnswers,
      [module]: explicitUndefined,
    } as unknown as AssessmentAnswers);
    assert.equal(undefinedAnswer.issues[0]?.category, 'invalid_type');
  }
});

test('Interest restoration validates identities and flags duplicate or unmapped responses', () => {
  const interestQuestions: Question[] = [
    {
      id: 1,
      testId: 'interest',
      text: 'Interest one',
      options: ['A', 'B'],
      questionKey: 'RIASEC-1',
      optionIds: ['RIASEC-1-A', 'RIASEC-1-B'],
    },
    {
      id: 2,
      testId: 'interest',
      text: 'Interest two',
      options: ['A', 'B'],
      questionKey: 'RIASEC-2',
      optionIds: ['RIASEC-2-A', 'RIASEC-2-B'],
    },
  ];
  const duplicate = restoreLocalAssessmentAnswers('interest', interestQuestions, {
    interest: [
      { questionId: 'RIASEC-1', optionId: 'RIASEC-1-B' },
      { questionId: 'RIASEC-1', optionId: 'RIASEC-1-A' },
      { questionId: 'RIASEC-2', optionId: 'RIASEC-2-A' },
    ],
    skills: [],
    personality: [],
    adaptability: [],
    'soft-skills': [],
  });
  assert.deepEqual(duplicate.answers, [1, 0]);
  assert.ok(duplicate.issues.some(issue =>
    issue.questionId === 1 && issue.category === 'duplicate_answer'));

  const unknown = restoreLocalAssessmentAnswers('interest', interestQuestions, {
    interest: [
      { questionId: 'RIASEC-1', optionId: 'RIASEC-1-A' },
      { questionId: 'RIASEC-2', optionId: 'RIASEC-2-A' },
      { questionId: 'unknown', optionId: 'unknown-option' },
    ],
    skills: [],
    personality: [],
    adaptability: [],
    'soft-skills': [],
  });
  assert.deepEqual(unknown.answers, [0, 0]);
  assert.ok(unknown.issues.some(issue =>
    issue.questionId === null && issue.category === 'unexpected_answer'));
  assert.ok(unknown.issues.filter(issue => issue.category === 'unexpected_answer')
    .some(issue => issue.questionId === 1));
  assert.ok(unknown.issues.filter(issue => issue.category === 'unexpected_answer')
    .some(issue => issue.questionId === 2));

  const invalidOption = restoreLocalAssessmentAnswers('interest', interestQuestions, {
    interest: [
      { questionId: 'RIASEC-1', optionId: 'not-an-option' },
      { questionId: 'RIASEC-2', optionId: 'RIASEC-2-A' },
    ],
    skills: [],
    personality: [],
    adaptability: [],
    'soft-skills': [],
  });
  assert.deepEqual(invalidOption.answers, [, 0]);
  assert.ok(invalidOption.issues.some(issue =>
    issue.questionId === 1 && issue.category === 'invalid_identity'));

  const mismatchedOptionBank = [{
    ...interestQuestions[0],
    optionIds: [...interestQuestions[0].optionIds!, 'RIASEC-1-C'],
  }];
  const optionOutsideQuestion = restoreLocalAssessmentAnswers('interest', mismatchedOptionBank, {
    interest: [{ questionId: 'RIASEC-1', optionId: 'RIASEC-1-C' }],
    skills: [],
    personality: [],
    adaptability: [],
    'soft-skills': [],
  });
  assert.deepEqual(optionOutsideQuestion.answers, []);
  assert.ok(optionOutsideQuestion.issues.some(issue =>
    issue.questionId === 1 && issue.category === 'invalid_identity'));

  const unanswered = restoreLocalAssessmentAnswers('interest', interestQuestions, {
    interest: [
      { questionId: 'RIASEC-1', optionId: '' },
      { questionId: 'RIASEC-2', optionId: 'RIASEC-2-A' },
    ],
    skills: [],
    personality: [],
    adaptability: [],
    'soft-skills': [],
  });
  assert.deepEqual(unanswered.issues[0], {
    module: 'interest',
    questionId: 1,
    status: 'unanswered',
    category: 'unanswered',
  });
});

test('a fully answered assessment has no unresolved question and keeps the final resume cursor', () => {
  assert.equal(getFirstUnresolvedAssessmentQuestionIndex(questions, [1, 0]), -1);
  assert.equal(getAssessmentCurrentQuestionIndex(questions, [1, 0]), questions.length - 1);
});

test('finish navigation returns the earliest missing, invalid, or flagged response', () => {
  const threeQuestions = [
    ...questions,
    {
      ...questions[1],
      id: 3,
      questionKey: 'RIASEC-3',
      optionIds: ['RIASEC-3-A', 'RIASEC-3-B'],
    },
  ];

  assert.equal(getFirstUnresolvedAssessmentQuestionIndex(questions, [undefined, 0]), 0);
  assert.equal(getFirstUnresolvedAssessmentQuestionIndex(threeQuestions, [1, undefined, 0]), 1);
  assert.equal(getFirstUnresolvedAssessmentQuestionIndex(threeQuestions, [1, 0, undefined]), 2);
  assert.equal(getFirstUnresolvedAssessmentQuestionIndex(questions, [1, 9]), 1);
  assert.equal(getFirstUnresolvedAssessmentQuestionIndex(questions, [1, 0], [2]), 1);
  assert.equal(getFirstUnresolvedAssessmentQuestionIndex(questions, [1, 9], [2]), 1);
  assert.equal(getFirstUnresolvedAssessmentQuestionIndex(questions, [1, 0], []), -1);
});

test('Finish allows valid local answers and only completes persisted stages after pending saves clear', () => {
  const source = readFileSync(new URL('../src/pages/Assessment.tsx', import.meta.url), 'utf8');
  const finish = source.slice(source.indexOf('const finish = async'), source.indexOf('const goTo ='));

  assert.equal(getFirstUnresolvedAssessmentQuestionIndex(questions, [1, 0]), -1);
  assert.match(finish, /if \(unresolvedIndex !== -1\)/);
  assert.ok(finish.indexOf('hasPending(attemptId, stageTestId)') < finish.indexOf('getFirstUnresolvedAssessmentQuestionIndex'));
  assert.ok(finish.indexOf('getFirstUnresolvedAssessmentQuestionIndex') < finish.indexOf('await apiService.completeAssessmentModule'));
  assert.match(finish, /if \(session\.persisted && session\.assessmentAttemptId\)\s*\{\s*await apiService\.completeAssessmentModule/);
  assert.match(finish, /onComplete\(testId/);
});

test('questions and the current attempt load concurrently', async () => {
  const calls: string[] = [];
  let resolveQuestions!: (value: Question[]) => void;
  let resolveCurrent!: (value: Awaited<ReturnType<typeof apiService.getCurrentAssessmentAttempt>>) => void;
  const api = {
    getQuestions: () => {
      calls.push('questions');
      return new Promise<Question[]>(resolve => { resolveQuestions = resolve; });
    },
    getCurrentAssessmentAttempt: () => {
      calls.push('current');
      return new Promise<Awaited<ReturnType<typeof apiService.getCurrentAssessmentAttempt>>>(resolve => {
        resolveCurrent = resolve;
      });
    },
    startAssessmentModule: localApi.startAssessmentModule,
  };

  const pending = loadAssessmentStage(api, 'interest', true, attemptId, () => true);
  assert.deepEqual(calls, ['questions', 'current']);
  resolveQuestions(questions);
  resolveCurrent(makeCurrent({ interest: 'in_progress' }));
  assert.equal((await pending)?.started, true);
});

test('module-start hydration restores only the authorized module answers and revisions', async () => {
  const skillQuestion: Question = {
    id: 1,
    testId: 'skills',
    text: 'Skill question',
    options: ['A', 'B', 'C', 'D'],
  };
  const current = {
    ...makeCurrent({ interest: 'completed', skills: 'pending' }),
    recoveryAuthorized: true,
    answers: null,
    answerRevisions: null,
  };
  const calls: string[] = [];
  let currentReads = 0;
  const api = {
    getQuestions: async () => {
      calls.push('questions');
      return [...questions, skillQuestion];
    },
    getCurrentAssessmentAttempt: async () => {
      calls.push('current');
      currentReads += 1;
      return current;
    },
    startAssessmentModule: async () => {
      calls.push('start');
      return {
        status: 'in_progress' as const,
        moduleCode: 'skills',
        answers: [3],
        answerRevisions: [7],
      };
    },
  };

  const result = await loadAssessmentStage(api, 'skills', true, attemptId, () => true);

  assert.deepEqual(result?.answers, [3]);
  assert.equal(result?.answerRevisions.get(1), 7);
  assert.equal(currentReads, 1);
  assert.deepEqual(calls, ['questions', 'current', 'start']);
});

test('an incomplete module-start snapshot fails closed instead of dropping recovery state', async () => {
  const originalFetch = globalThis.fetch;
  const recoveryAttemptId = 'c0000000-0000-4000-8000-000000000003';
  const skillQuestion: Question = {
    id: 1,
    testId: 'skills',
    text: 'Skill question',
    options: ['A', 'B', 'C', 'D'],
  };
  const recoveryCurrent = {
    ...makeCurrent({ interest: 'completed', skills: 'pending' }),
    attempt: {
      ...makeCurrent().attempt!,
      attemptId: recoveryAttemptId,
    },
    recoveryAuthorized: true,
    answers: null,
    answerRevisions: null,
  };
  globalThis.fetch = async input => {
    const url = String(input);
    if (url === '/api/questions') {
      return new Response(JSON.stringify([skillQuestion]), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (url === '/api/student/attempts/current') {
      return new Response(JSON.stringify(recoveryCurrent), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (url.endsWith('/modules/skills/start')) {
      return new Response(JSON.stringify({ status: 'in_progress', moduleCode: 'skills' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    throw new Error('Unexpected API request.');
  };

  try {
    await assert.rejects(
      loadAssessmentStage(apiService, 'skills', true, recoveryAttemptId, () => true),
      /The assessment module could not be started/,
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('a completed-module conflict is ignored only after current state confirms completion', async () => {
  let currentReads = 0;
  const completedApi = {
    ...localApi,
    getCurrentAssessmentAttempt: async () => {
      currentReads += 1;
      return makeCurrent({
        interest: currentReads === 1 ? 'pending' : 'completed',
        skills: 'pending',
      });
    },
    startAssessmentModule: async () => {
      throw new ApiRequestError('module_already_completed', 409, 'module_already_completed');
    },
  };

  const completed = await loadAssessmentStage(completedApi, 'interest', true, attemptId, () => true);
  assert.equal(completed?.redirectTo, '/assessment/skills');

  const conflictingApi = {
    ...completedApi,
    getCurrentAssessmentAttempt: async () => makeCurrent({ interest: 'pending' }),
  };
  await assert.rejects(
    loadAssessmentStage(conflictingApi, 'interest', true, attemptId, () => true),
    (error: unknown) => error instanceof ApiRequestError && error.code === 'module_already_completed',
  );
});

test('completed assessment routing continues directly to the personality module', async () => {
  const api = {
    ...localApi,
    getCurrentAssessmentAttempt: async () => makeCurrent({
      interest: 'completed',
      skills: 'completed',
      personality: 'pending',
    }),
  };

  const result = await loadAssessmentStage(api, 'interest', true, attemptId, () => true);
  assert.equal(result?.redirectTo, '/assessment/personality');
});

test('concurrent stage loads share the same module-start request', async () => {
  const originalFetch = globalThis.fetch;
  let startCount = 0;
  let currentCount = 0;
  let resolveStart!: (response: Response) => void;
  const startResponse = new Promise<Response>(resolve => { resolveStart = resolve; });
  globalThis.fetch = async input => {
    const url = String(input);
    if (url === '/api/auth/student/login') {
      return new Response(JSON.stringify({
        csrfToken: 'synthetic-csrf-token',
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
    if (url === '/api/questions') {
      return new Response(JSON.stringify(questions), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (url === '/api/student/attempts/current') {
      currentCount += 1;
      return new Response(JSON.stringify(makeCurrent({ interest: 'pending' })), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (url.endsWith('/modules/interest/start')) {
      startCount += 1;
      return startResponse;
    }
    throw new Error('Unexpected API request.');
  };

  try {
    await apiService.loginStudent('student-1', 'synthetic-password');
    const first = loadAssessmentStage(apiService, 'interest', true, attemptId, () => true);
    const second = loadAssessmentStage(apiService, 'interest', true, attemptId, () => true);
    while (startCount === 0) await new Promise(resolve => setImmediate(resolve));
    assert.equal(startCount, 1);
    resolveStart(new Response(JSON.stringify({
      status: 'in_progress',
      moduleCode: 'interest',
      answers: [0, null],
      answerRevisions: [8, 0],
    }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    }));

    const [firstResult, secondResult] = await Promise.all([first, second]);
    assert.equal(firstResult?.started, true);
    assert.equal(secondResult?.started, true);
    assert.deepEqual(firstResult?.answers, [0]);
    assert.equal(firstResult?.answerRevisions.get(1), 8);
    assert.equal(currentCount, 2);
    assert.equal(startCount, 1);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
