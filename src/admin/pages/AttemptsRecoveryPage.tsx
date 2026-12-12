import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Lock,
  RotateCcw,
  ShieldCheck,
  X,
} from 'lucide-react';
import { ATTEMPT_POLICY } from '../config/talentTrackModules';
import type {
  InterruptedAttemptRecord,
  StudentOperationalRecord,
  TableViewState,
} from '../types';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { StatusIndicator } from '../components/ui/StatusIndicator';
import { TableEmptyState, TableErrorState, TableSkeleton } from '../components/ui/TableStates';

interface AttemptsRecoveryPageProps {
  tableViewState: TableViewState;
  students: StudentOperationalRecord[];
  interruptedAttempts: InterruptedAttemptRecord[];
  onAuthorizeAdditionalAttempt: (studentId: string, reason: string) => void;
  onAllowResume: (attemptId: string, reason: string) => void;
  onRetryFailedProcessing: (attemptId: string) => void;
  onMarkInvestigation: (attemptId: string) => void;
  onResetTableState: () => void;
}

export const AttemptsRecoveryPage: React.FC<AttemptsRecoveryPageProps> = ({
  tableViewState,
  students,
  interruptedAttempts,
  onAuthorizeAdditionalAttempt,
  onAllowResume,
  onRetryFailedProcessing,
  onMarkInvestigation,
  onResetTableState,
}) => {
  const [activeTab, setActiveTab] = useState<'recovery' | 'attempts'>('recovery');
  const [expandedLogsId, setExpandedLogsId] = useState<string | null>(null);
  const [resumeReason, setResumeReason] = useState('');
  const [resumeReasonError, setResumeReasonError] = useState('');

  // Authorize Additional Attempt Modal
  const [authTarget, setAuthTarget] = useState<StudentOperationalRecord | null>(null);
  const [authReason, setAuthReason] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);

  // Recovery Confirmation Dialog
  const [recoveryConfirm, setRecoveryConfirm] = useState<{
    action: 'resume' | 'retry' | 'investigate';
    record: InterruptedAttemptRecord;
  } | null>(null);

  const openAuthForStudentId = (studentId: string) => {
    const found = students.find((s) => s.studentId === studentId);
    if (!found) return;
    setAuthTarget(found);
    setAuthReason('');
    setAuthError(null);
  };

  const handleAuthSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!authTarget) return;
    if (authTarget.attemptsAllowed >= ATTEMPT_POLICY.MAX_ALLOWED_ATTEMPTS) return;
    if (authReason.trim().length < 10) {
      setAuthError('Please record a clear reason (minimum 10 characters).');
      return;
    }
    onAuthorizeAdditionalAttempt(authTarget.studentId, authReason.trim());
    setAuthTarget(null);
  };

  const handleConfirmRecovery = () => {
    if (!recoveryConfirm) return;
    const { action, record } = recoveryConfirm;
    if (action === 'resume') {
      if (resumeReason.trim().length < 10 || resumeReason.trim().length > 500) {
        setResumeReasonError('Enter an authorization reason between 10 and 500 characters.');
        return;
      }
      onAllowResume(record.attemptId, resumeReason.trim());
    }
    if (action === 'retry') onRetryFailedProcessing(record.attemptId);
    if (action === 'investigate') onMarkInvestigation(record.attemptId);
    setRecoveryConfirm(null);
  };

  return (
    <div className="space-y-5">
      {/* Policy Banner */}
      <div className="flex flex-col justify-between gap-2 rounded-xl border border-zinc-200 bg-white px-4 py-3 text-xs sm:flex-row sm:items-center">
        <div className="flex items-center gap-2 text-zinc-800">
          <Lock className="h-3.5 w-3.5 text-zinc-600" />
          <span>
            <strong>Attempt Policy:</strong> Default <strong>{ATTEMPT_POLICY.DEFAULT_ALLOWED_ATTEMPTS}</strong> attempt per student · Maximum{' '}
            <strong>{ATTEMPT_POLICY.MAX_ALLOWED_ATTEMPTS}</strong> attempts · Additional attempts require explicit administrator authorization.
          </span>
        </div>
        <span className="text-zinc-500">Saved answers are never overwritten silently.</span>
      </div>

      {/* Section Tabs */}
      <div className="flex gap-1 border-b border-zinc-200">
        <button
          type="button"
          onClick={() => setActiveTab('recovery')}
          className={`border-b-2 px-4 py-2 text-xs font-semibold transition-colors ${
            activeTab === 'recovery'
              ? 'border-zinc-950 text-zinc-950'
              : 'border-transparent text-zinc-500 hover:text-zinc-900'
          }`}
        >
          Interrupted Assessments & Resume Recovery ({interruptedAttempts.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('attempts')}
          className={`border-b-2 px-4 py-2 text-xs font-semibold transition-colors ${
            activeTab === 'attempts'
              ? 'border-zinc-950 text-zinc-950'
              : 'border-transparent text-zinc-500 hover:text-zinc-900'
          }`}
        >
          Student Attempt Control Ledger ({students.length})
        </button>
      </div>

      {/* TAB 1: INTERRUPTED ASSESSMENT & RESUME MANAGEMENT */}
      {activeTab === 'recovery' && (
        <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white">
          {tableViewState === 'loading' ? (
            <table className="w-full border-collapse text-left text-xs">
              <TableSkeleton columns={7} rows={4} />
            </table>
          ) : tableViewState === 'error' ? (
            <TableErrorState
              description="Unable to query interrupted attempts and saved response checkpoints."
              onRetry={onResetTableState}
            />
          ) : interruptedAttempts.length === 0 ? (
            <TableEmptyState
              title="No interrupted or stuck assessments"
              description="Stale in-progress assessments will appear here when action is needed."
            />
          ) : (
            <div className="divide-y divide-zinc-200">
              {interruptedAttempts.map((item) => {
                const student = students.find((s) => s.studentId === item.studentId);
                const canAuthMore =
                  student && student.attemptsAllowed < ATTEMPT_POLICY.MAX_ALLOWED_ATTEMPTS;
                const logsOpen = expandedLogsId === item.attemptId;

                return (
                  <div key={item.attemptId} className="p-4">
                    <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-mono font-semibold text-zinc-950 tabular-nums">
                            {item.studentId}
                          </span>
                          <span className="font-semibold text-zinc-900">{item.studentName}</span>
                          <span className="text-zinc-300">·</span>
                          <span className="font-mono text-zinc-600 tabular-nums">
                            {item.attemptId}
                          </span>
                          <span className="text-zinc-300">·</span>
                          <StatusIndicator
                            label={item.recoveryStatus}
                            tone={
                              item.recoveryStatus === 'Resume enabled' ||
                              item.recoveryStatus === 'Processing retried'
                                ? 'positive'
                                : item.recoveryStatus === 'Processing pending'
                                  ? 'warning'
                                : item.recoveryStatus === 'Marked for investigation'
                                  ? 'warning'
                                  : 'negative'
                            }
                          />
                        </div>

                        <div className="grid grid-cols-1 gap-x-6 gap-y-2 text-xs sm:grid-cols-2 lg:grid-cols-4">
                          <div>
                            <span className="text-zinc-500">Last Completed Module</span>
                            <p className="font-medium text-zinc-900">{item.lastCompletedModule}</p>
                          </div>
                          <div>
                            <span className="text-zinc-500">Current Module</span>
                            <p className="font-medium text-zinc-900">{item.currentModule}</p>
                          </div>
                          <div>
                            <span className="text-zinc-500">Last Saved Response</span>
                            <p className="font-mono text-[11px] text-zinc-800 tabular-nums">
                              {item.lastSavedResponseTime ?? 'None'}
                            </p>
                          </div>
                          <div>
                            <span className="text-zinc-500">Last Activity Time</span>
                            <p className="font-mono text-[11px] text-zinc-800 tabular-nums">
                              {item.lastActivityTime}
                            </p>
                          </div>
                          <div>
                            <span className="text-zinc-500">Interruption Reason</span>
                            <p className="font-medium text-red-700">{item.interruptionReason}</p>
                          </div>
                          <div>
                            <span className="text-zinc-500">Saved Progress Status</span>
                            <p className="font-medium text-zinc-900">{item.savedProgressStatus}</p>
                          </div>
                          {item.canRetryProcessing && (
                            <>
                              <div>
                                <span className="text-zinc-500">Failed Processing Stage</span>
                                <p className="font-medium text-red-700">{item.processingFailureStage ?? 'Unknown'}</p>
                              </div>
                              <div>
                                <span className="text-zinc-500">Safe Error Code / Retries</span>
                                <p className="font-mono text-zinc-800">
                                  {item.processingErrorCode ?? 'unknown'} · {item.processingRetryCount}
                                </p>
                              </div>
                            </>
                          )}
                          <div>
                            <span className="text-zinc-500">Resume Eligibility</span>
                            <p className="font-medium text-zinc-900">{item.resumeEligibility}</p>
                          </div>
                        </div>
                      </div>

                      {/* Controlled Administrator Recovery Actions */}
                      <div className="flex shrink-0 flex-wrap items-center gap-2 lg:max-w-xs lg:justify-end">
                        {item.resumeEligibility === 'Eligible' && (
                          <button
                            type="button"
                            onClick={() => {
                              setResumeReason('');
                              setResumeReasonError('');
                              setRecoveryConfirm({ action: 'resume', record: item });
                            }}
                            className="rounded bg-[#FAD02C] px-3 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-yellow-300"
                          >
                            Allow Student to Resume
                          </button>
                        )}
                        {item.canRetryProcessing && (
                          <button
                            type="button"
                            onClick={() => setRecoveryConfirm({ action: 'retry', record: item })}
                            className="inline-flex items-center gap-1 rounded bg-zinc-950 px-3 py-1.5 text-xs font-semibold text-yellow-400 hover:bg-zinc-800"
                          >
                            <RotateCcw className="h-3 w-3" />
                            <span>{item.processingFailureStage === 'awaiting_processing' ? 'Run Pending Processing' : 'Retry Failed Processing'}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setRecoveryConfirm({ action: 'investigate', record: item })}
                          className="rounded border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                        >
                          Mark for Investigation
                        </button>
                        {canAuthMore && (
                          <button
                            type="button"
                            onClick={() => openAuthForStudentId(item.studentId)}
                            className="rounded border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-800 hover:bg-zinc-50"
                          >
                            Authorize Additional Attempt
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setExpandedLogsId(logsOpen ? null : item.attemptId)}
                          className="inline-flex items-center gap-1 rounded border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100"
                        >
                          {logsOpen ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
                          <span>Interruption Logs ({item.logs.length})</span>
                        </button>
                      </div>
                    </div>

                    {logsOpen && (
                      <div className="mt-3 rounded-md border border-zinc-200 bg-zinc-50 p-3">
                        <h4 className="mb-2 text-[11px] font-semibold text-zinc-700">
                          Interruption & Checkpoint Logs ({item.attemptId})
                        </h4>
                        <div className="divide-y divide-zinc-200/80 text-xs">
                          {item.logs.map((log) => (
                            <div key={log.id} className="flex flex-col gap-1 py-1.5 sm:flex-row sm:items-center sm:gap-4">
                              <span className="w-40 shrink-0 font-mono text-[11px] text-zinc-500 tabular-nums">
                                {log.timestamp}
                              </span>
                              <span className="flex-1 text-zinc-800">{log.event}</span>
                              <span className="font-mono text-[11px] text-zinc-600">
                                {log.savedCheckpoint}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: ATTEMPT CONTROL LEDGER */}
      {activeTab === 'attempts' && (
        <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white">
          {tableViewState === 'loading' ? (
            <table className="w-full border-collapse text-left text-xs">
              <TableSkeleton columns={8} rows={5} />
            </table>
          ) : tableViewState === 'error' ? (
            <TableErrorState
              description="Unable to load student attempt allowances."
              onRetry={onResetTableState}
            />
          ) : students.length === 0 ? (
            <TableEmptyState
              title="No attempt records loaded"
              description="Attempt allowances and authorizations will appear here when student accounts exist."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-zinc-200 bg-zinc-50 text-[11px] font-semibold text-zinc-500">
                    <th className="px-4 py-2.5">Student ID</th>
                    <th className="px-4 py-2.5">Student Name</th>
                    <th className="px-4 py-2.5">Allowed</th>
                    <th className="px-4 py-2.5">Used</th>
                    <th className="px-4 py-2.5">Remaining</th>
                    <th className="px-4 py-2.5">Latest Authorization Reason</th>
                    <th className="px-4 py-2.5">Authorized By / Date</th>
                    <th className="px-4 py-2.5 text-right">Policy Control</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {students.map((s) => {
                    const remaining = Math.max(0, s.attemptsAllowed - s.attemptsUsed);
                    const latestAuth = s.attemptAuthorizations[s.attemptAuthorizations.length - 1];
                    const canAuthorize = s.attemptsAllowed < ATTEMPT_POLICY.MAX_ALLOWED_ATTEMPTS;

                    return (
                      <tr key={s.studentId} className="hover:bg-zinc-50/80">
                        <td className="px-4 py-3 font-mono font-medium text-zinc-900 tabular-nums whitespace-nowrap">
                          {s.studentId}
                        </td>
                        <td className="px-4 py-3 font-medium text-zinc-950 whitespace-nowrap">
                          {s.studentName}
                        </td>
                        <td className="px-4 py-3 font-mono text-zinc-900 tabular-nums">
                          {s.attemptsAllowed} / {ATTEMPT_POLICY.MAX_ALLOWED_ATTEMPTS}
                        </td>
                        <td className="px-4 py-3 font-mono text-zinc-700 tabular-nums">
                          {s.attemptsUsed}
                        </td>
                        <td className="px-4 py-3 font-mono font-semibold text-zinc-900 tabular-nums">
                          {remaining}
                        </td>
                        <td className="max-w-[260px] px-4 py-3 text-zinc-600">
                          {latestAuth ? latestAuth.reason : 'Default 1-attempt allocation'}
                        </td>
                        <td className="px-4 py-3 text-[11px] text-zinc-600 whitespace-nowrap">
                          {latestAuth ? (
                            <div>
                              <span className="font-medium text-zinc-800">{latestAuth.authorizedBy}</span>
                              <div className="font-mono text-zinc-500 tabular-nums">
                                {latestAuth.authorizedAt}
                              </div>
                            </div>
                          ) : (
                            'System default'
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            disabled={!canAuthorize}
                            onClick={() => openAuthForStudentId(s.studentId)}
                            className={`whitespace-nowrap rounded px-2.5 py-1 text-[11px] font-semibold ${
                              canAuthorize
                                ? 'bg-[#FAD02C] text-zinc-950 hover:bg-yellow-300'
                                : 'cursor-not-allowed border border-zinc-200 bg-zinc-100 text-zinc-400'
                            }`}
                          >
                            {canAuthorize ? 'Authorize Additional Attempt' : 'Max 5 Reached'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Authorize Additional Attempt Confirmation Dialog */}
      {authTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-lg border border-zinc-200 bg-white p-5 shadow-xl">
            <div className="flex items-start justify-between border-b border-zinc-100 pb-3">
              <div>
                <h2 className="font-display text-sm font-semibold text-zinc-950">
                  Authorize Additional Attempt
                </h2>
                <p className="mt-0.5 text-xs text-zinc-500">
                  Explicitly overrides the 1-attempt default policy (capped at 5 total attempts).
                </p>
              </div>
              <button type="button" onClick={() => setAuthTarget(null)} className="p-1 text-zinc-400 hover:text-zinc-700">
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleAuthSubmit} className="mt-4 space-y-4">
              <div className="grid grid-cols-3 gap-2 rounded-md border border-zinc-200 bg-zinc-50 p-3 text-xs">
                <div>
                  <span className="text-zinc-500">Student ID</span>
                  <p className="font-mono font-semibold text-zinc-950 tabular-nums">
                    {authTarget.studentId}
                  </p>
                </div>
                <div>
                  <span className="text-zinc-500">Current Allowed</span>
                  <p className="font-mono font-semibold text-zinc-950 tabular-nums">
                    {authTarget.attemptsAllowed} (Used: {authTarget.attemptsUsed})
                  </p>
                </div>
                <div>
                  <span className="text-zinc-500">New Allowed</span>
                  <p className="font-mono font-bold text-zinc-950 tabular-nums">
                    {authTarget.attemptsAllowed + 1} of {ATTEMPT_POLICY.MAX_ALLOWED_ATTEMPTS}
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
                    setAuthError(null);
                  }}
                  placeholder="Enter verified operational justification (e.g., device failure before checkpoint)..."
                  className="mt-1 w-full rounded-md border border-zinc-300 p-2.5 text-xs focus:border-zinc-900 focus:outline-none"
                />
                {authError && <p className="mt-1 text-xs text-red-600">{authError}</p>}
              </div>

              <div className="flex justify-end gap-2 border-t border-zinc-100 pt-3">
                <button type="button" onClick={() => setAuthTarget(null)} className="rounded-md border border-zinc-300 px-3 py-1.5 text-xs font-medium text-zinc-700">
                  Cancel
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-md bg-yellow-400 px-3.5 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-yellow-300"
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span>Confirm Authorization</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Controlled Recovery Action Confirmation */}
      <ConfirmDialog
        open={Boolean(recoveryConfirm)}
        title={
          recoveryConfirm?.action === 'resume'
            ? `Allow ${recoveryConfirm.record.studentName} to resume ${recoveryConfirm.record.attemptId}?`
            : recoveryConfirm?.action === 'retry'
              ? `Safely retry processing for ${recoveryConfirm.record.attemptId}?`
              : `Mark ${recoveryConfirm?.record.attemptId} for investigation?`
        }
        description={
          recoveryConfirm?.action === 'resume'
            ? `The student will resume at ${recoveryConfirm.record.currentModule} from the last saved checkpoint (${recoveryConfirm.record.lastSavedResponseTime}). Existing saved answers will be preserved and never overwritten.`
            : recoveryConfirm?.action === 'retry'
              ? `This triggers an idempotent retry using the already-saved Module 5 submission. Duplicate assessment results will not be created.`
              : `Flags ${recoveryConfirm?.record.attemptId} for administrator review without modifying or deleting any saved student answers.`
        }
        confirmLabel={
          recoveryConfirm?.action === 'resume'
            ? 'Enable Safe Resume'
            : recoveryConfirm?.action === 'retry'
              ? 'Retry Processing'
              : 'Mark for Investigation'
        }
        onCancel={() => setRecoveryConfirm(null)}
        onConfirm={handleConfirmRecovery}
      >
        {recoveryConfirm?.action === 'resume' && (
          <div className="mt-4">
            <label htmlFor="resume-authorization-reason" className="block text-xs font-semibold text-zinc-800">
              Authorization reason
            </label>
            <textarea
              id="resume-authorization-reason"
              rows={3}
              maxLength={500}
              value={resumeReason}
              onChange={event => {
                setResumeReason(event.target.value);
                setResumeReasonError('');
              }}
              className="mt-1 w-full rounded-md border border-zinc-300 p-2.5 text-xs focus:border-zinc-900 focus:outline-none"
            />
            {resumeReasonError && <p role="alert" className="mt-1 text-xs text-red-600">{resumeReasonError}</p>}
          </div>
        )}
      </ConfirmDialog>
    </div>
  );
};
