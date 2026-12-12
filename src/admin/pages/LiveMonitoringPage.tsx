import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Search } from 'lucide-react';
import type {
  LiveSessionRecord,
  OperationalAssessmentStatus,
  TableViewState,
} from '../types';
import { StatusIndicator } from '../components/ui/StatusIndicator';
import { TableEmptyState, TableErrorState, TableSkeleton } from '../components/ui/TableStates';

interface LiveMonitoringPageProps {
  tableViewState: TableViewState;
  sessions: LiveSessionRecord[];
  globalSearch?: string;
  onNavigateToRecovery: () => void;
  onResetTableState: () => void;
}

type LiveFilter =
  | 'all'
  | 'active'
  | 'interrupted'
  | 'inactive'
  | 'completed'
  | 'failed';

function statusTone(status: OperationalAssessmentStatus) {
  if (status === 'Completed' || status === 'Submitted') return 'positive' as const;
  if (status === 'Failed' || status === 'Interrupted') return 'negative' as const;
  if (
    status === 'In progress' ||
    status === 'Processing' ||
    status === 'Resume available' ||
    status === 'Module completed'
  ) {
    return 'progress' as const;
  }
  return 'neutral' as const;
}

export const LiveMonitoringPage: React.FC<LiveMonitoringPageProps> = ({
  tableViewState,
  sessions,
  globalSearch = '',
  onNavigateToRecovery,
  onResetTableState,
}) => {
  const [filter, setFilter] = useState<LiveFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedAttemptId, setExpandedAttemptId] = useState<string | null>(null);

  const filteredSessions = useMemo(() => {
    const q = (searchQuery || globalSearch).trim().toLowerCase();
    return sessions.filter((s) => {
      const matchSearch =
        q === '' ||
        s.studentId.toLowerCase().includes(q) ||
        s.studentName.toLowerCase().includes(q) ||
        s.attemptId.toLowerCase().includes(q);
      if (!matchSearch) return false;

      if (filter === 'active') return s.connectionStatus === 'Connected' && s.assessmentStatus === 'In progress';
      if (filter === 'interrupted') return s.assessmentStatus === 'Interrupted' || s.assessmentStatus === 'Resume available';
      if (filter === 'inactive') return s.connectionStatus === 'Idle' || s.connectionStatus === 'Disconnected' || s.connectionStatus === 'Session expired';
      if (filter === 'completed') return s.assessmentStatus === 'Completed' || s.assessmentStatus === 'Submitted';
      if (filter === 'failed') return s.assessmentStatus === 'Failed';
      return true;
    });
  }, [sessions, filter, searchQuery]);

  const filterButtons: Array<{ id: LiveFilter; label: string }> = [
    { id: 'all', label: 'All Sessions' },
    { id: 'active', label: 'Currently Active' },
    { id: 'interrupted', label: 'Interrupted' },
    { id: 'inactive', label: 'Inactive Sessions' },
    { id: 'completed', label: 'Completed' },
    { id: 'failed', label: 'Failed' },
  ];

  return (
    <div className="space-y-4">
      {/* Filters & Search Toolbar */}
      <div className="flex flex-col justify-between gap-3 rounded-lg border border-zinc-200 bg-white p-3.5 lg:flex-row lg:items-center">
        <div className="flex flex-wrap gap-1.5">
          {filterButtons.map((btn) => (
            <button
              key={btn.id}
              type="button"
              onClick={() => setFilter(btn.id)}
              className={`whitespace-nowrap rounded px-2.5 py-1.5 text-xs font-medium transition-colors ${
                filter === btn.id
                  ? 'bg-zinc-950 text-yellow-400'
                  : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200/70'
              }`}
            >
              {btn.label}
            </button>
          ))}
        </div>

        <div className="relative min-w-[220px] lg:w-64">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search Student ID or name..."
            className="h-8 w-full rounded-md border border-zinc-300 bg-white pr-3 pl-8 text-xs focus:border-zinc-900 focus:outline-none"
          />
        </div>
      </div>

      {/* Live Monitoring Table */}
      <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white">
        {tableViewState === 'loading' ? (
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-zinc-200 bg-zinc-50 text-[11px] font-semibold text-zinc-500">
                <th className="px-3 py-2.5">Student</th>
                <th className="px-3 py-2.5">Login / Start</th>
                <th className="px-3 py-2.5">Current Module</th>
                <th className="px-3 py-2.5">Completed</th>
                <th className="px-3 py-2.5">Module / Total Time</th>
                <th className="px-3 py-2.5">Last Activity</th>
                <th className="px-3 py-2.5">Session</th>
                <th className="px-3 py-2.5">Status</th>
              </tr>
            </thead>
            <TableSkeleton columns={8} rows={5} />
          </table>
        ) : tableViewState === 'error' ? (
          <TableErrorState
            description="Unable to poll live student assessment sessions from backend."
            onRetry={onResetTableState}
          />
        ) : filteredSessions.length === 0 ? (
          <TableEmptyState
            title={
              sessions.length === 0
                ? 'No live assessment sessions available'
                : 'No sessions match this filter'
            }
            description={
              sessions.length === 0
                ? 'There are no active assessment sessions.'
                : 'Switch session filter or clear the search field.'
            }
            actionLabel={sessions.length === 0 ? undefined : 'Show All Sessions'}
            onAction={sessions.length === 0 ? undefined : () => {
              setFilter('all');
              setSearchQuery('');
            }}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-zinc-200 bg-zinc-50 text-[11px] font-semibold text-zinc-500">
                  <th className="w-8 px-3 py-2.5" aria-label="Expand row" />
                  <th className="px-3 py-2.5">Student ID / Name</th>
                  <th className="px-3 py-2.5">Login Time</th>
                  <th className="px-3 py-2.5">Assessment Start</th>
                  <th className="px-3 py-2.5">Current Module</th>
                  <th className="px-3 py-2.5">Done</th>
                  <th className="px-3 py-2.5">Mod / Total</th>
                  <th className="px-3 py-2.5">Last Activity</th>
                  <th className="px-3 py-2.5">Session</th>
                  <th className="px-3 py-2.5">Assessment Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {filteredSessions.map((session) => {
                  const expanded = expandedAttemptId === session.attemptId;
                  return (
                    <React.Fragment key={session.attemptId}>
                      <tr
                        onClick={() =>
                          setExpandedAttemptId(expanded ? null : session.attemptId)
                        }
                        className={`cursor-pointer transition-colors hover:bg-zinc-50 ${
                          expanded ? 'bg-yellow-50/40' : ''
                        }`}
                      >
                        <td className="px-3 py-3 text-zinc-500">
                          {expanded ? (
                            <ChevronDown className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronRight className="h-3.5 w-3.5" />
                          )}
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap">
                          <div className="font-mono font-medium text-zinc-900 tabular-nums">
                            {session.studentId}
                          </div>
                          <div className="text-[11px] text-zinc-600">{session.studentName}</div>
                        </td>
                        <td className="px-3 py-3 font-mono text-[11px] text-zinc-600 tabular-nums whitespace-nowrap">
                          {session.loginTime}
                        </td>
                        <td className="px-3 py-3 font-mono text-[11px] text-zinc-600 tabular-nums whitespace-nowrap">
                          {session.assessmentStartTime ?? '—'}
                        </td>
                        <td className="px-3 py-3 font-medium text-zinc-900 whitespace-nowrap">
                          {session.currentModule}
                        </td>
                        <td className="px-3 py-3 font-mono text-zinc-800 tabular-nums whitespace-nowrap">
                          {session.modulesCompleted}/5
                        </td>
                        <td className="px-3 py-3 font-mono text-[11px] text-zinc-700 tabular-nums whitespace-nowrap">
                          {session.timeOnCurrentModuleMinutes}m / {session.totalElapsedMinutes}m
                        </td>
                        <td className="px-3 py-3 font-mono text-[11px] text-zinc-600 tabular-nums whitespace-nowrap">
                          {session.lastActivityTimestamp}
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap">
                          <StatusIndicator
                            label={session.connectionStatus}
                            tone={
                              session.connectionStatus === 'Connected'
                                ? 'positive'
                                : session.connectionStatus === 'Disconnected' ||
                                    session.connectionStatus === 'Session expired'
                                  ? 'negative'
                                  : session.connectionStatus === 'Idle'
                                    ? 'warning'
                                    : 'neutral'
                            }
                          />
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap">
                          <StatusIndicator
                            label={session.assessmentStatus}
                            tone={statusTone(session.assessmentStatus)}
                          />
                        </td>
                      </tr>

                      {expanded && (
                        <tr className="bg-zinc-50/70">
                          <td colSpan={10} className="border-t border-zinc-200 px-6 py-4">
                            <div className="space-y-4">
                              {/* Diagnostic Checklist for Interruption & Resume Safety */}
                              <div className="grid grid-cols-1 gap-3 rounded-md border border-zinc-200 bg-white p-3.5 text-xs sm:grid-cols-2 lg:grid-cols-5">
                                <div>
                                  <span className="text-zinc-500">Module at Interruption / Active</span>
                                  <p className="mt-0.5 font-semibold text-zinc-950">
                                    {session.currentModule}
                                  </p>
                                </div>
                                <div>
                                  <span className="text-zinc-500">Time Spent on Module</span>
                                  <p className="mt-0.5 font-mono font-semibold text-zinc-950 tabular-nums">
                                    {session.timeOnCurrentModuleMinutes} min
                                  </p>
                                </div>
                                <div>
                                  <span className="text-zinc-500">Answers Saved</span>
                                  <p className="mt-0.5 font-semibold text-zinc-950">
                                    {session.answersSaved}
                                  </p>
                                </div>
                                <div>
                                  <span className="text-zinc-500">Last Activity Recorded</span>
                                  <p className="mt-0.5 font-semibold text-zinc-950">
                                    {session.lastActivityRecorded ? 'Yes' : 'No'}
                                  </p>
                                </div>
                                <div>
                                  <span className="text-zinc-500">Safe Resume Eligibility</span>
                                  <p
                                    className={`mt-0.5 font-semibold ${
                                      session.canSafelyResume ? 'text-emerald-700' : 'text-zinc-700'
                                    }`}
                                  >
                                    {session.canSafelyResume ? 'Eligible to Resume' : 'Not Eligible / Complete'}
                                  </p>
                                </div>
                              </div>

                              {session.interruptionSummary && (
                                <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs text-amber-950">
                                  <span>{session.interruptionSummary}</span>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onNavigateToRecovery();
                                    }}
                                    className="rounded bg-zinc-950 px-2.5 py-1 text-[11px] font-semibold text-yellow-400 hover:bg-zinc-800"
                                  >
                                    Open in Attempts & Recovery →
                                  </button>
                                </div>
                              )}

                              {/* Visual 5-Module Timeline */}
                              <div>
                                <h4 className="mb-2 text-xs font-semibold text-zinc-900">
                                  Five-Module Timeline ({session.attemptId})
                                </h4>
                                <div className="grid grid-cols-1 gap-2 sm:grid-cols-5">
                                  {session.modules.map((mod) => (
                                    <div
                                      key={mod.moduleNumber}
                                      className={`rounded-md border p-2.5 text-xs ${
                                        mod.status === 'Completed'
                                          ? 'border-zinc-200 bg-white'
                                          : mod.status === 'Interrupted'
                                            ? 'border-red-300 bg-red-50/70'
                                            : mod.status === 'In progress'
                                              ? 'border-yellow-400 bg-yellow-50/60'
                                              : 'border-zinc-200 bg-zinc-100/60'
                                      }`}
                                    >
                                      <div className="flex items-center justify-between">
                                        <span className="font-mono text-[10px] font-semibold text-zinc-500">
                                          MODULE 0{mod.moduleNumber}
                                        </span>
                                        <span className="font-mono text-[10px] text-zinc-700 tabular-nums">
                                          {mod.timeTakenMinutes !== null ? `${mod.timeTakenMinutes}m` : '—'}
                                        </span>
                                      </div>
                                      <p className="mt-1 truncate font-medium text-zinc-950" title={mod.moduleName}>
                                        {mod.moduleName}
                                      </p>
                                      <p className="mt-1 text-[11px] text-zinc-600">{mod.status}</p>
                                      <p className="mt-1 font-mono text-[10px] text-zinc-500 tabular-nums">
                                        {mod.startTime ? mod.startTime.slice(11) : '—'} →{' '}
                                        {mod.completionTime ? mod.completionTime.slice(11) : '—'}
                                      </p>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
