import { FormEvent, useState } from 'react';
import { ArrowRight, Eye, EyeOff, Loader2 } from 'lucide-react';
import { AuthenticatedUser } from '../services/apiService';

interface LoginProps {
  role: AuthenticatedUser['role'];
  onLogin: (loginId: string, password: string) => Promise<void>;
  onGuestStart?: () => void;
}

export default function Login({ role, onLogin, onGuestStart }: LoginProps) {
  const [loginId, setLoginId] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await onLogin(loginId, password);
    } catch (cause) {
      const code = cause instanceof Error ? cause.message : '';
      setError(code === 'invalid_credentials'
        ? role === 'admin'
          ? 'The email or password is incorrect.'
          : 'The ID or password is incorrect.'
        : 'Sign-in is temporarily unavailable. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="flex flex-1 items-center justify-center bg-paper px-5 py-12">
      <section className="w-full max-w-md rounded-2xl border border-line bg-white p-6 shadow-brand sm:p-8">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-gold-deep">TalentTrack</p>
        <h1 className="mt-2 font-display text-3xl text-ink">
          {role === 'admin' ? 'Administrator sign in' : 'Student sign in'}
        </h1>
        <p className="mt-2 text-sm text-ink-soft">
          {role === 'admin'
            ? 'Use your approved administrator email and password.'
            : 'Use the student ID and password provided by your institution.'}
        </p>
        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label htmlFor="login-id" className="text-sm font-semibold text-ink">
                {role === 'admin' ? 'Administrator email' : 'Student ID'}
              </label>
              <input
                id="login-id"
                type={role === 'admin' ? 'email' : 'text'}
                autoComplete="username"
                required
                value={loginId}
                onChange={event => setLoginId(event.target.value)}
                className="mt-1 w-full rounded-lg border border-line px-3 py-2.5 text-sm text-ink focus:border-ink focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="login-password" className="text-sm font-semibold text-ink">Password</label>
              <div className="relative mt-1">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={event => setPassword(event.target.value)}
                  className="w-full rounded-lg border border-line px-3 py-2.5 pr-12 text-sm text-ink focus:border-ink focus:outline-none"
                />
                <button
                  type="button"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                  onClick={() => setShowPassword(visible => !visible)}
                  className="absolute inset-y-0 right-0 inline-flex w-11 items-center justify-center rounded-r-lg text-ink-soft hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink"
                >
                  {showPassword
                    ? <EyeOff className="h-4 w-4" aria-hidden="true" />
                    : <Eye className="h-4 w-4" aria-hidden="true" />}
                </button>
              </div>
            </div>
            {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-ink px-5 py-3 text-sm font-semibold text-gold hover:bg-ink-soft disabled:cursor-wait disabled:opacity-60"
            >
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}
              {submitting ? 'Signing in…' : 'Sign in'}
            </button>
        </form>
        {role === 'student' && onGuestStart && (
          <div className="mt-5 border-t border-line pt-5">
            <p className="mb-3 text-center text-xs text-ink-soft">
              No login required. This demo does not save your responses.
            </p>
            <button
              type="button"
              onClick={onGuestStart}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-gold-deep bg-gold px-5 py-3 text-sm font-bold text-ink shadow-sm transition hover:bg-gold-deep focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
            >
              <span>Start Assessment — Demo</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}
      </section>
    </main>
  );
}
