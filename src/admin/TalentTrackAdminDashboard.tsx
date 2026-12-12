import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AdminLayout } from './components/AdminLayout';
import { ConfirmDialog } from './components/ui/ConfirmDialog';
import { FeedbackToastStack } from './components/ui/FeedbackToast';
import { AttemptsRecoveryPage } from './pages/AttemptsRecoveryPage';
import { LiveMonitoringPage } from './pages/LiveMonitoringPage';
import { OverviewPage } from './pages/OverviewPage';
import { ReportsPage } from './pages/ReportsPage';
import { SettingsPage } from './pages/SettingsPage';
import { StudentsPage } from './pages/StudentsPage';
import { SystemDiagnosticsPage } from './pages/SystemDiagnosticsPage';
import type {
  ActivityEventRow,
  AdminNavSection,
  AdminProfile,
  AttentionItem,
  DiagnosticErrorEvent,
  DiagnosticMonitorItem,
  FeedbackMessage,
  InterruptedAttemptRecord,
  LiveSessionRecord,
  ModuleProgressRecord,
  ReportManagementRecord,
  StudentOperationalRecord,
  TableViewState,
  WorkspaceDataMode,
} from './types';
import { DashboardData, AuthenticatedUser, apiService } from '../services/apiService';

const MODULE_ORDER = ['interest', 'skills', 'personality', 'adaptability', 'soft-skills'] as const;
const MODULE_NAMES: Record<(typeof MODULE_ORDER)[number], string> = {
  interest: 'Interest Assessment',
  skills: 'Skills & Aptitude',
  personality: 'Personality Assessment',
  adaptability: 'Adaptability Assessment',
  'soft-skills': 'Working with People',
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function records(value: unknown): Record<string, unknown>[] {
  let parsed = value;
  if (typeof parsed === 'string') {
    try {
      parsed = JSON.parse(parsed) as unknown;
    } catch {
      return [];
    }
  }
  return Array.isArray(parsed) ? parsed.filter(isRecord) : [];
}

export function workspaceDataModeFor(tableViewState: TableViewState): WorkspaceDataMode {
  if (tableViewState === 'normal') return 'live';
  return tableViewState === 'loading' ? 'loading' : 'awaiting-integration';
}

function isoDate(value: unknown): string | null {
  if (typeof value !== 'string' && !(value instanceof Date)) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function displayDate(value: unknown): string | null {
  const date = isoDate(value);
  return date ? new Date(date).toLocaleString() : null;
}

function elapsedMinutes(start: unknown, end: unknown = new Date().toISOString()): number | null {
  const startTime = isoDate(start);
  const endTime = isoDate(end);
  if (!startTime || !endTime) return null;
  return Math.max(0, Math.round((new Date(endTime).getTime() - new Date(startTime).getTime()) / 60_000));
}

function moduleRecords(value: unknown): ModuleProgressRecord[] {
  return records(value).flatMap(record => {
    const code = record.moduleCode;
    if (typeof code !== 'string' || !MODULE_ORDER.includes(code as (typeof MODULE_ORDER)[number])) return [];
    const moduleCode = code as (typeof MODULE_ORDER)[number];
    const moduleNumber = (MODULE_ORDER.indexOf(moduleCode) + 1) as 1 | 2 | 3 | 4 | 5;
    const status = record.status === 'completed'
      ? 'Completed'
      : record.status === 'in_progress'
        ? 'In progress'
        : 'Not started';
    const answered = typeof record.answersSaved === 'number' ? record.answersSaved : 0;
    const answersSaved = status === 'Not started'
      ? 'Not started'
      : answered >= 30
        ? 'Saved'
        : answered > 0
          ? 'Partial'
          : 'Unsaved';
    const startedAt = isoDate(record.startedAt);
    const completedAt = isoDate(record.completedAt);
    const durationMs = typeof record.durationMs === 'number' ? record.durationMs : null;
    return [{
      moduleNumber,
      moduleName: MODULE_NAMES[moduleCode],
      startTime: displayDate(startedAt),
      completionTime: displayDate(completedAt),
      timeTakenMinutes: durationMs !== null
        ? Math.round(durationMs / 60_000)
        : startedAt && completedAt ? elapsedMinutes(startedAt, completedAt) : null,
      status,
      answersSaved,
      interruptionNote: null,
    }];
  });
}

function eventType(code: unknown, moduleCode: unknown): ActivityEventRow['eventType'] | null {
  switch (code) {
    case 'module_started':
      return moduleCode === 'interest' ? 'Assessment started' : null;
    case 'module_completed':
      return 'Module completed';
    case 'assessment_submitted':
      return 'Assessment submitted';
    case 'assessment_interrupted':
      return 'Assessment interrupted';
    case 'assessment_resumed':
      return 'Assessment resumed';
    case 'recovery_authorized':
      return 'Recovery authorized';
    case 'resume_enabled':
      return 'Assessment resumed';
    case 'processing_failed':
      return 'Processing failed';
    case 'processing_completed':
      return 'Processing completed';
    case 'processing_retry':
      return 'Processing retry';
    default:
      return null;
  }
}

function activityRows(data: DashboardData): ActivityEventRow[] {
  return data.activity.flatMap(row => {
    const kind = eventType(row.event_code, row.module_code);
    if (!kind) return [];
    return [{
      id: row.event_id,
      timestamp: isoDate(row.occurred_at) ?? row.occurred_at,
      studentId: row.student_id,
      studentName: row.student_name,
      eventType: kind,
      detail: row.module_code ? `${MODULE_NAMES[row.module_code as keyof typeof MODULE_NAMES] ?? row.module_code}` : kind,
      targetSection: kind === 'Assessment interrupted'
        || kind === 'Assessment resumed'
        || kind === 'Recovery authorized'
        ? 'attempts-recovery'
        : 'live-monitoring',
    }];
  });
}

function assessmentStatus(status: unknown, activity: unknown): StudentOperationalRecord['assessmentStatus'] {
  if (status === 'scored') return 'Completed';
  if (status === 'submitted') return 'Submitted';
  if (status === 'abandoned') return 'Interrupted';
  if (status === 'in_progress') {
    const lastActivity = isoDate(activity);
    return lastActivity && Date.now() - new Date(lastActivity).getTime() > 15 * 60_000
      ? 'Interrupted'
      : 'In progress';
  }
  return 'Not started';
}

function loginHistory(value: unknown): StudentOperationalRecord['loginHistory'] {
  return records(value).flatMap(item => {
    const timestamp = displayDate(item.timestamp);
    if (!timestamp || typeof item.id !== 'string') return [];
    const outcome = item.outcome === 'Session expired' ? 'Session expired' : 'Success';
    return [{
      id: item.id,
      timestamp,
      outcome,
      clientContext: typeof item.clientContext === 'string' ? item.clientContext : 'Authenticated session',
    }];
  });
}

function authorizedAttempts(value: unknown): StudentOperationalRecord['attemptAuthorizations'] {
  return records(value).flatMap(item => {
    if (
      typeof item.id !== 'string'
      || typeof item.attemptNumber !== 'number'
      || typeof item.authorizedBy !== 'string'
      || typeof item.reason !== 'string'
    ) return [];
    return [{
      id: item.id,
      attemptNumber: item.attemptNumber,
      authorizedBy: item.authorizedBy,
      authorizedAt: displayDate(item.authorizedAt) ?? '',
      reason: item.reason,
    }];
  });
}

function mapStudent(
  student: DashboardData['students'][number],
  attempts: DashboardData['attempts'],
  activity: ActivityEventRow[],
): StudentOperationalRecord {
  const latestAttempt = attempts.find(attempt => attempt.attempt_id === student.current_attempt_id);
  const status = assessmentStatus(student.current_attempt_status, student.last_activity_at);
  const reportStatus = student.report_status === 'generated'
    ? 'Available'
    : student.report_status === 'generating'
      ? 'Generating'
      : student.report_status === 'failed'
        ? 'Failed'
        : 'Not generated';
  const start = isoDate(student.first_started_at);
  const submitted = isoDate(student.submitted_at);
  const accountStatus = student.account_status === 'active' ? 'Active' : 'Disabled';
  const timeline = activity.filter(event => event.studentId === student.student_id).map(event => ({
    id: event.id,
    timestamp: event.timestamp,
    eventType: event.eventType,
    detail: event.detail,
  }));
  return {
    studentId: student.student_id,
    studentName: student.student_name || student.student_id,
    accountCreatedAt: displayDate(student.account_created_at) ?? '—',
    accountStatus,
    lastLoginAt: displayDate(student.last_login_at),
    loginHistory: loginHistory(student.login_history),
    assessmentStatus: status,
    firstStartedAt: displayDate(start),
    lastActivityAt: displayDate(student.last_activity_at),
    submissionAt: displayDate(submitted),
    totalTimeTakenMinutes: start && submitted ? elapsedMinutes(start, submitted) : null,
    attemptsAllowed: student.attempts_allowed,
    attemptsUsed: student.attempts_used,
    currentAttemptId: student.current_attempt_id,
    currentAttemptStatus: status,
    reportStatus,
    modules: moduleRecords(latestAttempt?.modules),
    journeyTimeline: timeline,
    attemptAuthorizations: authorizedAttempts(student.attempt_authorizations),
  };
}

function mapLiveSession(attempt: DashboardData['attempts'][number]): LiveSessionRecord {
  const lastActivity = isoDate(attempt.last_response_at ?? attempt.updated_at);
  const elapsed = elapsedMinutes(attempt.started_at) ?? 0;
  const idleMinutes = elapsedMinutes(lastActivity) ?? 0;
  const status = assessmentStatus(attempt.status, lastActivity);
  const modules = moduleRecords(attempt.modules);
  const currentModule = attempt.current_module && attempt.current_module in MODULE_NAMES
    ? MODULE_NAMES[attempt.current_module as keyof typeof MODULE_NAMES]
    : 'Not started';
  const currentModuleNumber = attempt.current_module
    ? MODULE_ORDER.indexOf(attempt.current_module as (typeof MODULE_ORDER)[number]) + 1
    : 0;
  return {
    attemptId: attempt.attempt_id,
    studentId: attempt.student_id,
    studentName: attempt.student_name,
    loginTime: '—',
    assessmentStartTime: displayDate(attempt.started_at),
    currentModule,
    currentModuleNumber: currentModuleNumber > 0 ? currentModuleNumber as 1 | 2 | 3 | 4 | 5 : null,
    modulesCompleted: attempt.completed_modules,
    timeOnCurrentModuleMinutes: idleMinutes,
    totalElapsedMinutes: elapsed,
    lastActivityTimestamp: displayDate(lastActivity) ?? '—',
    connectionStatus: idleMinutes < 3 ? 'Connected' : idleMinutes < 15 ? 'Idle' : 'Disconnected',
    assessmentStatus: status,
    answersSaved: attempt.total_responses >= 150 ? 'Saved' : attempt.total_responses > 0 ? 'Partial' : 'Unsaved',
    lastActivityRecorded: Boolean(attempt.last_response_at),
    canSafelyResume: attempt.status === 'in_progress',
    interruptionSummary: status === 'Interrupted' ? 'Assessment attempt has no recent response activity.' : null,
    modules,
  };
}

function interruptedAttempts(data: DashboardData): InterruptedAttemptRecord[] {
  return data.attempts.flatMap(attempt => {
    const status = assessmentStatus(attempt.status, attempt.updated_at);
    const recoveryRequired = attempt.status === 'in_progress' && attempt.active_session_id === null;
    const failedProcessing = Boolean(attempt.processing_failure_stage);
    const pendingProcessing = attempt.status === 'submitted' && attempt.processing_status !== 'completed';
    const reportRecovery = attempt.status === 'scored'
      && attempt.processing_status === 'completed'
      && attempt.report_status !== 'generated';
    if (status !== 'Interrupted' && !failedProcessing && !pendingProcessing
      && !recoveryRequired && !reportRecovery) return [];
    const modules = moduleRecords(attempt.modules);
    const current = modules.find(module => module.status === 'In progress');
    const lastCompleted = [...modules].reverse().find(module => module.status === 'Completed');
    const attemptActivity = data.activity.filter(event => event.attempt_id === attempt.attempt_id);
    const resumed = attempt.recovery_authorized
      || attemptActivity.some(event => event.event_code === 'assessment_resumed');
    const investigated = attemptActivity.some(event => event.event_code === 'marked_for_investigation');
    return [{
      attemptId: attempt.attempt_id,
      studentId: attempt.student_id,
      studentName: attempt.student_name,
      lastCompletedModule: lastCompleted?.moduleName ?? 'None',
      currentModule: current?.moduleName ?? 'Unknown',
      lastSavedResponseTime: displayDate(attempt.last_response_at),
      lastActivityTime: displayDate(attempt.updated_at) ?? '—',
      interruptionReason: recoveryRequired
        ? 'No active session; recovery required'
        : failedProcessing
        ? 'Assessment processing failed'
        : pendingProcessing ? 'Backend temporarily unavailable'
        : reportRecovery ? 'Assessment processing failed'
        : 'Assessment session expired',
      savedProgressStatus: attempt.total_responses > 0 ? 'Safely saved' : 'No saved state',
      resumeEligibility: attempt.status === 'in_progress'
        ? attempt.recovery_authorized ? 'Requires retry' : 'Eligible'
        : 'Blocked (Policy/Corruption)',
      recoveryStatus: investigated
        ? 'Marked for investigation'
        : failedProcessing || reportRecovery
          ? 'Processing failed'
          : pendingProcessing
            ? 'Processing pending'
        : resumed
          ? 'Resume enabled'
          : 'Awaiting admin action',
      canRetryProcessing: failedProcessing || pendingProcessing || reportRecovery,
      processingFailureStage: attempt.processing_failure_stage
        ?? (pendingProcessing ? 'awaiting_processing' : reportRecovery ? 'report_generation' : null),
      processingErrorCode: attempt.processing_error_code ?? (reportRecovery ? 'report_missing' : null),
      processingRetryCount: attempt.processing_retry_count,
      logs: attemptActivity.flatMap(event => {
        const type = eventType(event.event_code, event.module_code);
        const timestamp = isoDate(event.occurred_at);
        if (!type || !timestamp) return [];
        return [{
          id: event.event_id,
          timestamp: displayDate(timestamp) ?? timestamp,
          event: type,
          savedCheckpoint: event.module_code
            ? MODULE_NAMES[event.module_code as keyof typeof MODULE_NAMES] ?? event.module_code
            : 'No module detail',
        }];
      }),
    }];
  });
}

export function careerRows(value: unknown): ReportManagementRecord['careerRecommendations'] {
  return records(value).flatMap(item => {
    const rank = item.rank;
    const matchScore = item.matchScore;
    if (
      typeof rank !== 'number'
      || !Number.isInteger(rank)
      || rank < 1
      || rank > 5
      || typeof matchScore !== 'number'
      || !Number.isFinite(matchScore)
      || matchScore < 0
      || matchScore > 100
      || typeof item.careerTitle !== 'string'
    ) return [];
    return [{
      rank: rank as 1 | 2 | 3 | 4 | 5,
      careerTitle: item.careerTitle,
      domain: typeof item.domain === 'string' ? item.domain : '',
      matchScore,
      explanation: typeof item.explanation === 'string' ? item.explanation : '',
    }];
  }).sort((left, right) => left.rank - right.rank).slice(0, 5);
}

export function dimensionRows(value: unknown): ReportManagementRecord['dimensionScores'] {
  return records(value).flatMap(item => {
    const score = item.score;
    if (
      typeof item.dimension !== 'string'
      || typeof score !== 'number'
      || !Number.isFinite(score)
      || score < 0
      || score > 100
    ) return [];
    return [{
      dimension: item.dimension.replaceAll('_', ' '),
      score,
      maxScore: 100,
      interpretation: 'Normalized score stored by the assessment engine.',
    }];
  });
}

function reportRows(data: DashboardData): ReportManagementRecord[] {
  return data.reports.map(report => {
    const dimensions = dimensionRows(report.dimension_scores);
    const moduleScores = MODULE_ORDER.flatMap((moduleCode, index) => {
      const prefixes = moduleCode === 'skills' ? ['aptitude_'] : [`${moduleCode === 'soft-skills' ? 'soft' : moduleCode}_`];
      const scores = dimensions
        .filter(dimension => prefixes.some(prefix => dimension.dimension.replaceAll(' ', '_').startsWith(prefix)))
        .map(dimension => dimension.score);
      if (scores.length === 0) return [];
      const average = scores.reduce((sum, score) => sum + score, 0) / scores.length;
      return [{
        moduleNumber: index + 1 as 1 | 2 | 3 | 4 | 5,
        moduleName: MODULE_NAMES[moduleCode],
        rawScore: `${average.toFixed(1)} / 100`,
        percentileOrBand: 'Mean of persisted dimensions',
        status: 'Scored',
      }];
    });
    const careers = careerRows(report.top_careers);
    const generated = report.generation_status === 'generated';
    const generationStatus = report.generation_status === 'generated'
      ? 'Generated'
      : report.generation_status === 'generating'
        ? 'Generating'
        : 'Failed';
    return {
      recordId: report.report_id,
      studentId: report.student_id,
      studentName: report.student_name,
      attemptId: report.attempt_id,
      attemptNumber: report.attempt_number,
      reportGenerationDate: displayDate(report.generated_at),
      deliveryStatus: generated ? 'Delivered' : report.generation_status === 'failed' ? 'Failed' : 'Pending delivery',
      generationFailureReason: report.failure_message,
      processingStatus: report.result_generated_at ? 'Completed' : 'Pending',
      reportGenerationStatus: generationStatus,
      studentPdfFileName: report.file_name,
      studentPdfSummaryNotes: typeof report.career_recommendation_status === 'string'
        ? `Career mapping status: ${report.career_recommendation_status}.`
        : 'Career mapping result is not available.',
      assessmentSummary: careers[0] ? `Top match: ${careers[0].careerTitle}` : 'No career recommendation available.',
      moduleScores,
      dimensionScores: dimensions,
      careerRecommendations: careers,
    };
  });
}

function diagnosticRows(data: DashboardData): DiagnosticErrorEvent[] {
  const students = new Map(data.students.map(student => [student.user_id, student.student_id]));
  return data.diagnostics.map(item => ({
    errorId: item.event_id,
    timestamp: displayDate(item.occurred_at) ?? '—',
    occurredAt: isoDate(item.occurred_at) ?? item.occurred_at,
    affectedStudentId: item.affected_user_id ? students.get(item.affected_user_id) ?? null : null,
    affectedAttemptId: item.affected_attempt_id,
    affectedService: item.service,
    category: item.category as DiagnosticErrorEvent['category'],
    severity: item.severity === 'critical' ? 'Critical' : item.severity === 'info' ? 'Info' : 'Warning',
    explanation: item.safe_message,
    suggestedResolution: item.category === 'Report generation'
      ? 'Retry report generation from the Reports section.'
      : 'Review the affected student and attempt records.',
    technicalSummary: [item.error_code, item.service, item.category].filter(Boolean).join(' · '),
    resolutionStatus: item.resolution_status === 'resolved'
      ? 'Resolved'
      : item.resolution_status === 'investigating'
        ? 'Investigating'
        : 'Open',
    supportedAction: item.category === 'Report generation'
      ? 'retry-report'
      : item.category === 'Assessment processing'
        ? 'retry-processing'
      : item.category === 'Assessment' || item.category === 'Session recovery'
        ? 'resume-assessment'
        : item.category === 'Database'
          ? 'check-db'
          : null,
  }));
}

function attentionRows(
  diagnostics: DiagnosticErrorEvent[],
  attempts: InterruptedAttemptRecord[],
  reports: ReportManagementRecord[],
): AttentionItem[] {
  const diagnosticItems = diagnostics.filter(item => item.resolutionStatus !== 'Resolved').map(item => ({
    id: item.errorId,
    severity: item.severity === 'Critical' ? 'Critical' as const : 'Warning' as const,
    category: item.category,
    studentId: item.affectedStudentId,
    attemptId: item.affectedAttemptId,
    summary: item.explanation,
    actionLabel: item.supportedAction ? 'Review event' : 'Open diagnostics',
    targetSection: 'diagnostics' as const,
  }));
  const staleAttempts = attempts.map(item => ({
    id: item.attemptId,
    severity: 'Warning' as const,
    category: 'Interrupted assessment',
    studentId: item.studentId,
    attemptId: item.attemptId,
    summary: `${item.studentName} has an assessment attempt that may need recovery.`,
    actionLabel: 'Review attempt',
    targetSection: 'attempts-recovery' as const,
  }));
  const failedReports = reports.filter(item => item.reportGenerationStatus === 'Failed').map(item => ({
    id: item.recordId,
    severity: 'Warning' as const,
    category: 'Report generation',
    studentId: item.studentId,
    attemptId: item.attemptId,
    summary: item.generationFailureReason ?? 'The PDF report could not be generated.',
    actionLabel: 'Review report',
    targetSection: 'reports' as const,
  }));
  return [...diagnosticItems, ...staleAttempts, ...failedReports].slice(0, 20);
}

interface AdminDashboardProps {
  admin: AuthenticatedUser;
  onLogout: () => Promise<void>;
}

export const TalentTrackAdminDashboard: React.FC<AdminDashboardProps> = ({ admin, onLogout }) => {
  const [activeSection, setActiveSection] = useState<AdminNavSection>('overview');
  const [logoutDialogOpen, setLogoutDialogOpen] = useState(false);
  const [globalSearch, setGlobalSearch] = useState('');
  const [data, setData] = useState<DashboardData | null>(null);
  const [tableViewState, setTableViewState] = useState<TableViewState>('loading');
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);
  const [reportStudentFilter, setReportStudentFilter] = useState<string | null>(null);
  const [toasts, setToasts] = useState<FeedbackMessage[]>([]);
  const [databaseHealth, setDatabaseHealth] = useState<'Operational' | 'Unavailable'>('Unavailable');

  const pushToast = useCallback((type: FeedbackMessage['type'], title: string, description?: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts(previous => [...previous, { id, type, title, description }]);
    window.setTimeout(() => setToasts(previous => previous.filter(toast => toast.id !== id)), 4500);
  }, []);

  const refreshInFlight = useRef(false);
  const refresh = useCallback(async (background = false) => {
    if (refreshInFlight.current) return;
    refreshInFlight.current = true;
    if (!background) setTableViewState('loading');
    try {
      const dashboard = await apiService.getAdminDashboard();
      setData(dashboard);
      setDatabaseHealth(dashboard.databaseHealth);
      setTableViewState('normal');
    } catch (error) {
      setTableViewState('error');
      if (!background) {
        console.error('Could not load live admin dashboard data:', error);
      }
      setDatabaseHealth('Unavailable');
      if (!background) {
        pushToast('error', 'Dashboard data unavailable', 'Check backend connectivity and confirm required migrations 002 and 003 are applied.');
      }
    } finally {
      refreshInFlight.current = false;
    }
  }, [pushToast]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (activeSection !== 'live-monitoring') return undefined;
    void refresh(true);
    const intervalId = window.setInterval(() => void refresh(true), 30_000);
    return () => window.clearInterval(intervalId);
  }, [activeSection, refresh]);

  const mapped = useMemo(() => {
    if (!data) return null;
    const activityFeed = activityRows(data);
    const students = data.students.map(student => mapStudent(student, data.attempts, activityFeed));
    const liveSessions = data.attempts
      .filter(attempt => attempt.status === 'in_progress')
      .map(mapLiveSession);
    const interrupted = interruptedAttempts(data);
    const reports = reportRows(data);
    const diagnostics = diagnosticRows(data);
    const attention = attentionRows(diagnostics, interrupted, reports);
    const monitors: DiagnosticMonitorItem[] = [
      {
        id: 'database',
        area: 'PostgreSQL database',
        description: 'Application database health check',
        integrationState: databaseHealth,
        lastChecked: new Date().toLocaleString(),
      },
      {
        id: 'authentication',
        area: 'Authentication and sessions',
        description: 'Authenticated API session and role checks',
        integrationState: 'Operational',
        lastChecked: new Date().toLocaleString(),
      },
      {
        id: 'reports',
        area: 'Student report generation',
        description: 'Persisted PDF report generation status',
        integrationState: reports.some(report => report.reportGenerationStatus === 'Failed') ? 'Degraded' : 'Operational',
        lastChecked: new Date().toLocaleString(),
      },
    ];
    return { activityFeed, students, liveSessions, interrupted, reports, diagnostics, attention, monitors };
  }, [data, databaseHealth]);

  const perform = async (action: () => Promise<void>, title: string, description: string) => {
    try {
      await action();
      await refresh();
      pushToast('success', title, description);
    } catch (error) {
      console.error(`${title} failed:`, error);
      pushToast('error', title, error instanceof Error ? error.message : 'The requested operation failed.');
    }
  };

  const profile: AdminProfile = {
    name: admin.name || admin.loginId,
    role: 'Administrator',
    username: admin.loginId,
    lastSignIn: 'Current authenticated session',
  };
  const current = mapped ?? {
    activityFeed: [],
    students: [],
    liveSessions: [],
    interrupted: [],
    reports: [],
    diagnostics: [],
    attention: [],
    monitors: [],
  };
  const dataMode = workspaceDataModeFor(tableViewState);

  const downloadReport = async (recordId: string, view: boolean) => {
    const record = current.reports.find(report => report.recordId === recordId);
    if (!record || record.deliveryStatus !== 'Delivered') {
      pushToast('error', 'PDF unavailable', 'This report has not been generated successfully.');
      return;
    }
    let previewWindow: Window | null = null;
    if (view) previewWindow = window.open('about:blank', '_blank');
    try {
      const blob = await apiService.downloadAdminReport(recordId);
      const url = URL.createObjectURL(blob);
      if (view && previewWindow) {
        previewWindow.location.href = url;
        window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
      } else {
        previewWindow?.close();
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = record.studentPdfFileName ?? `TalentTrack_Report_${record.studentId}.pdf`;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
      }
    } catch (error) {
      previewWindow?.close();
      console.error('Could not download admin report:', error);
      pushToast('error', 'PDF download failed', error instanceof Error ? error.message : 'Try again.');
    }
  };

  const handleDiagnosticAction = (eventId: string, action: DiagnosticErrorEvent['supportedAction']) => {
    const diagnostic = current.diagnostics.find(item => item.errorId === eventId);
    if (action === 'check-db') {
      void perform(async () => {
        const health = await apiService.getAdminDatabaseHealth();
        setDatabaseHealth(health.status === 'Operational' ? 'Operational' : 'Unavailable');
      }, 'Database check complete', 'The database health check has completed.');
    } else if (action === 'retry-report' && diagnostic?.affectedAttemptId) {
      const report = current.reports.find(item => item.attemptId === diagnostic.affectedAttemptId);
      if (report) void perform(() => apiService.retryAdminReport(report.recordId), 'Report generation retried', 'The report was rebuilt from saved assessment results.');
    } else if (action === 'retry-processing' && diagnostic?.affectedAttemptId) {
      void perform(
        () => apiService.retryAssessmentProcessing(diagnostic.affectedAttemptId!),
        'Processing retried',
        'Saved submitted answers were used to retry assessment processing.',
      );
    } else if (action === 'resume-assessment' && diagnostic?.affectedAttemptId) {
      setActiveSection('attempts-recovery');
    } else {
      setActiveSection('students');
    }
  };

  return (
    <>
      <AdminLayout
        activeSection={activeSection}
        onSelectSection={section => {
          if (section !== 'students') setSelectedStudentId(null);
          setActiveSection(section);
        }}
        onRequestLogout={() => setLogoutDialogOpen(true)}
        adminProfile={profile}
        globalSearch={globalSearch}
        onGlobalSearchChange={setGlobalSearch}
        dataMode={dataMode}
        onRefresh={() => void refresh()}
      >
        {activeSection === 'overview' && (
          <OverviewPage
            dataMode={dataMode}
            tableViewState={tableViewState}
            summary={data?.summary ?? { totalStudents: 0, activeStudents: 0, completedAssessments: 0, pendingReports: 0 }}
            students={current.students}
            liveSessions={current.liveSessions}
            reports={current.reports}
            activityFeed={current.activityFeed}
            attentionItems={current.attention}
            onNavigate={setActiveSection}
            onSelectStudent={studentId => {
              setSelectedStudentId(studentId);
              setActiveSection('students');
            }}
            onResetTableState={() => void refresh()}
          />
        )}
        {activeSection === 'students' && (
          <StudentsPage
            tableViewState={tableViewState}
            students={current.students}
            globalSearch={globalSearch}
            selectedStudentId={selectedStudentId}
            onSelectStudentId={setSelectedStudentId}
            onCreateStudent={payload => void perform(
              () => apiService.createStudent(payload),
              'Student account created',
              `${payload.studentId} is ready to sign in.`,
            )}
            onToggleAccountStatus={studentId => {
              const target = current.students.find(student => student.studentId === studentId);
              if (!target) return;
              void perform(
                () => apiService.setStudentStatus(studentId, target.accountStatus === 'Active' ? 'disabled' : 'active'),
                'Student status updated',
                `${studentId} account status was updated.`,
              );
            }}
            onResetPassword={async studentId => {
              const temporaryPassword = await apiService.resetStudentPassword(studentId);
              await refresh();
              return temporaryPassword;
            }}
            onAuthorizeAdditionalAttempt={(studentId, reason) => void perform(
              () => apiService.authorizeAdditionalAttempt(studentId, reason),
              'Additional attempt authorized',
              `${studentId} has one additional attempt.`,
            )}
            onNavigateToReports={studentId => {
              setReportStudentFilter(studentId);
              setActiveSection('reports');
            }}
            onResetTableState={() => void refresh()}
          />
        )}
        {activeSection === 'live-monitoring' && (
          <LiveMonitoringPage
            tableViewState={tableViewState}
            sessions={current.liveSessions}
            globalSearch={globalSearch}
            onNavigateToRecovery={() => setActiveSection('attempts-recovery')}
            onResetTableState={() => void refresh()}
          />
        )}
        {activeSection === 'attempts-recovery' && (
          <AttemptsRecoveryPage
            tableViewState={tableViewState}
            students={current.students}
            interruptedAttempts={current.interrupted}
            onAuthorizeAdditionalAttempt={(studentId, reason) => void perform(
              () => apiService.authorizeAdditionalAttempt(studentId, reason),
              'Additional attempt authorized',
              `${studentId} has one additional attempt.`,
            )}
            onAllowResume={(attemptId, reason) => void perform(
              () => apiService.setAttemptRecoveryAction(attemptId, 'resume', reason),
              'Resume recorded',
              'The assessment can be resumed from its saved responses.',
            )}
            onRetryFailedProcessing={attemptId => {
              void perform(
                () => apiService.retryAssessmentProcessing(attemptId),
                'Processing retried',
                'Saved submitted answers were used to retry result processing and report generation.',
              );
            }}
            onMarkInvestigation={attemptId => void perform(
              () => apiService.setAttemptRecoveryAction(attemptId, 'investigate'),
              'Attempt flagged',
              'The attempt was marked for administrator investigation.',
            )}
            onResetTableState={() => void refresh()}
          />
        )}
        {activeSection === 'reports' && (
          <ReportsPage
            tableViewState={tableViewState}
            reports={current.reports}
            globalSearch={globalSearch}
            initialStudentFilter={reportStudentFilter}
            onClearInitialFilter={() => setReportStudentFilter(null)}
            onRetryReportGeneration={recordId => void perform(
              () => apiService.retryAdminReport(recordId),
              'PDF report regenerated',
              'The report was rebuilt from the stored assessment results.',
            )}
            onDownloadReport={recordId => void downloadReport(recordId, false)}
            onViewReport={recordId => void downloadReport(recordId, true)}
            onResetTableState={() => void refresh()}
          />
        )}
        {activeSection === 'diagnostics' && (
          <SystemDiagnosticsPage
            tableViewState={tableViewState}
            monitors={current.monitors}
            errors={current.diagnostics}
            globalSearch={globalSearch}
            onCheckDatabaseConnectivity={() => handleDiagnosticAction('', 'check-db')}
            onExecuteErrorAction={handleDiagnosticAction}
            onMarkInvestigated={eventId => void perform(
              () => apiService.setDiagnosticStatus(eventId, 'investigating'),
              'Diagnostic updated',
              'The event is now marked as investigating.',
            )}
            onResetTableState={() => void refresh()}
          />
        )}
        {activeSection === 'settings' && (
          <SettingsPage
            profile={profile}
            onChangePassword={apiService.changePassword}
            onRequestLogout={() => setLogoutDialogOpen(true)}
          />
        )}
      </AdminLayout>

      <ConfirmDialog
        open={logoutDialogOpen}
        title="Logout of TalentTrack Admin?"
        description="Your current administrator session will end."
        confirmLabel="Logout"
        variant="danger"
        onCancel={() => setLogoutDialogOpen(false)}
        onConfirm={() => {
          setLogoutDialogOpen(false);
          void onLogout().catch(error => {
            console.error('Administrator logout failed:', error);
            pushToast('error', 'Could not log out', 'Please retry or close this browser session.');
          });
        }}
      />
      <FeedbackToastStack messages={toasts} onDismiss={id => setToasts(previous => previous.filter(toast => toast.id !== id))} />
    </>
  );
};
