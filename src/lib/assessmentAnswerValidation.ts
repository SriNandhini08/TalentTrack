import type { Question, TestId } from '../types';

const TEST_IDS: readonly TestId[] = ['interest', 'skills', 'personality', 'adaptability', 'soft-skills'];
const MINIMUM_VALID_RIASEC_RESPONSES = 24;

export type AssessmentAnswerValidationCode =
  | 'missing_assessment_answers'
  | 'insufficient_interest_answers'
  | 'invalid_riasec_answers'
  | 'invalid_module_answers';

export type AssessmentAnswerValidationCategory =
  | 'missing_module_answers'
  | 'missing_answer'
  | 'unanswered'
  | 'invalid_identity'
  | 'duplicate_answer'
  | 'invalid_type'
  | 'non_finite'
  | 'non_integer'
  | 'negative_index'
  | 'out_of_range'
  | 'unexpected_answer'
  | 'insufficient_responses'
  | 'question_set_incomplete';

export interface AssessmentAnswerValidationIssue {
  module: TestId | null;
  questionId: number | null;
  category: AssessmentAnswerValidationCategory;
}

export class AssessmentAnswerValidationError extends Error {
  constructor(
    readonly code: AssessmentAnswerValidationCode,
    message: string,
    readonly issues: readonly AssessmentAnswerValidationIssue[] = [],
  ) {
    super(message);
    this.name = 'AssessmentAnswerValidationError';
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function fail(
  code: AssessmentAnswerValidationCode,
  message: string,
  issues: readonly AssessmentAnswerValidationIssue[] = [],
): never {
  throw new AssessmentAnswerValidationError(code, message, issues);
}

function classifyNumericAnswer(
  answer: unknown,
  optionCount: number,
  isLikert: boolean,
): AssessmentAnswerValidationCategory | null {
  if (typeof answer !== 'number') return 'invalid_type';
  if (!Number.isFinite(answer)) return 'non_finite';
  if (!Number.isSafeInteger(answer)) return 'non_integer';
  if (isLikert) return answer < 1 || answer > optionCount ? 'out_of_range' : null;
  if (answer < 0) return 'negative_index';
  return answer >= optionCount ? 'out_of_range' : null;
}

export function validateLocalAssessmentAnswers(
  input: unknown,
  questionBank: readonly Question[],
): void {
  if (!isRecord(input)) {
    fail('missing_assessment_answers', 'Assessment answers are unavailable in this session.', [{
      module: null,
      questionId: null,
      category: 'missing_module_answers',
    }]);
  }

  const questionsByModule = new Map<TestId, Question[]>(
    TEST_IDS.map(testId => [
      testId,
      questionBank.filter(question => question.testId === testId).sort((a, b) => a.id - b.id),
    ]),
  );
  if (TEST_IDS.some(testId => questionsByModule.get(testId)?.length !== 30)) {
    fail('invalid_module_answers', 'The assessment question set is incomplete.', [{
      module: null,
      questionId: null,
      category: 'question_set_incomplete',
    }]);
  }

  const issues: AssessmentAnswerValidationIssue[] = [];
  const interestQuestions = questionsByModule.get('interest') ?? [];
  const interestQuestionByKey = new Map<string, Question>();
  for (const question of interestQuestions) {
    if (typeof question.questionKey === 'string') {
      interestQuestionByKey.set(question.questionKey, question);
    }
  }

  const interestResponses = input.interest;
  let validInterestCount = 0;
  if (!Array.isArray(interestResponses)) {
    issues.push({ module: 'interest', questionId: null, category: 'missing_module_answers' });
  } else {
    const seenQuestionIds = new Set<string>();
    for (const response of interestResponses) {
      if (
        !isRecord(response)
        || Object.keys(response).length !== 2
        || typeof response.questionId !== 'string'
        || typeof response.optionId !== 'string'
      ) {
        issues.push({ module: 'interest', questionId: null, category: 'invalid_identity' });
        continue;
      }

      const question = interestQuestionByKey.get(response.questionId);
      if (!question) {
        issues.push({ module: 'interest', questionId: null, category: 'invalid_identity' });
        continue;
      }
      if (seenQuestionIds.has(response.questionId)) {
        issues.push({ module: 'interest', questionId: question.id, category: 'duplicate_answer' });
        continue;
      }
      seenQuestionIds.add(response.questionId);
      if (!question.optionIds?.includes(response.optionId)) {
        issues.push({ module: 'interest', questionId: question.id, category: 'out_of_range' });
        continue;
      }
      validInterestCount += 1;
    }

    for (const question of interestQuestions) {
      if (!seenQuestionIds.has(question.questionKey ?? '')) {
        issues.push({ module: 'interest', questionId: question.id, category: 'missing_answer' });
      }
    }

    if (interestResponses.length > interestQuestions.length) {
      issues.push({ module: 'interest', questionId: null, category: 'unexpected_answer' });
    }
  }

  for (const testId of TEST_IDS.filter(id => id !== 'interest')) {
    const moduleQuestions = questionsByModule.get(testId) ?? [];
    const moduleAnswers = input[testId];
    if (!Array.isArray(moduleAnswers)) {
      issues.push({ module: testId, questionId: null, category: 'missing_module_answers' });
      for (const question of moduleQuestions) {
        issues.push({ module: testId, questionId: question.id, category: 'missing_answer' });
      }
      continue;
    }

    moduleQuestions.forEach((question, index) => {
      const hasAnswer = Object.prototype.hasOwnProperty.call(moduleAnswers, index);
      const category = hasAnswer
        ? classifyNumericAnswer(
          moduleAnswers[index],
          question.options.length,
          testId === 'personality',
        )
        : 'missing_answer';
      if (category) issues.push({ module: testId, questionId: question.id, category });
    });

    if (moduleAnswers.length > moduleQuestions.length) {
      issues.push({ module: testId, questionId: null, category: 'unexpected_answer' });
    }
  }

  if (issues.some(issue => issue.category === 'missing_module_answers')) {
    const missingModule = issues.find(issue => issue.category === 'missing_module_answers')?.module;
    fail(
      'missing_assessment_answers',
      missingModule === 'interest'
        ? 'RIASEC responses are unavailable in this session.'
        : missingModule
          ? `Complete all ${missingModule} questions before local prediction.`
          : 'Assessment answers are unavailable in this session.',
      issues,
    );
  }

  if (validInterestCount < MINIMUM_VALID_RIASEC_RESPONSES) {
    issues.push({ module: 'interest', questionId: null, category: 'insufficient_responses' });
    fail(
      'insufficient_interest_answers',
      `At least ${MINIMUM_VALID_RIASEC_RESPONSES} valid RIASEC responses are required; received ${validInterestCount}.`,
      issues,
    );
  }

  if (issues.some(issue =>
    issue.module === 'interest'
    && !['missing_answer', 'missing_module_answers', 'insufficient_responses'].includes(issue.category))) {
    fail('invalid_riasec_answers', 'RIASEC responses contain invalid or duplicate question and option identities.', issues);
  }

  if (issues.some(issue => issue.category === 'missing_module_answers' || issue.category === 'missing_answer')) {
    const missingModule = issues.find(issue =>
      issue.category === 'missing_module_answers' || issue.category === 'missing_answer')?.module;
    const message = missingModule === 'interest'
      ? 'Complete all RIASEC questions before local prediction.'
      : missingModule
        ? `Complete all ${missingModule} questions before local prediction.`
        : 'Assessment answers are unavailable in this session.';
    fail('missing_assessment_answers', message, issues);
  }

  if (issues.length > 0) {
    const invalidModule = issues.find(issue => issue.module !== null)?.module;
    fail(
      'invalid_module_answers',
      invalidModule
        ? `The ${invalidModule} responses contain invalid option values.`
        : 'Assessment responses contain invalid values.',
      issues,
    );
  }
}
