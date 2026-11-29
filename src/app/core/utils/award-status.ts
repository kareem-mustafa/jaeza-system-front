import { Award, AwardStatus, AWARD_STATUS_LABELS } from '../models/award';

/**
 * الحالة الفعلية للجائزة — مصدر واحد لكل الشاشات (إدارة الجوائز / المتقدم /
 * تفاصيل الجائزة / طلبات التفوق).
 *
 * القاعدة (نفس مصدر الحقيقة في الباك إند):
 * - الباك إند يقبل/يرفض التقديم على `status` المخزّن فقط
 *   (`utils/awardStatus.js` → isAwardOpen = status === "open")،
 *   والتواريخ تُحدَّث بها الحالة عبر Cron (`awardStatusScheduler`).
 * - لذلك لا نعيد حساب فتح/غلق الجائزة من التواريخ في الواجهة: أي اختلاف
 *   في التوقيت أو تاريخ بلا وقت أو تأخّر الـCron كان يجعل جائزة "open"
 *   في قاعدة البيانات تظهر "closed".
 * - "مسودة" و"قيد تظلم" و"مُنجزة" تُترك كما جاءت من الـAPI.
 */

type AwardLike = Pick<Award, 'status' | 'startDate' | 'endDate'>;

const parseDate = (value?: string | null): Date | null => {
  if (!value) return null;
  const date = new Date(value);
  return isNaN(date.getTime()) ? null : date;
};

/** نهاية اليوم الأخير شاملًا كل ساعاته (23:59:59.999) */
export const endOfDay = (date: Date): number =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate(), 23, 59, 59, 999).getTime();

/** تطبيع الحالة القادمة من الـAPI (`OPEN` / `active` / true → `open`). */
export const normalizeAwardStatus = (
  status: unknown,
): AwardStatus | null => {
  if (status === true) return 'open';
  if (status === false || status === null || status === undefined) return null;

  const value = String(status).trim().toLowerCase();
  if (!value) return null;
  if (value === 'active' || value === 'opened') return 'open';

  return (Object.keys(AWARD_STATUS_LABELS) as AwardStatus[]).includes(
    value as AwardStatus,
  )
    ? (value as AwardStatus)
    : null;
};

export const getEffectiveAwardStatus = (
  award: AwardLike | null | undefined,
  _now: Date = new Date(),
): AwardStatus => normalizeAwardStatus(award?.status) ?? 'draft';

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
