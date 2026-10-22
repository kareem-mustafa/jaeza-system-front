/* ============================================================
   Date → <input type="date"> helper
   ------------------------------------------------------------
   ⚠️ ليه الملف ده موجود؟
   الباك بيخزّن `publishDate` / `payment.date` كـ Mongoose `Date`:
       publishDate: { type: Date }
   فبيحوّل النص "YYYY-MM-DD" لـ Date وقت الحفظ، وبيرجّعه في الـ API
   كـ ISO-8601 كامل:
       "2026-09-30T00:00:00.000Z"
   و`<input type="date">` بيقبل "YYYY-MM-DD" بس — فأي قيمة تانية
   الـ browser بيعملها sanitize ويسيب الحقل **فاضي**، والـ FormControl
   بيفضل ماسك الـ ISO string اللي كمان بيفشل في تحقق
   `isoDate` (^\d{4}-\d{2}-\d{2}$) بتاع الباك.
   ✅ الحل: نطبّع التاريخ لـ "YYYY-MM-DD" قبل ما يدخل الـ FormControl.
   Convention المشروع: دوال في `core/utils` + fallback ''.
   ============================================================ */

/**
 * ✅ يحوّل تاريخ (من الـ API أو من الـ form) لـ صيغة `<input type="date">`.
 *
 * @param value تاريخ من الـ API ("YYYY-MM-DD" أو ISO-8601) أو `Date`
 * @returns "YYYY-MM-DD" أو '' لو مفيش تاريخ / تاريخ غلط
 */
export function toDateInputValue(
  value: string | Date | null | undefined
): string {
  if (!value) return '';

  // ✅ "YYYY-MM-DD" أو "YYYY-MM-DDTHH:mm:ss.sssZ" → أول 10 حروف.
  //    ده بيضمن round-trip بدون أي تحويل timezone: الباك بيخزّن
  //    التاريخ كـ UTC midnight، فالتاريخ المقصود هو أول 10 حروف بالظبط.
  if (typeof value === 'string') {
    const match = value.trim().match(/^(\d{4}-\d{2}-\d{2})/);
    if (match) return match[1];
  }

  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';

  // ✅ UTC — عشان التواريخ اللي جاية من الباك (UTC midnight) ما تتحرّكش
  //    حسب timezone المتصفح.
  const yyyy = date.getUTCFullYear();
  const mm = String(date.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(date.getUTCDate()).padStart(2, '0');

  return `${yyyy}-${mm}-${dd}`;
}
