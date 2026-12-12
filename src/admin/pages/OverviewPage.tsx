import React, { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  FileWarning,
  Users,
} from 'lucide-react';
import type {
  ActivityEventRow,
  AdminNavSection,
  AttentionItem,
  LiveSessionRecord,
  ReportManagementRecord,
  StudentOperationalRecord,
  TableViewState,
  WorkspaceDataMode,
} from '../types';
import { StatusIndicator } from '../components/ui/StatusIndicator';
import { TableEmptyState, TableErrorState, TableSkeleton } from '../components/ui/TableStates';

interface OverviewPageProps {
  dataMode: WorkspaceDataMode;
  tableViewState: TableViewState;
  summary: { totalStudents: number; activeStudents: number; completedAssessments: number; pendingReports: number };
  students: StudentOperationalRecord[];
  liveSessions: LiveSessionRecord[];
  reports: ReportManagementRecord[];
  activityFeed: ActivityEventRow[];
  attentionItems: AttentionItem[];
  onNavigate: (section: AdminNavSection) => void;
  onSelectStudent: (studentId: string) => void;
  onResetTableState: () => void;
}

export const OverviewPage: React.FC<OverviewPageProps> = ({
  dataMode,
  tableViewState,
  summary,
  students,
  liveSessions,
  reports,
  activityFeed,
  attentionItems,
  onNavigate,
  onSelectStudent,
  onResetTableState,
}) => {
  const [hoveredBucket, setHoveredBucket] = useState<string | null>(null);
  const activityBuckets = Array.from({ length: 5 }, (_, index) => {
    const bucketStart = new Date(Date.now() - (4 - index) * 60 * 60 * 1000);
    const bucketEnd = new Date(bucketStart.getTime() + 60 * 60 * 1000);
    const bucketEvents = activityFeed.filter(event => {
      const eventTime = new Date(event.timestamp).getTime();
      return eventTime >= bucketStart.getTime() && eventTime < bucketEnd.getTime();
    });
    return {
      label: bucketStart.toLocaleTimeString([], { hour: '2-digit' }),
      started: bucketEvents.filter(event => event.eventType === 'Assessment started').length,
      completed: bucketEvents.filter(event => event.eventType === 'Assessment submitted').length,
      interrupted: bucketEvents.filter(event => event.eventType === 'Assessment interrupted').length,
    };
  });
  const maxBar = Math.max(1, ...activityBuckets.flatMap(bucket => [bucket.started, bucket.completed, bucket.interrupted]));

  const summaryPanels: Array<{
    label: string;
    value: string;
    subtext: string;
    Icon: React.ComponentType<{ className?: string }>;
    target: AdminNavSection;
  }> = [
    {
      label: 'Total Students',
      value: String(summary.totalStudents),
      subtext: `${summary.activeStudents} active accounts`,
      Icon: Users,
      target: 'students',
    },
    {
      label: 'Currently Active',
      value: String(liveSessions.filter(s => s.assessmentStatus === 'In progress').length),
      subtext: 'Active assessment sessions',
      Icon: Activity,
      target: 'live-monitoring',
    },
    {
      label: 'Assessments Completed',
      value: String(summary.completedAssessments),
      subtext: 'Scored assessment attempts',
      Icon: CheckCircle2,
      target: 'students',
    },
    {
      label: 'Reports Pending',
      value: String(summary.pendingReports),
      subtext: 'Generating or failed reports',
      Icon: FileWarning,
      target: 'reports',
    },
  ];

  // Donut breakdown values
  const donutCompleted = students.filter((s) => s.assessmentStatus === 'Completed').length;
  const donutInProgress = students.filter((s) => s.assessmentStatus === 'In progress').length;
  const donutInterrupted = students.filter(
    (s) => s.assessmentStatus === 'Interrupted' || s.assessmentStatus === 'Failed',
  ).length;
  const donutTotal = donutCompleted + donutInProgress + donutInterrupted;

  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const completedArc = donutTotal > 0 ? (donutCompleted / donutTotal) * circumference : 0;
  const inProgressArc = donutTotal > 0 ? (donutInProgress / donutTotal) * circumference : 0;
  const interruptedArc = donutTotal > 0 ? (donutInterrupted / donutTotal) * circumference : 0;

  return (
    <div className="space-y-5">
      {/* 4-Column Compact Yellow Summary Panels (Reference Layout) */}
      <section aria-label="Key Operational Metrics" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {summaryPanels.map(({ label, value, subtext, Icon, target }) => (
          <button
            key={label}
            type="button"
            onClick={() => onNavigate(target)}
            className="flex items-start justify-between rounded-xl border border-[#E5B800] bg-[#FAD02C] p-4 text-left transition-colors hover:bg-[#F3C614] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-950"
          >
            <div>
              <p className="text-xs font-medium text-zinc-900">{label}</p>
              <p className="mt-2 font-display text-2xl font-bold tracking-tight text-zinc-950 tabular-nums">
                {tableViewState === 'loading' ? '…' : value}
              </p>
              <p className="mt-1 text-[11px] text-zinc-800">{subtext}</p>
            </div>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#E5B600] text-zinc-950">
              <Icon className="h-4 w-4" aria-hidden="true" />
            </span>
          </button>
        ))}
      </section>

      {/* Row 2: Panel 1 (Assessment Activity Bar Chart) + Panel 2 (Assessment Status Donut) */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Panel 1: Assessment Activity */}
        <section className="rounded-xl border border-zinc-200 bg-white p-5 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-sm font-semibold text-zinc-950">
                Assessment Activity
              </h2>
              <p className="text-xs text-zinc-500">
                Started, completed, and interrupted assessments over recent windows
              </p>
            </div>
            <div className="flex items-center gap-4 text-[11px] font-medium text-zinc-700">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-[#FAD02C]" />
                Started
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-[#D99B00]" />
                Completed
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-zinc-900" />
                Interrupted
              </span>
            </div>
          </div>

          {tableViewState === 'loading' ? (
            <div className="mt-6 h-48 animate-pulse rounded-lg bg-zinc-100" />
          ) : tableViewState === 'error' ? (
            <TableErrorState
              description="Unable to load assessment activity time series."
              onRetry={onResetTableState}
            />
          ) : activityFeed.length === 0 ? (
            <TableEmptyState
              title="No assessment activity yet"
              description="Student assessment events will appear here as students use the platform."
            />
          ) : (
            <div className="mt-5">
              <div className="grid h-44 grid-cols-5 items-end gap-4 border-b border-zinc-200 px-2 pt-4 pb-2">
                {activityBuckets.map((bucket) => {
                  const isHovered = hoveredBucket === bucket.label;
                  return (
                    <div
                      key={bucket.label}
                      onMouseEnter={() => setHoveredBucket(bucket.label)}
                      onMouseLeave={() => setHoveredBucket(null)}
                      className="relative flex h-full flex-col items-center justify-end"
                    >
                      {isHovered && (
                        <div className="absolute -top-7 z-10 whitespace-nowrap rounded bg-zinc-950 px-2 py-0.5 font-mono text-[10px] text-white tabular-nums">
                          S:{bucket.started} · C:{bucket.completed} · I:{bucket.interrupted}
                        </div>
                      )}
                      <div className="flex h-full items-end gap-1.5">
                        <div
                          className="w-3.5 rounded-t bg-[#FAD02C] transition-opacity"
                          style={{ height: `${Math.max(6, (bucket.started / maxBar) * 100)}%` }}
                          title={`Started: ${bucket.started}`}
                        />
                        <div
                          className="w-3.5 rounded-t bg-[#D99B00]"
                          style={{ height: `${Math.max(4, (bucket.completed / maxBar) * 100)}%` }}
                          title={`Completed: ${bucket.completed}`}
                        />
                        <div
                          className="w-3.5 rounded-t bg-zinc-900"
                          style={{ height: `${Math.max(4, (bucket.interrupted / maxBar) * 100)}%` }}
                          title={`Interrupted: ${bucket.interrupted}`}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="mt-2 grid grid-cols-5 px-2 text-center font-mono text-[11px] text-zinc-500 tabular-nums">
                {activityBuckets.map((b) => (
                  <span key={b.label}>{b.label}</span>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* Panel 2: Assessment Status Donut Chart */}
        <section className="rounded-xl border border-zinc-200 bg-white p-5 lg:col-span-5">
          <div>
            <h2 className="font-display text-sm font-semibold text-zinc-950">
              Assessment Status
            </h2>
            <p className="text-xs text-zinc-500">
              Distribution of completed, in-progress, and interrupted attempts
            </p>
          </div>

          {tableViewState === 'loading' ? (
            <div className="mt-6 h-48 animate-pulse rounded-lg bg-zinc-100" />
          ) : tableViewState === 'error' ? (
            <TableErrorState
              description="Unable to compute assessment status distribution."
              onRetry={onResetTableState}
            />
          ) : (
            <div className="mt-5 flex flex-col items-center justify-around gap-6 sm:flex-row">
              <div className="relative flex h-40 w-40 items-center justify-center">
                <svg viewBox="0 0 140 140" className="h-40 w-40 -rotate-90" aria-label="Assessment status distribution chart">
                  <circle
                    cx="70"
                    cy="70"
                    r={radius}
                    fill="none"
                    stroke="#F4F4F5"
                    strokeWidth="18"
                  />
                  {completedArc > 0 && (
                    <circle
                      cx="70"
                      cy="70"
                      r={radius}
                      fill="none"
                      stroke="#FAD02C"
                      strokeWidth="18"
                      strokeDasharray={`${completedArc} ${circumference}`}
                      strokeDashoffset={0}
                    />
                  )}
                  {inProgressArc > 0 && (
                    <circle
                      cx="70"
                      cy="70"
                      r={radius}
                      fill="none"
                      stroke="#D99B00"
                      strokeWidth="18"
                      strokeDasharray={`${inProgressArc} ${circumference}`}
                      strokeDashoffset={-completedArc}
                    />
                  )}
                  {interruptedArc > 0 && (
                    <circle
                      cx="70"
                      cy="70"
                      r={radius}
                      fill="none"
                      stroke="#18181B"
                      strokeWidth="18"
                      strokeDasharray={`${interruptedArc} ${circumference}`}
                      strokeDashoffset={-(completedArc + inProgressArc)}
                    />
                  )}
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="font-display text-2xl font-bold text-zinc-950 tabular-nums">
                    {donutTotal}
                  </span>
                  <span className="text-[11px] font-medium text-zinc-500">Total</span>
                </div>
              </div>

              <div className="w-full max-w-[190px] space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-2 text-zinc-700">
                    <span className="h-2.5 w-2.5 rounded-xs bg-[#FAD02C]" />
                    Completed
                  </span>
                  <span className="font-mono font-semibold text-zinc-950 tabular-nums">
                    {donutCompleted}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-2 text-zinc-700">
                    <span className="h-2.5 w-2.5 rounded-xs bg-[#D99B00]" />
                    In Progress
                  </span>
                  <span className="font-mono font-semibold text-zinc-950 tabular-nums">
                    {donutInProgress}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-2 text-zinc-700">
                    <span className="h-2.5 w-2.5 rounded-xs bg-zinc-900" />
                    Interrupted / Failed
                  </span>
                  <span className="font-mono font-semibold text-zinc-950 tabular-nums">
                    {donutInterrupted}
                  </span>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Row 3: Panel 3 (Recent Student Activity) + Panel 4 (Attention Required) */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Panel 3: Recent Student Activity */}
        <section className="overflow-hidden rounded-xl border border-zinc-200 bg-white lg:col-span-7">
          <div className="flex items-center justify-between border-b border-zinc-100 px-5 py-3.5">
            <div>
              <h2 className="font-display text-sm font-semibold text-zinc-950">
                Recent Student Activity
              </h2>
              <p className="text-xs text-zinc-500">
                Chronological student logins, module completions, and report events
              </p>
            </div>
            <Clock className="h-4 w-4 text-zinc-400" aria-hidden="true" />
          </div>

          {tableViewState === 'loading' ? (
            <table className="w-full border-collapse text-left text-xs">
              <TableSkeleton columns={4} rows={4} />
            </table>
          ) : tableViewState === 'error' ? (
            <TableErrorState
              description="Failed to load recent student events."
              onRetry={onResetTableState}
            />
          ) : activityFeed.length === 0 ? (
            <TableEmptyState
              title="No recent student activity"
              description="Student login, assessment, and report activity will appear here as students use the platform."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-zinc-100 bg-zinc-50 text-[11px] font-semibold text-zinc-500">
                    <th className="px-4 py-2.5">Student ID</th>
                    <th className="px-4 py-2.5">Event Type</th>
                    <th className="px-4 py-2.5">Timestamp</th>
                    <th className="px-4 py-2.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {activityFeed.slice(0, 6).map((ev) => (
                    <tr
                      key={ev.id}
                      onClick={() => onSelectStudent(ev.studentId)}
                      className="cursor-pointer transition-colors hover:bg-zinc-50"
                    >
                      <td className="px-4 py-2.5 font-mono font-medium text-zinc-900 tabular-nums whitespace-nowrap">
                        {ev.studentId}
                      </td>
                      <td className="px-4 py-2.5 font-medium text-zinc-800 whitespace-nowrap">
                        {ev.eventType}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[11px] text-zinc-500 tabular-nums whitespace-nowrap">
                        {ev.timestamp}
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <StatusIndicator
                          label={ev.eventType === 'Assessment interrupted' ? 'Interrupted' : 'Recorded'}
                          tone={ev.eventType === 'Assessment interrupted' ? 'negative' : 'positive'}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Panel 4: Attention Required */}
        <section className="overflow-hidden rounded-xl border border-zinc-200 bg-white lg:col-span-5">
          <div className="flex items-center justify-between border-b border-zinc-100 px-5 py-3.5">
            <div>
              <h2 className="font-display text-sm font-semibold text-zinc-950">
                Attention Required
              </h2>
              <p className="text-xs text-zinc-500">
                Issues needing administrator intervention
              </p>
            </div>
            {attentionItems.length > 0 && (
              <span className="rounded bg-[#FAD02C] px-2 py-0.5 font-mono text-[11px] font-bold text-zinc-950 tabular-nums">
                {attentionItems.length}
              </span>
            )}
          </div>

          {tableViewState === 'loading' ? (
            <table className="w-full border-collapse text-left text-xs">
              <TableSkeleton columns={2} rows={3} />
            </table>
          ) : tableViewState === 'error' ? (
            <TableErrorState
              description="Unable to load operational attention queue."
              onRetry={onResetTableState}
            />
          ) : attentionItems.length === 0 ? (
            <TableEmptyState
              title="No issues requiring attention"
              description={
                dataMode === 'live'
                  ? 'No open diagnostics or recovery items were returned by the backend.'
                  : 'Operational alerts are unavailable until the backend connection is restored.'
              }
            />
          ) : (
            <div className="divide-y divide-zinc-100">
              {attentionItems.map((item) => (
                <div key={item.id} className="space-y-2 p-4">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-red-700">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                      <span>{item.category}</span>
                    </span>
                    <span className="font-mono text-[11px] text-zinc-500 tabular-nums">
                      {item.studentId ?? 'System'}
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed text-zinc-700">{item.summary}</p>
                  <button
                    type="button"
                    onClick={() => onNavigate(item.targetSection)}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#FAD02C] px-3 py-1.5 text-[11px] font-semibold text-zinc-950 hover:bg-[#E5B800]"
                  >
                    <span>{item.actionLabel}</span>
                    <ArrowRight className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
