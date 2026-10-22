/**
 * تحويل أسماء الألوان المستخدمة في صفحات المشروع (status-*) إلى نبرة الـ
 * badge المشترك (`app-status-badge`).
 *
 * الألوان دي موجودة فعلًا في الكود (APPLICATION_STATUS_COLORS و
 * SUPERIORITY_STATUS_COLORS)، فبنستخدمها زي ما هي من غير تغيير.
 */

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
