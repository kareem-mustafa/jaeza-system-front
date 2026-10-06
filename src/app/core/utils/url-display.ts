/**
 * URL display helpers
 * ===================================================================
 * الروابط اللي بيكتبها المستخدم (رابط البحث / رابط المجلة) بتوصلك
 * بأحد الأشكال دي:
 *
 *   - عربية خام:        https://site.com/بحث
 *   - percent-encoded:  https://site.com/%D8%A8%D8%AD%D8%AB
 *   - من غير scheme:    nature.com/paper   ← لو اتحطّت في href نسبي
 *                                            هتفتح جوّه الموقع الغلط
 *
 * ✅ القاعدة: نعرض الرابط ويتفتح **زي ما هو بالعربي** (decode آمن
 *    لمرة واحدة)، والـbrowser هو اللي بيعمل encode وقت الإرسال.
 * ⚠️ دول helpers **للعرض والفتح بس** — ماتستعملهمش على أي رابط
 *    بنبعته لـAPI (`encodeURIComponent` لسه مطلوب هناك).
 */

const SCHEME = /^[a-z][a-z0-9+.-]*:/i;

const safeDecode = (value: string): string => {
  try {
    return decodeURIComponent(value);
  } catch {
    // "%100%" أو أي % مش جزء من encoding صالح → نسيبه زي ما هو
    return value;
  }
};

/**
 * ✅ الشكل اللي يتحطّ في `{{ }}` — عربي زي ما هو، من غير `%D8…`.
 *
 * @returns نص جاهز للعرض، أو `''` لو الرابط مش نص/فاضي.
 */
export function displayUrl(url: string | null | undefined): string {
  if (typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!trimmed) return '';
  return safeDecode(trimmed);
}

/**
 * ✅ قيمة آمنة لـ`[href]` — عربي زي ما هو + مضمون `absolute`
 * (لو المستخدم كتب `site.com/x` من غير `https://`).
 *
 * @returns رابط يتفتح في تاب جديد، أو `''` لو فاضي.
 */
export function externalHref(url: string | null | undefined): string {
  const href = displayUrl(url);
  if (!href) return '';
  if (SCHEME.test(href) || href.startsWith('/')) return href;
  return `https://${href}`;
}
