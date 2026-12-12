import { ApiRequestError, apiService } from '../services/apiService';
import { AssessmentAnswers, Question, TestId, UserSession } from '../types';
import type { AssessmentAnswerValidationCategory } from './assessmentAnswerValidation';

const TEST_ORDER: readonly TestId[] = ['interest', 'skills', 'personality', 'adaptability', 'soft-skills'];

type CurrentAttempt = Awaited<ReturnType<typeof apiService.getCurrentAssessmentAttempt>>;
type StartedModule = Awaited<ReturnType<typeof apiService.startAssessmentModule>>;
type AssessmentStageApi = Pick<
  typeof apiService,
  'getQuestions' | 'getCurrentAssessmentAttempt' | 'startAssessmentModule'
>;

export interface AssessmentStageLoadInputs {
  testId: TestId | undefined;
  persisted: boolean;
  attemptId: string;
}

export interface AssessmentStageLoadResult {
  questions: Question[];
  answers: number[];
  invalidQuestionIds: number[];
  answerRevisions: Map<number, number>;
  currentQuestionIndex: number;
  started: boolean;
  redirectTo?: string;
}

export interface PendingAssessmentAnswer {
  questionId: number;
  answer: number;
}

export interface LocalAssessmentRestorationIssue {
  module: TestId;
  questionId: number | null;
  status: 'unanswered' | 'missing' | 'invalid';
  category: AssessmentAnswerValidationCategory;
}

export interface LocalAssessmentAnswersRestoration {
  answers: number[];
  issues: LocalAssessmentRestorationIssue[];
}

export function isValidAssessmentAnswer(question: Question, answer: unknown): answer is number {
  return typeof answer === 'number'
    && Number.isSafeInteger(answer)
    && answer >= 0
    && answer < question.options.length;
}

export function mergePendingAssessmentAnswers(
  questions: Question[],
  serverAnswers: number[],
  pendingAnswers: PendingAssessmentAnswer[],
): number[] {
  const answers = [...serverAnswers];
  for (const pending of pendingAnswers) {
    const index = questions.findIndex(question => question.id === pending.questionId);
    if (index >= 0 && isValidAssessmentAnswer(questions[index], pending.answer)) {
      answers[index] = pending.answer;
    }
  }
  return answers;
}

export function restoreLocalAssessmentAnswers(
  testId: TestId,
  questions: readonly Question[],
  sessionAnswers: AssessmentAnswers,
): LocalAssessmentAnswersRestoration {
  const answers: number[] = [];
  const issues: LocalAssessmentRestorationIssue[] = [];
  const answerRecord: Partial<Record<TestId, unknown>> = typeof sessionAnswers === 'object' && sessionAnswers !== null
    ? sessionAnswers
    : {};
  const hasModuleAnswers = Object.prototype.hasOwnProperty.call(answerRecord, testId);
  const moduleAnswers: unknown = answerRecord[testId];
  const addIssue = (
    questionId: number | null,
    category: AssessmentAnswerValidationCategory,
    status?: LocalAssessmentRestorationIssue['status'],
  ) => {
    issues.push({
      module: testId,
      questionId,
      status: status ?? (category === 'unanswered'
        ? 'unanswered'
        : category === 'missing_answer' || category === 'missing_module_answers'
          ? 'missing'
          : 'invalid'),
      category,
    });
  };
  const markAllQuestionsForReview = (category: AssessmentAnswerValidationCategory) => {
    for (const question of questions) addIssue(question.id, category);
  };

  if (!Array.isArray(moduleAnswers)) {
    if (!hasModuleAnswers) {
      for (const question of questions) addIssue(question.id, 'missing_answer');
      return { answers, issues };
    }
    addIssue(null, 'invalid_type');
    markAllQuestionsForReview('invalid_type');
    return { answers, issues };
  }

  if (testId === 'interest') {
    const questionsByKey = new Map(
      questions.flatMap(question => question.questionKey
        ? [[question.questionKey, question] as const]
        : []),
    );
    const responsesByQuestion = new Map<number, Array<{ value: unknown; validShape: boolean }>>();
    let hasUnmappedResponse = false;

    for (const response of moduleAnswers) {
      if (typeof response !== 'object' || response === null || Array.isArray(response)) {
        hasUnmappedResponse = true;
        continue;
      }
      const record = response as Record<string, unknown>;
      const question = typeof record.questionId === 'string'
        ? questionsByKey.get(record.questionId)
        : undefined;
      if (!question) {
        hasUnmappedResponse = true;
        continue;
      }
      const entries = responsesByQuestion.get(question.id) ?? [];
      entries.push({
        value: record.optionId,
        validShape: Object.keys(record).length === 2
          && typeof record.questionId === 'string'
          && typeof record.optionId === 'string',
      });
      responsesByQuestion.set(question.id, entries);
    }

    if (moduleAnswers.length > questions.length) hasUnmappedResponse = true;
    questions.forEach((question, index) => {
      const entries = responsesByQuestion.get(question.id) ?? [];
      if (entries.length === 0) {
        addIssue(question.id, 'missing_answer');
        return;
      }
      if (entries.length > 1) addIssue(question.id, 'duplicate_answer');

      if (
        entries.length === 1
        && entries[0].validShape
        && entries[0].value === ''
      ) {
        addIssue(question.id, 'unanswered');
        return;
      }

      const getOptionIndex = (entry: { value: unknown; validShape: boolean }) =>
        entry.validShape && typeof entry.value === 'string'
          ? question.optionIds?.indexOf(entry.value) ?? -1
          : -1;
      const validEntry = entries.find(entry => {
        const optionIndex = getOptionIndex(entry);
        return optionIndex >= 0 && optionIndex < question.options.length;
      });
      if (validEntry) answers[index] = getOptionIndex(validEntry);
      if (entries.some(entry => {
        const optionIndex = getOptionIndex(entry);
        return optionIndex < 0 || optionIndex >= question.options.length;
      })) {
        addIssue(question.id, 'invalid_identity');
      }
    });

    if (hasUnmappedResponse) {
      addIssue(null, 'unexpected_answer');
      markAllQuestionsForReview('unexpected_answer');
    }
    return { answers, issues };
  }

  questions.forEach((question, index) => {
    if (!Object.prototype.hasOwnProperty.call(moduleAnswers, index)) {
      addIssue(question.id, 'missing_answer');
      return;
    }

    const value: unknown = moduleAnswers[index];
    if (typeof value !== 'number') {
      addIssue(question.id, 'invalid_type');
      return;
    }
    if (!Number.isFinite(value)) {
      addIssue(question.id, 'non_finite');
      return;
    }
    if (!Number.isSafeInteger(value)) {
      addIssue(question.id, 'non_integer');
      return;
    }
    if (testId === 'personality') {
      if (value < 1 || value > question.options.length) {
        addIssue(question.id, 'out_of_range');
        return;
      }
      answers[index] = question.options.length - value;
      return;
    }

    if (value < 0) {
      addIssue(question.id, 'negative_index');
      return;
    }
    if (value >= question.options.length) {
      addIssue(question.id, 'out_of_range');
      return;
    }
    answers[index] = value;
  });

  if (moduleAnswers.length > questions.length) {
    addIssue(null, 'unexpected_answer');
    markAllQuestionsForReview('unexpected_answer');
  }
  return { answers, issues };
}

export function getAssessmentCurrentQuestionIndex(
  questions: Question[],
  answers: number[],
): number {
  const firstUnresolved = getFirstUnresolvedAssessmentQuestionIndex(questions, answers);
  return firstUnresolved < 0 ? Math.max(questions.length - 1, 0) : firstUnresolved;
}

export function getFirstUnresolvedAssessmentQuestionIndex(
  questions: readonly Question[],
  answers: readonly unknown[],
  questionIdsRequiringReview: readonly number[] = [],
): number {
  const firstUnresolved = questions.findIndex((question, index) =>
    questionIdsRequiringReview.includes(question.id)
    || !isValidAssessmentAnswer(question, answers[index]));
  return firstUnresolved;
}

export function getAssessmentStageLoadInputs(
  testId: TestId | undefined,
  session: Pick<UserSession, 'persisted' | 'assessmentAttemptId'>,
): AssessmentStageLoadInputs {
  return {
    testId,
    persisted: session.persisted === true,
    attemptId: session.assessmentAttemptId,
  };
}

function getCompletedModuleRedirect(current: CurrentAttempt): string {
  const nextModule = TEST_ORDER.find(testId =>
    current.modules.find(module => module.module_code === testId)?.status !== 'completed');
  if (nextModule === 'personality') return '/assessment/personality';
  if (nextModule) return `/assessment/${nextModule}`;
  if (current.attempt?.status === 'scored' && current.result) return '/results';
  return '/processing';
}

function isModuleCompleted(current: CurrentAttempt, testId: TestId): boolean {
  return current.modules.find(module => module.module_code === testId)?.status === 'completed';
}

function buildLoadResult(
  questions: Question[],
  current: CurrentAttempt,
  testId: TestId,
  moduleAnswers?: Array<number | null>,
  moduleRevisions?: number[],
  invalidQuestionIds: number[] = [],
): AssessmentStageLoadResult {
  const saved = moduleAnswers ?? current.answers?.[testId] ?? [];
  const revisions = moduleRevisions ?? current.answerRevisions?.[testId] ?? [];
  const answerRevisions = new Map<number, number>();
  const answers: number[] = [];
  const invalidIds = new Set(
    invalidQuestionIds.filter(questionId => questions.some(question => question.id === questionId)),
  );

  questions.forEach((question, index) => {
    const revision = revisions[index];
    if (typeof revision === 'number') answerRevisions.set(question.id, revision);
    const answer = saved[index];
    if (isValidAssessmentAnswer(question, answer)) answers[index] = answer;
    else if (answer !== null && answer !== undefined) invalidIds.add(question.id);
  });

  return {
    questions,
    answers,
    invalidQuestionIds: [...invalidIds],
    answerRevisions,
    currentQuestionIndex: getAssessmentCurrentQuestionIndex(questions, answers),
    started: answers.some(answer => answer !== undefined) || invalidIds.size > 0,
  };
}

function isCompletedModuleConflict(error: unknown): boolean {
  return error instanceof ApiRequestError
    && error.code === 'module_already_completed';
}

export async function loadAssessmentStage(
  api: AssessmentStageApi,
  testId: TestId | undefined,
  persisted: boolean,
  attemptId: string,
  isCurrent: () => boolean,
): Promise<AssessmentStageLoadResult | null> {
  const questionsPromise = api.getQuestions();
  if (!persisted || !attemptId || !testId) {
    const allQuestions = await questionsPromise;
    if (!isCurrent()) return null;
    const questions = allQuestions.filter(question => question.testId === testId);
    return {
      questions,
      answers: [],
      invalidQuestionIds: [],
      answerRevisions: new Map(),
      currentQuestionIndex: 0,
      started: false,
    };
  }

  const [allQuestions, initialCurrent] = await Promise.all([
    questionsPromise,
    api.getCurrentAssessmentAttempt(),
  ]);
  if (!isCurrent()) return null;
  const questions = allQuestions.filter(question => question.testId === testId);
  let current = initialCurrent;
  if (!isCurrent()) return null;
  if (current.attempt?.attemptId !== attemptId) {
    throw new Error('The active assessment attempt could not be restored.');
  }

  if (isModuleCompleted(current, testId)) {
    return {
      questions,
      answers: [],
      invalidQuestionIds: [],
      answerRevisions: new Map(),
      currentQuestionIndex: 0,
      started: false,
      redirectTo: getCompletedModuleRedirect(current),
    };
  }

  const module = current.modules.find(item => item.module_code === testId);
  const needsStart = module?.status !== 'in_progress'
    || current.recoveryAuthorized
    || current.resumeRequired;
  let startedModule: StartedModule | undefined;

  if (needsStart) {
    try {
      startedModule = await api.startAssessmentModule(attemptId, testId);
    } catch (error) {
      if (!isCompletedModuleConflict(error)) throw error;
      if (!isCurrent()) return null;

      current = await api.getCurrentAssessmentAttempt();
      if (!isCurrent()) return null;
      if (current.attempt?.attemptId !== attemptId) {
        throw new Error('The active assessment attempt could not be restored.');
      }
      if (!isModuleCompleted(current, testId)) throw error;

      return {
        questions,
        answers: [],
        invalidQuestionIds: [],
        answerRevisions: new Map(),
        currentQuestionIndex: 0,
        started: false,
        redirectTo: getCompletedModuleRedirect(current),
      };
    }

    if (!isCurrent()) return null;
    if (
      startedModule.status !== 'in_progress'
      || startedModule.moduleCode !== testId
      || !Array.isArray(startedModule.answers)
      || startedModule.answers.length !== questions.length
      || (startedModule.invalidQuestionIds !== undefined
        && (!Array.isArray(startedModule.invalidQuestionIds)
          || startedModule.invalidQuestionIds.some(questionId =>
            !Number.isSafeInteger(questionId) || !questions.some(question => question.id === questionId))))
      || !Array.isArray(startedModule.answerRevisions)
      || startedModule.answerRevisions.length !== questions.length
      || startedModule.answerRevisions.some(revision => !Number.isSafeInteger(revision) || revision < 0)
    ) {
      throw new Error('The assessment module could not be started.');
    }
  }

  if (!isCurrent()) return null;
  return buildLoadResult(
    questions,
    current,
    testId,
    startedModule?.answers,
    startedModule?.answerRevisions,
    startedModule?.invalidQuestionIds ?? current.invalidAnswerQuestionIds?.[testId] ?? [],
  );
}
