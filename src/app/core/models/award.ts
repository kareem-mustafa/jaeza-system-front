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

  /**
   * عند الإرسال للـ backend:
   * category = Category ObjectId
   *
   * عند GET:
   * category يتم عمل populate له ويرجع object يحتوي title
   */
  category?: string | Category;

  /**
   * عند الإرسال:
   * type = Prize ObjectId
   *
   * عند GET:
   * type يتم عمل populate له ويرجع object يحتوي title
   */
  type: string | Prize;

  title: string;
  description: string;

  startDate: string;
  endDate: string;

  status: AwardStatus;

  isActive: boolean;

  statusHistory: StatusHistory[];

  createdAt?: string;
  updatedAt?: string;
}

/**
 * Response:
 * POST /
 * PUT /:id
 * PATCH /:id/status
 */
export interface AwardResponse {
  success: boolean;
  message?: string;
  data: Award;
}

/**
 * GET /
 * GET /category/:categoryId
 * GET /type/:typeId
 */
export interface AwardsResponse {
  success: boolean;
  message?: string;
  data: Award[];
}

/**
 * GET /:id
 *
 * Backend:
 * data: {
 *   award
 * }
 */
export interface AwardByIdResponse {
  success: boolean;
  message?: string;
  data: {
    award: Award;
  };
}

/**
 * DELETE /:id
 */
export interface ApiResponse {
  success: boolean;
  message: string;
}

/**
 * PATCH /:id/status
 */
export interface UpdateAwardStatusRequest {
  status: AwardStatus;
}

/**
 * GET /stats
 */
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
