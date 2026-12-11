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
