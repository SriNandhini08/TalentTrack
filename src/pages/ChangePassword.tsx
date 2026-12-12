import { FormEvent, useState } from 'react';
import { AuthenticatedUser } from '../services/apiService';

interface ChangePasswordProps {
  user: AuthenticatedUser;
  onChangePassword: (currentPassword: string, newPassword: string) => Promise<void>;
}

export default function ChangePassword({ user, onChangePassword }: ChangePasswordProps) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setNotice('');
    if (newPassword.length < 12) {
      setError('Use a new password with at least 12 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('The new passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      await onChangePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setNotice('Password updated.');
    } catch (cause) {
      const code = cause instanceof Error ? cause.message : '';
      setError(code === 'current_password_incorrect'
        ? 'The current password is incorrect.'
        : 'The password could not be updated. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="flex flex-1 items-center justify-center bg-paper px-5 py-12">
      <section className="w-full max-w-md rounded-2xl border border-line bg-white p-6 shadow-brand sm:p-8">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-gold-deep">Account security</p>
        <h1 className="mt-2 font-display text-3xl text-ink">
          {user.mustChangePassword ? 'Set a new password' : 'Change your password'}
        </h1>
        <p className="mt-2 text-sm text-ink-soft">
          Signed in as {user.name || user.loginId}. Passwords must contain at least 12 characters.
        </p>
        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <label className="block text-sm font-semibold text-ink">
            Current password
            <input
              type="password"
              autoComplete="current-password"
              required
              value={currentPassword}
              onChange={event => setCurrentPassword(event.target.value)}
              className="mt-1 w-full rounded-lg border border-line px-3 py-2.5 text-sm focus:border-ink focus:outline-none"
            />
          </label>
          <label className="block text-sm font-semibold text-ink">
            New password
            <input
              type="password"
              autoComplete="new-password"
              minLength={12}
              required
              value={newPassword}
              onChange={event => setNewPassword(event.target.value)}
              className="mt-1 w-full rounded-lg border border-line px-3 py-2.5 text-sm focus:border-ink focus:outline-none"
            />
          </label>
          <label className="block text-sm font-semibold text-ink">
            Confirm new password
            <input
              type="password"
              autoComplete="new-password"
              minLength={12}
              required
              value={confirmPassword}
              onChange={event => setConfirmPassword(event.target.value)}
              className="mt-1 w-full rounded-lg border border-line px-3 py-2.5 text-sm focus:border-ink focus:outline-none"
            />
          </label>
          {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
          {notice && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-ink px-5 py-3 text-sm font-semibold text-gold hover:bg-ink-soft disabled:opacity-60"
          >
            {submitting ? 'Updating…' : 'Update password'}
          </button>
        </form>
      </section>
    </main>
  );
}
