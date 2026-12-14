/**
 * تحويل أسماء الألوان المستخدمة في صفحات المشروع (status-*) إلى نبرة الـ
 * badge المشترك (`app-status-badge`).
 *
 * هذه الألوان موجودة فعلًا في الكود (APPLICATION_STATUS_COLORS و
 * SUPERIORITY_STATUS_COLORS)، فنستخدمها كما هي من غير تغيير.
 */

import { APPLICATION_STATUS_COLORS, ApplicationStatus } from '../models/scientificPublishingFiles';

export type StatusTone =
  | 'neutral'
  | 'primary'
  | 'success'
  | 'warning'
  | 'danger'
  | 'info'
  | 'purple';

const TONE_BY_COLOR: Record<string, StatusTone> = {
  gray: 'neutral',
  grey: 'neutral',
  default: 'neutral',
  navy: 'primary',
  primary: 'primary',
  green: 'success',
  success: 'success',
  orange: 'warning',
  yellow: 'warning',
  amber: 'warning',
  warning: 'warning',
  red: 'danger',
  danger: 'danger',
  blue: 'info',
  info: 'info',
  purple: 'purple',
  violet: 'purple',
};

/** يحوّل لون الحالة (نص) لنبرة الـbadge المشترك. */
export const statusTone = (color: string | null | undefined): StatusTone =>
  TONE_BY_COLOR[(color ?? '').trim().toLowerCase()] ?? 'neutral';

/** هيكس النقطة الملوّنة لخيارات قايمة «حالة الطلب» (نفس ألوان APPLICATION_STATUS_COLORS). */
const STATUS_DOT_HEX: Record<string, string> = {
  gray: '#8a99a6',
  yellow: '#c9a227',
  blue: '#24548c',
  purple: '#6a5aa8',
  orange: '#c27c1a',
  green: '#2e7d52',
};

/** لون نقطة خيار الحالة في القوائم المنسدلة — undefined لغير قيم حالات الطلب. */
export const applicationStatusDotColor = (value: string | null | undefined): string | undefined => {
  const colorName = APPLICATION_STATUS_COLORS[(value ?? '') as ApplicationStatus];
  return colorName ? STATUS_DOT_HEX[colorName] : undefined;
};
