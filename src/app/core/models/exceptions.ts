/* تعديلات استثنائية — مطابق لعقود الباك في controller/global/exceptions.js */

export interface ExceptionUserRef {
  _id: string;
  fullName?: string | null;
  email?: string | null;
  role?: string | null;
}

export interface ExceptionTitleRef {
  _id: string;
  title?: string | null;
}

export interface EligibilityRecord {
  _id: string;
  userId: { _id: string; fullName: string; email?: string } | null;
  prizeId: { _id: string; title: string } | null;
  sectorId: { _id: string; title: string } | null;
  nextEligibleYear: number;
  lastParticipationYear: number | null;
  origin: 'submission' | 'exception';
  reason: string | null;
  active: boolean;
  hasEdits: boolean;
  deactivatedAt?: string | null;
  createdBy: ExceptionUserRef | null;
  updatedBy: ExceptionUserRef | null;
  createdAt: string | null;
  updatedAt: string | null;
  lastChangeReason?: string | null;
  lastChangedAt?: string | null;
}

export interface EligibilityPayload {
  userId: string;
  prizeId: string;
  sectorId: string;
  nextEligibleYear: number;
  lastParticipationYear?: number | null;
  reason?: string | null;
}

export interface EligibilityCandidate {
  _id: string;
  applicantId: string;
  applicant: ExceptionUserRef | null;
  fullName?: string | null;
  email?: string | null;
  prizeId: string;
  prize: ExceptionTitleRef | null;
  sectorId: string;
  sector: ExceptionTitleRef | null;
  nextEligibleYear: number | null;
  lastParticipationYear: number | null;
  firstParticipationYear?: number | null;
  lastParticipationAt?: string | null;
}

export type ExceptionEntityType = 'eligibility' | 'evaluation' | 'note' | 'application';

export interface AuditLogRow {
  _id: string;
  entityType: ExceptionEntityType;
  entityId: string;
  field: string;
  fieldLabel?: string | null;
  before: unknown;
  after: unknown;
  from?: unknown;
  to?: unknown;
  reason?: string | null;
  actor: ExceptionUserRef | null;
  actorRole?: string | null;
  at?: string | null;
  createdAt?: string | null;
}

export interface AuditMovementChange {
  _id?: string;
  field: string;
  fieldLabel?: string | null;
  from: unknown;
  to: unknown;
  before?: unknown;
  after?: unknown;
}

export interface AuditMovement {
  actor: ExceptionUserRef | null;
  actorRole?: string | null;
  role?: string | null;
  createdAt?: string | null;
  at?: string | null;
  reason?: string | null;
  changes: AuditMovementChange[];
}

export interface ExceptionEvaluationListItem {
  _id: string;
  evaluationId: string;
  applicationId: string;
  referenceCode?: string | null;
  applicant: ExceptionUserRef | null;
  judge: ExceptionUserRef | null;
  prize: ExceptionTitleRef | null;
  sector: ExceptionTitleRef | null;
  awardId?: string | null;
  statusOfJudgment?: string | null;
  judgingStatus?: string | null;
  finalScore?: number | null;
  notesCount?: number | null;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface ScoreItem {
  path: string;
  key: string;
  label: string;
  hint?: string | null;
  value: number | null;
  max: number | null;
}

export interface ResearchScoreRow {
  researchId: string;
  researchScore: number | null;
  researcherRoleScore: number | null;
  note?: string | null;
  rowTotal?: number | null;
}

export interface ScoreGroup {
  key: string;
  kind: 'object' | 'scalar' | 'researchRows';
  label: string;
  hint?: string | null;
  total?: number | null;
  totalMax?: number | null;
  value?: number | null;
  max?: number | null;
  items?: ScoreItem[];
  rowMaxes?: Record<string, number>;
  rows?: ResearchScoreRow[];
}

export interface ExceptionEvaluationDetail {
  _id: string;
  evaluationId: string;
  applicationId: string;
  referenceCode?: string | null;
  applicant: ExceptionUserRef | null;
  judge: ExceptionUserRef | null;
  prize: ExceptionTitleRef | null;
  sector: ExceptionTitleRef | null;
  awardId?: string | null;
  statusOfJudgment?: string | null;
  judgingStatus?: string | null;
  lockedByJudgeAt?: string | null;
  finalScore?: number | null;
  evaluation: Record<string, unknown>;
  notesCount?: number | null;
  groups: ScoreGroup[];
  history?: AuditLogRow[];
  createdAt?: string | null;
  updatedAt?: string | null;
}

export type NoteTargetType = 'judge' | 'evaluation' | 'application';

export interface ExceptionApplicationOption {
  _id: string;
  applicationId: string;
  referenceCode?: string | null;
  applicant: ExceptionUserRef | null;
  prize: ExceptionTitleRef | null;
  sector: ExceptionTitleRef | null;
  awardId?: string | null;
  status?: string | null;
  createdAt?: string | null;
}

export type NoteVisibility = 'applicant' | 'judge' | 'internal' | 'applicant_and_admin' | 'admin_only';
export type NoteStatus = 'active' | 'archived';

export interface ApplicationNoteItem {
  _id: string;
  targetType: NoteTargetType;
  targetId: string;
  targetLabel?: string | null;
  application?: string | null;
  applicant?: string | null;
  body: string;
  visibility?: NoteVisibility | null;
  status?: NoteStatus | null;
  visibleToApplicant: boolean;
  notifyApplicant: boolean;
  notifyJudge?: boolean;
  createdBy?: ExceptionUserRef | null;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface ApplicationNotePayload {
  targetType: NoteTargetType;
  targetId: string;
  applicationId?: string | null;
  body: string;
  visibility?: NoteVisibility;
  visibleToApplicant: boolean;
  notifyApplicant: boolean;
  notifyJudge?: boolean;
}

export interface ExceptionsCountsByState {
  eligibility: { total: number; active: number; inactive: number };
  evaluations: { total: number; not_started: number; started: number; finished: number; pending: number };
  notes: { total: number; visible: number; hidden: number };
  applications: { total: number } & Record<string, number>;
}

export interface ExceptionsCounts {
  eligibility: number;
  evaluations: number;
  notes: number;
  applications: number;
  byState?: ExceptionsCountsByState;
}

export interface ExceptionsListResponse<T> {
  success: boolean;
  data: T[];
  total: number;
  page?: number;
  pages?: number;
}
