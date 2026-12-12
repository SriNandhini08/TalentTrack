export type AssessmentPerformanceMetric =
  | 'auth'
  | 'pool'
  | 'db'
  | 'query'
  | 'transaction'
  | 'handler';

export interface AssessmentPerformanceEvent {
  event: string;
  durationMs?: number;
  outcome?: string;
  endpoint?: string;
  status?: number;
  retryCount?: number;
  retryDelayMs?: number;
  serverTiming?: Partial<Record<AssessmentPerformanceMetric, number>>;
}

type AssessmentPerformanceReporter = (event: AssessmentPerformanceEvent) => void;

let testReporter: AssessmentPerformanceReporter | null = null;

export function setAssessmentPerformanceReporter(
  reporter: AssessmentPerformanceReporter | null,
): void {
  testReporter = reporter;
}

export function emitAssessmentPerformance(event: AssessmentPerformanceEvent): void {
  if (testReporter) {
    testReporter(event);
    return;
  }
  if (import.meta.env?.DEV) {
    console.info('[assessment-performance]', event);
  }
}

export function getElapsedMilliseconds(startedAt: number, finishedAt: number): number {
  return Math.max(0, finishedAt - startedAt);
}

export function recordAssessmentDuration(
  event: string,
  startedAt: number,
  details: Omit<AssessmentPerformanceEvent, 'event' | 'durationMs'> = {},
  finishedAt = performance.now(),
): number {
  const durationMs = getElapsedMilliseconds(startedAt, finishedAt);
  emitAssessmentPerformance({ event, ...details, durationMs });
  return durationMs;
}

export function parseAssessmentServerTiming(
  header: string | null,
): Partial<Record<AssessmentPerformanceMetric, number>> {
  const timings: Partial<Record<AssessmentPerformanceMetric, number>> = {};
  if (!header) return timings;

  const allowedMetrics = new Set<AssessmentPerformanceMetric>([
    'auth',
    'pool',
    'db',
    'query',
    'transaction',
    'handler',
  ]);
  for (const entry of header.split(',')) {
    const match = /^\s*([a-z]+);dur=(\d+(?:\.\d+)?)\s*$/i.exec(entry);
    if (!match) continue;
    const metric = match[1].toLowerCase() as AssessmentPerformanceMetric;
    const durationMs = Number(match[2]);
    if (allowedMetrics.has(metric) && Number.isFinite(durationMs) && durationMs >= 0) {
      timings[metric] = durationMs;
    }
  }
  return timings;
}

let stageTransitionStartedAt: number | null = null;

export function markAssessmentStageTransitionStarted(): void {
  stageTransitionStartedAt = performance.now();
}

export function markAssessmentStageReady(outcome: 'ready' | 'failed' = 'ready'): void {
  if (stageTransitionStartedAt === null) return;
  const startedAt = stageTransitionStartedAt;
  stageTransitionStartedAt = null;
  recordAssessmentDuration('finish_to_next_stage_ready', startedAt, { outcome });
}
