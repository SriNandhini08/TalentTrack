import { Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import Landing from './pages/Landing';
import Instructions from './pages/Instructions';
import Assessment from './pages/Assessment';
import Processing from './pages/Processing';
import Results from './pages/Results';
import CareerDetails from './pages/CareerDetails';
import SkillGap from './pages/SkillGap';
import Report from './pages/Report';
import ChangePassword from './pages/ChangePassword';
import Login from './pages/Login';
import { AssessmentAnswers, UserSession, TestId, AssessmentResult, AssessmentResultLoadState } from './types';
import { apiService, AuthenticatedUser, isAssessmentResultForAttempt } from './services/apiService';
import { EducationContext } from './types';
import { TalentTrackAdminDashboard } from './admin/TalentTrackAdminDashboard';
import { isLocalDevelopmentAccess } from './lib/assessmentRuntimeMode';
import { getLogoTarget } from './lib/logoNavigation';
import {
  clearActiveLocalAssessmentDraftForAttempt,
  createLocalAssessmentDraft,
  inspectLocalAssessmentStartup,
  loadLocalAssessmentDraft,
  saveLocalAssessmentDraft,
  LocalAssessmentDraft,
  LocalAssessmentStartupState,
  LOCAL_ASSESSMENT_DRAFT_START_FAILED,
  ResolvedLocalAssessmentStartupState,
  startNewLocalAssessmentAttempt,
} from './lib/localAssessmentDraft';

const EMPTY_ANSWERS: AssessmentAnswers = {
  interest: [],
  skills: [],
  personality: [],
  adaptability: [],
  'soft-skills': [],
};
const TEST_ORDER: TestId[] = ['interest', 'skills', 'personality', 'adaptability', 'soft-skills'];
const localDevelopmentAccess = isLocalDevelopmentAccess(
  import.meta.env.DEV,
  import.meta.env.VITE_TALENTTRACK_ENV,
);

function getLocalAvatar(): string {
  let avatar = 'compass';
  try {
    avatar = localStorage.getItem('talenttrack_avatar') || avatar;
  } catch (error) {
    console.error('Could not restore the local development avatar:', error);
  }
  return avatar;
}

function createInactiveLocalSession(): UserSession {
  return {
    id: 'local-development-session',
    assessmentAttemptId: '',
    name: 'Local Developer',
    currentTest: 'interest',
    answers: EMPTY_ANSWERS,
    avatar: getLocalAvatar(),
  };
}

function createSessionFromLocalDraft(
  draft: LocalAssessmentDraft,
  results?: AssessmentResult,
): UserSession {
  return {
    id: 'local-development-session',
    assessmentAttemptId: draft.assessmentAttemptId,
    name: 'Local Developer',
    currentTest: draft.currentModule,
    currentQuestionId: draft.currentQuestionId ?? undefined,
    currentQuestionPosition: draft.currentQuestionPosition ?? undefined,
    answers: draft.answers,
    educationContext: draft.educationContext,
    avatar: getLocalAvatar(),
    results,
  };
}

function createGuestSession(): UserSession {
  return {
    id: 'guest-demo',
    guest: true,
    assessmentAttemptId: crypto.randomUUID(),
    persisted: false,
    name: 'Guest Student',
    currentTest: 'interest',
    answers: EMPTY_ANSWERS,
  };
}

function sparseNumericAnswers(values: Array<number | null> | undefined): number[] {
  const answers: number[] = [];
  values?.forEach((value, index) => {
    if (typeof value === 'number' && Number.isSafeInteger(value)) answers[index] = value;
  });
  return answers;
}

export default function App() {
  const [session, setSession] = useState<UserSession>(createInactiveLocalSession);
  const [guestSession, setGuestSession] = useState<UserSession>(createGuestSession);
  const sessionRef = useRef<UserSession>(session);
  const [resultLoadState, setResultLoadState] = useState<AssessmentResultLoadState>('loading');
  const [localStartup, setLocalStartup] = useState<LocalAssessmentStartupState<AssessmentResult>>(
    localDevelopmentAccess ? { status: 'loading' } : { status: 'no_draft' },
  );
  const [authUser, setAuthUser] = useState<AuthenticatedUser | null>(null);
  const [authLoading, setAuthLoading] = useState(!localDevelopmentAccess);
  const [recoveryState, setRecoveryState] = useState<'none' | 'available' | 'waiting' | 'processing'>('none');
  const resultLoadRequest = useRef(0);
  const restoredUserId = useRef<string | null>(null);
  const pendingLocalAttemptId = useRef<string | null>(null);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    sessionRef.current = session;
  }, [session]);

  const applyLocalStartupState = useCallback((
    startup: ResolvedLocalAssessmentStartupState<AssessmentResult>,
  ) => {
    let nextSession = createInactiveLocalSession();
    if (startup.status === 'restored') {
      nextSession = createSessionFromLocalDraft(startup.draft);
    } else if (startup.status === 'completed') {
      nextSession = createSessionFromLocalDraft(startup.draft, startup.result);
    } else if (startup.status === 'storage_error' && startup.draft) {
      nextSession = createSessionFromLocalDraft(startup.draft);
    }

    sessionRef.current = nextSession;
    setSession(nextSession);
    setLocalStartup(startup);
    setResultLoadState(startup.status === 'completed'
      ? 'available'
      : startup.status === 'no_draft' || startup.status === 'restored'
        ? 'unavailable'
        : 'error');
  }, []);

  const restoreStudentAttempt = useCallback(async (user: AuthenticatedUser) => {
    const requestId = ++resultLoadRequest.current;
    try {
      const current = await apiService.getCurrentAssessmentAttempt();
      if (requestId !== resultLoadRequest.current) return;
      if (!current.attempt) {
        setRecoveryState('none');
        setSession({
          id: user.id,
          studentRef: user.loginId,
          assessmentAttemptId: crypto.randomUUID(),
          persisted: true,
          name: user.name || user.loginId,
          currentTest: 'interest',
          answers: EMPTY_ANSWERS,
        });
        setResultLoadState('unavailable');
        return;
      }

      const questionBank = await apiService.getQuestions();
      if (requestId !== resultLoadRequest.current) return;
      const saved = current.answers ?? {};
      const interest = questionBank
        .filter(question => question.testId === 'interest')
        .flatMap((question, index) => {
          const optionIndex = saved.interest?.[index];
          const optionId = typeof optionIndex === 'number'
            && Number.isSafeInteger(optionIndex)
            && optionIndex >= 0
            && optionIndex < question.options.length
            ? question.optionIds?.[optionIndex]
            : undefined;
          return question.questionKey && optionId ? [{ questionId: question.questionKey, optionId }] : [];
        });
      const answers: AssessmentAnswers = {
        interest,
        skills: sparseNumericAnswers(saved.skills),
        personality: sparseNumericAnswers(saved.personality),
        adaptability: sparseNumericAnswers(saved.adaptability),
        'soft-skills': sparseNumericAnswers(saved['soft-skills']),
      };
      const hasResultPayload = current.result !== null && current.result !== undefined;
      const result = isAssessmentResultForAttempt(
        current.result,
        current.attempt.attemptId,
        user.loginId,
      ) ? current.result : undefined;
      if (hasResultPayload && !result) {
        console.error('The restored assessment result does not match the active student attempt.');
      }
      const activeModule = current.modules.find(module => module.status === 'in_progress')?.module_code
        ?? current.modules.find(module => module.status !== 'completed')?.module_code;
      const currentTest = TEST_ORDER.includes(activeModule as TestId) ? activeModule as TestId : 'interest';
      setSession({
        id: user.id,
        studentRef: user.loginId,
        assessmentAttemptId: current.attempt.attemptId,
        persisted: true,
        attemptStatus: current.attempt.status,
        resumeAuthorizationRequired: current.resumeRequired,
        name: user.name || user.loginId,
        currentTest,
        educationContext: current.attempt.educationContext ?? undefined,
        answers,
        results: result,
        avatar: localStorage.getItem('talenttrack_avatar') || 'compass',
      });
      setRecoveryState(current.attempt.status === 'in_progress'
        ? current.resumeRequired ? 'waiting' : 'available'
        : current.attempt.status === 'submitted' ? 'processing' : 'none');
      setResultLoadState(result
        ? 'available'
        : hasResultPayload || current.attempt.status === 'scored'
          ? 'error'
          : 'unavailable');
      if (current.attempt.status === 'scored' && result) navigate('/results', { replace: true });
    } catch (error) {
      if (requestId !== resultLoadRequest.current) return;
      console.error('Could not restore the student assessment session:', error);
      setResultLoadState('error');
    }
  }, [navigate]);

  useEffect(() => {
    if (localDevelopmentAccess) {
      const requestId = ++resultLoadRequest.current;
      const startup = inspectLocalAssessmentStartup(
        undefined,
        draft => apiService.getLocalResultForAttempt('local-development-session', draft.assessmentAttemptId),
      );
      if (requestId === resultLoadRequest.current) applyLocalStartupState(startup);
      return () => {
        resultLoadRequest.current += 1;
      };
    }

    apiService.getCurrentUser().then(user => {
      setAuthUser(user);
      setAuthLoading(false);
    }).catch(error => {
      console.error('Could not restore the authenticated session:', error);
      setAuthLoading(false);
    });
  }, [applyLocalStartupState]);

  useEffect(() => {
    if (!authUser || authUser.role !== 'student' || restoredUserId.current === authUser.id) return;
    restoredUserId.current = authUser.id;
    void restoreStudentAttempt(authUser);
  }, [authUser, restoreStudentAttempt]);

  const saveDraftFromSession = (
    current: UserSession,
    testId: TestId,
    answers: AssessmentAnswers,
    questionId: number | null,
    questionPosition: number | null,
  ): boolean => {
    if (localDevelopmentAccess) {
      try {
        const previous = loadLocalAssessmentDraft();
        const createdAt = previous.status === 'restored'
          && previous.draft.assessmentAttemptId === current.assessmentAttemptId
          ? previous.draft.createdAt
          : new Date().toISOString();
        const draft: LocalAssessmentDraft = {
          ...createLocalAssessmentDraft(current.assessmentAttemptId, current.educationContext, createdAt),
          answers,
          currentModule: testId,
          currentQuestionId: questionId,
          currentQuestionPosition: questionPosition,
          updatedAt: new Date().toISOString(),
        };
        saveLocalAssessmentDraft(draft);
        return true;
      } catch (error) {
        console.error('Could not save the local assessment draft:', error);
        return false;
      }
    }
    return true;
  };

  const updateAnswers = <T extends TestId,>(testId: T, answers: AssessmentAnswers[T]): boolean => {
    const current = sessionRef.current;
    const nextAnswers = { ...current.answers, [testId]: answers };
    const saved = saveDraftFromSession(
      current,
      testId,
      nextAnswers,
      current.currentQuestionId ?? null,
      current.currentQuestionPosition ?? null,
    );
    const nextSession = {
      ...current,
      currentTest: testId,
      answers: nextAnswers,
    };
    sessionRef.current = nextSession;
    setSession(nextSession);
    return saved;
  };

  const updateDraftAnswer = (
    testId: TestId,
    answers: AssessmentAnswers[TestId],
    questionId: number,
    questionPosition: number,
  ): boolean => {
    const current = sessionRef.current;
    const nextAnswers = { ...current.answers, [testId]: answers };
    const saved = saveDraftFromSession(
      current,
      testId,
      nextAnswers,
      questionId,
      questionPosition,
    );
    const nextSession = {
      ...current,
      currentTest: testId,
      currentQuestionId: questionId,
      currentQuestionPosition: questionPosition,
      answers: nextAnswers,
    };
    sessionRef.current = nextSession;
    setSession(nextSession);
    return saved;
  };

  const updateDraftPosition = (testId: TestId, questionId: number | null, questionPosition: number | null): boolean => {
    const current = sessionRef.current;
    const saved = saveDraftFromSession(current, testId, current.answers, questionId, questionPosition);
    if (!saved) return false;
    const nextSession = {
      ...current,
      currentTest: testId,
      currentQuestionId: questionId ?? undefined,
      currentQuestionPosition: questionPosition ?? undefined,
    };
    sessionRef.current = nextSession;
    setSession(nextSession);
    return true;
  };

  const updateGuestAnswers = <T extends TestId,>(testId: T, answers: AssessmentAnswers[T]): boolean => {
    setGuestSession(current => {
      const next = {
        ...current,
        currentTest: testId,
        answers: { ...current.answers, [testId]: answers },
      };
      sessionRef.current = next;
      return next;
    });
    return true;
  };

  const updateGuestDraftAnswer = (
    testId: TestId,
    answers: AssessmentAnswers[TestId],
    questionId: number,
    questionPosition: number,
  ): boolean => {
    setGuestSession(current => {
      const next = {
        ...current,
        currentTest: testId,
        currentQuestionId: questionId,
        currentQuestionPosition: questionPosition,
        answers: { ...current.answers, [testId]: answers },
      };
      sessionRef.current = next;
      return next;
    });
    return true;
  };

  const updateGuestDraftPosition = (
    testId: TestId,
    questionId: number | null,
    questionPosition: number | null,
  ): boolean => {
    setGuestSession(current => {
      const next = {
        ...current,
        currentTest: testId,
        currentQuestionId: questionId ?? undefined,
        currentQuestionPosition: questionPosition ?? undefined,
      };
      sessionRef.current = next;
      return next;
    });
    return true;
  };

  const setResults = (results: AssessmentResult) => {
    const current = sessionRef.current;
    if (!isAssessmentResultForAttempt(
      results,
      current.assessmentAttemptId,
      current.studentRef ?? current.id,
    )) {
      console.error('The assessment result does not match the active session attempt.');
      setResultLoadState('error');
      if (localDevelopmentAccess) {
        setLocalStartup({
          status: 'storage_error',
          message: 'The saved result does not match the active attempt. The draft was preserved; do not restart this assessment.',
          draft: localStartup.status === 'restored' ? localStartup.draft : undefined,
        });
      }
      return;
    }
    if (!localDevelopmentAccess) {
      setSession(current => ({ ...current, results }));
      if (current.guest) {
        setGuestSession(currentGuest => ({ ...currentGuest, results }));
      }
      setResultLoadState('available');
      return;
    }
    const nextSession = { ...current, results };
    sessionRef.current = nextSession;
    setSession(nextSession);
    setResultLoadState('available');
    pendingLocalAttemptId.current = null;
    const completedDraft = createLocalAssessmentDraft(current.assessmentAttemptId, current.educationContext);
    completedDraft.answers = current.answers;
    completedDraft.currentModule = current.currentTest;
    completedDraft.currentQuestionId = current.currentQuestionId ?? null;
    completedDraft.currentQuestionPosition = current.currentQuestionPosition ?? null;
    setLocalStartup({ status: 'completed', draft: completedDraft, result: results });
  };

  const retryLocalStartupRecovery = () => {
    if (localStartup.status !== 'completed') {
      applyLocalStartupState(inspectLocalAssessmentStartup(
        undefined,
        draft => apiService.getLocalResultForAttempt('local-development-session', draft.assessmentAttemptId),
      ));
      return;
    }

    const current = localStartup;
    try {
      const results = apiService.getLocalResultForAttempt('local-development-session', current.draft.assessmentAttemptId);
      if (!results || results.responseSetId !== current.draft.assessmentAttemptId) {
        setLocalStartup({
          ...current,
          cleanupError: 'The saved result could not be confirmed for this attempt. Your draft pointer was left unchanged.',
        });
        return;
      }
      const completedSession = { ...sessionRef.current, results };
      sessionRef.current = completedSession;
      setSession(completedSession);
      setResultLoadState('available');
      setLocalStartup({ ...current, result: results, cleanupError: undefined });
    } catch (error) {
      console.error('Could not recover local assessment completion:', error);
      setLocalStartup({
        ...current,
        cleanupError: 'Browser storage is still unavailable. Your saved result and draft were not deleted; retry the completion check when storage is available.',
      });
    }
  };

  const beginAssessment = async (educationContext: EducationContext): Promise<string | void> => {
    if (authUser?.role === 'student') {
      const started = await apiService.startAssessmentAttempt(educationContext);
      await restoreStudentAttempt(authUser);
      const current = await apiService.getCurrentAssessmentAttempt();
      const activeModule = current.modules.find(module => module.status === 'in_progress')?.module_code
        ?? current.modules.find(module => module.status !== 'completed')?.module_code;
      if (!activeModule && (current.attempt?.status === 'in_progress' || current.attempt?.status === 'submitted')) {
        return '/processing';
      }
      if (current.attempt?.status === 'scored' && current.result) return '/results';
      if (activeModule === 'personality') return '/assessment/personality';
      if (activeModule && TEST_ORDER.includes(activeModule as TestId)) return `/assessment/${activeModule}`;
      return '/assessment/interest';
    }

    let startupState: LocalAssessmentStartupState<AssessmentResult> = localStartup;
    if (startupState.status === 'completed') {
      if (startupState.cleanupError) {
        throw new Error('The saved assessment completion must be verified before starting another attempt.');
      }
      const checked = inspectLocalAssessmentStartup(
        undefined,
        savedDraft => apiService.getLocalResultForAttempt('local-development-session', savedDraft.assessmentAttemptId),
      );
      if (checked.status === 'completed') {
        try {
          const cleanup = clearActiveLocalAssessmentDraftForAttempt(checked.draft.assessmentAttemptId);
          if (cleanup.status === 'different_attempt') {
            throw new Error('The active local assessment changed before a new attempt could start.');
          }
        } catch (error) {
          console.error('Could not prepare a new local assessment attempt:', error);
          setLocalStartup({
            ...startupState,
            cleanupError: 'The completed attempt could not be safely separated from the next attempt. No new attempt was started.',
          });
          throw new Error('The saved assessment completion must be verified before starting another attempt.');
        }
        const afterCleanup = inspectLocalAssessmentStartup();
        if (afterCleanup.status !== 'no_draft') {
          setLocalStartup({
            ...startupState,
            cleanupError: 'The completed attempt could not be safely separated from the next attempt. No new attempt was started.',
          });
          throw new Error('The saved assessment completion must be verified before starting another attempt.');
        }
        startupState = afterCleanup;
        setLocalStartup(afterCleanup);
      }
      if (checked.status !== 'no_draft' && checked.status !== 'completed') {
        setLocalStartup({
          ...startupState,
          cleanupError: 'The completed attempt could not be safely separated from its saved draft. No new attempt was started.',
        });
        throw new Error('The saved assessment completion must be verified before starting another attempt.');
      }
      if (checked.status === 'no_draft') {
        startupState = checked;
        setLocalStartup(checked);
      }
    }
    if (startupState.status === 'restored') {
      return startupState.draft.currentModule === 'personality'
        ? '/assessment/personality'
        : `/assessment/${startupState.draft.currentModule}`;
    }
    if (startupState.status !== 'no_draft') {
      throw new Error('The saved assessment must be checked before a new attempt can start.');
    }

    const attemptId = pendingLocalAttemptId.current ?? crypto.randomUUID();
    pendingLocalAttemptId.current = attemptId;
    try {
      const draft = startNewLocalAssessmentAttempt(startupState, attemptId, educationContext, () => {
        const current = sessionRef.current;
        const nextSession = {
          ...current,
          assessmentAttemptId: attemptId,
          currentTest: 'interest',
          currentQuestionId: null,
          currentQuestionPosition: 0,
          answers: EMPTY_ANSWERS,
          results: undefined,
          educationContext,
          avatar: current.avatar || 'compass',
        };
        sessionRef.current = nextSession;
        setSession(nextSession);
      });
      applyLocalStartupState({ status: 'restored', draft });
    } catch (error) {
      console.error('Could not create the local assessment draft:', error);
      const checked = inspectLocalAssessmentStartup(
        undefined,
        savedDraft => apiService.getLocalResultForAttempt('local-development-session', savedDraft.assessmentAttemptId),
      );
      if (checked.status === 'no_draft' || checked.status === 'storage_error') {
        setLocalStartup({
          status: 'storage_error',
          message: 'The initial assessment draft could not be saved and confirmed. Your assessment has not started. Retry the storage check before trying again.',
        });
      } else {
        applyLocalStartupState(checked);
      }
      throw new Error(LOCAL_ASSESSMENT_DRAFT_START_FAILED);
    }
  };

  const handleLogin = async (loginId: string, password: string, expectedRole: AuthenticatedUser['role']) => {
    if (expectedRole !== 'student') throw new Error('invalid_credentials');
    const user = await apiService.loginStudent(loginId, password);
    if (user.role !== 'student') {
      await apiService.logout();
      throw new Error('invalid_credentials');
    }
    restoredUserId.current = null;
    setAuthUser(user);
    setAuthLoading(false);
    if (user.mustChangePassword) navigate('/change-password');
    else navigate('/instructions');
  };

  const handleAdminLogin = async (email: string, password: string) => {
    const user = await apiService.loginAdmin(email, password);
    if (user.role !== 'admin') {
      await apiService.logout();
      throw new Error('invalid_credentials');
    }
    restoredUserId.current = null;
    setAuthUser(user);
    setAuthLoading(false);
    if (user.mustChangePassword) navigate('/change-password');
    else navigate('/admin-dashboard');
  };

  const handleGuestStart = () => {
    const nextGuestSession = createGuestSession();
    setGuestSession(nextGuestSession);
    sessionRef.current = nextGuestSession;
    setSession(nextGuestSession);
    setResultLoadState('unavailable');
    navigate('/demo/interest', { replace: true });
  };

  const handlePasswordChange = async (currentPassword: string, newPassword: string) => {
    await apiService.changePassword(currentPassword, newPassword);
    setAuthUser(current => current ? { ...current, mustChangePassword: false } : current);
    navigate(authUser?.role === 'admin' ? '/admin-dashboard' : '/instructions');
  };

  const handleLogout = async () => {
    await apiService.logout();
    restoredUserId.current = null;
    setAuthUser(null);
    const inactiveSession = createInactiveLocalSession();
    sessionRef.current = inactiveSession;
    setSession(inactiveSession);
    setResultLoadState('loading');
    navigate('/login/admin');
  };

  const path = location.pathname;
  const preserveChrome = false;
  const isLandingPage = path === '/';
  const isSignInPage = path === '/login/student' || path === '/login/admin';
  const logoTarget = getLogoTarget(path, authUser?.role ?? null);
  const immersive = path.startsWith('/assessment') || path.startsWith('/personality');
  const studentExperience = path === '/results'
    || path === '/report'
    || path === '/skill-gap'
    || path.startsWith('/career/');
  const studentAuthorized = localDevelopmentAccess
    || (authUser?.role === 'student' && !authUser.mustChangePassword);
  const completedLocalAttempt = localDevelopmentAccess
    && (localStartup.status === 'completed'
      || isAssessmentResultForAttempt(
        session.results,
        session.assessmentAttemptId,
        session.studentRef ?? session.id,
      ));
  const completionRecoveryError = localStartup.status === 'completed'
    ? localStartup.cleanupError ?? ''
    : '';
  const completionRecoveryPanel = (
    <section className="mx-auto my-10 max-w-2xl rounded-2xl border border-amber-300 bg-amber-50 p-6 text-amber-950" role="alert">
      <h1 className="font-display text-xl">Verify saved assessment completion</h1>
      <p className="mt-2 text-sm">{completionRecoveryError}</p>
      <button
        onClick={retryLocalStartupRecovery}
        className="mt-4 rounded-lg bg-ink px-4 py-2 text-sm font-semibold text-gold"
      >
        Retry completion check
      </button>
    </section>
  );
  const localStartupRecoveryPanel = (
    <section className="mx-auto my-10 max-w-2xl rounded-2xl border border-amber-300 bg-amber-50 p-6 text-amber-950" role="alert">
      <h1 className="font-display text-xl">
        {localStartup.status === 'version_mismatch'
          ? 'Saved assessment needs review'
          : localStartup.status === 'recovery_required'
            ? 'Saved assessment could not be restored'
            : 'Browser storage needs attention'}
      </h1>
      <p className="mt-2 text-sm">
        {localStartup.status === 'recovery_required' || localStartup.status === 'version_mismatch'
          ? `${localStartup.message} Your saved draft and answers have been left unchanged.`
          : localStartup.status === 'storage_error'
            ? `${localStartup.message} Your saved data has not been deleted.`
            : 'Assessment startup is waiting for a safe draft check.'}
      </p>
      <p className="mt-2 text-sm">No new assessment will start until this check succeeds.</p>
      <button
        onClick={retryLocalStartupRecovery}
        className="mt-4 rounded-lg bg-ink px-4 py-2 text-sm font-semibold text-gold"
      >
        Retry draft check
      </button>
    </section>
  );
  const localRouteGate = (destination: 'instructions' | 'assessment' | 'results') => {
    if (!localDevelopmentAccess) return null;
    if (localStartup.status === 'loading') {
      return <main className="flex min-h-[50vh] items-center justify-center bg-paper text-sm text-ink-soft" role="status">Checking for a saved assessment…</main>;
    }
    if (localStartup.status === 'completed') {
      if (destination === 'results'
        || (destination === 'instructions' && !localStartup.cleanupError)) return null;
      return <Navigate to="/results" replace />;
    }
    if (localStartup.status === 'recovery_required'
      || localStartup.status === 'version_mismatch'
      || localStartup.status === 'storage_error') {
      return localStartupRecoveryPanel;
    }
    if (destination === 'instructions') return null;
    if (localStartup.status === 'no_draft') return <Navigate to="/instructions" replace />;
    if (destination === 'results') {
      const resumePath = localStartup.draft.currentModule === 'personality'
        ? '/assessment/personality'
        : `/assessment/${localStartup.draft.currentModule}`;
      return <Navigate to={resumePath} replace />;
    }
    return null;
  };

  if (authLoading) {
    return <main className="flex min-h-screen items-center justify-center bg-paper text-sm text-ink-soft">Restoring your secure session…</main>;
  }

  return (
    <div className={immersive ? 'flex h-dvh flex-col overflow-hidden bg-paper' : 'flex min-h-screen flex-col'}>
      {!immersive && !preserveChrome && !isLandingPage && (
        <nav className={`sticky top-0 z-50 flex h-16 items-center justify-between border-b px-6 no-print lg:px-12 ${studentExperience ? 'border-ink bg-ink text-paper' : 'border-line bg-white text-ink'}`}>
          <Link to={logoTarget} className="flex items-center gap-2">
            <span className="grid h-8 w-8 place-items-center bg-gold text-xs font-bold text-ink">TT</span>
            <span className="font-display text-lg tracking-tight">TalentTrack</span>
          </Link>
          <div className="flex items-center gap-4">
            {!localDevelopmentAccess && authUser?.role === 'student' && !authUser.mustChangePassword && (
              <span className="hidden text-sm sm:inline">{authUser.name || authUser.loginId}</span>
            )}
            {!(localDevelopmentAccess && isSignInPage) && (
              <Link to={studentAuthorized ? '/instructions' : '/login/student'} className="rounded-lg bg-gold px-4 py-2 text-sm font-semibold text-ink hover:bg-gold-deep">
                Start assessment
              </Link>
            )}
            <Link to={authUser?.role === 'admin' ? '/admin-dashboard' : '/login/admin'} className="text-sm font-semibold hover:underline">
              {authUser?.role === 'admin' ? 'Admin dashboard' : 'Admin sign in'}
            </Link>
          </div>
        </nav>
      )}

      <main className={immersive ? 'min-h-0 flex-1' : 'flex-1'}>
        {completionRecoveryError
          && path !== '/instructions'
          && !path.startsWith('/assessment')
          && path !== '/processing'
          && completionRecoveryPanel}
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/login/student" element={
            authUser?.role === 'student'
              ? <Navigate to={authUser.mustChangePassword ? '/change-password' : '/instructions'} replace />
              : <Login
                  role="student"
                  onLogin={(id, password) => handleLogin(id, password, 'student')}
                  onGuestStart={handleGuestStart}
                />
          } />
          <Route path="/login/admin" element={
            authUser?.role === 'admin'
              ? <Navigate to={authUser.mustChangePassword ? '/change-password' : '/admin-dashboard'} replace />
              : <Login
                  role="admin"
                  onLogin={handleAdminLogin}
                />
          } />
          <Route path="/change-password" element={
            authUser
              ? <ChangePassword user={authUser} onChangePassword={handlePasswordChange} />
              : <Navigate to="/login/student" replace />
          } />
          <Route path="/instructions" element={studentAuthorized
            ? localRouteGate('instructions') ?? (completionRecoveryError
              ? completionRecoveryPanel
              : <Instructions
                  onStart={beginAssessment}
                  session={session}
                  ready={resultLoadState !== 'loading'}
                  recoveryState={recoveryState}
                />)
            : <Navigate to="/login/student" replace />}
          />
          <Route path="/personality/welcome" element={<Navigate to="/assessment/personality" replace />} />
          <Route path="/personality/start" element={<Navigate to="/assessment/personality" replace />} />
          <Route path="/assessment/:testId" element={studentAuthorized
            ? localRouteGate('assessment') ?? (completionRecoveryError
              ? completionRecoveryPanel
              : completedLocalAttempt
                ? <Navigate to="/results" replace />
                : <Assessment
                    session={session}
                    onComplete={updateAnswers}
                    onDraftAnswer={updateDraftAnswer}
                    onDraftPosition={updateDraftPosition}
                  />)
            : <Navigate to="/login/student" replace />}
          />
          <Route path="/demo/processing" element={
            <Processing
              session={guestSession}
              onComplete={setResults}
              resultsPath="/demo/results"
            />
          } />
          <Route path="/demo/results" element={
            <Results
              session={guestSession}
              resultLoadState={guestSession.results ? 'available' : 'loading'}
              guest
            />
          } />
          <Route path="/demo/:testId" element={
            <Assessment
              session={guestSession}
              onComplete={updateGuestAnswers}
              onDraftAnswer={updateGuestDraftAnswer}
              onDraftPosition={updateGuestDraftPosition}
              routePrefix="/demo"
              processingRoute="/demo/processing"
              guestMode
            />
          } />
          <Route path="/processing" element={studentAuthorized
            ? localRouteGate('assessment') ?? (completionRecoveryError
              ? completionRecoveryPanel
              : completedLocalAttempt
                ? <Navigate to="/results" replace />
                : <Processing session={session} onComplete={setResults} />)
            : <Navigate to="/login/student" replace />}
          />
          <Route path="/results" element={studentAuthorized
            ? localRouteGate('results') ?? <Results session={session} resultLoadState={resultLoadState} />
            : <Navigate to="/login/student" replace />}
          />
          <Route path="/career/:careerId" element={studentAuthorized
            ? localRouteGate('results') ?? <CareerDetails session={session} resultLoadState={resultLoadState} />
            : <Navigate to="/login/student" replace />}
          />
          <Route path="/skill-gap" element={studentAuthorized
            ? localRouteGate('results') ?? <SkillGap session={session} resultLoadState={resultLoadState} />
            : <Navigate to="/login/student" replace />}
          />
          <Route path="/report" element={studentAuthorized
            ? localRouteGate('results') ?? <Report session={session} resultLoadState={resultLoadState} />
            : <Navigate to="/login/student" replace />}
          />
          <Route path="/admin-dashboard" element={
            authUser?.role === 'admin' && !authUser.mustChangePassword
              ? <TalentTrackAdminDashboard admin={authUser} onLogout={handleLogout} />
              : <Navigate to={authUser?.mustChangePassword ? '/change-password' : '/login/admin'} replace />
          } />
          <Route path="*" element={<Landing />} />
        </Routes>
      </main>

      {!immersive && preserveChrome && !isLandingPage && (
        <footer className="bg-bg-light border-t border-stroke py-12 px-6 lg:px-12 no-print">
          <div className="max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-8">
            <div className="col-span-1">
              <Link to="/" className="flex items-center gap-2 mb-4">
                <span className="text-lg font-bold text-text-primary tracking-tight">TalentTrack</span>
              </Link>
              <p className="text-sm text-text-muted leading-relaxed max-w-md">
                Empowering students with career insights and validated assessments.
              </p>
            </div>
            <div className="md:text-right">
              <h4 className="font-bold text-text-primary mb-4">Contact Us</h4>
              <ul className="space-y-2 text-sm text-text-secondary">
                <li>support@expertguidance.in</li>
                <li>+91 63828 65082</li>
              </ul>
            </div>
          </div>
          <div className="max-w-7xl mx-auto mt-12 pt-8 border-t border-stroke text-center text-xs text-text-muted">
            © {new Date().getFullYear()} TalentTrack. All rights reserved.
          </div>
        </footer>
      )}

      {!immersive && !preserveChrome && !isLandingPage && (
        <footer className="border-t border-line bg-paper px-6 py-10 no-print lg:px-12">
          <div className="mx-auto flex max-w-6xl flex-col justify-between gap-6 md:flex-row">
            <div>
              <p className="font-display text-lg text-ink">TalentTrack</p>
              <p className="mt-2 max-w-md text-sm text-ink-soft">Career assessment for students and the institutions that guide them.</p>
            </div>
            <div className="text-sm text-ink-soft md:text-right">
              <p className="font-semibold text-ink">Contact</p>
              <p className="mt-2">support@expertguidance.in</p>
              <p>+91 63828 65082</p>
            </div>
          </div>
          <p className="mx-auto mt-8 max-w-6xl border-t border-line pt-6 text-xs text-black">
            © {new Date().getFullYear()} TalentTrack
          </p>
        </footer>
      )}
    </div>
  );
}
