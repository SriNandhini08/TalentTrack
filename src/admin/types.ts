export type AdminNavSection =
  | 'overview'
  | 'students'
  | 'live-monitoring'
  | 'attempts-recovery'
  | 'reports'
  | 'diagnostics'
  | 'settings';

export type WorkspaceDataMode = 'live' | 'loading' | 'awaiting-integration';
export type TableViewState = 'normal' | 'loading' | 'error';

export type AccountStatus = 'Active' | 'Disabled';

export type OperationalAssessmentStatus =
  | 'Not started'
  | 'In progress'
  | 'Module completed'
  | 'Interrupted'
  | 'Resume available'
  | 'Submitted'
  | 'Processing'
  | 'Completed'
  | 'Failed';

export type SessionConnectionStatus =
  | 'Connected'
  | 'Idle'
  | 'Disconnected'
  | 'Session expired'
  | 'Offline';

export type ModuleExecutionStatus =
  | 'Not started'
  | 'In progress'
  | 'Completed'
  | 'Interrupted';

export interface LoginHistoryEntry {
  id: string;
  timestamp: string;
  outcome: 'Success' | 'Failed credentials' | 'Session expired' | 'Account disabled';
  clientContext: string;
}

export interface ModuleProgressRecord {
  moduleNumber: 1 | 2 | 3 | 4 | 5;
  moduleName: string;
  startTime: string | null;
  completionTime: string | null;
  timeTakenMinutes: number | null;
  status: ModuleExecutionStatus;
  answersSaved: 'Saved' | 'Partial' | 'Unsaved' | 'Not started';
  interruptionNote: string | null;
}

export interface JourneyTimelineEvent {
  id: string;
  timestamp: string;
  eventType:
    | 'Student logged in'
    | 'Assessment started'
    | 'Module completed'
    | 'Assessment interrupted'
    | 'Assessment resumed'
    | 'Recovery authorized'
    | 'Assessment submitted'
    | 'Career mapping completed'
    | 'Report generated'
    | 'Processing failed'
    | 'Processing completed'
    | 'Processing retry';
  detail: string;
}

export interface AttemptAuthorizationRecord {
  id: string;
  attemptNumber: number;
  authorizedBy: string;
  authorizedAt: string;
  reason: string;
}

export interface StudentOperationalRecord {
  studentId: string;
  studentName: string;
  accountCreatedAt: string;
  accountStatus: AccountStatus;
  lastLoginAt: string | null;
  loginHistory: LoginHistoryEntry[];
  assessmentStatus: OperationalAssessmentStatus;
  firstStartedAt: string | null;
  lastActivityAt: string | null;
  submissionAt: string | null;
  totalTimeTakenMinutes: number | null;
  attemptsAllowed: number; // default 1, max 5
  attemptsUsed: number;
  currentAttemptId: string | null;
  currentAttemptStatus: OperationalAssessmentStatus;
  reportStatus: 'Not generated' | 'Generating' | 'Delivered' | 'Available' | 'Failed';
  modules: ModuleProgressRecord[];
  journeyTimeline: JourneyTimelineEvent[];
  attemptAuthorizations: AttemptAuthorizationRecord[];
}

export interface LiveSessionRecord {
  attemptId: string;
  studentId: string;
  studentName: string;
  loginTime: string;
  assessmentStartTime: string | null;
  currentModule: string;
  currentModuleNumber: 1 | 2 | 3 | 4 | 5 | null;
  modulesCompleted: number;
  timeOnCurrentModuleMinutes: number;
  totalElapsedMinutes: number;
  lastActivityTimestamp: string;
  connectionStatus: SessionConnectionStatus;
  assessmentStatus: OperationalAssessmentStatus;
  answersSaved: 'Saved' | 'Partial' | 'Unsaved';
  lastActivityRecorded: boolean;
  canSafelyResume: boolean;
  interruptionSummary: string | null;
  modules: ModuleProgressRecord[];
}

export type InterruptionReason =
  | 'No active session; recovery required'
  | 'Browser closed unexpectedly'
  | 'Device shutdown'
  | 'Internet connection lost'
  | 'Unexpected browser refresh'
  | 'Tab/window closed'
  | 'Assessment session expired'
  | 'Backend temporarily unavailable'
  | 'Assessment processing failed'
  | 'Database connection interrupted'
  | 'Unconfirmed submission response'
  | 'Allowed time expired on partial attempt'
  | 'Duplicate submission after reconnect';

export interface InterruptionLogEntry {
  id: string;
  timestamp: string;
  event: string;
  savedCheckpoint: string;
}

export interface InterruptedAttemptRecord {
  attemptId: string;
  studentId: string;
  studentName: string;
  lastCompletedModule: string;
  currentModule: string;
  lastSavedResponseTime: string | null;
  lastActivityTime: string;
  interruptionReason: InterruptionReason;
  savedProgressStatus: 'Safely saved' | 'Partially saved' | 'Unconfirmed submission' | 'No saved state';
  resumeEligibility: 'Eligible' | 'Requires retry' | 'Blocked (Policy/Corruption)';
  recoveryStatus:
    | 'Awaiting admin action'
    | 'Resume enabled'
    | 'Processing retried'
    | 'Processing failed'
    | 'Processing pending'
    | 'Marked for investigation'
    | 'Additional attempt authorized';
  canRetryProcessing: boolean;
  processingFailureStage: string | null;
  processingErrorCode: string | null;
  processingRetryCount: number;
  logs: InterruptionLogEntry[];
}

export interface ModuleScoreBreakdown {
  moduleNumber: 1 | 2 | 3 | 4 | 5;
  moduleName: string;
  rawScore: string;
  percentileOrBand: string;
  status: string;
}

export interface DimensionScoreItem {
  dimension: string;
  score: number;
  maxScore: number;
  interpretation: string;
}

export interface CareerRecommendationItem {
  rank: 1 | 2 | 3 | 4 | 5;
  careerTitle: string;
  domain: string;
  matchScore: number;
  explanation: string;
}

export interface ReportManagementRecord {
  recordId: string;
  studentId: string;
  studentName: string;
  attemptId: string;
  attemptNumber: number;
  reportGenerationDate: string | null;
  deliveryStatus: 'Delivered' | 'Pending delivery' | 'Failed' | 'Not generated';
  generationFailureReason: string | null;
  processingStatus: 'Completed' | 'Processing' | 'Failed' | 'Pending';
  reportGenerationStatus: 'Generated' | 'Generating' | 'Failed' | 'Not started';
  studentPdfFileName: string | null;
  studentPdfSummaryNotes: string | null;
  assessmentSummary: string;
  moduleScores: ModuleScoreBreakdown[];
  dimensionScores: DimensionScoreItem[];
  careerRecommendations: CareerRecommendationItem[];
}

export type DiagnosticMonitorState =
  | 'Not connected'
  | 'Awaiting integration'
  | 'Operational'
  | 'Degraded'
  | 'Unavailable';

export interface DiagnosticMonitorItem {
  id: string;
  area: string;
  description: string;
  integrationState: DiagnosticMonitorState;
  lastChecked: string | null;
}

export type DiagnosticErrorCategory =
  | 'Authentication'
  | 'Assessment'
  | 'Assessment answer saving'
  | 'Assessment submission'
  | 'Assessment processing'
  | 'Session recovery'
  | 'Admin operations'
  | 'API'
  | 'Database'
  | 'Concurrent usage'
  | 'Report generation';

export type DiagnosticSeverity = 'Critical' | 'Warning' | 'Info';
export type DiagnosticResolutionStatus = 'Open' | 'Investigating' | 'Resolved';

export interface DiagnosticErrorEvent {
  errorId: string;
  timestamp: string;
  occurredAt: string;
  affectedStudentId: string | null;
  affectedAttemptId: string | null;
  affectedService: string;
  category: DiagnosticErrorCategory;
  severity: DiagnosticSeverity;
  explanation: string;
  suggestedResolution: string;
  technicalSummary: string;
  resolutionStatus: DiagnosticResolutionStatus;
  supportedAction:
    | 'retry-report'
    | 'retry-processing'
    | 'check-db'
    | 'inspect-session'
    | 'resume-assessment'
    | null;
}

export interface ActivityEventRow {
  id: string;
  timestamp: string;
  studentId: string;
  studentName: string;
  eventType: JourneyTimelineEvent['eventType'];
  detail: string;
  targetSection: AdminNavSection;
}

export interface AttentionItem {
  id: string;
  severity: 'Critical' | 'Warning';
  category: string;
  studentId: string | null;
  attemptId: string | null;
  summary: string;
  actionLabel: string;
  targetSection: AdminNavSection;
}

export interface AdminProfile {
  name: string;
  role: string;
  username: string;
  lastSignIn: string;
}

export interface FeedbackMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  title: string;
  description?: string;
}
