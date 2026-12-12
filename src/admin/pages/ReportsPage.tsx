import React, { useMemo, useState } from 'react';
import { Download, Eye, RotateCcw, X } from 'lucide-react';
import type {
  ReportManagementRecord,
  TableViewState,
} from '../types';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { StatusIndicator } from '../components/ui/StatusIndicator';
import { TableEmptyState, TableErrorState, TableSkeleton } from '../components/ui/TableStates';

interface ReportsPageProps {
  tableViewState: TableViewState;
  reports: ReportManagementRecord[];
  globalSearch?: string;
  initialStudentFilter?: string | null;
  onClearInitialFilter?: () => void;
  onRetryReportGeneration: (recordId: string) => void;
  onDownloadReport: (recordId: string) => void;
  onViewReport: (recordId: string) => void;
  onResetTableState: () => void;
}

export const ReportsPage: React.FC<ReportsPageProps> = ({
  tableViewState,
  reports,
  globalSearch = '',
  initialStudentFilter,
  onClearInitialFilter,
  onRetryReportGeneration,
  onDownloadReport,
  onViewReport,
  onResetTableState,
}) => {
  const [localSearch, setLocalSearch] = useState(initialStudentFilter ?? '');
  const [internalPreviewId, setInternalPreviewId] = useState<string | null>(null);
  const [retryTarget, setRetryTarget] = useState<ReportManagementRecord | null>(null);

  React.useEffect(() => {
    if (initialStudentFilter) {
      setLocalSearch(initialStudentFilter);
      onClearInitialFilter?.();
    }
  }, [initialStudentFilter, onClearInitialFilter]);

  const effectiveQuery = (localSearch || globalSearch).trim().toLowerCase();

  const filteredReports = useMemo(() => {
    return reports.filter(
      (r) =>
        effectiveQuery === '' ||
        r.studentId.toLowerCase().includes(effectiveQuery) ||
        r.studentName.toLowerCase().includes(effectiveQuery) ||
        r.attemptId.toLowerCase().includes(effectiveQuery),
    );
  }, [reports, effectiveQuery]);

  const internalRecord = useMemo(
    () => reports.find((r) => r.recordId === internalPreviewId) ?? null,
    [reports, internalPreviewId],
  );

  return (
    <div className="space-y-6">
      {/* Section 1: Student-Facing PDF Reports */}
      <section className="overflow-hidden rounded-xl border border-zinc-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 px-5 py-3.5">
          <div>
            <h2 className="font-display text-sm font-semibold text-zinc-950">
              1. Student-Facing PDF Reports
            </h2>
            <p className="text-xs text-zinc-500">
              Exact personalized PDF report generated and delivered to each student
            </p>
          </div>
          {localSearch && (
            <button
              type="button"
              onClick={() => setLocalSearch('')}
              className="text-xs font-medium text-zinc-600 underline hover:text-zinc-950"
            >
              Clear filter ({localSearch})
            </button>
          )}
        </div>

        {tableViewState === 'loading' ? (
          <table className="w-full border-collapse text-left text-xs">
            <TableSkeleton columns={6} rows={4} />
          </table>
        ) : tableViewState === 'error' ? (
          <TableErrorState
            description="Unable to load student-facing PDF report records."
            onRetry={onResetTableState}
          />
        ) : filteredReports.length === 0 ? (
          <TableEmptyState
            title="No student PDF reports available"
            description="Generated student PDF reports and their status will appear here."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-zinc-200 bg-zinc-50 text-[11px] font-semibold text-zinc-500">
                  <th className="px-4 py-2.5">Student ID</th>
                  <th className="px-4 py-2.5">Student Name</th>
                  <th className="px-4 py-2.5">Attempt</th>
                  <th className="px-4 py-2.5">Generation Date</th>
                  <th className="px-4 py-2.5">Delivery Status</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {filteredReports.map((rpt) => (
                  <tr key={rpt.recordId} className="hover:bg-zinc-50/80">
                    <td className="px-4 py-3 font-mono font-medium text-zinc-900 tabular-nums whitespace-nowrap">
                      {rpt.studentId}
                    </td>
                    <td className="px-4 py-3 font-medium text-zinc-950 whitespace-nowrap">
                      {rpt.studentName}
                    </td>
                    <td className="px-4 py-3 font-mono text-zinc-600 tabular-nums whitespace-nowrap">
                      {rpt.attemptId}
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-zinc-600 tabular-nums whitespace-nowrap">
                      {rpt.reportGenerationDate ?? '—'}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <StatusIndicator
                        label={rpt.deliveryStatus}
                        tone={
                          rpt.deliveryStatus === 'Delivered'
                            ? 'positive'
                            : rpt.deliveryStatus === 'Failed'
                              ? 'negative'
                              : rpt.deliveryStatus === 'Pending delivery'
                                ? 'progress'
                                : 'neutral'
                        }
                      />
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onViewReport(rpt.recordId)}
                          disabled={rpt.deliveryStatus !== 'Delivered'}
                          className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-medium text-zinc-800 hover:bg-zinc-50"
                        >
                          <Eye className="h-3 w-3" />
                          <span>View PDF</span>
                        </button>
                        {rpt.deliveryStatus === 'Delivered' && rpt.studentPdfFileName && (
                          <button
                            type="button"
                            onClick={() => onDownloadReport(rpt.recordId)}
                            className="inline-flex items-center gap-1 rounded-md bg-[#FAD02C] px-2.5 py-1 text-[11px] font-semibold text-zinc-950 hover:bg-[#E5B800]"
                          >
                            <Download className="h-3 w-3" />
                            <span>Download</span>
                          </button>
                        )}
                        {rpt.reportGenerationStatus === 'Failed' && (
                          <button
                            type="button"
                            onClick={() => setRetryTarget(rpt)}
                            className="inline-flex items-center gap-1 rounded-md bg-zinc-950 px-2.5 py-1 text-[11px] font-semibold text-[#FAD02C] hover:bg-zinc-800"
                          >
                            <RotateCcw className="h-3 w-3" />
                            <span>Retry</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Section 2: Internal Assessment Results */}
      <section className="overflow-hidden rounded-xl border border-zinc-200 bg-white">
        <div className="border-b border-zinc-200 px-5 py-3.5">
          <h2 className="font-display text-sm font-semibold text-zinc-950">
            2. Internal Assessment Results (Read-Only Engine Output)
          </h2>
          <p className="text-xs text-zinc-500">
            Module-wise scores, feature scores, career mapping results, top five career recommendations, match scores, and processing status
          </p>
        </div>

        {tableViewState === 'loading' ? (
          <table className="w-full border-collapse text-left text-xs">
            <TableSkeleton columns={6} rows={4} />
          </table>
        ) : tableViewState === 'error' ? (
          <TableErrorState
            description="Unable to load internal career mapping results."
            onRetry={onResetTableState}
          />
        ) : filteredReports.length === 0 ? (
          <TableEmptyState
            title="No internal assessment results available"
            description="Internal module scores, feature dimensions, and top five career match scores appear here."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-zinc-200 bg-zinc-50 text-[11px] font-semibold text-zinc-500">
                  <th className="px-4 py-2.5">Student ID</th>
                  <th className="px-4 py-2.5">Attempt</th>
                  <th className="px-4 py-2.5">Top Career Match (#1)</th>
                  <th className="px-4 py-2.5">Match Score</th>
                  <th className="px-4 py-2.5">Processing Status</th>
                  <th className="px-4 py-2.5 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {filteredReports.map((rpt) => {
                  const top = rpt.careerRecommendations[0];
                  return (
                    <tr key={`int-${rpt.recordId}`} className="hover:bg-zinc-50/80">
                      <td className="px-4 py-3 font-mono font-medium text-zinc-900 tabular-nums whitespace-nowrap">
                        {rpt.studentId}
                      </td>
                      <td className="px-4 py-3 font-mono text-zinc-600 tabular-nums whitespace-nowrap">
                        {rpt.attemptId}
                      </td>
                      <td className="px-4 py-3 font-medium text-zinc-950">
                        {top ? `${top.careerTitle} (${top.domain})` : '—'}
                      </td>
                      <td className="px-4 py-3 font-mono font-semibold text-zinc-950 tabular-nums">
                        {top ? `${top.matchScore}%` : '—'}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <StatusIndicator
                          label={rpt.processingStatus}
                          tone={rpt.processingStatus === 'Completed' ? 'positive' : 'progress'}
                        />
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setInternalPreviewId(rpt.recordId)}
                          className="rounded-md bg-[#FAD02C] px-3 py-1 text-[11px] font-semibold text-zinc-950 hover:bg-[#E5B800]"
                        >
                          Inspect Scores & Top 5
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Modal: Internal Assessment Results */}
      {internalRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 p-4" role="dialog" aria-modal="true">
          <div className="max-h-[85vh] w-full max-w-3xl overflow-y-auto rounded-xl border border-zinc-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between border-b border-zinc-200 pb-3">
              <div>
                <p className="font-mono text-[11px] text-zinc-500">
                  {internalRecord.studentId} · {internalRecord.attemptId} · Processing: {internalRecord.processingStatus}
                </p>
                <h3 className="font-display text-base font-bold text-zinc-950">
                  Internal Assessment Results — {internalRecord.studentName}
                </h3>
              </div>
              <button type="button" onClick={() => setInternalPreviewId(null)} className="p-1 text-zinc-400 hover:text-zinc-800">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-5 text-xs">
              <div>
                <h4 className="mb-2 font-semibold text-zinc-950">Module-Wise Scores</h4>
                <table className="w-full border-collapse rounded-lg border border-zinc-200 text-left">
                  <thead>
                    <tr className="border-b border-zinc-200 bg-zinc-50 text-[11px] text-zinc-500">
                      <th className="px-3 py-2">Module</th>
                      <th className="px-3 py-2">Score</th>
                      <th className="px-3 py-2">Band</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {internalRecord.moduleScores.map((m) => (
                      <tr key={m.moduleNumber}>
                        <td className="px-3 py-2 font-medium text-zinc-900">0{m.moduleNumber}. {m.moduleName}</td>
                        <td className="px-3 py-2 font-mono font-semibold tabular-nums">{m.rawScore}</td>
                        <td className="px-3 py-2 text-zinc-600">{m.percentileOrBand}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div>
                <h4 className="mb-2 font-semibold text-zinc-950">Feature Scores</h4>
                <table className="w-full border-collapse rounded-lg border border-zinc-200 text-left">
                  <thead>
                    <tr className="border-b border-zinc-200 bg-zinc-50 text-[11px] text-zinc-500">
                      <th className="px-3 py-2">Feature / Dimension</th>
                      <th className="px-3 py-2">Score</th>
                      <th className="px-3 py-2">Notes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {internalRecord.dimensionScores.map((d) => (
                      <tr key={d.dimension}>
                        <td className="px-3 py-2 font-medium text-zinc-900">{d.dimension}</td>
                        <td className="px-3 py-2 font-mono font-semibold tabular-nums">{d.score} / {d.maxScore}</td>
                        <td className="px-3 py-2 text-zinc-600">{d.interpretation}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div>
                <h4 className="mb-2 font-semibold text-zinc-950">Top Five Career Recommendations & Match Scores</h4>
                <div className="divide-y divide-zinc-100 rounded-lg border border-zinc-200">
                  {internalRecord.careerRecommendations.map((r) => (
                    <div key={r.rank} className="flex items-start justify-between gap-4 px-3.5 py-2.5">
                      <div>
                        <p className="font-semibold text-zinc-950">#{r.rank} {r.careerTitle}</p>
                        <p className="mt-0.5 text-zinc-600">{r.explanation}</p>
                      </div>
                      <span className="shrink-0 font-mono font-bold text-zinc-950 tabular-nums">
                        {r.matchScore}%
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(retryTarget)}
        title={`Retry PDF generation for ${retryTarget?.studentName}?`}
        description={`Regenerates the student-facing PDF for ${retryTarget?.attemptId} from existing career mapping results.`}
        confirmLabel="Retry PDF Generation"
        onCancel={() => setRetryTarget(null)}
        onConfirm={() => {
          if (retryTarget) onRetryReportGeneration(retryTarget.recordId);
          setRetryTarget(null);
        }}
      />
    </div>
  );
};
