import React, { useState } from 'react';
import { Eye, EyeOff, LogOut, ShieldCheck } from 'lucide-react';
import type { AdminProfile } from '../types';

interface SettingsPageProps {
  profile: AdminProfile;
  onChangePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  onRequestLogout: () => void;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({
  profile,
  onChangePassword,
  onRequestLogout,
}) => {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [passwordErrors, setPasswordErrors] = useState<{
    current?: string;
    next?: string;
    confirm?: string;
  }>({});
  const [passwordNotice, setPasswordNotice] = useState('');
  const [passwordBusy, setPasswordBusy] = useState(false);

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordNotice('');
    const errs: { current?: string; next?: string; confirm?: string } = {};
    if (!currentPassword) errs.current = 'Enter your current password.';
    if (newPassword.length < 12) errs.next = 'New password must be at least 12 characters.';
    else if (newPassword === currentPassword)
      errs.next = 'New password must be different from your current password.';
    if (confirmPassword !== newPassword) errs.confirm = 'Passwords do not match.';

    if (Object.keys(errs).length > 0) {
      setPasswordErrors(errs);
      return;
    }

    setPasswordErrors({});
    setPasswordBusy(true);
    try {
      await onChangePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordNotice('Password updated.');
    } catch (error) {
      setPasswordErrors({
        current: error instanceof Error && error.message === 'current_password_incorrect'
          ? 'Current password is incorrect.'
          : 'Password update failed. Please try again.',
      });
    } finally {
      setPasswordBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      {/* Administrator Profile */}
      <section className="rounded-xl border border-zinc-200 bg-white p-5">
        <h2 className="font-display text-sm font-semibold text-zinc-950">Administrator Profile</h2>
        <p className="mt-0.5 text-xs text-zinc-500">
          Account details used for this authenticated administrator session.
        </p>
        <dl className="mt-4 grid grid-cols-1 gap-4 border-t border-zinc-100 pt-4 text-xs sm:grid-cols-2">
          <div><dt className="font-semibold text-zinc-600">Account ID</dt><dd className="mt-1 font-mono text-zinc-950">{profile.username}</dd></div>
          <div><dt className="font-semibold text-zinc-600">Role</dt><dd className="mt-1 text-zinc-950">{profile.role}</dd></div>
          <div><dt className="font-semibold text-zinc-600">Last sign-in</dt><dd className="mt-1 font-mono text-zinc-950">{profile.lastSignIn}</dd></div>
        </dl>
      </section>

      {/* Change Password */}
      <section className="rounded-xl border border-zinc-200 bg-white p-5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-sm font-semibold text-zinc-950">Change Password</h2>
            <p className="mt-0.5 text-xs text-zinc-500">Passwords must contain at least 12 characters.</p>
          </div>
          <button
            type="button"
            onClick={() => setShowPasswords((v) => !v)}
            className="inline-flex items-center gap-1 text-xs text-zinc-600 hover:text-zinc-950"
          >
            {showPasswords ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            <span>{showPasswords ? 'Hide' : 'Show'}</span>
          </button>
        </div>

        <form onSubmit={handlePasswordSubmit} noValidate className="mt-4 space-y-3.5">
          <div>
            <label htmlFor="cur-pwd" className="block text-xs font-semibold text-zinc-800">
              Current Password
            </label>
            <input
              id="cur-pwd"
              type={showPasswords ? 'text' : 'password'}
              value={currentPassword}
              onChange={(e) => {
                setCurrentPassword(e.target.value);
                setPasswordErrors((p) => ({ ...p, current: undefined }));
              }}
              className="mt-1 h-9 w-full rounded-md border border-zinc-300 px-3 text-xs focus:border-zinc-900 focus:outline-none"
            />
            {passwordErrors.current && <p className="mt-1 text-xs text-red-600">{passwordErrors.current}</p>}
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div>
              <label htmlFor="new-pwd" className="block text-xs font-semibold text-zinc-800">
                New Password
              </label>
              <input
                id="new-pwd"
                type={showPasswords ? 'text' : 'password'}
                value={newPassword}
                onChange={(e) => {
                  setNewPassword(e.target.value);
                  setPasswordErrors((p) => ({ ...p, next: undefined }));
                }}
                className="mt-1 h-9 w-full rounded-md border border-zinc-300 px-3 text-xs focus:border-zinc-900 focus:outline-none"
              />
              {passwordErrors.next && <p className="mt-1 text-xs text-red-600">{passwordErrors.next}</p>}
            </div>

            <div>
              <label htmlFor="conf-pwd" className="block text-xs font-semibold text-zinc-800">
                Confirm New Password
              </label>
              <input
                id="conf-pwd"
                type={showPasswords ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  setPasswordErrors((p) => ({ ...p, confirm: undefined }));
                }}
                className="mt-1 h-9 w-full rounded-md border border-zinc-300 px-3 text-xs focus:border-zinc-900 focus:outline-none"
              />
              {passwordErrors.confirm && <p className="mt-1 text-xs text-red-600">{passwordErrors.confirm}</p>}
            </div>
          </div>

          {passwordNotice && <p role="status" className="text-xs text-emerald-700">{passwordNotice}</p>}
          <div className="flex justify-end border-t border-zinc-100 pt-3">
            <button
              type="submit"
              disabled={passwordBusy}
              className="inline-flex items-center gap-1.5 rounded-md bg-zinc-950 px-3.5 py-1.5 text-xs font-semibold text-yellow-400 hover:bg-zinc-800"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>{passwordBusy ? 'Updating…' : 'Update Password'}</span>
            </button>
          </div>
        </form>
      </section>

      {/* Session / Logout */}
      <section className="flex flex-col justify-between gap-3 rounded-lg border border-zinc-200 bg-white p-5 sm:flex-row sm:items-center">
        <div>
          <h2 className="font-display text-sm font-semibold text-zinc-950">Session & Logout</h2>
          <p className="mt-0.5 text-xs text-zinc-500">
            End the active administrator session for this browser.
          </p>
        </div>
        <button
          type="button"
          onClick={onRequestLogout}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-100"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span>Logout</span>
        </button>
      </section>
    </div>
  );
};
