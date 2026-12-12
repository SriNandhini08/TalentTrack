import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { EducationContext, UserSession } from '../types';
import { loadEducationContext, saveEducationContext } from '../lib/educationContext';

const DEFAULT_EDUCATION_CONTEXT: EducationContext = {
  stage: 'unspecified',
  class12Subjects: [],
  vocationalQualification: false,
};

interface InstructionsProps {
  onStart: (educationContext: EducationContext) => void | string | Promise<void | string>;
  session: UserSession;
  ready: boolean;
  recoveryState: 'none' | 'available' | 'waiting' | 'processing';
}

export default function Instructions({ onStart, session, ready, recoveryState }: InstructionsProps) {
  const navigate = useNavigate();
  const startInProgress = useRef(false);
  const [startError, setStartError] = useState('');
  const [starting, setStarting] = useState(false);

  const begin = useCallback(async () => {
    if (startInProgress.current || !ready || recoveryState === 'waiting' || recoveryState === 'processing') return;
    startInProgress.current = true;
    setStarting(true);
    setStartError('');
    try {
      const educationContext = session.educationContext ?? loadEducationContext() ?? DEFAULT_EDUCATION_CONTEXT;
      if (recoveryState !== 'available') saveEducationContext(educationContext);
      const target = await onStart(educationContext);
      navigate(typeof target === 'string' ? target : '/assessment/interest', { replace: true });
    } catch (error) {
      console.error('Could not start assessment:', error);
      const message = error instanceof Error ? error.message.trim() : '';
      setStartError(message
        || 'Your assessment could not be started. Check your connection and browser storage, then try again.');
      startInProgress.current = false;
      setStarting(false);
    }
  }, [navigate, onStart, ready, recoveryState, session.educationContext]);

  useEffect(() => {
    if (!ready) return;
    if (recoveryState === 'processing') {
      navigate('/processing', { replace: true });
      return;
    }
    if (session.attemptStatus === 'scored') {
      navigate('/results', { replace: true });
      return;
    }
    if (recoveryState !== 'waiting') void begin();
  }, [begin, navigate, ready, recoveryState, session.attemptStatus]);

  if (!ready || starting || (!startError && recoveryState !== 'waiting')) {
    return (
      <main className="flex min-h-[50vh] items-center justify-center bg-paper px-4 text-ink" role="status">
        <Loader2 className="mr-3 h-5 w-5 animate-spin" />
        <span>{starting ? 'Preparing your assessment…' : 'Restoring your assessment…'}</span>
      </main>
    );
  }

  return (
    <main className="mx-auto flex min-h-[50vh] max-w-xl flex-col items-center justify-center px-6 py-12 text-center text-ink">
      {recoveryState === 'waiting' ? (
        <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">
          Your saved assessment is waiting for administrator authorization before it can resume.
        </p>
      ) : (
        <>
          <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
            {startError}
          </p>
          <button
            type="button"
            onClick={() => { void begin(); }}
            className="mt-4 rounded-lg bg-ink px-4 py-2 text-sm font-semibold text-gold"
          >
            Retry assessment startup
          </button>
        </>
      )}
    </main>
  );
}
