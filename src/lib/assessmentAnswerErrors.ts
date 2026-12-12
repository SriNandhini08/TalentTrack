export interface AssessmentAnswerErrorDetails {
  status: number | null;
  code: string | null;
  reason: string | null;
}

export function getAssessmentAnswerErrorDetails(error: unknown): AssessmentAnswerErrorDetails {
  if (!error || typeof error !== 'object') return { status: null, code: null, reason: null };
  const details = error as { status?: unknown; code?: unknown; reason?: unknown };
  return {
    status: typeof details.status === 'number' ? details.status : null,
    code: typeof details.code === 'string' ? details.code : null,
    reason: typeof details.reason === 'string' ? details.reason : null,
  };
}

export function getAssessmentAnswerFailureMessage(error: unknown): string {
  const details = getAssessmentAnswerErrorDetails(error);
  if (details.status === 401) {
    return 'Your session expired before this answer was saved. Sign in again, then retry the pending answer.';
  }
  if (details.code === 'assessment_response_conflict' && details.reason === 'stale_revision') {
    return 'A newer answer version exists on the server. Your selection is preserved and must be reconciled before saving again.';
  }
  if (details.code === 'assessment_response_conflict' && details.reason === 'idempotency_mismatch') {
    return 'This save request ID was already used for a different answer. Your selection is preserved; confirm the server answer before resolving.';
  }
  if (details.code === 'assessment_response_conflict') {
    return 'The answer save conflicts with the server state. Your selection is preserved; check the current answer before resolving.';
  }
  if (details.code === 'module_not_started') {
    return 'This assessment module is not currently open on the server. Your selection is preserved; recheck the assessment session before continuing.';
  }
  if (details.code === 'previous_module_not_completed') {
    return 'The previous assessment module is not complete on the server. Your selection is preserved; recheck the assessment session before continuing.';
  }
  if (details.status !== null && details.status >= 400 && details.status < 500) {
    return 'The server rejected this answer. Your latest selection is held in this tab; resolve the access or validation issue before retrying.';
  }
  if (error instanceof Error && error.message === 'assessment_answer_storage_unavailable') {
    return 'This browser could not protect an unsaved answer. Do not refresh this tab; check browser storage settings and try again.';
  }
  return 'Your answer is not saved yet. It is held in this tab; retry the pending save when your connection is available.';
}
