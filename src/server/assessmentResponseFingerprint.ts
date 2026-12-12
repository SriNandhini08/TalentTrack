import { createHmac, timingSafeEqual } from 'node:crypto';

export interface AssessmentResponseFingerprintInput {
  attemptId: string;
  moduleCode: string;
  questionId: number;
  expectedRevision: number;
  optionIndex: number;
  requestId: string;
}

export function createAssessmentResponseFingerprint(
  secret: string,
  input: AssessmentResponseFingerprintInput,
): string {
  const canonicalPayload = JSON.stringify([
    input.requestId,
    input.attemptId,
    input.moduleCode,
    input.questionId,
    input.expectedRevision,
    input.optionIndex,
  ]);
  return createHmac('sha256', secret).update(canonicalPayload).digest('hex');
}

export function assessmentResponseFingerprintsMatch(saved: string, received: string): boolean {
  if (!/^[0-9a-f]{64}$/.test(saved) || !/^[0-9a-f]{64}$/.test(received)) return false;
  return timingSafeEqual(Buffer.from(saved, 'hex'), Buffer.from(received, 'hex'));
}
