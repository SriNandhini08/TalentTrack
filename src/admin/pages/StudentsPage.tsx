import React, { useMemo, useReducer, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Plus,
  Search,
  ShieldAlert,
  UserCheck,
  X,
} from 'lucide-react';
import { ATTEMPT_POLICY } from '../config/talentTrackModules';
import type {
  AccountStatus,
  OperationalAssessmentStatus,
  StudentOperationalRecord,
  TableViewState,
} from '../types';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { StatusIndicator } from '../components/ui/StatusIndicator';
import { TableEmptyState, TableErrorState, TableSkeleton } from '../components/ui/TableStates';
import {
  initialResetStudentPasswordDialogState,
  resetStudentPasswordDialogReducer,
} from '../resetStudentPasswordDialog';

interface StudentsPageProps {
  tableViewState: TableViewState;
  students: StudentOperationalRecord[];
  globalSearch?: string;
  selectedStudentId: string | null;
  onSelectStudentId: (studentId: string | null) => void;
  onCreateStudent: (payload: { studentId: string; studentName: string; initialPassword: string }) => void;
  onToggleAccountStatus: (studentId: string) => void;
  onResetPassword: (studentId: string) => Promise<string>;
  onAuthorizeAdditionalAttempt: (studentId: string, reason: string) => void;
  onNavigateToReports: (studentId: string) => void;
  onResetTableState: () => void;
}

function assessmentTone(status: OperationalAssessmentStatus) {
  if (status === 'Completed' || status === 'Submitted') return 'positive' as const;
  if (status === 'Failed' || status === 'Interrupted') return 'negative' as const;
  if (status === 'In progress' || status === 'Processing' || status === 'Resume available' || status === 'Module completed')
    return 'progress' as const;
  return 'neutral' as const;
}

export const StudentsPage: React.FC<StudentsPageProps> = ({
  tableViewState,
  students,
  globalSearch = '',
  selectedStudentId,
  onSelectStudentId,
  onCreateStudent,
  onToggleAccountStatus,
  onResetPassword,
  onAuthorizeAdditionalAttempt,
  onNavigateToReports,
  onResetTableState,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [accountFilter, setAccountFilter] = useState<'All' | AccountStatus>('All');
  const [assessmentFilter, setAssessmentFilter] = useState<'All' | OperationalAssessmentStatus>('All');

  // Create student modal
  const [createOpen, setCreateOpen] = useState(false);
  const [newId, setNewId] = useState('');
  const [newName, setNewName] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [createErrors, setCreateErrors] = useState<{ id?: string; name?: string; password?: string }>({});

  // Status toggle confirmation
  const [statusTarget, setStatusTarget] = useState<StudentOperationalRecord | null>(null);

  const [resetDialog, dispatchResetDialog] = useReducer(
    resetStudentPasswordDialogReducer,
    initialResetStudentPasswordDialogState,
  );
  const { target: resetTarget } = resetDialog;

  // Student detail section toggles
  const [detailTab, setDetailTab] = useState<'overview' | 'login-history' | 'assessment-history'>('overview');
  const [timelineExpanded, setTimelineExpanded] = useState(true);

  // Authorize additional attempt dialog
  const [authAttemptTarget, setAuthAttemptTarget] = useState<StudentOperationalRecord | null>(null);
  const [authReason, setAuthReason] = useState('');
  const [authReasonErr, setAuthReasonErr] = useState<string | null>(null);

  const selectedStudent = useMemo(
    () => students.find((s) => s.studentId === selectedStudentId) ?? null,
    [students, selectedStudentId],
  );

  const filteredStudents = useMemo(() => {
    const q = (searchQuery || globalSearch).trim().toLowerCase();
    return students.filter((s) => {
      const matchSearch =
        q === '' ||
        s.studentId.toLowerCase().includes(q) ||
        s.studentName.toLowerCase().includes(q);
      const matchAcc = accountFilter === 'All' || s.accountStatus === accountFilter;
      const matchAss = assessmentFilter === 'All' || s.assessmentStatus === assessmentFilter;
      return matchSearch && matchAcc && matchAss;
    });
  }, [students, searchQuery, globalSearch, accountFilter, assessmentFilter]);

  const handleOpenCreate = () => {
    setNewId('');
    setNewName('');
    setNewPassword('');
    setShowNewPassword(false);
    setCreateErrors({});
    setCreateOpen(true);
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const errs: { id?: string; name?: string; password?: string } = {};
    const cleanId = newId.trim().toUpperCase();
    const cleanName = newName.trim();
    if (!cleanId) errs.id = 'Student ID is required.';
    else if (students.some((s) => s.studentId.toUpperCase() === cleanId))
      errs.id = 'Student ID already exists.';
    if (cleanName.length < 2) errs.name = 'Enter the student full name.';
    if (newPassword.length < 12) errs.password = 'Initial password must be at least 12 characters.';
    if (Object.keys(errs).length > 0) {
      setCreateErrors(errs);
      return;
    }
    onCreateStudent({ studentId: cleanId, studentName: cleanName, initialPassword: newPassword });
    setCreateOpen(false);
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    dispatchResetDialog({ type: 'submitting' });
    try {
      const temporaryPassword = await onResetPassword(resetTarget.studentId);
      dispatchResetDialog({ type: 'succeeded', temporaryPassword });
    } catch (error) {
      dispatchResetDialog({
        type: 'failed',
        error: error instanceof Error ? error.message : 'Password reset failed.',
      });
    }
  };

  const closeResetDialog = () => dispatchResetDialog({ type: 'close' });

  const handleCopyTemporaryPassword = async () => {
    if (!resetDialog.temporaryPassword) return;
    try {
      await navigator.clipboard.writeText(resetDialog.temporaryPassword);
      dispatchResetDialog({ type: 'copied' });
    } catch {
      dispatchResetDialog({
        type: 'failed',
        error: 'Clipboard access is unavailable. Share the password securely without storing it.',
      });
    }
  };

  const handleAuthorizeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!authAttemptTarget) return;
    if (authReason.trim().length < 10) {
      setAuthReasonErr('Provide a clear administrative reason (at least 10 characters).');
      return;
    }
    onAuthorizeAdditionalAttempt(authAttemptTarget.studentId, authReason.trim());
    setAuthAttemptTarget(null);
  };

  // =========================================================================
  // STUDENT DETAIL PAGE VIEW
  // =========================================================================
  if (selectedStudent) {
    const remainingAttempts = Math.max(0, selectedStudent.attemptsAllowed - selectedStudent.attemptsUsed);
    const canAuthorizeMore = selectedStudent.attemptsAllowed < ATTEMPT_POLICY.MAX_ALLOWED_ATTEMPTS;

    return (
      <div className="space-y-5">
        {/* Back + Student Header */}
        <div className="flex flex-col justify-between gap-4 border-b border-zinc-200 pb-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onSelectStudentId(null)}
              className="inline-flex items-center gap-1.5 rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-800 hover:bg-zinc-50"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>All Students</span>
            </button>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-display text-base font-bold text-zinc-950">
                  {selectedStudent.studentName}
                </h2>
                <span className="font-mono text-xs text-zinc-500 tabular-nums">
                  {selectedStudent.studentId}
                </span>
              </div>
              <p className="text-xs text-zinc-500">
                Read-only student operational profile and administrative controls
              </p>
            </div>
          </div>

          {/* Explicit Administrator Actions (clearly separated from read-only info) */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setStatusTarget(selectedStudent)}
              className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium ${
                selectedStudent.accountStatus === 'Active'
                  ? 'border-red-200 bg-white text-red-700 hover:bg-red-50'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
              }`}
            >
              {selectedStudent.accountStatus === 'Active' ? (
                <>
                  <ShieldAlert className="h-3.5 w-3.5" />
                  <span>Disable Account</span>
                </>
              ) : (
                <>
                  <UserCheck className="h-3.5 w-3.5" />
                  <span>Enable Account</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                dispatchResetDialog({ type: 'open', target: selectedStudent });
              }}
              className="inline-flex items-center gap-1.5 rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-800 hover:bg-zinc-50"
            >
              <KeyRound className="h-3.5 w-3.5" />
              <span>Reset Password</span>
            </button>
            <button
              type="button"
              disabled={!canAuthorizeMore}
              onClick={() => {
                setAuthAttemptTarget(selectedStudent);
                setAuthReason('');
                setAuthReasonErr(null);
              }}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
                canAuthorizeMore
                  ? 'bg-[#FAD02C] text-zinc-950 hover:bg-yellow-300'
                  : 'cursor-not-allowed border border-zinc-200 bg-zinc-100 text-zinc-400'
              }`}
            >
              {canAuthorizeMore ? 'Authorize Additional Attempt' : 'Max 5 Attempts Reached'}
            </button>
          </div>
        </div>

        {/* Sub-navigation Tabs */}
        <div className="flex flex-wrap gap-1 border-b border-zinc-200">
          {(
            [
              { id: 'overview', label: 'Profile & 5-Module Progress' },
              { id: 'login-history', label: `Login History (${selectedStudent.loginHistory.length})` },
              { id: 'assessment-history', label: 'Assessment & Attempt History' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setDetailTab(tab.id)}
              className={`border-b-2 px-3 py-2 text-xs font-medium transition-colors ${
                detailTab === tab.id
                  ? 'border-zinc-950 text-zinc-950'
                  : 'border-transparent text-zinc-500 hover:text-zinc-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {detailTab === 'overview' && (
          <div className="space-y-6">
            {/* Account Information & Assessment Information (2-Column Dense Grid) */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <section className="rounded-xl border border-zinc-200 bg-white p-4">
                <h3 className="border-b border-zinc-100 pb-2 font-display text-xs font-semibold tracking-tight text-zinc-950">
                  Account Information (Read-Only)
                </h3>
                <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 text-xs">
                  <div>
                    <dt className="text-zinc-500">Student ID</dt>
                    <dd className="mt-0.5 font-mono font-medium text-zinc-950 tabular-nums">
                      {selectedStudent.studentId}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-zinc-500">Student Name</dt>
                    <dd className="mt-0.5 font-medium text-zinc-950">{selectedStudent.studentName}</dd>
                  </div>
                  <div>
                    <dt className="text-zinc-500">Account Creation Date</dt>
                    <dd className="mt-0.5 font-mono text-zinc-700 tabular-nums">
                      {selectedStudent.accountCreatedAt}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-zinc-500">Account Status</dt>
                    <dd className="mt-0.5">
                      <StatusIndicator
                        label={selectedStudent.accountStatus}
                        tone={selectedStudent.accountStatus === 'Active' ? 'positive' : 'negative'}
                      />
                    </dd>
                  </div>
                  <div className="col-span-2">
                    <dt className="text-zinc-500">Last Login Date & Time</dt>
                    <dd className="mt-0.5 font-mono text-zinc-700 tabular-nums">
                      {selectedStudent.lastLoginAt ?? 'Never logged in'}
                    </dd>
                  </div>
                </dl>
              </section>

              <section className="rounded-xl border border-zinc-200 bg-white p-4">
                <div className="flex items-center justify-between border-b border-zinc-100 pb-2">
                  <h3 className="font-display text-xs font-semibold text-zinc-950">
                    Assessment Information (Read-Only)
                  </h3>
                  {selectedStudent.reportStatus !== 'Not generated' && (
                    <button
                      type="button"
                      onClick={() => onNavigateToReports(selectedStudent.studentId)}
                      className="text-xs font-semibold text-zinc-900 underline-offset-2 hover:underline"
                    >
                      Inspect Reports →
                    </button>
                  )}
                </div>
                <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 text-xs">
                  <div>
                    <dt className="text-zinc-500">Assessment Status</dt>
                    <dd className="mt-0.5">
                      <StatusIndicator
                        label={selectedStudent.assessmentStatus}
                        tone={assessmentTone(selectedStudent.assessmentStatus)}
                      />
                    </dd>
                  </div>
                  <div>
                    <dt className="text-zinc-500">Current Attempt Status</dt>
                    <dd className="mt-0.5 font-medium text-zinc-900">
                      {selectedStudent.currentAttemptStatus}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-zinc-500">First Started</dt>
                    <dd className="mt-0.5 font-mono text-zinc-700 tabular-nums">
                      {selectedStudent.firstStartedAt ?? '—'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-zinc-500">Last Activity</dt>
                    <dd className="mt-0.5 font-mono text-zinc-700 tabular-nums">
                      {selectedStudent.lastActivityAt ?? '—'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-zinc-500">Submission Date & Time</dt>
                    <dd className="mt-0.5 font-mono text-zinc-700 tabular-nums">
                      {selectedStudent.submissionAt ?? 'Not submitted'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-zinc-500">Total Time Taken</dt>
                    <dd className="mt-0.5 font-mono text-zinc-900 tabular-nums">
                      {selectedStudent.totalTimeTakenMinutes !== null
                        ? `${selectedStudent.totalTimeTakenMinutes} min`
                        : '—'}
                    </dd>
                  </div>
                  <div className="col-span-2 border-t border-zinc-100 pt-2">
                    <dt className="text-zinc-500">Attempts Policy & Usage</dt>
                    <dd className="mt-0.5 font-mono text-zinc-900 tabular-nums">
                      Used: {selectedStudent.attemptsUsed} · Allowed: {selectedStudent.attemptsAllowed} (Max {ATTEMPT_POLICY.MAX_ALLOWED_ATTEMPTS}) · Remaining: {remainingAttempts}
                    </dd>
                  </div>
                </dl>
              </section>
            </div>

            {/* 5-Module Assessment Progress Table */}
            <section className="overflow-hidden rounded-xl border border-zinc-200 bg-white">
              <div className="border-b border-zinc-200 px-4 py-3">
                <h3 className="font-display text-sm font-semibold text-zinc-950">
                  Five-Module Assessment Progress
                </h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-zinc-200 bg-zinc-50 text-[11px] font-semibold text-zinc-500">
                      <th className="px-4 py-2.5">Module</th>
                      <th className="px-4 py-2.5">Start Time</th>
                      <th className="px-4 py-2.5">Completion Time</th>
                      <th className="px-4 py-2.5">Time Taken</th>
                      <th className="px-4 py-2.5">Status</th>
                      <th className="px-4 py-2.5">Interruption History</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {selectedStudent.modules.map((mod) => (
                      <tr key={mod.moduleNumber} className="hover:bg-zinc-50/70">
                        <td className="px-4 py-3 font-medium text-zinc-900">
                          <span className="mr-2 font-mono text-zinc-400">0{mod.moduleNumber}</span>
                          {mod.moduleName}
                        </td>
                        <td className="px-4 py-3 font-mono text-[11px] text-zinc-600 tabular-nums">
                          {mod.startTime ?? '—'}
                        </td>
                        <td className="px-4 py-3 font-mono text-[11px] text-zinc-600 tabular-nums">
                          {mod.completionTime ?? '—'}
                        </td>
                        <td className="px-4 py-3 font-mono text-zinc-800 tabular-nums">
                          {mod.timeTakenMinutes !== null ? `${mod.timeTakenMinutes} min` : '—'}
                        </td>
                        <td className="px-4 py-3">
                          <StatusIndicator
                            label={mod.status}
                            tone={
                              mod.status === 'Completed'
                                ? 'positive'
                                : mod.status === 'Interrupted'
                                  ? 'negative'
                                  : mod.status === 'In progress'
                                    ? 'progress'
                                    : 'neutral'
                            }
                          />
                        </td>
                        <td className="px-4 py-3 text-zinc-600">
                          {mod.interruptionNote ? (
                            <span className="text-red-700">{mod.interruptionNote}</span>
                          ) : (
                            <span className="text-zinc-400">None</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Expandable Assessment Journey Timeline */}
            <section className="overflow-hidden rounded-xl border border-zinc-200 bg-white">
              <button
                type="button"
                onClick={() => setTimelineExpanded((prev) => !prev)}
                className="flex w-full items-center justify-between px-4 py-3 text-left hover:bg-zinc-50"
              >
                <span className="font-display text-sm font-semibold text-zinc-950">
                  Expandable Assessment Journey Timeline ({selectedStudent.journeyTimeline.length} events)
                </span>
                {timelineExpanded ? (
                  <ChevronDown className="h-4 w-4 text-zinc-500" />
                ) : (
                  <ChevronRight className="h-4 w-4 text-zinc-500" />
                )}
              </button>

              {timelineExpanded && (
                <div className="border-t border-zinc-200">
                  {selectedStudent.journeyTimeline.length === 0 ? (
                    <p className="px-4 py-6 text-xs text-zinc-500">
                      No assessment journey events recorded for this student yet.
                    </p>
                  ) : (
                    <div className="divide-y divide-zinc-100">
                      {selectedStudent.journeyTimeline.map((ev) => (
                        <div
                          key={ev.id}
                          className="flex flex-col gap-1 px-4 py-2.5 text-xs sm:flex-row sm:items-center sm:gap-4"
                        >
                          <span className="w-40 shrink-0 font-mono text-[11px] text-zinc-500 tabular-nums">
                            {ev.timestamp}
                          </span>
                          <span className="w-44 shrink-0 font-semibold text-zinc-900">
                            {ev.eventType}
                          </span>
                          <span className="text-zinc-600">{ev.detail}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </section>
          </div>
        )}

        {detailTab === 'login-history' && (
          <section className="overflow-hidden rounded-xl border border-zinc-200 bg-white">
            <div className="border-b border-zinc-200 px-4 py-3">
              <h3 className="font-display text-sm font-semibold text-zinc-950">
                Student Login History
              </h3>
            </div>
            {selectedStudent.loginHistory.length === 0 ? (
              <TableEmptyState
                title="No login records"
                description="This student has not signed in to TalentTrack yet."
              />
            ) : (
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-zinc-200 bg-zinc-50 text-[11px] font-semibold text-zinc-500">
                    <th className="px-4 py-2.5">Date & Time</th>
                    <th className="px-4 py-2.5">Outcome</th>
                    <th className="px-4 py-2.5">Browser / Device Context</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {selectedStudent.loginHistory.map((log) => (
                    <tr key={log.id}>
                      <td className="px-4 py-2.5 font-mono text-[11px] text-zinc-700 tabular-nums">
                        {log.timestamp}
                      </td>
                      <td className="px-4 py-2.5">
                        <StatusIndicator
                          label={log.outcome}
                          tone={log.outcome === 'Success' ? 'positive' : 'negative'}
                        />
                      </td>
                      <td className="px-4 py-2.5 text-zinc-600">{log.clientContext}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        )}

        {detailTab === 'assessment-history' && (
          <section className="space-y-4">
            <div className="rounded-xl border border-zinc-200 bg-white p-4">
              <h3 className="font-display text-sm font-semibold text-zinc-950">
                Attempt Allowance & Authorizations
              </h3>
              <p className="mt-1 text-xs text-zinc-600">
                Policy: 1 attempt by default, maximum 5 attempts with explicit administrator authorization.
              </p>
              <div className="mt-3 flex flex-wrap gap-6 border-t border-zinc-100 pt-3 font-mono text-xs tabular-nums">
                <span>Attempts Allowed: <strong>{selectedStudent.attemptsAllowed}</strong></span>
                <span>Attempts Used: <strong>{selectedStudent.attemptsUsed}</strong></span>
                <span>Remaining: <strong>{remainingAttempts}</strong></span>
              </div>
            </div>

            <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white">
              <div className="border-b border-zinc-200 px-4 py-3">
                <h3 className="font-display text-sm font-semibold text-zinc-950">
                  Additional Attempt Authorization Log
                </h3>
              </div>
              {selectedStudent.attemptAuthorizations.length === 0 ? (
                <p className="px-4 py-6 text-xs text-zinc-500">
                  No additional attempts have been authorized beyond the default single attempt.
                </p>
              ) : (
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-zinc-200 bg-zinc-50 text-[11px] font-semibold text-zinc-500">
                      <th className="px-4 py-2.5">Attempt #</th>
                      <th className="px-4 py-2.5">Authorized By</th>
                      <th className="px-4 py-2.5">Date & Time</th>
                      <th className="px-4 py-2.5">Reason</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {selectedStudent.attemptAuthorizations.map((auth) => (
                      <tr key={auth.id}>
                        <td className="px-4 py-2.5 font-mono font-semibold tabular-nums">
                          Attempt {auth.attemptNumber}
                        </td>
                        <td className="px-4 py-2.5 text-zinc-800">{auth.authorizedBy}</td>
                        <td className="px-4 py-2.5 font-mono text-[11px] text-zinc-600 tabular-nums">
                          {auth.authorizedAt}
                        </td>
                        <td className="px-4 py-2.5 text-zinc-700">{auth.reason}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </section>
        )}

        {/* Modals & Confirmation Dialogs for Detail View */}
        <ConfirmDialog
          open={Boolean(statusTarget)}
          title={
            statusTarget?.accountStatus === 'Active'
              ? `Disable ${statusTarget.studentName}?`
              : `Enable ${statusTarget?.studentName}?`
          }
          description={
            statusTarget?.accountStatus === 'Active'
              ? `Disabling ${statusTarget.studentId} immediately prevents sign-in without altering saved assessment answers or reports.`
              : `Enabling ${statusTarget?.studentId} restores student sign-in access.`
          }
          confirmLabel={statusTarget?.accountStatus === 'Active' ? 'Disable Account' : 'Enable Account'}
          variant={statusTarget?.accountStatus === 'Active' ? 'danger' : 'primary'}
          onCancel={() => setStatusTarget(null)}
          onConfirm={() => {
            if (statusTarget) onToggleAccountStatus(statusTarget.studentId);
            setStatusTarget(null);
          }}
        />

        {authAttemptTarget && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 p-4" role="dialog" aria-modal="true">
            <div className="w-full max-w-md rounded-xl border border-zinc-200 bg-white p-5 shadow-xl">
              <div className="flex items-start justify-between border-b border-zinc-100 pb-3">
                <div>
                  <h3 className="font-display text-sm font-semibold text-zinc-950">
                    Authorize Additional Attempt
                  </h3>
                  <p className="mt-0.5 text-xs text-zinc-500">
                    Intentional administrative override beyond the 1-attempt default policy.
                  </p>
                </div>
                <button type="button" onClick={() => setAuthAttemptTarget(null)} className="p-1 text-zinc-400 hover:text-zinc-700">
                  <X className="h-4 w-4" />
                </button>
              </div>
              <form onSubmit={handleAuthorizeSubmit} className="mt-4 space-y-4">
                <div className="grid grid-cols-3 gap-2 rounded-md border border-zinc-200 bg-zinc-50 p-3 text-xs">
                  <div>
                    <span className="text-zinc-500">Student ID</span>
                    <p className="font-mono font-semibold text-zinc-950">{authAttemptTarget.studentId}</p>
                  </div>
                  <div>
                    <span className="text-zinc-500">Current Allowed</span>
                    <p className="font-mono font-semibold text-zinc-950 tabular-nums">
                      {authAttemptTarget.attemptsAllowed}
                    </p>
                  </div>
                  <div>
                    <span className="text-zinc-500">New Allowed</span>
                    <p className="font-mono font-bold text-zinc-950 tabular-nums">
                      {authAttemptTarget.attemptsAllowed + 1} / {ATTEMPT_POLICY.MAX_ALLOWED_ATTEMPTS}
                    </p>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-800">
                    Reason for Granting Additional Attempt
                  </label>
                  <textarea
                    rows={3}
                    value={authReason}
                    onChange={(e) => {
                      setAuthReason(e.target.value);
                      setAuthReasonErr(null);
                    }}
                    placeholder="Document why recovery was not possible and why an additional attempt is authorized..."
                    className="mt-1 w-full rounded-md border border-zinc-300 p-2.5 text-xs focus:border-zinc-900 focus:outline-none"
                  />
                  {authReasonErr && <p className="mt-1 text-xs text-red-600">{authReasonErr}</p>}
                </div>
                <div className="flex justify-end gap-2">
                  <button type="button" onClick={() => setAuthAttemptTarget(null)} className="rounded-md border border-zinc-300 px-3 py-1.5 text-xs font-medium text-zinc-700">
                    Cancel
                  </button>
                  <button type="submit" className="rounded-md bg-[#FAD02C] px-3.5 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-yellow-300">
                    Authorize Attempt {authAttemptTarget.attemptsAllowed + 1}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // STUDENTS TABLE VIEW
  // =========================================================================
  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-col justify-between gap-3 rounded-lg border border-zinc-200 bg-white p-3.5 sm:flex-row sm:items-center">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <div className="relative min-w-[220px] flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Student ID or name..."
              className="h-8 w-full rounded-md border border-zinc-300 bg-white pr-3 pl-8 text-xs focus:border-zinc-900 focus:outline-none"
            />
          </div>
          <select
            value={accountFilter}
            onChange={(e) => setAccountFilter(e.target.value as 'All' | AccountStatus)}
            className="h-8 rounded-md border border-zinc-300 bg-white px-2.5 text-xs text-zinc-700 focus:border-zinc-900 focus:outline-none"
          >
            <option value="All">Account: All</option>
            <option value="Active">Active</option>
            <option value="Disabled">Disabled</option>
          </select>
          <select
            value={assessmentFilter}
            onChange={(e) => setAssessmentFilter(e.target.value as 'All' | OperationalAssessmentStatus)}
            className="h-8 rounded-md border border-zinc-300 bg-white px-2.5 text-xs text-zinc-700 focus:border-zinc-900 focus:outline-none"
          >
            <option value="All">Assessment: All</option>
            <option value="Not started">Not started</option>
            <option value="In progress">In progress</option>
            <option value="Interrupted">Interrupted</option>
            <option value="Completed">Completed</option>
            <option value="Failed">Failed</option>
          </select>
        </div>

        <button
          type="button"
          onClick={handleOpenCreate}
          className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-[#FAD02C] px-3.5 text-xs font-semibold text-zinc-950 hover:bg-yellow-300"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Create Student</span>
        </button>
      </div>

      {/* Table Container */}
      <div className="overflow-hidden rounded-lg border border-zinc-200 bg-white">
        {tableViewState === 'loading' ? (
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-zinc-200 bg-zinc-50 text-[11px] font-semibold text-zinc-500">
                <th className="px-4 py-2.5">Student ID</th>
                <th className="px-4 py-2.5">Student Name</th>
                <th className="px-4 py-2.5">Account Status</th>
                <th className="px-4 py-2.5">Last Login</th>
                <th className="px-4 py-2.5">Assessment Status</th>
                <th className="px-4 py-2.5">Attempts Used</th>
                <th className="px-4 py-2.5">Report Status</th>
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <TableSkeleton columns={8} rows={5} />
          </table>
        ) : tableViewState === 'error' ? (
          <TableErrorState
            description="Failed to load student directory from backend/Neon database."
            onRetry={onResetTableState}
          />
        ) : filteredStudents.length === 0 ? (
          <TableEmptyState
            title={
              students.length === 0
                ? 'No student records loaded'
                : 'No students match active filters'
            }
            description={
              students.length === 0
                ? 'No student accounts have been created yet.'
                : 'Clear search or status filters to view all student accounts.'
            }
            actionLabel={students.length === 0 ? undefined : 'Clear Filters'}
            onAction={students.length === 0 ? undefined : () => {
              setSearchQuery('');
              setAccountFilter('All');
              setAssessmentFilter('All');
            }}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-zinc-200 bg-zinc-50 text-[11px] font-semibold text-zinc-500">
                  <th className="px-4 py-2.5">Student ID</th>
                  <th className="px-4 py-2.5">Student Name</th>
                  <th className="px-4 py-2.5">Account Status</th>
                  <th className="px-4 py-2.5">Last Login</th>
                  <th className="px-4 py-2.5">Assessment Status</th>
                  <th className="px-4 py-2.5">Attempts Used</th>
                  <th className="px-4 py-2.5">Report Status</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {filteredStudents.map((s) => (
                  <tr key={s.studentId} className="hover:bg-zinc-50/80">
                    <td className="px-4 py-3 font-mono font-medium text-zinc-900 tabular-nums whitespace-nowrap">
                      {s.studentId}
                    </td>
                    <td className="px-4 py-3 font-medium text-zinc-950 whitespace-nowrap">
                      {s.studentName}
                    </td>
                    <td className="px-4 py-3">
                      <StatusIndicator
                        label={s.accountStatus}
                        tone={s.accountStatus === 'Active' ? 'positive' : 'negative'}
                      />
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-zinc-600 tabular-nums whitespace-nowrap">
                      {s.lastLoginAt ?? 'Never'}
                    </td>
                    <td className="px-4 py-3">
                      <StatusIndicator
                        label={s.assessmentStatus}
                        tone={assessmentTone(s.assessmentStatus)}
                      />
                    </td>
                    <td className="px-4 py-3 font-mono text-zinc-800 tabular-nums whitespace-nowrap">
                      {s.attemptsUsed} / {s.attemptsAllowed}
                    </td>
                    <td className="px-4 py-3">
                      <StatusIndicator
                        label={s.reportStatus}
                        tone={
                          s.reportStatus === 'Delivered' || s.reportStatus === 'Available'
                            ? 'positive'
                            : s.reportStatus === 'Failed'
                              ? 'negative'
                              : s.reportStatus === 'Generating'
                                ? 'progress'
                                : 'neutral'
                        }
                      />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setDetailTab('overview');
                            onSelectStudentId(s.studentId);
                          }}
                          className="whitespace-nowrap rounded border border-zinc-300 bg-white px-2.5 py-1 text-[11px] font-medium text-zinc-800 hover:bg-zinc-50"
                        >
                          Details
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setDetailTab('login-history');
                            onSelectStudentId(s.studentId);
                          }}
                          className="whitespace-nowrap rounded border border-zinc-200 bg-white px-2 py-1 text-[11px] text-zinc-600 hover:bg-zinc-50"
                        >
                          Logins
                        </button>
                        <button
                          type="button"
                          onClick={() => setStatusTarget(s)}
                          className={`whitespace-nowrap rounded border px-2 py-1 text-[11px] font-medium ${
                            s.accountStatus === 'Active'
                              ? 'border-zinc-200 text-zinc-700 hover:border-red-300 hover:text-red-700'
                              : 'border-emerald-200 bg-emerald-50 text-emerald-800'
                          }`}
                        >
                          {s.accountStatus === 'Active' ? 'Disable' : 'Enable'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            dispatchResetDialog({ type: 'open', target: s });
                          }}
                          className="whitespace-nowrap rounded border border-zinc-200 px-2 py-1 text-[11px] text-zinc-700 hover:bg-zinc-50"
                        >
                          Reset Pwd
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create Student Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-lg border border-zinc-200 bg-white p-5 shadow-xl">
            <div className="flex items-start justify-between border-b border-zinc-100 pb-3">
              <div>
                <h2 className="font-display text-sm font-semibold text-zinc-950">Create Student Account</h2>
                <p className="mt-0.5 text-xs text-zinc-500">Default allowance: 1 assessment attempt.</p>
              </div>
              <button type="button" onClick={() => setCreateOpen(false)} className="p-1 text-zinc-400 hover:text-zinc-700">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreateSubmit} noValidate className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-zinc-800">Student ID</label>
                <input
                  type="text"
                  value={newId}
                  onChange={(e) => {
                    setNewId(e.target.value);
                    setCreateErrors((p) => ({ ...p, id: undefined }));
                  }}
                  placeholder="TT-2026-0107"
                  className="mt-1 h-9 w-full rounded-md border border-zinc-300 px-3 font-mono text-xs focus:border-zinc-900 focus:outline-none"
                />
                {createErrors.id && <p className="mt-1 text-xs text-red-600">{createErrors.id}</p>}
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-800">Student Name</label>
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => {
                    setNewName(e.target.value);
                    setCreateErrors((p) => ({ ...p, name: undefined }));
                  }}
                  placeholder="Full name"
                  className="mt-1 h-9 w-full rounded-md border border-zinc-300 px-3 text-xs focus:border-zinc-900 focus:outline-none"
                />
                {createErrors.name && <p className="mt-1 text-xs text-red-600">{createErrors.name}</p>}
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-800">Initial Password</label>
                <div className="relative mt-1">
                  <input
                    type={showNewPassword ? 'text' : 'password'}
                    value={newPassword}
                    onChange={(e) => {
                      setNewPassword(e.target.value);
                      setCreateErrors((p) => ({ ...p, password: undefined }));
                    }}
                    placeholder="Minimum 12 characters"
                    minLength={12}
                    className="h-9 w-full rounded-md border border-zinc-300 pr-9 pl-3 text-xs focus:border-zinc-900 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword((v) => !v)}
                    className="absolute top-1/2 right-2.5 -translate-y-1/2 text-zinc-400 hover:text-zinc-700"
                  >
                    {showNewPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  </button>
                </div>
                {createErrors.password && <p className="mt-1 text-xs text-red-600">{createErrors.password}</p>}
              </div>
              <div className="flex justify-end gap-2 border-t border-zinc-100 pt-3">
                <button type="button" onClick={() => setCreateOpen(false)} className="rounded-md border border-zinc-300 px-3 py-1.5 text-xs font-medium text-zinc-700">
                  Cancel
                </button>
                <button type="submit" className="rounded-md bg-yellow-400 px-3.5 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-yellow-300">
                  Create Student
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirm Disable / Enable from table */}
      <ConfirmDialog
        open={Boolean(statusTarget)}
        title={statusTarget?.accountStatus === 'Active' ? `Disable ${statusTarget.studentName}?` : `Enable ${statusTarget?.studentName}?`}
        description={
          statusTarget?.accountStatus === 'Active'
            ? `Disabling ${statusTarget.studentId} prevents student sign-in while preserving saved responses.`
            : `Enabling ${statusTarget?.studentId} restores student sign-in access.`
        }
        confirmLabel={statusTarget?.accountStatus === 'Active' ? 'Disable Account' : 'Enable Account'}
        variant={statusTarget?.accountStatus === 'Active' ? 'danger' : 'primary'}
        onCancel={() => setStatusTarget(null)}
        onConfirm={() => {
          if (statusTarget) onToggleAccountStatus(statusTarget.studentId);
          setStatusTarget(null);
        }}
      />

      {/* Reset password from table */}
      {resetTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-lg border border-zinc-200 bg-white p-5 shadow-xl">
            <div className="flex items-start justify-between border-b border-zinc-100 pb-3">
              <div>
                <h3 className="font-display text-sm font-semibold text-zinc-950">Reset Student Password</h3>
                <p className="mt-0.5 text-xs text-zinc-500">{resetTarget.studentName} ({resetTarget.studentId})</p>
              </div>
              <button type="button" onClick={closeResetDialog} disabled={resetDialog.isSubmitting} className="p-1 text-zinc-400 hover:text-zinc-700 disabled:opacity-50">
                <X className="h-4 w-4" />
              </button>
            </div>
            {resetDialog.temporaryPassword ? (
              <div className="mt-4 space-y-4">
                <p className="text-xs text-zinc-700">
                  Share this temporary password securely with the student. It is shown only once, and they must change it after signing in.
                </p>
                <div>
                  <label htmlFor="temporary-student-password" className="block text-xs font-semibold text-zinc-800">
                    Temporary password
                  </label>
                  <input
                    id="temporary-student-password"
                    type="text"
                    readOnly
                    value={resetDialog.temporaryPassword}
                    className="mt-1 h-9 w-full rounded-md border border-zinc-300 px-3 font-mono text-sm focus:outline-none"
                  />
                </div>
                {resetDialog.error && <p role="alert" className="text-xs text-red-600">{resetDialog.error}</p>}
                <div className="flex justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopyTemporaryPassword()}
                    className="inline-flex items-center gap-1.5 rounded-md border border-zinc-300 px-3 py-1.5 text-xs font-medium text-zinc-700"
                  >
                    {resetDialog.copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    {resetDialog.copied ? 'Copied' : 'Copy password'}
                  </button>
                  <button type="button" onClick={closeResetDialog} className="rounded-md bg-yellow-400 px-3.5 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-yellow-300">
                    Done
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleResetSubmit} className="mt-4 space-y-4">
                <p className="text-xs text-zinc-700">
                  A secure temporary password will be generated. The student will be required to change it after signing in.
                </p>
                {resetDialog.error && <p role="alert" className="text-xs text-red-600">{resetDialog.error}</p>}
                <div className="flex justify-end gap-2">
                  <button type="button" onClick={closeResetDialog} disabled={resetDialog.isSubmitting} className="rounded-md border border-zinc-300 px-3 py-1.5 text-xs font-medium text-zinc-700 disabled:opacity-50">
                    Cancel
                  </button>
                  <button type="submit" disabled={resetDialog.isSubmitting} className="rounded-md bg-yellow-400 px-3.5 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-yellow-300 disabled:opacity-50">
                    {resetDialog.isSubmitting ? 'Generating…' : 'Generate Temporary Password'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
