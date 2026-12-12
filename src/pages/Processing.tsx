import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Brain,
  CheckCircle2,
  ClipboardCheck,
  Database,
  FileText,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import { UserSession, AssessmentResult, TestId } from '../types';
import { ApiRequestError, apiService } from '../services/apiService';
import { loadEducationContext } from '../lib/educationContext';
import {
  AssessmentAnswerValidationError,
  validateLocalAssessmentAnswers,
} from '../lib/assessmentAnswerValidation';
import { isLocalDevelopmentAccess } from '../lib/assessmentRuntimeMode';
import { markAssessmentStageReady } from '../lib/assessmentPerformance';

interface ProcessingProps {
  session: UserSession | null;
  onComplete: (results: AssessmentResult) => void;
  resultsPath?: '/results' | '/demo/results';
}

type ProcessingPhase = 'idle' | 'matching' | 'saving' | 'complete' | 'failed';
type RequestStage = 'matching' | 'saving';

const TEST_IDS: TestId[] = ['interest', 'skills', 'personality', 'adaptability', 'soft-skills'];
const localDevelopmentAccess = isLocalDevelopmentAccess(
  import.meta.env.DEV,
  import.meta.env.VITE_TALENTTRACK_ENV,
);

const STEPS = [
  { id: 'assessment', label: 'Assessment completed', detail: 'All five assessment stages are complete.', icon: ClipboardCheck },
  { id: 'responses', label: 'Responses collected', detail: 'Your answers are ready for career matching.', icon: Database },
  { id: 'matching', label: 'Career matching analysis', detail: 'Matching your profile with career paths.', icon: Brain },
  { id: 'saving', label: 'Report preparation', detail: 'Saving your personalized report.', icon: FileText },
  { id: 'ready', label: 'Results ready', detail: 'Your career report is ready to view.', icon: CheckCircle2 },
] as const;

export default function Processing({
  session,
  onComplete,
  resultsPath = '/results',
}: ProcessingProps) {
  const navigate = useNavigate();
  const [phase, setPhase] = useState<ProcessingPhase>('idle');
  const [failedAt, setFailedAt] = useState<RequestStage | null>(null);
  const [errorMessage, setErrorMessage] = useState('');
  const [canRetry, setCanRetry] = useState(false);
  const [adminRetryRequired, setAdminRetryRequired] = useState(false);
  const [validationFailure, setValidationFailure] = useState<AssessmentAnswerValidationError | null>(null);
  const processStarted = useRef(false);
  const requestInFlight = useRef(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const getSafeErrorMessage = (error: unknown): string => {
    if (error instanceof AssessmentAnswerValidationError) return error.message;
    if (error instanceof ApiRequestError) {
      switch (error.code) {
        case 'authentication_required':
          return 'Your student session has expired. Sign in again to resume this assessment attempt.';
        case 'assessment_attempt_not_found':
          return 'The saved assessment attempt was not found. No new attempt was created.';
        case 'assessment_modules_incomplete':
          return 'This assessment attempt is incomplete and cannot be submitted yet.';
        case 'recovery_authorization_required':
          return 'This saved attempt requires recovery authorization before it can be resumed.';
        case 'assessment_processing_admin_retry_required':
          return 'An administrator must retry processing this saved attempt.';
        case 'scoring_unavailable':
          return 'Assessment scoring is unavailable. The saved submission remains on this attempt; an administrator must retry processing after restoring scoring readiness.';
        case 'assessment_submission_unavailable':
          return 'Career matching or result processing failed. The saved attempt remains available for an administrator to review and retry.';
        case 'report_storage_failed':
          return 'Career matching finished, but the report could not be stored. An administrator must retry report processing.';
        case 'report_generation_failed':
          return 'Career matching finished, but report generation failed. An administrator must retry report processing.';
        default:
          return error.message;
      }
    }
    return error instanceof Error ? error.message : 'An unexpected error occurred.';
  };

  const isRetryableError = (error: unknown): boolean => error instanceof ApiRequestError
    && (
      error.status === 0
      || error.code === 'api_timeout'
      || (!session?.persisted && error.status >= 500)
    );

  const requiresAdminRetry = (error: unknown): boolean => session?.persisted
    && error instanceof ApiRequestError
    && (
      error.code === 'assessment_processing_admin_retry_required'
      || error.status === 422
      || (error.status >= 500 && error.code !== 'api_timeout' && error.code !== 'network_unavailable')
    );

  const runProcessing = useCallback(async () => {
    if (!session || requestInFlight.current) return;
    requestInFlight.current = true;

    let activeStage: RequestStage = 'matching';
    setPhase('matching');
    setFailedAt(null);
    setErrorMessage('');
    setCanRetry(false);
    setAdminRetryRequired(false);
    setValidationFailure(null);

    try {
      const studentRef = session.studentRef ?? session.id;
      if (session.persisted) {
        const completion = await apiService.submitAssessmentAttempt(session.assessmentAttemptId);
        if (completion.attemptId !== session.assessmentAttemptId) {
          throw new Error('The saved assessment result does not match your signed-in account.');
        }
        activeStage = 'saving';
        setPhase('saving');
        setPhase('complete');
        return;
      }

      if (!localDevelopmentAccess && !session.guest) {
        throw new Error('An authenticated student assessment attempt is required to submit in staging.');
      }
      const questionBank = await apiService.getQuestions();
      validateLocalAssessmentAnswers(session.answers, questionBank);

      const educationContext = session.educationContext ?? loadEducationContext();
      const data = await apiService.predictCareer(
        session.answers,
        studentRef,
        session.assessmentAttemptId,
        educationContext,
      );
      if (data.studentRef !== studentRef || data.responseSetId !== session.assessmentAttemptId) {
        throw new Error('The assessment API returned results for a different student reference or attempt.');
      }
      activeStage = 'saving';
      setPhase('saving');

      const results: AssessmentResult = {
        studentRef,
        responseSetId: session.assessmentAttemptId,
        educationContext: data.educationContext,
        topCareers: data.topCareers,
        riasec: data.riasecScores,
        riasecRawScores: data.riasecRawScores,
        riasecAnsweredCount: data.riasecAnsweredCount,
        riasecUnansweredCount: data.riasecUnansweredCount,
        riasecInvalidCount: data.riasecInvalidCount,
        riasecTopDimensions: data.riasecTopDimensions,
        featureScores: data.featureScores,
        scoringKeyStatus: data.scoringKeyStatus,
        scoringKeyVersion: data.scoringKeyVersion,
        questionBankVersion: data.questionBankVersion,
        careerRecommendationStatus: data.careerRecommendationStatus,
        careerRecommendationMessage: data.careerRecommendationMessage,
        eligibleCareerCount: data.eligibleCareerCount,
        pathwayRecommendations: data.pathwayRecommendations,
        skills: session.answers.skills,
        personality: session.answers.personality,
        adaptability: session.answers.adaptability,
        softSkills: session.answers['soft-skills'],
        skillGaps: [],
      };

      if (!session.guest) {
        await apiService.saveResults(results, session.assessmentAttemptId);
      }
      onCompleteRef.current(results);
      setPhase('complete');
    } catch (error) {
      console.error('Failed to process results:', error);
      const reportFailure = error instanceof ApiRequestError
        && (error.code === 'report_storage_failed' || error.code === 'report_generation_failed');
      setFailedAt(reportFailure ? 'saving' : activeStage);
      setCanRetry(isRetryableError(error));
      setAdminRetryRequired(requiresAdminRetry(error));
      setValidationFailure(error instanceof AssessmentAnswerValidationError ? error : null);
      setErrorMessage(getSafeErrorMessage(error));
      setPhase('failed');
    } finally {
      requestInFlight.current = false;
    }
  }, [session]);

  useEffect(() => {
    if (!session) {
      markAssessmentStageReady('failed');
      return;
    }
    markAssessmentStageReady();
    if (!processStarted.current) {
      processStarted.current = true;
      void runProcessing();
    }
  }, [session, navigate, runProcessing]);

  const responsesCollected = Boolean(
    session && TEST_IDS.every(testId => session.answers[testId]?.length === 30),
  );

  const getStepStatus = (id: typeof STEPS[number]['id']) => {
    if (id === 'assessment') return responsesCollected ? 'complete' : 'pending';
    if (id === 'responses') return responsesCollected ? 'complete' : 'pending';
    if (id === 'matching') {
      if (phase === 'saving' || phase === 'complete' || (phase === 'failed' && failedAt === 'saving')) return 'complete';
      if (phase === 'matching') return 'active';
      if (phase === 'failed' && failedAt === 'matching') return 'failed';
      return 'pending';
    }
    if (id === 'saving') {
      if (phase === 'complete') return 'complete';
      if (phase === 'saving') return 'active';
      if (phase === 'failed' && failedAt === 'saving') return 'failed';
      return 'pending';
    }
    return phase === 'complete' ? 'complete' : 'pending';
  };

  return (
    <div className="flex min-h-[70vh] items-center justify-center bg-paper px-4 py-10 sm:px-6 sm:py-16">
      <section
        className="w-full max-w-2xl rounded-3xl border border-line bg-white p-5 shadow-brand sm:p-8 lg:p-10"
        aria-busy={phase === 'matching' || phase === 'saving'}
      >
        <div className="flex items-start gap-4">
          <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-gold-soft text-ink">
            <ClipboardCheck className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-gold-deep">TalentTrack · Your assessment</p>
            <h1 className="mt-1 font-display text-2xl text-ink sm:text-3xl">
              {phase === 'complete' ? 'Your results are ready' : phase === 'failed' ? 'We couldn’t finish your report' : 'Preparing your results'}
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-ink-soft sm:text-base">
              {phase === 'complete'
                ? 'Your assessment has been completed successfully. Your personalised career guidance report will be discussed with you during your counselling session. Our team will contact you.'
                : phase === 'failed'
                  ? adminRetryRequired
                    ? 'Your assessment answers are saved. An administrator will retry result processing.'
                    : 'Processing did not complete. Review the error details before continuing.'
                  : 'Your assessment is complete. We’re matching your profile and preparing your report.'}
            </p>
          </div>
        </div>

        <ol className="mt-7 space-y-3" aria-live="polite">
          {STEPS.map((step) => {
            const status = getStepStatus(step.id);
            const StepIcon = step.icon;
            const isActive = status === 'active';
            const isFailed = status === 'failed';
            const StatusIcon = isActive ? Loader2 : isFailed ? AlertCircle : status === 'complete' ? CheckCircle2 : null;
            const detail = !responsesCollected && step.id === 'assessment'
              ? 'Complete all five assessment stages to prepare your report.'
              : !responsesCollected && step.id === 'responses'
                ? 'Waiting for responses from all five assessment stages.'
                : step.detail;

            return (
              <li
                key={step.id}
                className={`flex items-center gap-3 rounded-xl border px-3 py-3 sm:gap-4 sm:px-4 ${
                  isActive
                    ? 'border-gold bg-[#FFF9E8]'
                    : isFailed
                      ? 'border-red-200 bg-red-50'
                      : status === 'complete'
                        ? 'border-line bg-white'
                        : 'border-line bg-paper/60'
                }`}
              >
                <StepIcon className={`h-5 w-5 shrink-0 ${isFailed ? 'text-red-700' : isActive ? 'text-gold-deep' : 'text-ink-soft'}`} aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-ink sm:text-base">{step.label}</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-ink-soft sm:text-sm">{detail}</p>
                </div>
                <span className={`flex shrink-0 items-center gap-1.5 text-xs font-semibold sm:text-sm ${
                  isFailed ? 'text-red-700' : isActive ? 'text-gold-deep' : status === 'complete' ? 'text-ink-soft' : 'text-ink-soft/70'
                }`}>
                  {StatusIcon && <StatusIcon className={`h-4 w-4 ${isActive ? 'animate-spin' : ''}`} aria-hidden="true" />}
                  {status === 'complete' ? 'Completed' : status === 'active' ? 'Processing' : status === 'failed' ? 'Failed' : 'Pending'}
                </span>
              </li>
            );
          })}
        </ol>

        {phase === 'failed' && (
          <div className="mt-5 rounded-xl border border-red-200 bg-red-50 p-4" role="alert">
            <p className="text-sm font-semibold text-red-900">We couldn’t complete {failedAt === 'saving' ? 'report preparation' : 'career matching'}.</p>
            <p className="mt-1 text-sm leading-relaxed text-red-800">
              {adminRetryRequired
                ? 'Your submitted attempt has been retained. An administrator must retry result processing; please contact your administrator.'
                : errorMessage || 'The assessment could not be processed.'}
            </p>
            {!session?.persisted && (
              <p className="mt-1 text-xs leading-relaxed text-red-800">
                This local development session is held in browser memory and is not saved to the server.
              </p>
            )}
            {session?.persisted && !adminRetryRequired && (
              <p className="mt-1 text-xs leading-relaxed text-red-800">
                Retry will use this same assessment attempt; it will not create a new attempt.
              </p>
            )}
            {!adminRetryRequired && canRetry && (
              <button
                onClick={() => void runProcessing()}
                disabled={requestInFlight.current}
                className="mt-4 inline-flex items-center gap-2 rounded-xl bg-ink px-4 py-2.5 text-sm font-semibold text-gold transition hover:bg-ink-soft focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
              >
                <RefreshCw className="h-4 w-4" />
                Retry processing
              </button>
            )}
            {validationFailure && !session?.persisted && validationFailure.issues.some(issue => issue.module !== null) && (
              <button
                onClick={() => {
                  const issue = validationFailure.issues.find(item => item.module !== null);
                  if (issue?.module) {
                    navigate(`/assessment/${issue.module}`, {
                      state: issue.questionId === null ? null : { questionId: issue.questionId },
                    });
                  }
                }}
                className="mt-4 ml-2 inline-flex items-center gap-2 rounded-xl border border-red-300 bg-white px-4 py-2.5 text-sm font-semibold text-red-900 transition hover:bg-red-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-800"
              >
                Correct an answer
                <ArrowRight className="h-4 w-4" />
              </button>
            )}
          </div>
        )}

        {phase === 'complete' && !session?.persisted && (
          <button
            onClick={() => navigate(resultsPath)}
            className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-ink px-5 py-3 text-sm font-semibold text-gold transition hover:bg-ink-soft focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink sm:w-auto"
          >
            View My Results
            <ArrowRight className="h-4 w-4" />
          </button>
        )}
      </section>
    </div>
  );
}
