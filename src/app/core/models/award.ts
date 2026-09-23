import { Category } from './category';
import { Prize } from './prize';

export type AwardStatus =
  | 'draft'
  | 'open'
  | 'in_progress'
  | 'closed'
  | 'completed';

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
  /** ✅ optional لأن الباك بيسمح بـ title فاضي (required: false) */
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

/** ✅ الباك بيرجع data: Award مباشرة في add/update/status */
export interface AwardResponse {
  success: boolean;
  message?: string;
  data: Award;
}

/** ✅ الباك بيرجع data: Award[] في getAwards / byCategory / byType */
export interface AwardsResponse {
  success: boolean;
  message?: string;
  data: Award[];
}

/** ✅ الباك بيرجع data: { award } في getAwardById */
export interface AwardByIdResponse {
  success: boolean;
  message?: string;
  data: { award: Award };
}

/** ✅ الباك بيرجع { success, message } في delete */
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
