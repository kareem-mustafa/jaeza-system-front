/* ============================================================
   Relative time helper — "منذ ٥ دقائق"
   ------------------------------------------------------------
   ⚠️ لا يوجد في المشروع أي helper للوقت النسبي (ولا pipes أصلًا)،
      فنعمله هنا مرة واحدة بدلًا من تكراره في كل component.
   Convention المشروع: `Intl.DateTimeFormat('ar-EG', ...)`
   + fallback '—' للتواريخ غير الصالحة.
   ============================================================ */

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const WEEK = 7 * DAY;

/**
 * ✅ يحوّل تاريخ لوقت نسبي بالعربي.
 *
 * @param value تاريخ من الـAPI (ISO string) أو Date
 * @returns  "الآن" / "منذ ٥ دقائق" / "منذ ٣ ساعات" / "منذ يومين" ...
 *          أو '—' إذا كان التاريخ غير صالح
 */
export function timeAgo(
  value: string | Date | null | undefined
): string {
  if (!value) return '—';

  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '—';

  const diff = Date.now() - date.getTime();

  // في المستقبل أو أقل من دقيقة → "الآن"
  if (diff < MINUTE) return 'الآن';

  if (diff < HOUR) {
    const m = Math.floor(diff / MINUTE);
    return m === 1 ? 'منذ دقيقة' : m === 2 ? 'منذ دقيقتين' : `منذ ${m} دقيقة`;
  }

  if (diff < DAY) {
    const h = Math.floor(diff / HOUR);
    if (h === 1) return 'منذ ساعة';
    if (h === 2) return 'منذ ساعتين';
    if (h <= 10) return `منذ ${h} ساعات`;
    return 'منذ نصف يوم';
  }

  if (diff < WEEK) {
    const d = Math.floor(diff / DAY);
    if (d === 1) return 'أمس';
    if (d === 2) return 'منذ يومين';
    return `منذ ${d} أيام`;
  }

  // ✅ بعد أسبوع رجع للتاريخ المطلق — نفس convention المشروع
  return new Intl.DateTimeFormat('ar-EG', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(date);
}

/**
 * ✅ تاريخ مطلق كامل — للصفحة المستقلة (وقت + تاريخ).
 * نفس pattern الـ`formatDate` الموجود في 12+ component.
 */
export function formatNotificationDate(
  value: string | Date | null | undefined,
  fallback = '—'
): string {
  if (!value) return fallback;

  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return fallback;

  return new Intl.DateTimeFormat('ar-EG', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}
