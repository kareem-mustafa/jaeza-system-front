/* ============================================================
   Date → <input type="date"> helper
   ------------------------------------------------------------
   ⚠️ لماذا هذا الملف موجود؟
   الباك يخزّن `publishDate` / `payment.date` كـ Mongoose `Date`:
       publishDate: { type: Date }
   فيحوّل النص "YYYY-MM-DD" لـ Date وقت الحفظ، ويعيده في الـ API
   كـ ISO-8601 كامل:
       "2026-09-30T00:00:00.000Z"
   و`<input type="date">` يقبل "YYYY-MM-DD" فقط — فأي قيمة أخرى
   يطبّعها الـ browser (sanitize) ويترك الحقل **فارغًا**، ويستمر
   الـ FormControl ممسكًا بالـ ISO string الذي يفشل أيضًا في تحقق
   `isoDate` (^\d{4}-\d{2}-\d{2}$) تابع للباك.
   ✅ الحل: نطبّع التاريخ لـ "YYYY-MM-DD" قبل دخوله الـ FormControl.
   Convention المشروع: دوال في `core/utils` + fallback ''.
   ============================================================ */

/**
 * ✅ يحوّل تاريخ (من الـ API أو من الـ form) لـ صيغة `<input type="date">`.
 *
 * @param value تاريخ من الـ API ("YYYY-MM-DD" أو ISO-8601) أو `Date`
 * @returns "YYYY-MM-DD" أو '' إذا لم يوجد تاريخ / تاريخ غير صالح
 */
export function toDateInputValue(
  value: string | Date | null | undefined
): string {
  if (!value) return '';

  // ✅ "YYYY-MM-DD" أو "YYYY-MM-DDTHH:mm:ss.sssZ" → أول 10 حروف.
  //    هذا يضمن round-trip بدون أي تحويل timezone: الباك يخزّن
  //    التاريخ كـ UTC midnight، فالتاريخ المقصود هو أول 10 حروف بالضبط.
  if (typeof value === 'string') {
    const match = value.trim().match(/^(\d{4}-\d{2}-\d{2})/);
    if (match) return match[1];
  }

  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';

  // ✅ UTC — لكي لا تتحرك التواريخ القادمة من الباك (UTC midnight)
  //    حسب timezone المتصفح.
  const yyyy = date.getUTCFullYear();
  const mm = String(date.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(date.getUTCDate()).padStart(2, '0');

  return `${yyyy}-${mm}-${dd}`;
}

/* ============================================================
   فلاتر المدى المطبّق (تعديلات استثنائية §8)
   القيم تُمرَّر كـ `yyyy-mm-dd` من `<input type="date">`،
   والعرض `dd/mm/yyyy` لاتيني داخل عنصر معزول الاتجاه.
   ============================================================ */

/** المدى الافتراضي لشاشات الاستثناءات (§8): نوفمبر 2026. */
export const EXC_DEFAULT_FROM = '2026-11-01';
export const EXC_DEFAULT_TO = '2026-11-30';
/** المدى الافتراضي لشاشة الطلبات (§8.6): آخر شهرين. */
export const EXC_APPS_DEFAULT_FROM = '2026-10-01';
export const EXC_APPS_DEFAULT_TO = '2026-11-30';

/** يحوّل قيمة تاريخ إلى `dd/mm/yyyy` للعرض داخل `direction:ltr`. */
export function formatDdMmYyyy(value: string | Date | null | undefined): string {
  const input = toDateInputValue(value as string | Date | null | undefined);
  if (!input) return '—';
  const [yyyy, mm, dd] = input.split('-');
  return `${dd}/${mm}/${yyyy}`;
}

/**
 * تاريخ ووقت للعرض بأرقام لاتينية موحّدة: `13/12/2026 9:05 م`.
 * يُستخدم في كل سجلات التعديلات بدل صيغ `toLocale*` أو أنابيب التاريخ المتعددة.
 */
export function formatDdMmYyyyTime(value: string | Date | null | undefined): string {
  if (!value) return '—';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  const hours24 = date.getHours();
  const hour12 = hours24 % 12 || 12;
  const minutes = String(date.getMinutes()).padStart(2, '0');
  const suffix = hours24 < 12 ? 'ص' : 'م';
  return `${dd}/${mm}/${yyyy} ${hour12}:${minutes} ${suffix}`;
}

/** هل يقع التاريخ داخل المدى (شامل الطرفين)؟ التاريخ الغائب/غير الصالح يمرّ. */
export function dateInRange(
  value: string | Date | null | undefined,
  from: string,
  to: string,
): boolean {
  const input = toDateInputValue(value as string | Date | null | undefined);
  if (!input) return true;
  if (from && input < from) return false;
  if (to && input > to) return false;
  return true;
}

export type RangePreset = '7d' | '30d' | 'month' | '2m';

/**
 * بريسيتس المدى مثبّتة على مرساة `2026-11-30` (§8) حتى يغطي المدى
 * الافتراضي كل صفوف الشاشات الحالية بدل الانزلاق مع تاريخ اليوم.
 */
export function rangeForPreset(preset: RangePreset): { from: string; to: string } {
  switch (preset) {
    case '7d':
      return { from: '2026-11-24', to: EXC_DEFAULT_TO };
    case '2m':
      return { from: EXC_APPS_DEFAULT_FROM, to: EXC_APPS_DEFAULT_TO };
    case '30d':
    case 'month':
    default:
      return { from: EXC_DEFAULT_FROM, to: EXC_DEFAULT_TO };
  }
}
