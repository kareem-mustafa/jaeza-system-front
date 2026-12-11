import { Category } from './category';
import { Prize } from './prize';

export type AwardStatus =
  | 'draft'
  | 'open'
  | 'closed'
  | 'grievance'
  | 'finished';

export interface StatusHistory {
  from: AwardStatus;
  to: AwardStatus;
  changedAt: string;
  changedBy?: string;
}

export interface Award {
  _id: string;
  category?: string | Category;
  type: string | Prize;
  /** ✅ optional لأن الباك يسمح بـ title فارغ (required: false) */
  title?: string;
  description: string;
  startDate: string;
  endDate: string;
  status: AwardStatus;
  isActive: boolean;
  statusHistory: StatusHistory[];
  createdAt?: string;
  updatedAt?: string;
}

/** ✅ الباك يُرجِع data: Award مباشرة في add/update/status */
export interface AwardResponse {
  success: boolean;
  message?: string;
  data: Award;
}

/** ✅ الباك يُرجِع data: Award[] في getAwards / byCategory / byType */
export interface AwardsResponse {
  success: boolean;
  message?: string;
  data: Award[];
}

/** ✅ الباك يُرجِع data: { award } في getAwardById */
export interface AwardByIdResponse {
  success: boolean;
  message?: string;
  data: { award: Award };
}

/** ✅ الباك يُرجِع { success, message } في delete */
export interface ApiResponse {
  success: boolean;
  message: string;
}

export interface UpdateAwardStatusRequest {
  status: AwardStatus;
}

export interface AwardStats {
  awards: number;
  categories: number;
  prizes: number;
  total: number;
}

export interface AwardStatsResponse {
  success: boolean;
  message?: string;
  data: AwardStats;
}

/* ============================================================
   ثوابت حالة الجائزة — المصدر الوحيد للأسماء والألوان (توحيد)
============================================================ */

export const AWARD_STATUS_LABELS: Record<AwardStatus, string> = {
  draft: 'مسودة',
  open: 'مفتوحة',
  closed: 'مغلقة',
  grievance: 'قيد تظلم',
  finished: 'مُنجزة',
};

export const AWARD_STATUS_COLORS: Record<AwardStatus, string> = {
  draft: 'gray',
  open: 'blue',
  closed: 'red',
  grievance: 'orange',
  finished: 'green',
};

export const AWARD_STATUS_LIST: { value: AwardStatus; label: string }[] = (
  Object.keys(AWARD_STATUS_LABELS) as AwardStatus[]
).map((value) => ({ value, label: AWARD_STATUS_LABELS[value] }));

export const getAwardStatusLabel = (s: AwardStatus): string =>
  AWARD_STATUS_LABELS[s] || s;

export const getAwardStatusColor = (s: AwardStatus): string =>
  AWARD_STATUS_COLORS[s] || 'gray';

/** نفس نمط CSS القائم: `.status-badge.status-<status>` */
export const getAwardStatusClass = (s: AwardStatus): string => `status-${s}`;
