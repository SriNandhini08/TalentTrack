import { TestId } from '../types';
import { recordAssessmentDuration } from './assessmentPerformance';

export interface SavedAssessmentAnswer {
  answer: number;
  revision: number;
}

interface SaveOperation {
  answer: number;
  expectedRevision: number;
  requestId: string;
}

interface PersistedSaveFailure {
  status: number;
  code: string | null;
  reason: string | null;
}

interface PersistedQuestionSave {
  revision: number;
  active: SaveOperation | null;
  queuedAnswer: number | null;
  blocked: boolean;
  blockedError: PersistedSaveFailure | null;
}

interface PersistedOutbox {
  version: 1;
  attemptId: string;
  moduleCode: TestId;
  entries: Record<string, PersistedQuestionSave>;
}

interface AnswerStorage {
  readonly length: number;
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  key(index: number): string | null;
}

export type SaveAssessmentAnswer = (
  attemptId: string,
  moduleCode: TestId,
  questionId: number,
  answer: number,
  expectedRevision: number,
  requestId: string,
) => Promise<number>;

export type PendingAnswerResult =
  | { questionId: number; status: 'saved'; answer: number; revision: number }
  | { questionId: number; status: 'failed'; error: unknown };

const OUTBOX_PREFIX = 'talenttrack_assessment_answer_outbox:';
const REQUEST_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const queueInstances = new Set<AssessmentAnswerSaveQueue>();

function getSessionStorage(): AnswerStorage {
  try {
    if (typeof window !== 'undefined') return window.sessionStorage;
  } catch {
    throw new Error('assessment_answer_storage_unavailable');
  }
  throw new Error('assessment_answer_storage_unavailable');
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isSafeRevision(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

function isSaveOperation(value: unknown): value is SaveOperation {
  if (!isRecord(value)) return false;
  return typeof value.answer === 'number'
    && Number.isSafeInteger(value.answer)
    && value.answer >= 0
    && isSafeRevision(value.expectedRevision)
    && typeof value.requestId === 'string'
    && REQUEST_ID_PATTERN.test(value.requestId);
}

function storageKey(attemptId: string, moduleCode: TestId): string {
  return `${OUTBOX_PREFIX}${encodeURIComponent(attemptId)}:${moduleCode}`;
}

function isPersistedQuestionSave(value: unknown): value is PersistedQuestionSave {
  if (!isRecord(value)) return false;
  const blockedError = value.blockedError;
  return isSafeRevision(value.revision)
    && (value.active === null || isSaveOperation(value.active))
    && (value.queuedAnswer === null
      || (typeof value.queuedAnswer === 'number'
        && Number.isSafeInteger(value.queuedAnswer)
        && value.queuedAnswer >= 0))
    && typeof value.blocked === 'boolean'
    && (blockedError === undefined
      || blockedError === null
      || (isRecord(blockedError)
        && typeof blockedError.status === 'number'
        && Number.isInteger(blockedError.status)
        && (typeof blockedError.code === 'string' || blockedError.code === null)
        && (typeof blockedError.reason === 'string' || blockedError.reason === null)));
}

function parseOutbox(value: unknown, attemptId: string, moduleCode: TestId): PersistedOutbox {
  if (!isRecord(value)
    || value.version !== 1
    || value.attemptId !== attemptId
    || value.moduleCode !== moduleCode
    || !isRecord(value.entries)) {
    throw new Error('assessment_answer_outbox_invalid');
  }

  const entries: Record<string, PersistedQuestionSave> = {};
  for (const [questionId, entry] of Object.entries(value.entries)) {
    if (!/^[1-9]\d*$/.test(questionId) || !isPersistedQuestionSave(entry)) {
      throw new Error('assessment_answer_outbox_invalid');
    }
    entries[questionId] = {
      revision: entry.revision,
      active: entry.active,
      queuedAnswer: entry.queuedAnswer,
      blocked: entry.blocked,
      blockedError: entry.blockedError ?? null,
    };
  }

  return { version: 1, attemptId, moduleCode, entries };
}

function isPermanentClientError(error: unknown): boolean {
  return isRecord(error)
    && typeof error.status === 'number'
    && error.status >= 400
    && error.status < 500;
}

function getPersistedFailure(error: unknown): PersistedSaveFailure | null {
  if (!isRecord(error) || typeof error.status !== 'number') return null;
  return {
    status: error.status,
    code: typeof error.code === 'string' ? error.code : null,
    reason: typeof error.reason === 'string' ? error.reason : null,
  };
}

function restoreFailure(failure: PersistedSaveFailure | null): Error {
  const error = new Error(failure?.code ?? 'assessment_answer_save_requires_retry');
  if (failure) {
    Object.assign(error, {
      status: failure.status,
      code: failure.code,
      reason: failure.reason,
    });
  }
  return error;
}

export function clearAssessmentAnswerOutbox(storage: AnswerStorage = getSessionStorage()): void {
  for (let index = storage.length - 1; index >= 0; index -= 1) {
    const key = storage.key(index);
    if (key?.startsWith(OUTBOX_PREFIX)) storage.removeItem(key);
  }
  for (const queue of queueInstances) queue.clearMemory();
}

export class AssessmentAnswerSaveQueue {
  private readonly outboxes = new Map<string, PersistedOutbox>();
  private readonly drains = new Map<string, Promise<SavedAssessmentAnswer>>();
  private readonly operationQueuedAt = new Map<string, number>();
  private readonly queuedAnswerAt = new Map<string, number>();
  private generation = 0;

  constructor(
    private readonly saveAnswer: SaveAssessmentAnswer,
    private readonly storage: AnswerStorage = getSessionStorage(),
    private readonly createRequestId: () => string = () => crypto.randomUUID(),
  ) {
    queueInstances.add(this);
  }

  getPendingAnswers(attemptId: string, moduleCode: TestId): Array<{ questionId: number; answer: number }> {
    const outbox = this.getOutbox(attemptId, moduleCode);
    return Object.entries(outbox.entries).flatMap(([questionId, entry]) => {
      const answer = entry.queuedAnswer ?? entry.active?.answer;
      return typeof answer === 'number' ? [{ questionId: Number(questionId), answer }] : [];
    });
  }

  hasPending(attemptId: string, moduleCode: TestId, questionId?: number): boolean {
    const outbox = this.getOutbox(attemptId, moduleCode);
    return questionId === undefined
      ? Object.keys(outbox.entries).length > 0
      : Boolean(outbox.entries[String(questionId)]);
  }

  isSaving(attemptId: string, moduleCode: TestId): boolean {
    const prefix = `${storageKey(attemptId, moduleCode)}:`;
    return [...this.drains.keys()].some(key => key.startsWith(prefix));
  }

  async save(input: {
    attemptId: string;
    moduleCode: TestId;
    questionId: number;
    answer: number;
    expectedRevision: number;
    selectionStartedAt?: number;
  }): Promise<SavedAssessmentAnswer> {
    const queuedAt = performance.now();
    const outbox = this.getOutbox(input.attemptId, input.moduleCode);
    const key = String(input.questionId);
    const queueKey = `${storageKey(input.attemptId, input.moduleCode)}:${input.questionId}`;
    const entry = outbox.entries[key] ?? {
      revision: input.expectedRevision,
      active: null,
      queuedAnswer: null,
      blocked: false,
      blockedError: null,
    };

    if (entry.blocked && entry.blockedError?.code === 'invalid_assessment_response') {
      entry.revision = entry.active?.expectedRevision ?? input.expectedRevision;
      entry.active = this.createOperation(input.answer, entry.revision, queuedAt);
      entry.queuedAnswer = null;
      entry.blocked = false;
      entry.blockedError = null;
    } else if (entry.active) {
      entry.queuedAnswer = input.answer;
      this.queuedAnswerAt.set(queueKey, queuedAt);
    } else {
      entry.revision = input.expectedRevision;
      entry.active = this.createOperation(input.answer, entry.revision, queuedAt);
      entry.queuedAnswer = null;
    }
    outbox.entries[key] = entry;
    this.persist(outbox);
    if (input.selectionStartedAt !== undefined) {
      recordAssessmentDuration(
        'answer_selection_to_queue',
        input.selectionStartedAt,
        {},
        performance.now(),
      );
    }

    if (entry.blocked) throw restoreFailure(entry.blockedError);
    return this.drain(outbox, input.questionId);
  }

  async retry(attemptId: string, moduleCode: TestId, questionId: number): Promise<SavedAssessmentAnswer> {
    const outbox = this.getOutbox(attemptId, moduleCode);
    const entry = outbox.entries[String(questionId)];
    if (!entry?.active) throw new Error('assessment_answer_save_not_pending');
    if (entry.blockedError?.status === 409) {
      throw restoreFailure(entry.blockedError);
    }
    entry.blocked = false;
    entry.blockedError = null;
    this.operationQueuedAt.set(entry.active.requestId, performance.now());
    this.persist(outbox);
    return this.drain(outbox, questionId);
  }

  confirmServerAnswer(
    attemptId: string,
    moduleCode: TestId,
    questionId: number,
    expectedPendingAnswer: number,
    serverAnswer: number | null,
    serverRevision: number,
  ): boolean {
    if (!isSafeRevision(serverRevision)) return false;
    const outbox = this.getOutbox(attemptId, moduleCode);
    const key = String(questionId);
    const entry = outbox.entries[key];
    const pendingAnswer = entry?.queuedAnswer ?? entry?.active?.answer;
    if (!entry || pendingAnswer !== expectedPendingAnswer || serverAnswer !== pendingAnswer) return false;

    delete outbox.entries[key];
    this.queuedAnswerAt.delete(`${storageKey(attemptId, moduleCode)}:${questionId}`);
    try {
      this.persist(outbox);
    } catch (error) {
      outbox.entries[key] = entry;
      throw error;
    }
    return true;
  }

  acceptServerAnswer(
    attemptId: string,
    moduleCode: TestId,
    questionId: number,
    expectedPendingAnswer: number,
  ): boolean {
    const outbox = this.getOutbox(attemptId, moduleCode);
    const key = String(questionId);
    const entry = outbox.entries[key];
    const pendingAnswer = entry?.queuedAnswer ?? entry?.active?.answer;
    if (!entry || pendingAnswer !== expectedPendingAnswer) return false;

    delete outbox.entries[key];
    this.queuedAnswerAt.delete(`${storageKey(attemptId, moduleCode)}:${questionId}`);
    try {
      this.persist(outbox);
    } catch (error) {
      outbox.entries[key] = entry;
      throw error;
    }
    return true;
  }

  async saveAfterConflict(
    attemptId: string,
    moduleCode: TestId,
    questionId: number,
    expectedPendingAnswer: number,
    serverRevision: number,
  ): Promise<SavedAssessmentAnswer> {
    if (!isSafeRevision(serverRevision)) throw new Error('assessment_answer_save_invalid_revision');
    const outbox = this.getOutbox(attemptId, moduleCode);
    const key = String(questionId);
    const entry = outbox.entries[key];
    const pendingAnswer = entry?.queuedAnswer ?? entry?.active?.answer;
    if (!entry?.active || pendingAnswer !== expectedPendingAnswer) {
      throw new Error('assessment_answer_conflict_changed');
    }

    const previous = { ...entry };
    entry.revision = serverRevision;
    entry.active = this.createOperation(expectedPendingAnswer, serverRevision, performance.now());
    entry.queuedAnswer = null;
    entry.blocked = false;
    entry.blockedError = null;
    try {
      this.persist(outbox);
    } catch (error) {
      outbox.entries[key] = previous;
      throw error;
    }
    return this.drain(outbox, questionId);
  }

  async resume(
    attemptId: string,
    moduleCode: TestId,
    questionIds?: readonly number[],
  ): Promise<PendingAnswerResult[]> {
    const outbox = this.getOutbox(attemptId, moduleCode);
    const allowedQuestionIds = questionIds ? new Set(questionIds) : null;
    const pending = Object.keys(outbox.entries)
      .map(Number)
      .filter(questionId => allowedQuestionIds === null || allowedQuestionIds.has(questionId));
    return Promise.all(pending.map(async questionId => {
      const entry = outbox.entries[String(questionId)];
      if (entry.blocked) {
        return { questionId, status: 'failed', error: restoreFailure(entry.blockedError) } as const;
      }
      try {
        if (entry.active && !this.operationQueuedAt.has(entry.active.requestId)) {
          this.operationQueuedAt.set(entry.active.requestId, performance.now());
        }
        const saved = await this.drain(outbox, questionId);
        return { questionId, status: 'saved', ...saved } as const;
      } catch (error) {
        return { questionId, status: 'failed', error } as const;
      }
    }));
  }

  clearMemory(): void {
    this.generation += 1;
    this.outboxes.clear();
    this.drains.clear();
    this.operationQueuedAt.clear();
    this.queuedAnswerAt.clear();
  }

  async retryPending(
    attemptId: string,
    moduleCode: TestId,
    questionIds?: readonly number[],
  ): Promise<PendingAnswerResult[]> {
    const allowedQuestionIds = questionIds ? new Set(questionIds) : null;
    const pending = this.getPendingAnswers(attemptId, moduleCode)
      .filter(answer => allowedQuestionIds === null || allowedQuestionIds.has(answer.questionId));
    return Promise.all(pending.map(async ({ questionId }) => {
      try {
        const saved = await this.retry(attemptId, moduleCode, questionId);
        return { questionId, status: 'saved', ...saved } as const;
      } catch (error) {
        return { questionId, status: 'failed', error } as const;
      }
    }));
  }

  private getOutbox(attemptId: string, moduleCode: TestId): PersistedOutbox {
    const key = storageKey(attemptId, moduleCode);
    const existing = this.outboxes.get(key);
    if (existing) return existing;

    const saved = this.storage.getItem(key);
    const outbox = saved === null
      ? { version: 1 as const, attemptId, moduleCode, entries: {} }
      : parseOutbox(JSON.parse(saved) as unknown, attemptId, moduleCode);
    this.outboxes.set(key, outbox);
    return outbox;
  }

  private persist(outbox: PersistedOutbox): void {
    const key = storageKey(outbox.attemptId, outbox.moduleCode);
    if (Object.keys(outbox.entries).length === 0) {
      this.storage.removeItem(key);
      this.outboxes.delete(key);
      return;
    }
    this.storage.setItem(key, JSON.stringify(outbox));
  }

  private createOperation(answer: number, expectedRevision: number, queuedAt = performance.now()): SaveOperation {
    const operation = {
      answer,
      expectedRevision,
      requestId: this.createRequestId(),
    };
    this.operationQueuedAt.set(operation.requestId, queuedAt);
    return operation;
  }

  private drain(outbox: PersistedOutbox, questionId: number): Promise<SavedAssessmentAnswer> {
    const key = `${storageKey(outbox.attemptId, outbox.moduleCode)}:${questionId}`;
    const existing = this.drains.get(key);
    if (existing) return existing;

    const generation = this.generation;
    const drain = this.process(outbox, questionId, generation).finally(() => {
      if (this.drains.get(key) === drain) this.drains.delete(key);
    });
    this.drains.set(key, drain);
    return drain;
  }

  private async process(
    outbox: PersistedOutbox,
    questionId: number,
    generation: number,
  ): Promise<SavedAssessmentAnswer> {
    const key = String(questionId);
    let lastSaved: SavedAssessmentAnswer | null = null;

    while (true) {
      const entry = outbox.entries[key];
      if (!entry?.active) {
        if (lastSaved) return lastSaved;
        throw new Error('assessment_answer_save_not_pending');
      }
      if (entry.blocked) throw new Error('assessment_answer_save_requires_retry');

      const operation = entry.active;
      const requestStartedAt = performance.now();
      const operationQueueKey = `${storageKey(outbox.attemptId, outbox.moduleCode)}:${questionId}`;
      const queuedAt = this.operationQueuedAt.get(operation.requestId) ?? requestStartedAt;
      recordAssessmentDuration(
        'answer_queue_wait',
        queuedAt,
        {},
        requestStartedAt,
      );
      this.operationQueuedAt.delete(operation.requestId);
      let revision: number;
      try {
        revision = await this.saveAnswer(
          outbox.attemptId,
          outbox.moduleCode,
          questionId,
          operation.answer,
          operation.expectedRevision,
          operation.requestId,
        );
        if (generation !== this.generation) return { answer: operation.answer, revision };
        if (!isSafeRevision(revision) || revision <= operation.expectedRevision) {
          throw new Error('assessment_answer_save_invalid_revision');
        }
      } catch (error) {
        if (generation !== this.generation) throw error;
        if (
          isRecord(error)
          && error.code === 'invalid_assessment_response'
          && entry.queuedAnswer !== null
        ) {
          const replacementQueuedAt = this.queuedAnswerAt.get(operationQueueKey) ?? performance.now();
          entry.revision = operation.expectedRevision;
          entry.active = this.createOperation(entry.queuedAnswer, entry.revision, replacementQueuedAt);
          entry.queuedAnswer = null;
          entry.blocked = false;
          entry.blockedError = null;
          this.queuedAnswerAt.delete(operationQueueKey);
          this.persist(outbox);
          continue;
        }
        entry.blocked = isPermanentClientError(error);
        entry.blockedError = entry.blocked ? getPersistedFailure(error) : null;
        this.persist(outbox);
        throw error;
      }

      const nextEntry: PersistedQuestionSave = {
        revision,
        active: null,
        queuedAnswer: null,
        blocked: false,
        blockedError: null,
      };
      if (entry.queuedAnswer !== null && entry.queuedAnswer !== operation.answer) {
        const queuedAnswerAt = this.queuedAnswerAt.get(operationQueueKey) ?? performance.now();
        nextEntry.active = this.createOperation(entry.queuedAnswer, revision, queuedAnswerAt);
      }
      this.queuedAnswerAt.delete(operationQueueKey);

      if (nextEntry.active) outbox.entries[key] = nextEntry;
      else delete outbox.entries[key];
      try {
        this.persist(outbox);
      } catch (error) {
        outbox.entries[key] = entry;
        throw error;
      }
      lastSaved = { answer: operation.answer, revision };
    }
  }
}
