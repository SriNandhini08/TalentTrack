import { ASSESSMENT_SCORING_KEY_EXPECTATION } from './assessmentScoring';
import { AssessmentAnswers, EducationContext, Question, TestId } from '../types';

export const LOCAL_ASSESSMENT_DRAFT_SCHEMA_VERSION = 'talenttrack-assessment-draft-v1';
export const LOCAL_ASSESSMENT_DRAFT_ACTIVE_KEY = 'talenttrack_assessment_draft_active';
export const LOCAL_ASSESSMENT_DRAFT_PREFIX = 'talenttrack_assessment_draft';
export const LOCAL_ASSESSMENT_DRAFT_START_FAILED = 'local_assessment_draft_start_failed';

export interface LocalAssessmentDraft {
  schemaVersion: typeof LOCAL_ASSESSMENT_DRAFT_SCHEMA_VERSION;
  assessmentAttemptId: string;
  answers: AssessmentAnswers;
  currentModule: TestId;
  currentQuestionId: number | null;
  currentQuestionPosition: number | null;
  educationContext?: EducationContext;
  questionBankVersion: string;
  scoringKeyVersion: string;
  createdAt: string;
  updatedAt: string;
}

export type LocalAssessmentDraftLoadResult =
  | { status: 'missing' }
  | { status: 'restored'; draft: LocalAssessmentDraft }
  | { status: 'malformed'; message: string }
  | { status: 'version_mismatch'; message: string };

export type LocalAssessmentStartupState<TResult> =
  | { status: 'loading' }
  | { status: 'no_draft' }
  | { status: 'restored'; draft: LocalAssessmentDraft }
  | { status: 'recovery_required'; message: string }
  | { status: 'version_mismatch'; message: string }
  | { status: 'storage_error'; message: string; draft?: LocalAssessmentDraft }
  | { status: 'completed'; draft: LocalAssessmentDraft; result: TResult; cleanupError?: string };

export type ResolvedLocalAssessmentStartupState<TResult> = Exclude<
  LocalAssessmentStartupState<TResult>,
  { status: 'loading' }
>;

export type LocalAssessmentDraftCursorResult =
  | { status: 'valid'; position: number }
  | { status: 'missing' }
  | { status: 'inconsistent' };

export interface LocalAssessmentDraftStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function getDefaultStorage(): LocalAssessmentDraftStorage {
  if (typeof window === 'undefined') throw new Error('Local Storage is unavailable.');
  try {
    return window.localStorage;
  } catch {
    throw new Error('Local Storage is unavailable.');
  }
}

export function getLocalAssessmentDraftKey(attemptId: string): string {
  return `${LOCAL_ASSESSMENT_DRAFT_PREFIX}:${encodeURIComponent(attemptId)}`;
}

export function resolveLocalAssessmentDraftCursor(
  questionId: number | null | undefined,
  questionPosition: number | null | undefined,
  questions: readonly Pick<Question, 'id'>[],
): LocalAssessmentDraftCursorResult {
  if (questionId == null && questionPosition == null) return { status: 'missing' };
  if (!Number.isSafeInteger(questionId)
    || !Number.isSafeInteger(questionPosition)
    || questionPosition === null
    || questionPosition === undefined
    || questionPosition < 0
    || questionPosition >= questions.length
    || questions[questionPosition]?.id !== questionId) {
    return { status: 'inconsistent' };
  }
  return { status: 'valid', position: questionPosition };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

type ActiveLocalAssessmentDraftPointer =
  | { status: 'missing' }
  | { status: 'active'; attemptId: string }
  | { status: 'malformed'; message: string };

export type LocalAssessmentDraftPointerCleanupResult =
  | { status: 'missing' }
  | { status: 'different_attempt' }
  | { status: 'cleared' };

function readActiveLocalAssessmentDraftPointer(
  storage: LocalAssessmentDraftStorage,
): ActiveLocalAssessmentDraftPointer {
  let serialized: string | null;
  try {
    serialized = storage.getItem(LOCAL_ASSESSMENT_DRAFT_ACTIVE_KEY);
  } catch {
    throw new Error('Local Storage is unavailable.');
  }
  if (serialized === null) return { status: 'missing' };

  let pointerValue: unknown;
  try {
    pointerValue = JSON.parse(serialized);
  } catch {
    return { status: 'malformed', message: 'The active draft pointer is corrupted.' };
  }

  const attemptId = typeof pointerValue === 'string'
    ? pointerValue
    : isRecord(pointerValue) && typeof pointerValue.assessmentAttemptId === 'string'
      ? pointerValue.assessmentAttemptId
      : '';
  if (!attemptId) {
    return { status: 'malformed', message: 'The active draft pointer contains an invalid attempt ID.' };
  }
  return { status: 'active', attemptId };
}

function isTestId(value: unknown): value is TestId {
  return value === 'interest'
    || value === 'skills'
    || value === 'personality'
    || value === 'adaptability'
    || value === 'soft-skills';
}

function validateEducationContext(value: unknown): EducationContext | undefined {
  if (value === undefined) return undefined;
  if (!isRecord(value)
    || (value.stage !== 'class10' && value.stage !== 'class12' && value.stage !== 'unspecified')
    || !Array.isArray(value.class12Subjects)
    || !value.class12Subjects.every(subject => typeof subject === 'string')) {
    throw new Error('The saved education context is malformed.');
  }
  if (value.vocationalQualification !== undefined && typeof value.vocationalQualification !== 'boolean') {
    throw new Error('The saved education context is malformed.');
  }
  return value as unknown as EducationContext;
}

interface ParsedDraftTimestamp {
  utcSeconds: number;
  fraction: string;
}

function parseDraftTimestamp(value: string): ParsedDraftTimestamp | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})[Tt](\d{2}):(\d{2}):(\d{2})(?:[.,](\d+))?([Zz]|[+-]\d{2}(?::?\d{2})?)$/.exec(value);
  if (!match) return null;

  const [, yearText, monthText, dayText, hourText, minuteText, secondText, fraction = '', zone] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const hour = Number(hourText);
  const minute = Number(minuteText);
  const second = Number(secondText);
  const isLeapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const daysInMonth = [31, isLeapYear ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

  if (month < 1 || month > 12
    || day < 1 || day > daysInMonth[month - 1]
    || hour > 23
    || minute > 59
    || second > 59) {
    return null;
  }

  let offsetMinutes = 0;
  if (zone.toUpperCase() !== 'Z') {
    const offsetDigits = zone.slice(1).replace(':', '');
    const offsetHours = Number(offsetDigits.slice(0, 2));
    const offsetRemainder = offsetDigits.slice(2);
    const offsetMinutePart = offsetRemainder ? Number(offsetRemainder) : 0;
    if (offsetHours > 14
      || offsetMinutePart > 59
      || (offsetHours === 14 && offsetMinutePart !== 0)) {
      return null;
    }
    const direction = zone[0] === '+' ? 1 : -1;
    offsetMinutes = direction * (offsetHours * 60 + offsetMinutePart);
  }

  const localDate = new Date(0);
  localDate.setUTCFullYear(year, month - 1, day);
  localDate.setUTCHours(hour, minute, second, 0);
  const localMilliseconds = localDate.getTime();
  if (!Number.isFinite(localMilliseconds)) return null;

  return {
    utcSeconds: localMilliseconds / 1000 - offsetMinutes * 60,
    fraction,
  };
}

function compareDraftTimestamps(left: ParsedDraftTimestamp, right: ParsedDraftTimestamp): number {
  if (left.utcSeconds !== right.utcSeconds) {
    return left.utcSeconds < right.utcSeconds ? -1 : 1;
  }
  const precision = Math.max(left.fraction.length, right.fraction.length);
  for (let index = 0; index < precision; index += 1) {
    const leftDigit = left.fraction[index] ?? '0';
    const rightDigit = right.fraction[index] ?? '0';
    if (leftDigit !== rightDigit) return leftDigit < rightDigit ? -1 : 1;
  }
  return 0;
}

function validateDraft(value: unknown): LocalAssessmentDraft {
  if (!isRecord(value)
    || value.schemaVersion !== LOCAL_ASSESSMENT_DRAFT_SCHEMA_VERSION
    || typeof value.assessmentAttemptId !== 'string'
    || value.assessmentAttemptId.length === 0
    || !isRecord(value.answers)
    || !isTestId(value.currentModule)
    || typeof value.createdAt !== 'string'
    || typeof value.updatedAt !== 'string'
    || typeof value.questionBankVersion !== 'string'
    || typeof value.scoringKeyVersion !== 'string') {
    throw new Error('The saved draft data is malformed.');
  }
  const createdAt = parseDraftTimestamp(value.createdAt);
  const updatedAt = parseDraftTimestamp(value.updatedAt);
  if (createdAt === null || updatedAt === null || compareDraftTimestamps(updatedAt, createdAt) < 0) {
    throw new Error('The saved draft timestamps are malformed or inconsistent.');
  }
  if (value.currentQuestionId !== null
    && (typeof value.currentQuestionId !== 'number' || !Number.isSafeInteger(value.currentQuestionId))) {
    throw new Error('The saved draft question position is malformed.');
  }
  if (value.currentQuestionPosition !== null
    && (typeof value.currentQuestionPosition !== 'number'
      || !Number.isSafeInteger(value.currentQuestionPosition)
      || value.currentQuestionPosition < 0)) {
    throw new Error('The saved draft question position is malformed.');
  }

  const answerRecord = value.answers;
  if (!Array.isArray(answerRecord.interest)
    || !Array.isArray(answerRecord.skills)
    || !Array.isArray(answerRecord.personality)
    || !Array.isArray(answerRecord.adaptability)
    || !Array.isArray(answerRecord['soft-skills'])) {
    throw new Error('The saved assessment answers are malformed.');
  }
  const interestAnswers: unknown[] = answerRecord.interest;
  const skillsAnswers: unknown[] = answerRecord.skills;
  const personalityAnswers: unknown[] = answerRecord.personality;
  const adaptabilityAnswers: unknown[] = answerRecord.adaptability;
  const softSkillsAnswers: unknown[] = answerRecord['soft-skills'];
  for (const answer of interestAnswers) {
    if (!isRecord(answer)
      || typeof answer.questionId !== 'string'
      || typeof answer.optionId !== 'string') {
      throw new Error('The saved interest answers are malformed.');
    }
  }
  const numericModuleAnswers: ReadonlyArray<readonly [TestId, unknown[]]> = [
    ['skills', skillsAnswers],
    ['personality', personalityAnswers],
    ['adaptability', adaptabilityAnswers],
    ['soft-skills', softSkillsAnswers],
  ];
  for (const [moduleCode, moduleAnswers] of numericModuleAnswers) {
    for (const answer of moduleAnswers) {
      if (typeof answer !== 'number' || !Number.isSafeInteger(answer)) {
        throw new Error(`The saved ${moduleCode} answers are malformed.`);
      }
    }
  }

  return {
    schemaVersion: LOCAL_ASSESSMENT_DRAFT_SCHEMA_VERSION,
    assessmentAttemptId: value.assessmentAttemptId,
    answers: answerRecord as unknown as AssessmentAnswers,
    currentModule: value.currentModule,
    currentQuestionId: value.currentQuestionId as number | null,
    currentQuestionPosition: value.currentQuestionPosition as number | null,
    educationContext: validateEducationContext(value.educationContext),
    questionBankVersion: value.questionBankVersion,
    scoringKeyVersion: value.scoringKeyVersion,
    createdAt: value.createdAt,
    updatedAt: value.updatedAt,
  };
}

export function loadLocalAssessmentDraft(
  storage: LocalAssessmentDraftStorage = getDefaultStorage(),
): LocalAssessmentDraftLoadResult {
  const pointer = readActiveLocalAssessmentDraftPointer(storage);
  if (pointer.status === 'missing') return { status: 'missing' };
  if (pointer.status === 'malformed') {
    return { status: 'malformed', message: pointer.message };
  }

  const pointerAttemptId = pointer.attemptId;
  let attemptSerialized: string | null;
  try {
    attemptSerialized = storage.getItem(getLocalAssessmentDraftKey(pointerAttemptId));
  } catch {
    throw new Error('Local Storage is unavailable.');
  }
  if (attemptSerialized === null) {
    return {
      status: 'malformed',
      message: 'The active draft pointer references a draft that does not exist.',
    };
  }

  let draftValue: unknown;
  try {
    draftValue = JSON.parse(attemptSerialized);
  } catch {
    return { status: 'malformed', message: 'The saved draft is malformed.' };
  }

  let draft: LocalAssessmentDraft;
  try {
    draft = validateDraft(draftValue);
  } catch (error) {
    return {
      status: 'malformed',
      message: error instanceof Error ? error.message : 'The saved draft is malformed.',
    };
  }
  if (draft.assessmentAttemptId !== pointerAttemptId) {
    return {
      status: 'malformed',
      message: 'The active draft pointer does not match the attempt-specific draft.',
    };
  }
  if (draft.questionBankVersion !== ASSESSMENT_SCORING_KEY_EXPECTATION.questionBankVersion
    || draft.scoringKeyVersion !== ASSESSMENT_SCORING_KEY_EXPECTATION.keyVersion) {
    return {
      status: 'version_mismatch',
      message: 'The saved draft was created with different assessment content or scoring versions.',
    };
  }
  return { status: 'restored', draft };
}

export function inspectLocalAssessmentStartup<TResult>(
  storage?: LocalAssessmentDraftStorage,
  getCompletedResult?: (draft: LocalAssessmentDraft) => TResult | null,
): ResolvedLocalAssessmentStartupState<TResult> {
  let loaded: LocalAssessmentDraftLoadResult;
  try {
    loaded = loadLocalAssessmentDraft(storage);
  } catch (error) {
    return {
      status: 'storage_error',
      message: error instanceof Error ? error.message : 'Local Storage is unavailable.',
    };
  }

  if (loaded.status === 'missing') return { status: 'no_draft' };
  if (loaded.status === 'malformed') {
    return { status: 'recovery_required', message: loaded.message };
  }
  if (loaded.status === 'version_mismatch') {
    return { status: 'version_mismatch', message: loaded.message };
  }
  if (!getCompletedResult) return loaded;

  try {
    const result = getCompletedResult(loaded.draft);
    return result === null
      ? loaded
      : { status: 'completed', draft: loaded.draft, result };
  } catch (error) {
    return {
      status: 'storage_error',
      message: error instanceof Error ? error.message : 'The saved result could not be checked.',
      draft: loaded.draft,
    };
  }
}

export function saveLocalAssessmentDraft(
  draft: LocalAssessmentDraft,
  storage: LocalAssessmentDraftStorage = getDefaultStorage(),
): void {
  const validated = validateDraft(draft);
  if (validated.questionBankVersion !== ASSESSMENT_SCORING_KEY_EXPECTATION.questionBankVersion
    || validated.scoringKeyVersion !== ASSESSMENT_SCORING_KEY_EXPECTATION.keyVersion) {
    throw new Error('Draft content versions do not match the current assessment.');
  }
  const activeDraft = loadLocalAssessmentDraft(storage);
  if (activeDraft.status === 'missing') {
    throw new Error('No active assessment draft exists. Initial persistence is required before updates.');
  }
  if (activeDraft.status === 'malformed' || activeDraft.status === 'version_mismatch') {
    throw new Error(`${activeDraft.message} Draft update was not saved.`);
  }
  if (activeDraft.draft.assessmentAttemptId !== validated.assessmentAttemptId) {
    throw new Error('Draft attempt does not match the active assessment. Draft update was not saved.');
  }

  const serialized = JSON.stringify(validated);
  try {
    storage.setItem(getLocalAssessmentDraftKey(validated.assessmentAttemptId), serialized);
  } catch {
    throw new Error('Local Storage is unavailable.');
  }
}

export function persistInitialLocalAssessmentDraft(
  draft: LocalAssessmentDraft,
  activate: () => void,
  storage?: LocalAssessmentDraftStorage,
): void {
  const resolvedStorage = storage ?? getDefaultStorage();
  const validated = validateDraft(draft);
  if (validated.questionBankVersion !== ASSESSMENT_SCORING_KEY_EXPECTATION.questionBankVersion
    || validated.scoringKeyVersion !== ASSESSMENT_SCORING_KEY_EXPECTATION.keyVersion) {
    throw new Error('Draft content versions do not match the current assessment.');
  }
  const pointer = readActiveLocalAssessmentDraftPointer(resolvedStorage);
  if (pointer.status === 'malformed') {
    throw new Error(`${pointer.message} Initial persistence was not performed.`);
  }
  if (pointer.status !== 'missing') {
    throw new Error('An active assessment draft already exists. Initial persistence was not performed.');
  }

  const serializedDraft = JSON.stringify(validated);
  try {
    resolvedStorage.setItem(getLocalAssessmentDraftKey(validated.assessmentAttemptId), serializedDraft);
  } catch {
    throw new Error('Local Storage is unavailable.');
  }

  const pointerBeforeActivation = readActiveLocalAssessmentDraftPointer(resolvedStorage);
  if (pointerBeforeActivation.status === 'malformed') {
    throw new Error(`${pointerBeforeActivation.message} Initial persistence was not completed.`);
  }
  if (pointerBeforeActivation.status === 'active') {
    throw new Error('An active assessment draft appeared during startup. Initial persistence was not completed.');
  }
  try {
    resolvedStorage.setItem(LOCAL_ASSESSMENT_DRAFT_ACTIVE_KEY, JSON.stringify(validated.assessmentAttemptId));
  } catch {
    throw new Error('Local Storage is unavailable.');
  }

  const restored = loadLocalAssessmentDraft(resolvedStorage);
  if (restored.status !== 'restored'
    || restored.draft.assessmentAttemptId !== validated.assessmentAttemptId) {
    throw new Error(LOCAL_ASSESSMENT_DRAFT_START_FAILED);
  }
  activate();
}

export function startNewLocalAssessmentAttempt<TResult>(
  startupState: LocalAssessmentStartupState<TResult>,
  attemptId: string,
  educationContext: EducationContext,
  activate: (draft: LocalAssessmentDraft) => void,
  storage?: LocalAssessmentDraftStorage,
): LocalAssessmentDraft {
  if (startupState.status !== 'no_draft') {
    throw new Error('A new local assessment can only start when no saved draft exists.');
  }
  const draft = createLocalAssessmentDraft(attemptId, educationContext);
  persistInitialLocalAssessmentDraft(draft, () => activate(draft), storage);
  return draft;
}

export function clearActiveLocalAssessmentDraft(
  storage: LocalAssessmentDraftStorage = getDefaultStorage(),
): void {
  try {
    storage.removeItem(LOCAL_ASSESSMENT_DRAFT_ACTIVE_KEY);
  } catch {
    throw new Error('Local Storage is unavailable.');
  }
}

export function clearActiveLocalAssessmentDraftForAttempt(
  attemptId: string,
  storage: LocalAssessmentDraftStorage = getDefaultStorage(),
): LocalAssessmentDraftPointerCleanupResult {
  const pointer = readActiveLocalAssessmentDraftPointer(storage);
  if (pointer.status === 'missing') return { status: 'missing' };
  if (pointer.status === 'malformed') {
    throw new Error(`${pointer.message} Completion cleanup was not performed.`);
  }
  if (pointer.attemptId !== attemptId) return { status: 'different_attempt' };

  try {
    storage.removeItem(LOCAL_ASSESSMENT_DRAFT_ACTIVE_KEY);
  } catch {
    throw new Error('Local Storage is unavailable.');
  }
  return { status: 'cleared' };
}

export function createLocalAssessmentDraft(
  assessmentAttemptId: string,
  educationContext?: EducationContext,
  now: string = new Date().toISOString(),
): LocalAssessmentDraft {
  return {
    schemaVersion: LOCAL_ASSESSMENT_DRAFT_SCHEMA_VERSION,
    assessmentAttemptId,
    answers: {
      interest: [],
      skills: [],
      personality: [],
      adaptability: [],
      'soft-skills': [],
    },
    currentModule: 'interest',
    currentQuestionId: null,
    currentQuestionPosition: 0,
    educationContext,
    questionBankVersion: ASSESSMENT_SCORING_KEY_EXPECTATION.questionBankVersion,
    scoringKeyVersion: ASSESSMENT_SCORING_KEY_EXPECTATION.keyVersion,
    createdAt: now,
    updatedAt: now,
  };
}
