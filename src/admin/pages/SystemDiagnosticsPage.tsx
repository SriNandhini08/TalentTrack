import React, { useMemo, useState } from 'react';
import { Database, RotateCcw, ShieldCheck } from 'lucide-react';
import type {
  DiagnosticErrorCategory,
  DiagnosticErrorEvent,
  DiagnosticMonitorItem,
  DiagnosticSeverity,
  TableViewState,
} from '../types';
import { StatusIndicator } from '../components/ui/StatusIndicator';
import { TableEmptyState, TableErrorState, TableSkeleton } from '../components/ui/TableStates';

interface SystemDiagnosticsPageProps {
  tableViewState: TableViewState;
  monitors: DiagnosticMonitorItem[];
  errors: DiagnosticErrorEvent[];
  globalSearch?: string;
  onCheckDatabaseConnectivity: () => void;
  onExecuteErrorAction: (errorId: string, action: DiagnosticErrorEvent['supportedAction']) => void;
  onMarkInvestigated: (errorId: string) => void;
  onResetTableState: () => void;
}

type ErrorFilter = 'all' | 'critical' | 'warning' | 'info' | 'resolved';

function monitorTone(state: DiagnosticMonitorItem['integrationState']) {
  if (state === 'Operational') return 'positive' as const;
  if (state === 'Degraded') return 'warning' as const;
  if (state === 'Unavailable') return 'negative' as const;
  return 'disconnected' as const;
}

function severityTone(sev: DiagnosticSeverity) {
  if (sev === 'Critical') return 'negative' as const;
  if (sev === 'Warning') return 'warning' as const;
  return 'neutral' as const;
}

export const SystemDiagnosticsPage: React.FC<SystemDiagnosticsPageProps> = ({
  tableViewState,
  monitors,
  errors,
  globalSearch = '',
  onCheckDatabaseConnectivity,
  onExecuteErrorAction,
  onMarkInvestigated,
  onResetTableState,
}) => {
  const [statusFilter, setStatusFilter] = useState<ErrorFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<'All' | DiagnosticErrorCategory>('All');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [expandedErrorId, setExpandedErrorId] = useState<string | null>(null);

  const filteredErrors = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    return errors.filter((err) => {
      if (categoryFilter !== 'All' && err.category !== categoryFilter) return false;
      if (statusFilter === 'critical' && (err.severity !== 'Critical' || err.resolutionStatus === 'Resolved')) return false;
      if (statusFilter === 'warning' && (err.severity !== 'Warning' || err.resolutionStatus === 'Resolved')) return false;
      if (statusFilter === 'info' && (err.severity !== 'Info' || err.resolutionStatus === 'Resolved')) return false;
      if (statusFilter === 'resolved' && err.resolutionStatus !== 'Resolved') return false;
      const eventDate = err.occurredAt.slice(0, 10);
      if (fromDate && eventDate < fromDate) return false;
      if (toDate && eventDate > toDate) return false;
      if (q) {
        const hit =
          err.errorId.toLowerCase().includes(q) ||
          err.explanation.toLowerCase().includes(q) ||
          err.affectedService.toLowerCase().includes(q) ||
          (err.affectedStudentId && err.affectedStudentId.toLowerCase().includes(q)) ||
          (err.affectedAttemptId && err.affectedAttemptId.toLowerCase().includes(q));
        if (!hit) return false;
      }
      return true;
    });
  }, [errors, statusFilter, categoryFilter, fromDate, toDate, globalSearch]);

  return (
    <div className="space-y-5">
      {/* Operational Health Row */}
      <section className="overflow-hidden rounded-xl border border-zinc-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 px-5 py-3.5">
          <div>
            <h2 className="font-display text-sm font-semibold text-zinc-950">
              Platform Operational Health
            </h2>
            <p className="text-xs text-zinc-500">
              Backend/API, Neon database, Authentication, Assessment submission, Answer persistence, Career mapping, and Report generation
            </p>
          </div>
          <button
            type="button"
            onClick={onCheckDatabaseConnectivity}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-[#FAD02C] px-3.5 text-xs font-semibold text-zinc-950 hover:bg-[#E5B800]"
          >
            <Database className="h-3.5 w-3.5" />
            <span>Check Database Connectivity</span>
          </button>
        </div>

        <div className="grid grid-cols-1 divide-y divide-zinc-100 sm:grid-cols-2 sm:divide-x lg:grid-cols-4 xl:grid-cols-7 xl:divide-y-0">
          {monitors.map((m) => (
            <div key={m.id} className="p-3.5">
              <p className="text-xs font-semibold text-zinc-950">{m.area}</p>
              <div className="mt-2">
                <StatusIndicator label={m.integrationState} tone={monitorTone(m.integrationState)} />
              </div>
              <p className="mt-2 font-mono text-[10px] text-zinc-400 tabular-nums">
                {m.lastChecked ?? 'Not connected'}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Compact Error Table */}
      <section className="overflow-hidden rounded-xl border border-zinc-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 px-5 py-3.5">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'all', label: 'All Errors' },
                { id: 'critical', label: 'Critical' },
                { id: 'warning', label: 'Warning' },
                { id: 'info', label: 'Info' },
                { id: 'resolved', label: 'Resolved' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-medium ${
                  statusFilter === tab.id
                    ? 'bg-[#FAD02C] font-semibold text-zinc-950'
                    : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200/70'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="sr-only" htmlFor="diagnostic-event-type">Event type</label>
            <select
              id="diagnostic-event-type"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as 'All' | DiagnosticErrorCategory)}
              className="h-8 rounded-lg border border-zinc-200 bg-white px-2.5 text-xs text-zinc-700"
            >
              <option value="All">All Event Types</option>
              <option value="Authentication">Authentication</option>
              <option value="Assessment">Assessment</option>
              <option value="Assessment answer saving">Answer saving</option>
              <option value="Assessment submission">Submission</option>
              <option value="Assessment processing">Processing</option>
              <option value="Session recovery">Recovery</option>
              <option value="Database">Database</option>
              <option value="Report generation">Report generation</option>
              <option value="API">API</option>
            </select>
            <label className="sr-only" htmlFor="diagnostic-from-date">From date</label>
            <input id="diagnostic-from-date" type="date" value={fromDate} onChange={event => setFromDate(event.target.value)} className="h-8 rounded-lg border border-zinc-200 px-2 text-xs" />
            <label className="sr-only" htmlFor="diagnostic-to-date">To date</label>
            <input id="diagnostic-to-date" type="date" value={toDate} onChange={event => setToDate(event.target.value)} className="h-8 rounded-lg border border-zinc-200 px-2 text-xs" />
          </div>
        </div>

        {tableViewState === 'loading' ? (
          <table className="w-full border-collapse text-left text-xs">
            <TableSkeleton columns={8} rows={4} />
          </table>
        ) : tableViewState === 'error' ? (
          <TableErrorState
            description="Failed to query system error table."
            onRetry={onResetTableState}
          />
        ) : filteredErrors.length === 0 ? (
          <TableEmptyState
            title={
              errors.length === 0
                ? 'No diagnostic events recorded'
                : 'No errors match active filters'
            }
            description={
              errors.length === 0
                ? 'Authentication, assessment, database, and report events will appear here if a problem is detected.'
                : 'Adjust severity, category, or search filters.'
            }
            actionLabel={errors.length === 0 ? undefined : 'Reset Filters'}
            onAction={errors.length === 0 ? undefined : () => {
              setStatusFilter('all');
              setCategoryFilter('All');
              setFromDate('');
              setToDate('');
            }}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-zinc-200 bg-zinc-50 text-[11px] font-semibold text-zinc-500">
                  <th className="px-3.5 py-2.5">Error ID</th>
                  <th className="px-3.5 py-2.5">Timestamp</th>
                  <th className="px-3.5 py-2.5">Affected Student / Attempt</th>
                  <th className="px-3.5 py-2.5">Service</th>
                  <th className="px-3.5 py-2.5">Severity</th>
                  <th className="px-3.5 py-2.5">Description</th>
                  <th className="px-3.5 py-2.5">Suggested Resolution</th>
                  <th className="px-3.5 py-2.5">Status</th>
                  <th className="px-3.5 py-2.5 text-right">Troubleshooting</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {filteredErrors.map((err) => {
                  const isExpanded = expandedErrorId === err.errorId;
                  return (
                    <React.Fragment key={err.errorId}>
                      <tr
                        onClick={() => setExpandedErrorId(isExpanded ? null : err.errorId)}
                        className="cursor-pointer hover:bg-zinc-50/80"
                      >
                        <td className="px-3.5 py-3 font-mono font-semibold text-zinc-950 tabular-nums whitespace-nowrap">
                          {err.errorId}
                        </td>
                        <td className="px-3.5 py-3 font-mono text-[11px] text-zinc-500 tabular-nums whitespace-nowrap">
                          {err.timestamp}
                        </td>
                        <td className="px-3.5 py-3 font-mono text-[11px] text-zinc-800 tabular-nums whitespace-nowrap">
                          {err.affectedStudentId ?? 'System'}
                          {err.affectedAttemptId ? ` · ${err.affectedAttemptId}` : ''}
                        </td>
                        <td className="px-3.5 py-3 font-medium text-zinc-900 whitespace-nowrap">
                          {err.affectedService}
                        </td>
                        <td className="px-3.5 py-3 whitespace-nowrap">
                          <StatusIndicator label={err.severity} tone={severityTone(err.severity)} />
                        </td>
                        <td className="max-w-[220px] px-3.5 py-3 text-zinc-700">
                          {err.explanation}
                        </td>
                        <td className="max-w-[220px] px-3.5 py-3 text-zinc-600">
                          {err.suggestedResolution}
                        </td>
                        <td className="px-3.5 py-3 whitespace-nowrap">
                          <StatusIndicator
                            label={err.resolutionStatus}
                            tone={
                              err.resolutionStatus === 'Resolved'
                                ? 'positive'
                                : err.resolutionStatus === 'Investigating'
                                  ? 'warning'
                                  : 'negative'
                            }
                          />
                        </td>
                        <td
                          className="px-3.5 py-3 text-right whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="inline-flex items-center gap-1.5">
                            {err.supportedAction && err.resolutionStatus !== 'Resolved' && (
                              <button
                                type="button"
                                onClick={() => onExecuteErrorAction(err.errorId, err.supportedAction)}
                                className="inline-flex items-center gap-1 rounded-md bg-[#FAD02C] px-2.5 py-1 text-[11px] font-semibold text-zinc-950 hover:bg-[#E5B800]"
                              >
                                <RotateCcw className="h-3 w-3" />
                                <span>
                                  {err.supportedAction === 'retry-report'
                                    ? 'Retry Report'
                                    : err.supportedAction === 'retry-processing'
                                      ? 'Retry Processing'
                                      : err.supportedAction === 'resume-assessment'
                                        ? 'Inspect / Resume'
                                        : err.supportedAction === 'inspect-session'
                                          ? 'Inspect Student'
                                          : 'Check DB'}
                                </span>
                              </button>
                            )}
                            {err.resolutionStatus === 'Open' && (
                              <button
                                type="button"
                                onClick={() => onMarkInvestigated(err.errorId)}
                                className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-white px-2 py-1 text-[11px] font-medium text-zinc-700 hover:bg-zinc-50"
                              >
                                <ShieldCheck className="h-3 w-3" />
                                <span>Investigate</span>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                      {isExpanded && (
                        <tr className="bg-zinc-50/70">
                          <td colSpan={9} className="px-5 py-3 text-xs">
                            <span className="font-semibold text-zinc-800">Sanitized Technical Detail: </span>
                            <span className="font-mono text-[11px] text-zinc-700">
                              {err.technicalSummary}
                            </span>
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
      </section>
    </div>
  );
};
