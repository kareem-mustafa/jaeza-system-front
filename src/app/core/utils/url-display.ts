/**
 * URL display helpers
 * ===================================================================
 * الروابط التي يكتبها المستخدم (رابط البحث / رابط المجلة) تأتيك
 * بأحد هذه الأشكال:
 *
 *   - عربية خام:        https://site.com/بحث
 *   - percent-encoded:  https://site.com/%D8%A8%D8%AD%D8%AB
 *   - بلا scheme:       nature.com/paper   ← إن وُضعت في href نسبي
 *                                            ستفتح داخل الموقع الخطأ
 *
 * ✅ القاعدة: نعرض الرابط ويُفتح **كما هو بالعربي** (decode آمن
 *    لمرة واحدة)، والـbrowser هو الذي يعمل encode وقت الإرسال.
 * ⚠️ هذه helpers **للعرض والفتح فقط** — لا تستعملها على أي رابط
 *    نبعثه لـAPI (`encodeURIComponent` ما زال مطلوبًا هناك).
 */

const SCHEME = /^[a-z][a-z0-9+.-]*:/i;

const safeDecode = (value: string): string => {
  try {
    return decodeURIComponent(value);
  } catch {
    // "%100%" أو أي % ليس جزءًا من encoding صالح → نتركه كما هو
    return value;
  }
};

/**
 * ✅ الشكل الذي يوضع في `{{ }}` — عربي كما هو، بلا `%D8…`.
 *
 * @returns نص جاهز للعرض، أو `''` إذا كان الرابط غير نص/فارغًا.
 */
export function displayUrl(url: string | null | undefined): string {
  if (typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!trimmed) return '';
  return safeDecode(trimmed);
}

/**
 * ✅ قيمة آمنة لـ`[href]` — عربي كما هو + مضمون `absolute`
 * (إن كتب المستخدم `site.com/x` بلا `https://`).
 *
 * @returns رابط يُفتح في تاب جديد، أو `''` إن كان فارغًا.
 */
export function externalHref(url: string | null | undefined): string {
  const href = displayUrl(url);
  if (!href) return '';
  if (SCHEME.test(href) || href.startsWith('/')) return href;
  return `https://${href}`;
}
