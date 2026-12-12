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

export interface ExceptionLock {
  _id: string;
  applicant: ExceptionUserRef | null;
  prize: ExceptionTitleRef | null;
  sector: ExceptionTitleRef | null;
  startYear: number;
  releaseYear: number;
  openedEarlyFrom?: string | null;
  active: boolean;
  createdBy?: ExceptionUserRef | null;
  updatedBy?: ExceptionUserRef | null;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface ExceptionLockPayload {
  applicant: string;
  prize: string;
  sector: string;
  startYear: number;
  releaseYear: number;
  openedEarlyFrom?: string | null;
  reason?: string | null;
}

export type ExceptionEntityType = 'lock' | 'evaluation' | 'note' | 'application';

export interface AuditLogRow {
  _id: string;
  entityType: ExceptionEntityType;
  entityId: string;
  field: string;
  before: unknown;
  after: unknown;
  reason?: string | null;
  actor: ExceptionUserRef | null;
  actorRole?: string | null;
  at?: string | null;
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
  createdAt?: string | null;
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

export interface ApplicationNoteItem {
  _id: string;
  targetType: NoteTargetType;
  targetId: string;
  targetLabel?: string | null;
  application?: string | null;
  applicant?: string | null;
  body: string;
  visibleToApplicant: boolean;
  notifyApplicant: boolean;
  createdBy?: ExceptionUserRef | null;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface ApplicationNotePayload {
  targetType: NoteTargetType;
  targetId: string;
  applicationId?: string | null;
  body: string;
  visibleToApplicant: boolean;
  notifyApplicant: boolean;
}

export interface ExceptionsCounts {
  locks: number;
  evaluations: number;
  notes: number;
  applications: number;
}

export interface ExceptionsListResponse<T> {
  success: boolean;
  data: T[];
  total: number;
  page?: number;
  pages?: number;
}
