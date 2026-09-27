/**
 * Notification link helpers
 * ===================================================================
 * الـ`link` جاي من الداتابيز، فالشكل بيفرق بين الإشعارات:
 *
 *   - "/applicant/my-applications"      → slash في الأول
 *   - "applicant/my-applications"       → من غير slash
 *   - "/applicant/select-award?prizeId=1" → فيه query params
 *   - "/x#details"                      → فيه fragment
 *   - "" | null | "   "                 → مافيش رابط
 *
 * ⚠️ مافيش أي mapping لـnotificationType ولا أي hard-code لـroutes —
 *    الدالة دي بتعمل normalization للشكل بس، والقرار النهائي
 *    بيتبقى للـAngular Router.
 */

/** ✅ رابط جوه الـSPA ولا لأ (مش absolute/protocol-relative). */
const ABSOLUTE_URL = /^[a-z][a-z0-9+.-]*:/i;

/**
 * ✅ يحوّل `notification.link` لـURL صالح للـAngular Router.
 *
 * القواعد:
 *  - `null` / `undefined` / رقم / نص فاضي / مسافات → `null`
 *    (يعني: مافيش تنقّل، من غير error)
 *  - رابط خارجي (`https://…`) أو protocol-relative (`//…`) → `null`
 *    (منعاش أي تنقّل، لأن ده مش route داخلي)
 *  - بيضمن `/` واحدة في الأول —Angular بيفسّر الحالتين صح،
 *    بس التوحيد بيلغي التباس الـrelative
 *  - الـquery params والـfragment بيفضلوا زي ما هم
 *
 * @returns الرابط بعد الـnormalization، أو `null` لو مافيش تنقّل.
 */
export function normalizeNotificationLink(link: unknown): string | null {
  if (typeof link !== 'string') return null;

  const trimmed = link.trim();
  if (!trimmed) return null;

  // روابط خارجية — مش routes جوّه الـSPA
  if (ABSOLUTE_URL.test(trimmed) || trimmed.startsWith('//')) return null;

  const withLeadingSlash = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;

  // "/a" و"//a" و"///a" → "/a"
  return withLeadingSlash.replace(/^\/{2,}/, '/');
}

/**
 * ✅ هل الـroute ده شغّال فعلاً؟ (من غير ما نعرف شكل الـroutes)
 * بنقارن الـpath فقط — الـquery/الـfragment مش مهمين هنا.
 */
export function toPathOnly(url: string): string {
  return url.split('#')[0].split('?')[0];
}
