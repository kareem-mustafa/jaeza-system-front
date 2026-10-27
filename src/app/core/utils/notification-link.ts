/**
 * Notification link helpers
 * ===================================================================
 * الـ`link` قادم من الداتابيز، فيختلف الشكل بين الإشعارات:
 *
 *   - "/applicant/my-applications"      → slash في الأول
 *   - "applicant/my-applications"       → من غير slash
 *   - "/applicant/select-award?prizeId=1" → فيه query params
 *   - "/x#details"                      → فيه fragment
 *   - "" | null | "   "                 → لا رابط
 *
 * ⚠️ لا يوجد أي mapping لـnotificationType ولا أي hard-code لـroutes —
 *    هذه الدالة تعمل normalization للشكل فقط، والقرار النهائي
 *    يبقى للـAngular Router.
 */

/** ✅ رابط داخل الـSPA أم لا (لا absolute/protocol-relative). */
const ABSOLUTE_URL = /^[a-z][a-z0-9+.-]*:/i;

/**
 * ✅ يحوّل `notification.link` لـURL صالح للـAngular Router.
 *
 * القواعد:
 *  - `null` / `undefined` / رقم / نص فارغ / مسافات → `null`
 *    (أي: لا تنقّل، دون خطأ)
 *  - رابط خارجي (`https://…`) أو protocol-relative (`//…`) → `null`
 *    (لا أي تنقّل، لأنه ليس route داخليًا)
 *  - يضمن `/` واحدة في البداية — يفسّر Angular الحالتين صحيحًا،
 *    لكن التوحيد يلغي التباس الـrelative
 *  - الـquery params والـfragment يبقيان كما هما
 *
 * @returns الرابط بعد الـnormalization، أو `null` إذا لا تنقّل.
 */
export function normalizeNotificationLink(link: unknown): string | null {
  if (typeof link !== 'string') return null;

  const trimmed = link.trim();
  if (!trimmed) return null;

  // روابط خارجية — ليست routes داخل الـSPA
  if (ABSOLUTE_URL.test(trimmed) || trimmed.startsWith('//')) return null;

  const withLeadingSlash = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;

  // "/a" و"//a" و"///a" → "/a"
  return withLeadingSlash.replace(/^\/{2,}/, '/');
}

/**
 * ✅ هل هذا الـroute يعمل فعلًا؟ (دون معرفة شكل الـroutes)
 * نقارن الـpath فقط — الـquery/الـfragment غير مهمين هنا.
 */
export function toPathOnly(url: string): string {
  return url.split('#')[0].split('?')[0];
}
