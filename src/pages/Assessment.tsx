import { useEffect, useRef, useState } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import {
  ArrowDown,
  ArrowUp,
  Check,
  CheckCircle2,
  Info,
  Loader2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AssessmentAnswers, Question, UserSession, TestId } from '../types';
import { JOURNEY, TESTS } from '../constants';
import { ApiRequestError, apiService } from '../services/apiService';
import { getQuestionImageById } from '../lib/questionImageById';
import {
  getAssessmentAnswerErrorDetails,
  getAssessmentAnswerFailureMessage,
} from '../lib/assessmentAnswerErrors';
import {
  getAssessmentCurrentQuestionIndex,
  getAssessmentStageLoadInputs,
  getFirstUnresolvedAssessmentQuestionIndex,
  isValidAssessmentAnswer,
  loadAssessmentStage,
  mergePendingAssessmentAnswers,
  restoreLocalAssessmentAnswers,
} from '../lib/assessmentStageLoader';
import { AssessmentAnswerSaveQueue } from '../lib/assessmentAnswerSaveQueue';
import {
  markAssessmentStageReady,
  markAssessmentStageTransitionStarted,
  recordAssessmentDuration,
} from '../lib/assessmentPerformance';
import { persistAssessmentCursor } from '../lib/assessmentCursorNavigation';
import { resolveLocalAssessmentDraftCursor } from '../lib/localAssessmentDraft';
import {
  FlashcardDeck,
  type FlashcardOptionId,
  type FlashcardQuestion,
} from '../components/FlashcardDeck';
import { ModuleIntroSlide, type ModuleIntroDefinition } from '../components/ModuleIntroSlide';
import { SpiderManStage, type SpiderAction } from '../components/SpiderManStage';
import { playAsmrCardFlipSound } from '../utils/webAudioFx';

interface AssessmentProps {
  session: UserSession;
  onComplete: <T extends TestId>(testId: T, answers: AssessmentAnswers[T]) => boolean | void;
  routePrefix?: '/assessment' | '/demo';
  processingRoute?: '/processing' | '/demo/processing';
  guestMode?: boolean;
  onDraftAnswer?: (
    testId: TestId,
    answers: AssessmentAnswers[TestId],
    questionId: number,
    questionPosition: number,
  ) => boolean;
  onDraftPosition?: (testId: TestId, questionId: number | null, questionPosition: number | null) => boolean;
}

const TEST_ORDER: TestId[] = ['interest', 'skills', 'personality', 'adaptability', 'soft-skills'];
const MODULE_PRESENTATION: Record<TestId, ModuleIntroDefinition> = {
  interest: {
    key: 'riasec',
    number: 1,
    title: 'RIASEC Interests',
    shortTitle: 'RIASEC',
    instructions: 'Choose the activity, role, or task (A–D) you would most enjoy doing.',
    introSummary: 'Discover what kinds of school projects, hands-on tasks, and roles energise you the most.',
    howItWorks: 'Each card shows an everyday scene—simply pick the option (A–D) you would enjoy doing most. There are no right or wrong answers.',
    estimatedTime: '~5 mins · 30 cards',
    answerType: 'choice4',
    accentColor: '#EF4444',
    startNumber: 1,
    endNumber: 30,
  },
  skills: {
    key: 'aptitude',
    number: 2,
    title: 'Aptitude',
    shortTitle: 'Aptitude',
    instructions: 'Choose the best answer (A–D) for each logical, numerical, verbal, spatial, mechanical, or problem-solving question.',
    introSummary: 'Explore how you spot number patterns, solve word clues, read shapes, and figure out how things work.',
    howItWorks: 'Use the visual diagram on the left side of each flashcard to help you solve the puzzle and pick the best answer (A–D).',
    estimatedTime: '~8 mins · 30 cards',
    answerType: 'choice4',
    accentColor: '#FACC15',
    startNumber: 1,
    endNumber: 30,
  },
  personality: {
    key: 'personality',
    number: 3,
    title: 'Personality',
    shortTitle: 'Personality',
    instructions: 'Rate how closely each statement describes you using the 5-point scale.',
    introSummary: 'See how you naturally plan your work, focus on details, work with people, and handle daily challenges.',
    howItWorks: 'Read each short statement and rate how much it sounds like you—from 5 (Very much like me) down to 1 (Not like me at all).',
    estimatedTime: '~4 mins · 30 cards',
    answerType: 'likert5',
    accentColor: '#3B82F6',
    startNumber: 1,
    endNumber: 30,
  },
  adaptability: {
    key: 'adaptability',
    number: 4,
    title: 'Adaptability',
    shortTitle: 'Adaptability',
    instructions: 'Choose the response (A–D) that best matches how you would act in each changing or unfamiliar situation.',
    introSummary: 'Check how you respond when plans change unexpectedly, new rules arrive, or you try unfamiliar tools.',
    howItWorks: 'Picture yourself in each real-life situation and choose the option (A–D) closest to what you would actually do.',
    estimatedTime: '~5 mins · 30 cards',
    answerType: 'choice4',
    accentColor: '#10B981',
    startNumber: 1,
    endNumber: 30,
  },
  'soft-skills': {
    key: 'soft_skills',
    number: 5,
    title: 'Soft Skills',
    shortTitle: 'Soft Skills',
    instructions: 'Choose the response (A–D) that best shows how you would communicate, collaborate, or decide in each situation.',
    introSummary: 'Look at how you listen, share credit, resolve disagreements, and make fair decisions inside a team.',
    howItWorks: 'Read each group scenario and pick the option (A–D) that best shows how you would communicate and work together.',
    estimatedTime: '~5 mins · 30 cards',
    answerType: 'choice4',
    accentColor: '#F97316',
    startNumber: 1,
    endNumber: 30,
  },
};
const IMAGE_PREFIX_BY_TEST: Record<TestId, string> = {
  interest: 'RIA',
  skills: 'APT',
  personality: 'PER',
  adaptability: 'ADA',
  'soft-skills': 'SOF',
};
const OPTION_IDS: readonly FlashcardOptionId[] = ['A', 'B', 'C', 'D', '5', '4', '3', '2', '1'];
let sharedAnswerSaveQueue: AssessmentAnswerSaveQueue | null = null;

interface AnswerConflictState {
  questionId: number;
  localAnswer: number;
  serverAnswer: number | null;
  serverRevision: number;
  reason: string;
  canSaveLocal: boolean;
}

function getAnswerSaveQueue(): AssessmentAnswerSaveQueue {
  if (!sharedAnswerSaveQueue) {
    sharedAnswerSaveQueue = new AssessmentAnswerSaveQueue(
      (...args) => apiService.saveAssessmentAnswer(...args),
    );
  }
  return sharedAnswerSaveQueue;
}

function isCompletedModuleConflict(error: unknown): boolean {
  return error instanceof ApiRequestError
    && error.code === 'module_already_completed';
}

function hasValidPendingAnswer(
  queue: AssessmentAnswerSaveQueue,
  attemptId: string,
  moduleCode: TestId,
  questions: readonly Question[],
): boolean {
  return queue.getPendingAnswers(attemptId, moduleCode).some(pending => {
    const question = questions.find(item => item.id === pending.questionId);
    return question !== undefined && isValidAssessmentAnswer(question, pending.answer);
  });
}

export default function Assessment({
  session,
  onComplete,
  onDraftAnswer,
  onDraftPosition,
  routePrefix = '/assessment',
  processingRoute = '/processing',
  guestMode = false,
}: AssessmentProps) {
  const { testId } = useParams<{ testId: TestId }>();
  const navigate = useNavigate();
  const location = useLocation();
  const { testId: stageTestId, persisted, attemptId } = getAssessmentStageLoadInputs(testId, session);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [loading, setLoading] = useState(true);
  const [started, setStarted] = useState(false);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [answers, setAnswers] = useState<number[]>([]);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [noted, setNoted] = useState(false);
  const [savingAnswer, setSavingAnswer] = useState(false);
  const [hasPendingSave, setHasPendingSave] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [cursorRecoveryRequired, setCursorRecoveryRequired] = useState(false);
  const [cursorRecoveryIndex, setCursorRecoveryIndex] = useState(0);
  const [invalidQuestionIds, setInvalidQuestionIds] = useState<number[]>([]);
  const [requiresReconciliation, setRequiresReconciliation] = useState(false);
  const [answerConflict, setAnswerConflict] = useState<AnswerConflictState | null>(null);
  const [spiderEnabled, setSpiderEnabled] = useState(true);
  const [autoFlip, setAutoFlip] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [spiderAction, setSpiderAction] = useState<SpiderAction>({ type: 'idle', key: 0 });
  const timer = useRef<number | null>(null);
  const stageGeneration = useRef(0);
  const answerSelectionGeneration = useRef(0);
  const positionSaveGeneration = useRef(0);
  const answerRevisions = useRef(new Map<number, number>());
  const savedAnswers = useRef(new Map<number, number>());
  const autoFlipRef = useRef(true);
  const spiderActionCounter = useRef(0);
  const keyboardActions = useRef<{
    next: () => void;
    previous: () => void;
    select: (index: number) => void;
  } | null>(null);

  const currentTestInfo = testId ? TESTS[testId] : null;
  const journey = testId ? JOURNEY[testId] : null;
  autoFlipRef.current = autoFlip;

  const reconcileAnswerConflict = async (
    questionId: number,
    localAnswer: number,
    reason: string,
    stageQuestions: Question[] = questions,
  ) => {
    if (!persisted || !attemptId || !stageTestId) return;
    const generation = stageGeneration.current;
    const reconciliationStartedAt = performance.now();
    let reconciliationOutcome = 'failed';
    try {
      const current = await apiService.getCurrentAssessmentAttempt();
      if (generation !== stageGeneration.current) return;
      if (current.attempt?.attemptId !== attemptId) {
        reconciliationOutcome = 'attempt_changed';
        setRequiresReconciliation(true);
        setSaveError('The active assessment session changed. Your pending answer remains preserved; do not retry it in this session.');
        return;
      }
      const moduleIndex = TEST_ORDER.indexOf(stageTestId);
      const moduleState = current.modules.find(module => module.module_code === stageTestId);
      const previousModuleComplete = moduleIndex <= 0
        || current.modules.find(module => module.module_code === TEST_ORDER[moduleIndex - 1])?.status === 'completed';
      const moduleCanSave = moduleState?.status === 'in_progress' && previousModuleComplete;
      const moduleAnswers = current.answers?.[stageTestId];
      const moduleRevisions = current.answerRevisions?.[stageTestId];
      const questionIndex = stageQuestions.findIndex(item => item.id === questionId);
      if (
        !Array.isArray(moduleAnswers)
        || !Array.isArray(moduleRevisions)
        || questionIndex < 0
        || typeof moduleRevisions[questionIndex] !== 'number'
        || !Number.isSafeInteger(moduleRevisions[questionIndex])
        || moduleRevisions[questionIndex] < 0
      ) {
        reconciliationOutcome = 'snapshot_unavailable';
        setAnswerConflict(null);
        setRequiresReconciliation(true);
        setSaveError(`${getAssessmentAnswerFailureMessage({
          status: 409,
          code: ['stale_revision', 'idempotency_mismatch'].includes(reason)
            ? 'assessment_response_conflict'
            : reason,
          reason,
        })} The authorized server snapshot does not contain usable answer state, so the pending answer was not changed.`);
        return;
      }

      const serverAnswer = moduleAnswers[questionIndex];
      if (serverAnswer !== null && typeof serverAnswer !== 'number') {
        reconciliationOutcome = 'snapshot_invalid';
        setAnswerConflict(null);
        setRequiresReconciliation(true);
        setSaveError('The authorized server snapshot contains an invalid answer state. Your pending answer remains preserved.');
        return;
      }
      const serverRevision = moduleRevisions[questionIndex];
      const queue = getAnswerSaveQueue();
      const pendingOperation = queue.getPendingAnswers(attemptId, stageTestId)
        .find(item => item.questionId === questionId);
      const currentPendingAnswer = pendingOperation?.answer ?? localAnswer;
      const confirmed = serverAnswer === currentPendingAnswer
        && (!pendingOperation || queue.confirmServerAnswer(
          attemptId,
          stageTestId,
          questionId,
          currentPendingAnswer,
          serverAnswer,
          serverRevision,
        ));
      if (confirmed) {
        reconciliationOutcome = 'already_committed';
        answerRevisions.current.set(questionId, serverRevision);
        savedAnswers.current.set(questionId, currentPendingAnswer);
        setAnswerConflict(null);
        setSaveError('');
        setRequiresReconciliation(false);
        setHasPendingSave(hasValidPendingAnswer(queue, attemptId, stageTestId, stageQuestions));
        setSavingAnswer(queue.isSaving(attemptId, stageTestId));
        setNoted(true);
        return;
      }

      setAnswerConflict({
        questionId,
        localAnswer: currentPendingAnswer,
        serverAnswer,
        serverRevision,
        reason,
        canSaveLocal: moduleCanSave,
      });
      reconciliationOutcome = 'needs_user_resolution';
      setRequiresReconciliation(true);
      setSaveError(getAssessmentAnswerFailureMessage({
        status: 409,
        code: ['stale_revision', 'idempotency_mismatch'].includes(reason)
          ? 'assessment_response_conflict'
          : reason,
        reason,
      }));
    } catch (error) {
      if (generation !== stageGeneration.current) return;
      reconciliationOutcome = 'failed';
      setAnswerConflict(null);
      setRequiresReconciliation(true);
      setSaveError(`${getAssessmentAnswerFailureMessage(error)} The pending answer was kept; reconciliation could not be completed.`);
    } finally {
      recordAssessmentDuration('answer_conflict_reconciliation', reconciliationStartedAt, {
        outcome: reconciliationOutcome,
      });
    }
  };

  useEffect(() => {
    const generation = ++stageGeneration.current;
    answerSelectionGeneration.current += 1;
    let cancelled = false;
    let stageReady = false;
    const isCurrent = () => !cancelled && stageGeneration.current === generation;

    setLoading(true);
    setQuestions([]);
    setAnswers([]);
    setCurrentQuestionIndex(0);
    setIsTransitioning(false);
    setStarted(false);
    setSavingAnswer(false);
    setHasPendingSave(false);
    setCursorRecoveryRequired(false);
    setCursorRecoveryIndex(0);
    setInvalidQuestionIds([]);
    setSaveError('');
    setRequiresReconciliation(false);
    setAnswerConflict(null);
    setNoted(false);

    void loadAssessmentStage(
      apiService,
      stageTestId,
      persisted,
      attemptId,
      isCurrent,
    ).then(stage => {
      if (!stage || !isCurrent()) return;
      if (stage.redirectTo) {
        navigate(stage.redirectTo, { replace: true });
        return;
      }

      let queue: AssessmentAnswerSaveQueue | null = null;
      let pendingAnswers: Array<{ questionId: number; answer: number }> = [];
      try {
        queue = getAnswerSaveQueue();
        if (persisted && attemptId) pendingAnswers = queue.getPendingAnswers(attemptId, stageTestId);
      } catch {
        setSaveError('This browser cannot access protected tab storage. Unsaved answers cannot be safely resumed.');
      }
      const localRestoration = !persisted && stageTestId
        ? restoreLocalAssessmentAnswers(stageTestId, stage.questions, session.answers)
        : null;
      const restoredAnswers = mergePendingAssessmentAnswers(
        stage.questions,
        persisted || !stageTestId
          ? stage.answers
          : localRestoration?.answers ?? [],
        pendingAnswers,
      );
      const validPendingQuestionIds = pendingAnswers.flatMap(pending => {
        const question = stage.questions.find(item => item.id === pending.questionId);
        return question
          && Number.isSafeInteger(pending.answer)
          && pending.answer >= 0
          && pending.answer < question.options.length
          ? [pending.questionId]
          : [];
      });
      const invalidPendingQuestionIds = pendingAnswers
        .filter(pending => !validPendingQuestionIds.includes(pending.questionId))
        .map(pending => pending.questionId);
      const invalidQuestionIds = [...new Set([
        ...stage.invalidQuestionIds.filter(questionId => !validPendingQuestionIds.includes(questionId)),
        ...invalidPendingQuestionIds,
        ...(localRestoration?.issues.flatMap(issue =>
          issue.status === 'invalid' && typeof issue.questionId === 'number'
            ? [issue.questionId]
            : []) ?? []),
      ])];
      setInvalidQuestionIds(invalidQuestionIds);
      setQuestions(stage.questions);
      setAnswers(restoredAnswers);
      const hasAssessmentProgress = (
        stage.started
        || restoredAnswers.some(answer => typeof answer === 'number')
        || invalidQuestionIds.length > 0
      );
      const requestedQuestionId = typeof location.state === 'object'
        && location.state !== null
        && 'questionId' in location.state
        && Number.isSafeInteger(location.state.questionId)
        ? location.state.questionId
        : null;
      const requestedIndex = requestedQuestionId === null
        ? -1
        : stage.questions.findIndex(question => question.id === requestedQuestionId);
      const restoredQuestionId = session.currentTest === stageTestId
        && typeof session.currentQuestionId === 'number'
        ? session.currentQuestionId
        : null;
      const restoredIndex = restoredQuestionId === null
        ? -1
        : stage.questions.findIndex(question => question.id === restoredQuestionId);
      const restoredPositionIndex = session.currentTest === stageTestId
        && typeof session.currentQuestionPosition === 'number'
        && session.currentQuestionPosition >= 0
        && session.currentQuestionPosition < stage.questions.length
        ? session.currentQuestionPosition
        : -1;
      const localCursor = !persisted && !guestMode && session.currentTest === stageTestId
        ? resolveLocalAssessmentDraftCursor(
          session.currentQuestionId,
          session.currentQuestionPosition,
          stage.questions,
        )
        : null;
      const isUnstartedDraftCursor = localCursor?.status === 'inconsistent'
        && session.currentQuestionId == null
        && session.currentQuestionPosition === 0
        && !hasAssessmentProgress;
      const requiresCursorRecovery = localCursor !== null
        && localCursor.status !== 'valid'
        && !isUnstartedDraftCursor;
      const firstInvalidIndex = stage.questions.findIndex(question =>
        invalidQuestionIds.includes(question.id));
      const restoredQuestionIndex = requestedIndex >= 0
        ? requestedIndex
        : localCursor?.status === 'valid'
          ? localCursor.position
          : restoredPositionIndex >= 0
            ? restoredPositionIndex
            : restoredIndex >= 0
              ? restoredIndex
              : firstInvalidIndex >= 0
                ? firstInvalidIndex
                : getAssessmentCurrentQuestionIndex(stage.questions, restoredAnswers);
      if (requiresCursorRecovery) {
        setCursorRecoveryRequired(true);
        setCursorRecoveryIndex(requestedIndex >= 0 ? requestedIndex : 0);
      } else {
        setCursorRecoveryRequired(false);
        setCurrentQuestionIndex(restoredQuestionIndex);
      }
      if (!persisted && !requiresCursorRecovery && onDraftPosition) {
        if (!onDraftPosition(
          stageTestId,
          stage.questions[restoredQuestionIndex]?.id ?? null,
          restoredQuestionIndex,
        )) {
          setSaveError('This question position could not be saved to Local Storage. Your answers remain available; retry after checking browser storage.');
        }
      }
      setStarted(hasAssessmentProgress);
      setHasPendingSave(validPendingQuestionIds.length > 0);
      if (invalidQuestionIds.length > 0) {
        const numbers = invalidQuestionIds.flatMap(questionId => {
          const index = stage.questions.findIndex(question => question.id === questionId);
          return index >= 0 ? [index + 1] : [];
        });
        setSaveError(`Responses for question${numbers.length === 1 ? '' : 's'} ${numbers.join(', ')} need correction. Valid answers have been preserved.`);
      } else if (hasAssessmentProgress && localRestoration?.issues.some(issue =>
        issue.status === 'missing' || issue.status === 'unanswered')) {
        const numbers = localRestoration.issues.flatMap(issue => {
          if (issue.status !== 'missing' && issue.status !== 'unanswered') return [];
          const index = issue.questionId === null
            ? -1
            : stage.questions.findIndex(question => question.id === issue.questionId);
          return index >= 0 ? [index + 1] : [];
        });
        setSaveError(`Responses for question${numbers.length === 1 ? '' : 's'} ${numbers.join(', ')} were unanswered or missing. Please answer ${numbers.length === 1 ? 'it' : 'them'} before finishing this stage.`);
      }
      stageReady = true;
      answerRevisions.current = stage.answerRevisions;
      savedAnswers.current = new Map(
        stage.questions.flatMap((question, index) => {
          const answer = stage.answers[index];
          return typeof answer === 'number' ? [[question.id, answer]] : [];
        }),
      );
      if (queue && persisted && attemptId && validPendingQuestionIds.length > 0) {
        setHasPendingSave(true);
        setSavingAnswer(true);
        void queue.resume(attemptId, stageTestId, validPendingQuestionIds).then(results => {
          if (!isCurrent()) return;
          const failures = results.filter(result => result.status === 'failed');
          const saved = results.filter(result => result.status === 'saved');
          for (const result of saved) {
            answerRevisions.current.set(result.questionId, result.revision);
            savedAnswers.current.set(result.questionId, result.answer);
          }
          if (saved.length > 0) {
            setAnswers(current => {
              const next = [...current];
              for (const result of saved) {
                const index = stage.questions.findIndex(question => question.id === result.questionId);
                if (index >= 0) next[index] = result.answer;
              }
              return next;
            });
          }
          setSavingAnswer(queue.isSaving(attemptId, stageTestId));
          setHasPendingSave(hasValidPendingAnswer(queue, attemptId, stageTestId, stage.questions));
          if (saved.some(result => result.questionId === stage.questions[stage.currentQuestionIndex]?.id)) {
            setNoted(true);
          }
          if (failures[0]?.status === 'failed') {
            setSaveError(getAssessmentAnswerFailureMessage(failures[0].error));
            const conflict = failures.find(result =>
              result.status === 'failed' && getAssessmentAnswerErrorDetails(result.error).status === 409);
            if (conflict?.status === 'failed') {
              const details = getAssessmentAnswerErrorDetails(conflict.error);
              const pending = queue.getPendingAnswers(attemptId, stageTestId)
                .find(item => item.questionId === conflict.questionId);
              if (pending) {
                void reconcileAnswerConflict(
                  conflict.questionId,
                  pending.answer,
                  details.reason ?? details.code ?? 'assessment_response_conflict',
                  stage.questions,
                );
              }
            }
          }
        }).catch(error => {
          if (!isCurrent()) return;
          setSavingAnswer(queue.isSaving(attemptId, stageTestId));
          setHasPendingSave(hasValidPendingAnswer(queue, attemptId, stageTestId, stage.questions));
          setSaveError(getAssessmentAnswerFailureMessage(error));
        });
      }
    }).catch(error => {
      if (!isCurrent()) return;
      if (isCompletedModuleConflict(error)) {
        console.error('A completed assessment stage could not be confirmed.');
      } else {
        console.error('Error fetching questions:', error);
      }
      setSaveError('This assessment stage could not be loaded. Please reload and try again.');
    }).finally(() => {
      if (isCurrent()) {
        setLoading(false);
        markAssessmentStageReady(stageReady ? 'ready' : 'failed');
      }
    });

    return () => {
      cancelled = true;
      if (stageGeneration.current === generation) stageGeneration.current += 1;
      if (timer.current) window.clearTimeout(timer.current);
      timer.current = null;
    };
  }, [stageTestId, persisted, attemptId, navigate, location.state]);

  useEffect(() => () => {
    if (timer.current) window.clearTimeout(timer.current);
  }, []);

  useEffect(() => {
    if (!started || isTransitioning || questions.length === 0) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLElement
        && event.target.closest('button, input, select, textarea, [contenteditable="true"]')) return;
      if (event.key === 'ArrowUp' || event.key === 'ArrowRight') {
        event.preventDefault();
        keyboardActions.current?.next();
        return;
      }
      if (event.key === 'ArrowDown' || event.key === 'ArrowLeft') {
        event.preventDefault();
        keyboardActions.current?.previous();
        return;
      }
      const currentQuestion = questions[currentQuestionIndex];
      const optionCount = currentQuestion?.options.length ?? 0;
      const optionIndex = optionCount === 5
        ? ({ '5': 0, '4': 1, '3': 2, '2': 3, '1': 4 } as Record<string, number>)[event.key]
        : ({ a: 0, '1': 0, b: 1, '2': 1, c: 2, '3': 2, d: 3, '4': 3 } as Record<string, number>)[event.key.toLowerCase()];
      if (optionIndex !== undefined && currentQuestion?.options[optionIndex]) {
        event.preventDefault();
        keyboardActions.current?.select(optionIndex);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [started, isTransitioning, questions, currentQuestionIndex, testId]);

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center bg-paper text-ink">
        <div className="text-center">
          <Loader2 className="mx-auto mb-3 h-8 w-8 animate-spin" />
          <p className="text-sm">Opening this stage…</p>
        </div>
      </div>
    );
  }

  if (saveError && questions.length === 0) {
    return (
      <div className="flex h-full items-center justify-center bg-paper px-4 text-ink">
        <p role="alert" className="max-w-lg rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {saveError}
        </p>
      </div>
    );
  }

  if (!currentTestInfo || !journey || !testId || questions.length === 0) return null;

  const progress = ((currentQuestionIndex + 1) / questions.length) * 100;
  const question = questions[currentQuestionIndex];
  const optionCount = question?.options?.length ?? 0;
  const chapterIndex = TEST_ORDER.indexOf(testId);
  const selected = answers[currentQuestionIndex];
  const selectedIsValid = question !== undefined && isValidAssessmentAnswer(question, selected);
  const modulePresentation = MODULE_PRESENTATION[testId];
  const localQuestionNumber = currentQuestionIndex + 1;
  const imageId = question
    ? testId === 'interest' && question.questionKey
      ? question.questionKey
      : `${IMAGE_PREFIX_BY_TEST[testId]}${String(localQuestionNumber).padStart(3, '0')}`
    : '';
  const questionImage = imageId ? getQuestionImageById(imageId) : undefined;
  const optionIds = optionCount === 5
    ? OPTION_IDS.slice(4)
    : OPTION_IDS.slice(0, 4);
  const flashcardQuestion: FlashcardQuestion | null = question
    ? {
      id: imageId,
      displayNumber: String(localQuestionNumber),
      moduleTitle: modulePresentation.title,
      answerType: optionCount === 5 ? 'likert5' : 'choice4',
      question: question.text,
      imageUrl: questionImage?.src ?? '',
      imageAlt: `${modulePresentation.title} question ${localQuestionNumber}`,
      sceneHint: modulePresentation.title,
      options: question.options.map((text, index) => ({
        id: optionIds[index] ?? 'A',
        text,
      })),
    }
    : null;
  const answeredCount = answers.filter(answer => typeof answer === 'number').length;
  const currentOptionId = selectedIsValid && flashcardQuestion
    ? flashcardQuestion.options[selected]?.id
    : undefined;

  const clearTimer = () => {
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = null;
  };

  const finish = async (finalAnswers: number[], correctedQuestionId?: number) => {
    const generation = stageGeneration.current;
    clearTimer();
    try {
      if (persisted && attemptId && getAnswerSaveQueue().hasPending(attemptId, stageTestId)) {
        setHasPendingSave(true);
        setSaveError('An answer is still waiting to sync. Retry the pending save before finishing this stage.');
        return;
      }
    } catch (error) {
      setSaveError(getAssessmentAnswerFailureMessage(error));
      return;
    }
    const unresolvedIndex = getFirstUnresolvedAssessmentQuestionIndex(
      questions,
      finalAnswers,
      invalidQuestionIds.filter(questionId => questionId !== correctedQuestionId),
    );
    if (unresolvedIndex !== -1) {
      if (!goTo(unresolvedIndex)) return;
      setSaveError('Please answer every question and correct any flagged responses before finishing this stage.');
      return;
    }
    markAssessmentStageTransitionStarted();
    setSavingAnswer(true);
    setSaveError('');
    try {
      if (session.persisted && session.assessmentAttemptId) {
        await apiService.completeAssessmentModule(session.assessmentAttemptId, testId);
      }
      if (generation !== stageGeneration.current) return;
    } catch (error) {
      if (generation !== stageGeneration.current) return;
      console.error('Could not complete assessment module:', error);
      markAssessmentStageReady('failed');
      setSaveError('This stage could not be marked complete. Check your connection and select Finish stage to retry.');
      setSavingAnswer(false);
      return;
    }

    if (testId === 'interest') {
      const riasecAnswers = questions.map((question, index) => {
        const questionId = question.questionKey;
        const optionIndex = finalAnswers[index];
        const optionId = typeof optionIndex === 'number' ? question.optionIds?.[optionIndex] : undefined;
        if (!questionId || !optionId) {
          throw new Error(`Missing stable RIASEC identity for question ${question.id}.`);
        }
        return { questionId, optionId };
      });
      setIsTransitioning(true);
      if (onComplete('interest', riasecAnswers) === false) {
        setIsTransitioning(false);
        setSavingAnswer(false);
        setSaveError('This answer could not be saved to Local Storage. It has not been marked complete.');
        return;
      }
    } else {
      setIsTransitioning(true);
      const completedAnswers = testId === 'personality'
        ? finalAnswers.map(optionIndex => 5 - optionIndex)
        : finalAnswers;
      if (onComplete(testId, completedAnswers) === false) {
        setIsTransitioning(false);
        setSavingAnswer(false);
        setSaveError('This answer could not be saved to Local Storage. It has not been marked complete.');
        return;
      }
    }
    const currentIndex = TEST_ORDER.indexOf(testId);
    window.setTimeout(() => {
      const nextTestId = TEST_ORDER[currentIndex + 1];
      if (currentIndex < TEST_ORDER.length - 1) navigate(`${routePrefix}/${nextTestId}`);
      else navigate(processingRoute);
      setIsTransitioning(false);
    }, 300);
    setSavingAnswer(false);
  };

  const goTo = (index: number): boolean => {
    if (!Number.isSafeInteger(index) || index < 0 || index >= questions.length) return false;
    const generation = ++positionSaveGeneration.current;
    clearTimer();
    answerSelectionGeneration.current += 1;
    const target = questions[index];
    const navigationSucceeded = persistAssessmentCursor(
      () => generation === positionSaveGeneration.current,
      () => persisted
        ? true
        : onDraftPosition?.(stageTestId, target?.id ?? null, index) ?? false,
      () => {
        setCurrentQuestionIndex(index);
        const moveDirection: 1 | -1 = index >= currentQuestionIndex ? 1 : -1;
        setDirection(moveDirection);
        spiderActionCounter.current += 1;
        setSpiderAction({
          type: 'swing',
          direction: moveDirection,
          key: spiderActionCounter.current,
        });
        setNoted(false);
      },
    );
    if (!navigationSucceeded) {
      if (generation === positionSaveGeneration.current) {
        setSaveError('This question position could not be saved to Local Storage. The navigation was cancelled.');
      }
      return false;
    }
    return true;
  };

  if (cursorRecoveryRequired) {
    return (
      <div className="flex h-full items-center justify-center bg-paper px-4 text-ink">
        <section className="w-full max-w-xl rounded-2xl border border-amber-300 bg-white p-6 shadow-brand" role="alert">
          <h1 className="font-display text-xl">Choose where to resume</h1>
          <p className="mt-2 text-sm text-ink-soft">
            The saved question location is missing or inconsistent with this question list. Your answers are preserved. Choose a question to resume; no saved cursor has been preferred.
          </p>
          <label htmlFor="cursor-recovery-question" className="mt-5 block text-sm font-semibold">
            Resume at
          </label>
          <select
            id="cursor-recovery-question"
            value={cursorRecoveryIndex}
            onChange={event => setCursorRecoveryIndex(Number(event.target.value))}
            className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-sm"
          >
            {questions.map((item, index) => (
              <option key={item.id} value={index}>
                Question {index + 1}: {item.text}
              </option>
            ))}
          </select>
          {saveError && <p className="mt-3 text-sm text-red-800" role="status">{saveError}</p>}
          <button
            disabled={!questions[cursorRecoveryIndex]}
            onClick={() => {
              const target = questions[cursorRecoveryIndex];
              if (!target || !goTo(cursorRecoveryIndex)) return;
              setCursorRecoveryRequired(false);
              setSaveError('');
            }}
            className="mt-5 rounded-lg bg-ink px-4 py-2 text-sm font-semibold text-gold disabled:opacity-50"
          >
            Resume at selected question
          </button>
        </section>
      </div>
    );
  }

  const handleAnswer = async (answer: number) => {
    const selectionStartedAt = performance.now();
    const generation = stageGeneration.current;
    const selectionGeneration = ++answerSelectionGeneration.current;
    const questionIndex = currentQuestionIndex;
    if (!question) return;
    const hasInvalidSavedValue = invalidQuestionIds.includes(question.id);
    const next = [...answers];
    next[questionIndex] = answer;
    setAnswers(next);
    setInvalidQuestionIds(current => current.filter(questionId => questionId !== question.id));
    setNoted(false);
    setRequiresReconciliation(false);
    setAnswerConflict(null);
    clearTimer();
    setSaveError('');
    if (persisted && attemptId) {
      try {
        const queue = getAnswerSaveQueue();
        if (savedAnswers.current.get(question.id) === answer
          && !hasInvalidSavedValue
          && !queue.hasPending(attemptId, stageTestId, question.id)) {
          recordAssessmentDuration('answer_selection_to_confirmed_save', selectionStartedAt, {
            outcome: 'already_confirmed',
          });
          setNoted(true);
          if (!autoFlipRef.current) return;
          timer.current = window.setTimeout(() => {
            if (generation !== stageGeneration.current
              || selectionGeneration !== answerSelectionGeneration.current) return;
            if (questionIndex < questions.length - 1) goTo(questionIndex + 1);
            else void finish(next, question.id);
            setNoted(false);
          }, 420);
          return;
        }
      } catch {
        setSaveError('This browser cannot access protected tab storage. The answer has not been saved.');
        return;
      }
      setNoted(false);
      setSavingAnswer(true);
      try {
        const queue = getAnswerSaveQueue();
        const saved = await queue.save({
          attemptId,
          moduleCode: stageTestId,
          questionId: question.id,
          answer,
          expectedRevision: answerRevisions.current.get(question.id) ?? 0,
          selectionStartedAt,
        });
        recordAssessmentDuration('answer_selection_to_confirmed_save', selectionStartedAt, {
          outcome: 'confirmed',
        });
        if (generation !== stageGeneration.current) return;
        answerRevisions.current.set(question.id, saved.revision);
        savedAnswers.current.set(question.id, saved.answer);
        setSavingAnswer(queue.isSaving(attemptId, stageTestId));
        setHasPendingSave(hasValidPendingAnswer(queue, attemptId, stageTestId, questions));
        if (selectionGeneration !== answerSelectionGeneration.current) return;
        setNoted(true);
      } catch (error) {
        if (generation !== stageGeneration.current) return;
        recordAssessmentDuration('answer_selection_to_confirmed_save', selectionStartedAt, {
          outcome: 'failed',
          status: getAssessmentAnswerErrorDetails(error).status ?? 0,
        });
        console.error('Could not save assessment response:', error);
        setSaveError(getAssessmentAnswerFailureMessage(error));
        if (selectionGeneration === answerSelectionGeneration.current) setNoted(false);
        try {
          const queue = getAnswerSaveQueue();
          setSavingAnswer(queue.isSaving(attemptId, stageTestId));
          setHasPendingSave(hasValidPendingAnswer(queue, attemptId, stageTestId, questions));
        } catch {
          setSavingAnswer(false);
          setHasPendingSave(false);
        }
        const details = getAssessmentAnswerErrorDetails(error);
        if (details.status === 409) {
          setRequiresReconciliation(true);
          let pendingAnswer = answer;
          try {
            pendingAnswer = getAnswerSaveQueue().getPendingAnswers(attemptId, stageTestId)
              .find(item => item.questionId === question.id)?.answer ?? answer;
          } catch {
            // Keep the selected answer in component state if tab storage is unavailable.
          }
          void reconcileAnswerConflict(
            question.id,
            pendingAnswer,
            details.reason ?? details.code ?? 'assessment_response_conflict',
          );
        }
        return;
      }
    } else {
      if (!persisted) {
        if (!onDraftAnswer) {
          setSaveError('Local assessment draft saving is unavailable. Your answer has not been saved.');
          setNoted(false);
          setSavingAnswer(false);
          return;
        }
        let draftAnswers: AssessmentAnswers[TestId];
        if (stageTestId === 'interest') {
          draftAnswers = questions.flatMap((item, index) => {
            const answer = next[index];
            const optionId = typeof answer === 'number' ? item.optionIds?.[answer] : undefined;
            return item.questionKey && optionId
              ? [{ questionId: item.questionKey, optionId }]
              : [];
          });
        } else if (stageTestId === 'personality') {
          draftAnswers = next.map(answer => typeof answer === 'number' ? 5 - answer : answer);
        } else {
          draftAnswers = next;
        }
        if (!onDraftAnswer(stageTestId, draftAnswers, question.id, questionIndex)) {
          setSaveError('This answer could not be saved to Local Storage. Your browser may have blocked storage.');
          setNoted(false);
          setSavingAnswer(false);
          return;
        }
      }
      setNoted(true);
    }
    if (generation !== stageGeneration.current
      || selectionGeneration !== answerSelectionGeneration.current) return;
    if (!autoFlipRef.current) return;
    timer.current = window.setTimeout(() => {
      if (generation !== stageGeneration.current) return;
      if (questionIndex < questions.length - 1) goTo(questionIndex + 1);
      else void finish(next, question.id);
      setNoted(false);
    }, 420);
  };

  const retryPendingAnswers = async () => {
    if (!persisted || !attemptId) return;
    const generation = stageGeneration.current;
    setSavingAnswer(true);
    setSaveError('');
    try {
      const queue = getAnswerSaveQueue();
      if (!queue.hasPending(attemptId, stageTestId)) {
        setSavingAnswer(false);
        return;
      }
      const validPendingQuestionIds = queue.getPendingAnswers(attemptId, stageTestId).flatMap(pending => {
        const question = questions.find(item => item.id === pending.questionId);
        return question && isValidAssessmentAnswer(question, pending.answer)
          ? [pending.questionId]
          : [];
      });
      const results = await queue.retryPending(attemptId, stageTestId, validPendingQuestionIds);
      if (generation !== stageGeneration.current) return;
      const failures = results.filter(result => result.status === 'failed');
      const saved = results.filter(result => result.status === 'saved');
      for (const result of saved) answerRevisions.current.set(result.questionId, result.revision);
      for (const result of saved) savedAnswers.current.set(result.questionId, result.answer);
      if (saved.length > 0) {
        setAnswers(current => {
          const next = [...current];
          for (const result of saved) {
            const index = questions.findIndex(item => item.id === result.questionId);
            if (index >= 0) next[index] = result.answer;
          }
          return next;
        });
      }
      setSavingAnswer(queue.isSaving(attemptId, stageTestId));
      setHasPendingSave(hasValidPendingAnswer(queue, attemptId, stageTestId, questions));
      if (failures[0]?.status === 'failed') {
        setSaveError(getAssessmentAnswerFailureMessage(failures[0].error));
        const conflict = failures.find(result =>
          result.status === 'failed' && getAssessmentAnswerErrorDetails(result.error).status === 409);
        if (conflict?.status === 'failed') {
          const details = getAssessmentAnswerErrorDetails(conflict.error);
          const pending = queue.getPendingAnswers(attemptId, stageTestId)
            .find(item => item.questionId === conflict.questionId);
          if (pending) {
            void reconcileAnswerConflict(
              conflict.questionId,
              pending.answer,
              details.reason ?? details.code ?? 'assessment_response_conflict',
            );
          }
        }
      } else {
        setNoted(true);
      }
    } catch (error) {
      if (generation !== stageGeneration.current) return;
      setSavingAnswer(false);
      setSaveError(getAssessmentAnswerFailureMessage(error));
    }
  };

  const saveConflictAnswer = async () => {
    if (!answerConflict || !persisted || !attemptId || !stageTestId) return;
    const conflict = answerConflict;
    const generation = stageGeneration.current;
    setSavingAnswer(true);
    setSaveError('');
    try {
      const saved = await getAnswerSaveQueue().saveAfterConflict(
        attemptId,
        stageTestId,
        conflict.questionId,
        conflict.localAnswer,
        conflict.serverRevision,
      );
      if (generation !== stageGeneration.current) return;
      answerRevisions.current.set(conflict.questionId, saved.revision);
      savedAnswers.current.set(conflict.questionId, saved.answer);
      setAnswerConflict(null);
      setSaveError('');
      setHasPendingSave(hasValidPendingAnswer(getAnswerSaveQueue(), attemptId, stageTestId, questions));
      setSavingAnswer(getAnswerSaveQueue().isSaving(attemptId, stageTestId));
      setNoted(true);
    } catch (error) {
      if (generation !== stageGeneration.current) return;
      const details = getAssessmentAnswerErrorDetails(error);
      if (details.status === 409) {
        const pending = getAnswerSaveQueue().getPendingAnswers(attemptId, stageTestId)
          .find(item => item.questionId === conflict.questionId);
        if (pending) {
          void reconcileAnswerConflict(
            conflict.questionId,
            pending.answer,
            details.reason ?? details.code ?? 'assessment_response_conflict',
          );
        }
      } else {
        setSaveError(getAssessmentAnswerFailureMessage(error));
      }
      setSavingAnswer(getAnswerSaveQueue().isSaving(attemptId, stageTestId));
      setHasPendingSave(hasValidPendingAnswer(getAnswerSaveQueue(), attemptId, stageTestId, questions));
    }
  };

  const acceptServerConflictAnswer = () => {
    if (!answerConflict || !persisted || !attemptId || !stageTestId) return;
    const conflict = answerConflict;
    try {
      const queue = getAnswerSaveQueue();
      if (!queue.acceptServerAnswer(
        attemptId,
        stageTestId,
        conflict.questionId,
        conflict.localAnswer,
      )) {
        setSaveError('The pending answer changed while resolving this conflict. Check the server state again.');
        setAnswerConflict(null);
        return;
      }
      const index = questions.findIndex(item => item.id === conflict.questionId);
      const next = [...answers];
      if (conflict.serverAnswer === null) delete next[index];
      else next[index] = conflict.serverAnswer;
      setAnswers(next);
      answerRevisions.current.set(conflict.questionId, conflict.serverRevision);
      if (conflict.serverAnswer === null) savedAnswers.current.delete(conflict.questionId);
      else savedAnswers.current.set(conflict.questionId, conflict.serverAnswer);
      if (!goTo(getAssessmentCurrentQuestionIndex(questions, next))) return;
      setAnswerConflict(null);
      setSaveError('');
      setHasPendingSave(hasValidPendingAnswer(queue, attemptId, stageTestId, questions));
      setSavingAnswer(queue.isSaving(attemptId, stageTestId));
      setNoted(conflict.serverAnswer !== null);
    } catch (error) {
      setSaveError(getAssessmentAnswerFailureMessage(error));
    }
  };

  const goNext = () => {
    if (!question
      || !selectedIsValid
      || invalidQuestionIds.includes(question.id)
      || savingAnswer) return;
    try {
      const pendingQuestionIds = persisted && attemptId
        ? getAnswerSaveQueue().getPendingAnswers(attemptId, stageTestId).map(item => item.questionId)
        : [];
      if (pendingQuestionIds.some(questionId => questions.findIndex(item => item.id === questionId) <= currentQuestionIndex)) {
        setSaveError('Retry the pending answer before moving on so it is safely saved.');
        return;
      }
    } catch (error) {
      setSaveError(getAssessmentAnswerFailureMessage(error));
      return;
    }
    clearTimer();
    if (currentQuestionIndex < questions.length - 1) goTo(currentQuestionIndex + 1);
    else void finish(answers);
  };

  const canAdvance = selectedIsValid
    && question !== undefined
    && !invalidQuestionIds.includes(question.id)
    && !savingAnswer
    && !hasPendingSave;
  const startStage = () => {
    if (persisted || goTo(currentQuestionIndex)) setStarted(true);
  };
  const toggleAutoFlip = () => {
    const nextEnabled = !autoFlipRef.current;
    autoFlipRef.current = nextEnabled;
    setAutoFlip(nextEnabled);
    if (!nextEnabled) clearTimer();
  };
  keyboardActions.current = {
    next: goNext,
    previous: () => {
      if (currentQuestionIndex > 0) goTo(currentQuestionIndex - 1);
    },
    select: index => { void handleAnswer(index); },
  };

  return (
    <div className="flashcards-stage vibrant-studio-bg relative flex h-full min-h-0 flex-col text-[#141413]">
      {guestMode && (
        <p className="absolute left-1/2 top-2 z-30 -translate-x-1/2 rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-[11px] font-semibold text-amber-900 shadow-sm sm:text-xs">
          Guest/Demo assessment — responses are not saved
        </p>
      )}
      <header className="sticky top-0 z-40 border-b-2 border-[#141413] bg-gradient-to-r from-[#0F172A] via-[#1E3A8A] to-[#172554] text-white shadow-sm">
        <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-3 px-3 py-2 sm:gap-8 sm:px-6 sm:py-2.5">
          <div className="flex min-w-0 items-baseline gap-2">
            <span className="shrink-0 whitespace-nowrap font-display text-sm font-bold tracking-tight text-[#FACC15] sm:text-base">
              TalentTrack
            </span>
            <span aria-hidden="true" className="text-blue-300/60">·</span>
            <span className="truncate text-[11px] font-semibold text-blue-100 sm:hidden">
              Module {chapterIndex + 1}: {modulePresentation.shortTitle}
            </span>
            <span className="hidden truncate text-xs font-semibold text-blue-100 sm:inline">
              Module {chapterIndex + 1}: {modulePresentation.title}
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <span className="font-mono-num hidden text-xs font-bold sm:inline">
              {answeredCount}/{questions.length} answered
            </span>
            <span className="font-mono-num rounded-lg border border-white/25 bg-[#0F172A]/70 px-2.5 py-1.5 text-[11px] font-bold sm:text-xs">
              {Math.round(progress)}% · {currentQuestionIndex + 1}/{questions.length}
            </span>
          </div>
        </div>
        <div className="mx-auto grid max-w-[1280px] grid-cols-5 gap-1.5 px-3 pb-1.5 sm:px-6 sm:pb-2">
          {TEST_ORDER.map((moduleId, index) => {
            const fill = index < chapterIndex
              ? 100
              : index === chapterIndex && started
                ? progress
                : 0;
            return (
              <div key={moduleId} className="h-2 overflow-hidden rounded-full bg-white/15">
                <div
                  className="h-full rounded-full transition-[width] duration-300"
                  style={{ width: `${fill}%`, backgroundColor: MODULE_PRESENTATION[moduleId].accentColor }}
                />
              </div>
            );
          })}
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-[1280px] flex-wrap items-center justify-between gap-2 px-3 pt-3 sm:px-6">
        <p className="text-xs font-bold text-[#1E3A8A] sm:text-sm">
          {modulePresentation.title} · Cards 1–30
        </p>
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Assessment controls">
          <button
            type="button"
            onClick={() => setSpiderEnabled(enabled => !enabled)}
            aria-pressed={spiderEnabled}
            className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border-2 px-2.5 py-1.5 text-xs font-bold ${
              spiderEnabled
                ? 'border-[#141413] bg-[#E11D48] text-white shadow-[2px_2px_0px_#141413]'
                : 'border-[#CBD5E1] bg-white text-[#475569]'
            }`}
          >
            <span aria-hidden="true">✦</span>
            Spider-Man FX {spiderEnabled ? 'On' : 'Off'}
          </button>
          <button
            type="button"
            onClick={toggleAutoFlip}
            aria-pressed={autoFlip}
            className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border-2 px-2.5 py-1.5 text-xs font-bold ${
              autoFlip
                ? 'border-[#141413] bg-[#FACC15] text-[#141413] shadow-[2px_2px_0px_#141413]'
                : 'border-[#CBD5E1] bg-white text-[#475569]'
            }`}
          >
            Auto flip {autoFlip ? 'On' : 'Off'}
          </button>
          <button
            type="button"
            onClick={() => setSoundEnabled(enabled => !enabled)}
            aria-pressed={soundEnabled}
            aria-label={soundEnabled ? 'Turn ASMR Sound off' : 'Turn ASMR Sound on'}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border-2 border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs font-bold text-[#334155]"
          >
            {soundEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
            ASMR Sound {soundEnabled ? 'On' : 'Off'}
          </button>
        </div>
      </div>

      <SpiderManStage
        enabled={spiderEnabled && started && !isTransitioning}
        questionIndex={currentQuestionIndex}
        action={spiderAction}
        onPoke={() => {
          spiderActionCounter.current += 1;
          setSpiderAction({ type: 'sense', key: spiderActionCounter.current });
        }}
      />

      <main className="no-scrollbar relative z-10 mx-auto flex min-h-0 w-full max-w-[1200px] flex-1 flex-col justify-center overflow-y-auto px-3 pb-32 pt-3 sm:px-6 sm:pb-28 sm:pt-5">
        {!started ? (
          <ModuleIntroSlide
            module={modulePresentation}
            answeredInModule={answeredCount}
            spiderEnabled={spiderEnabled}
            onStartModule={startStage}
          />
        ) : isTransitioning ? (
          <section className="mx-auto flex min-h-[280px] w-full max-w-[900px] flex-col items-center justify-center rounded-2xl border-2 border-[#141413] bg-white px-6 text-center shadow-[6px_6px_0px_#141413]">
            <CheckCircle2 className="mb-3 h-10 w-10 text-[#059669]" />
            <h2 className="font-display text-2xl">{journey.stage} is complete</h2>
            <p className="mt-2 text-sm text-[#475569]">Your answers are recorded. The next stage is opening.</p>
          </section>
        ) : flashcardQuestion ? (
          <>
            <div className="mx-auto mb-2.5 flex w-full max-w-[1080px] flex-wrap items-center justify-between gap-2">
              <p className="flex items-center gap-2 text-xs font-bold text-[#1E3A8A] sm:text-sm">
                <span>Card {localQuestionNumber}{question.category ? ` · ${question.category}` : ''}</span>
                <button
                  type="button"
                  onClick={() => setStarted(false)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] underline-offset-2 hover:underline"
                >
                  <Info className="h-3.5 w-3.5" /> About this module
                </button>
              </p>
              <p className="font-mono-num rounded-lg border-2 border-[#141413] bg-white px-2.5 py-1.5 text-xs font-bold text-[#0F172A] shadow-[2px_2px_0px_#141413]">
                Answered {answeredCount}/{questions.length}
              </p>
            </div>
            <FlashcardDeck
              question={flashcardQuestion}
              questionIndex={currentQuestionIndex}
              totalQuestions={questions.length}
              direction={direction}
              selectedOptionId={currentOptionId}
              fxEnabled={spiderEnabled}
              imageIsDiagram={questionImage?.isDiagram}
              canGoPrev={currentQuestionIndex > 0}
              canGoNext={canAdvance}
              onSelectOption={(_, optionIndex) => {
                spiderActionCounter.current += 1;
                setSpiderAction({
                  type: 'select',
                  optionIndex: optionIndex % 4,
                  key: spiderActionCounter.current,
                });
                playAsmrCardFlipSound(soundEnabled);
                void handleAnswer(optionIndex);
              }}
              onSwipeNext={() => {
                playAsmrCardFlipSound(soundEnabled);
                goNext();
              }}
              onSwipePrev={() => {
                if (goTo(currentQuestionIndex - 1)) {
                  playAsmrCardFlipSound(soundEnabled);
                }
              }}
            />
            <div className="mx-auto mt-2 flex min-h-6 w-full max-w-[1080px] items-center justify-between gap-3 px-1 text-xs text-[#475569]" aria-live="polite">
              <span>
                {savingAnswer
                  ? 'Saving answer…'
                  : answerConflict
                    ? 'Answer conflict needs review'
                    : requiresReconciliation
                      ? 'Waiting for server reconciliation'
                      : hasPendingSave
                        ? 'Answer waiting to sync'
                        : noted
                          ? persisted ? 'Answer saved' : 'Answer recorded'
                          : 'Choose the response that fits best.'}
              </span>
              <span className="hidden sm:inline">Use the card numbers below to revisit a question.</span>
            </div>
          </>
        ) : null}

        {saveError && (
          <section className="mx-auto mt-3 w-full max-w-[1080px] rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
            <p role="alert">{saveError}</p>
            {answerConflict && (
              <div className="mt-2 flex flex-wrap gap-2">
                <p className="basis-full">
                  Server answer: {answerConflict.serverAnswer === null
                    ? 'not answered'
                    : `choice ${answerConflict.serverAnswer + 1}`}
                  {' · '}Your pending selection: choice {answerConflict.localAnswer + 1}
                </p>
                {answerConflict.canSaveLocal && (
                  <button
                    onClick={() => { void saveConflictAnswer(); }}
                    disabled={savingAnswer}
                    className="rounded-lg border border-red-300 bg-white px-3 py-1.5 font-semibold hover:bg-red-100 disabled:opacity-60"
                  >
                    Keep my answer and save
                  </button>
                )}
                <button
                  onClick={acceptServerConflictAnswer}
                  disabled={savingAnswer}
                  className="rounded-lg border border-red-300 bg-white px-3 py-1.5 font-semibold hover:bg-red-100 disabled:opacity-60"
                >
                  {answerConflict.serverAnswer === null
                    ? 'Discard my selection (server unanswered)'
                    : 'Use server answer'}
                </button>
              </div>
            )}
            {hasPendingSave && !answerConflict && (
              <button
                onClick={() => { void retryPendingAnswers(); }}
                disabled={savingAnswer}
                className="mt-2 rounded-lg border border-red-300 bg-white px-3 py-1.5 font-semibold hover:bg-red-100 disabled:opacity-60"
              >
                {requiresReconciliation ? 'Check server state' : 'Retry pending answer save'}
              </button>
            )}
          </section>
        )}
      </main>

      {started && !isTransitioning && (
        <footer className="fixed inset-x-0 bottom-0 z-30 border-t-2 border-[#141413] bg-white/95 backdrop-blur-xs">
          <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-1.5 px-2.5 py-2 sm:gap-3 sm:px-6">
            <button
              type="button"
              onClick={() => {
                if (goTo(currentQuestionIndex - 1)) playAsmrCardFlipSound(soundEnabled);
              }}
              disabled={currentQuestionIndex === 0}
              aria-label="Previous card"
              className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl border-2 border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs font-bold text-[#1E293B] disabled:cursor-not-allowed disabled:opacity-40 sm:px-3 sm:py-2 sm:text-sm"
            >
              <ArrowDown className="h-4 w-4 text-[#2563EB]" />
              <span className="hidden sm:inline">Previous</span>
            </button>
            <nav
              aria-label={`${modulePresentation.title} question cards`}
              className="flex min-w-0 flex-1 items-center justify-start gap-1 overflow-x-auto px-1 py-0.5 lg:justify-center"
            >
              {questions.map((item, index) => {
                const isCurrent = index === currentQuestionIndex;
                const isCompleted = isValidAssessmentAnswer(item, answers[index]);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      if (goTo(index)) playAsmrCardFlipSound(soundEnabled);
                    }}
                    aria-label={`Card ${index + 1} · ${isCompleted ? 'Completed' : 'Not completed'}`}
                    aria-current={isCurrent ? 'step' : undefined}
                    title={`Card ${index + 1} — ${isCompleted ? 'Completed' : 'Not completed yet'}`}
                    className={`font-mono-num inline-flex h-8 shrink-0 items-center justify-center gap-0.5 rounded-md border-2 px-2 text-[11px] font-bold transition-all sm:h-7 sm:px-1.5 ${
                      isCurrent
                        ? 'border-[#141413] bg-[#E11D48] text-white shadow-[2px_2px_0px_#141413]'
                        : isCompleted
                          ? 'border-[#059669] bg-[#ECFDF5] text-[#065F46]'
                          : 'border-dashed border-[#94A3B8] bg-white text-[#475569]'
                    }`}
                  >
                    {isCompleted && <Check className="h-2.5 w-2.5 shrink-0 stroke-[3]" />}
                    <span>{index + 1}</span>
                  </button>
                );
              })}
            </nav>
            <div className="flex shrink-0 items-center gap-2">
              <span className="font-mono-num hidden text-xs font-bold text-[#334155] xl:inline">
                {answeredCount}/{questions.length} done
              </span>
              <button
                type="button"
                onClick={() => {
                  playAsmrCardFlipSound(soundEnabled);
                  goNext();
                }}
                disabled={!selectedIsValid
                  || invalidQuestionIds.includes(question.id)
                  || savingAnswer
                  || hasPendingSave}
                className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border-2 border-[#141413] bg-[#FACC15] px-2.5 py-1.5 text-xs font-bold text-[#141413] shadow-[3px_3px_0px_#141413] disabled:cursor-not-allowed disabled:opacity-50 sm:gap-1.5 sm:px-3.5 sm:py-2 sm:text-sm"
              >
                <span className="whitespace-nowrap">
                  {currentQuestionIndex === questions.length - 1 ? 'Finish stage' : 'Next card'}
                </span>
                {savingAnswer ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowUp className="h-4 w-4" />}
              </button>
            </div>
          </div>
        </footer>
      )}
    </div>
  );
}
