import { Award, AwardStatus, AWARD_STATUS_LABELS } from '../models/award';

/**
 * الحالة الفعلية للجائزة — مصدر واحد لكل الشاشات (إدارة الجوائز / المتقدم /
 * تفاصيل الجائزة / طلبات التفوق).
 *
 * القواعد:
 * - "مسودة" و"قيد تظلم" و"مُنجزة" تُترك كما جاءت من الـAPI.
 * - "مفتوحة" فقط إذا كان الآن داخل [startDate, endDate] مع احتساب آخر يوم كامل.
 * - إذا تجاوز الآن نهاية اليوم الأخير → "مغلقة" حتى لو كان المخزّن "مفتوحة".
 * - قبل تاريخ البداية تُعامل كـ"مغلقة".
 * - الجائزة المغلقة يدويًا تبقى "مغلقة".
 */

type AwardLike = Pick<Award, 'status' | 'startDate' | 'endDate'>;

const parseDate = (value?: string | null): Date | null => {
  if (!value) return null;
  const date = new Date(value);
  return isNaN(date.getTime()) ? null : date;
};

const startOfDay = (date: Date): number =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0, 0).getTime();

/** نهاية اليوم الأخير شاملًا كل ساعاته (23:59:59.999) */
export const endOfDay = (date: Date): number =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate(), 23, 59, 59, 999).getTime();

export const getEffectiveAwardStatus = (
  award: AwardLike | null | undefined,
  now: Date = new Date(),
): AwardStatus => {
  if (!award?.status) return 'draft';

  const stored = award.status;

  if (stored === 'draft' || stored === 'grievance' || stored === 'finished') {
    return stored;
  }

  const nowTime = now.getTime();
  const start = parseDate(award.startDate);
  const end = parseDate(award.endDate);

  // انتهى وقت التقديم (نهاية اليوم الأخير غير مشمولة بعد انقضائها)
  if (end && nowTime > endOfDay(end)) return 'closed';

  // لم يبدأ بعد
  if (start && nowTime < startOfDay(start)) return 'closed';

  return stored;
};

export const getEffectiveAwardStatusLabel = (
  award: AwardLike | null | undefined,
  now: Date = new Date(),
): string => {
  const status = getEffectiveAwardStatus(award, now);
  return AWARD_STATUS_LABELS[status] || status;
};

/** هل الجائزة مفتوحة فعليًا للتقديم الآن؟ */
export const isAwardEffectivelyOpen = (
  award: AwardLike | null | undefined,
  now: Date = new Date(),
): boolean => getEffectiveAwardStatus(award, now) === 'open';

/** هل انتهى وقت التقديم فعليًا؟ (يُستخدم لإغلاق الجائزة قبل تعيين المحكمين) */
export const hasAwardEnded = (
  award: AwardLike | null | undefined,
  now: Date = new Date(),
): boolean => {
  if (!award) return false;
  const end = parseDate(award.endDate);
  if (!end) return false;
  return now.getTime() > endOfDay(end);
};
