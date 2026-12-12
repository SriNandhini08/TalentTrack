export interface AssessmentServerTiming {
  authMs?: number;
  poolWaitMs?: number;
  queryMs?: number;
  transactionMs?: number;
  handlerMs?: number;
}

export function logAssessmentPerformance(
  operation: 'current_attempt' | 'answer_save' | 'module_complete' | 'session_lookup',
  timings: AssessmentServerTiming,
): void {
  if (process.env.TALENTTRACK_ENV !== 'staging' && process.env.NODE_ENV !== 'development') return;

  const safeTimings = Object.fromEntries(
    Object.entries(timings).filter(([, value]) => typeof value === 'number' && Number.isFinite(value)),
  );
  console.info(JSON.stringify({
    type: 'assessment_performance',
    operation,
    ...safeTimings,
  }));
}
