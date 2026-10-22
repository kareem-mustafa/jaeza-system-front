/**
 * استخراج أسباب الـvalidation من رد الـbackend
 * ===================================================================
 * الباك بيرجّع 400 بالشكل ده:
 *
 *   { success: false, message: "بيانات غير صالحة",
 *     errors: [
 *       "[internationalResearchEvaluation.0.impactFactor]: معامل التأثير لا يمكن أن يتجاوز 100",
 *       "[internationalResearchEvaluation.0.financialDetails.payment.valueWords]: Invalid input: expected string, received undefined"
 *     ] }
 *
 * ⚠️ المشكلة: `message` عام ("بيانات غير صالحة") وبيغطي الأسباب
 *    الحقيقية اللي في `errors[]`، فالواجهة كانت بتعرض العام
 *    والمستخدم مش بيعرف أصلاً عدّى إيه.
 *
 * ⚠️ مافيش أي تعديل على الباك ولا على الـinterceptor العام — ده
 *    قراءة فقط للسبب، والقرار في العرض بيتبقى للصفحة.
 */

export interface BackendFieldError {
  /** المسار كما جاء من الباك، مثل `internationalResearchEvaluation.0.impactFactor` */
  path: string;
  /** السبب كما جاء، بدون البادئة التقنية */
  message: string;
  /** كود الخطأ الموحّد من الباك (VALIDATION_ERROR...) */
  code?: string;
  /** تلميح إضافي من الباك لعرضه تحت الحقل */
  hint?: string;
}

const isRecord = (value: unknown): value is Record<string, any> =>
  typeof value === 'object' && value !== null;

/** يزيل بادئة `[path]:` وحوّل الـsnake_case لغيرها زي ما هي */
const splitPathAndMessage = (raw: string): BackendFieldError | null => {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // الشكل "[a.b.c]: reason" — الرسالة ممكن تحتوي نقط وشرطات
  const bracket = trimmed.match(/^\[([^\]]+)]\s*:?\s*([\s\S]+)$/);
  if (bracket) {
    const message = bracket[2].trim();
    if (!message) return null;
    return { path: bracket[1].trim(), message };
  }

  // الشكل "a.b.c: reason" بدون أقواس
  const colon = trimmed.match(/^([^:]+):\s*([\s\S]+)$/);
  if (colon) {
    const path = colon[1].trim();
    const message = colon[2].trim();
    if (!path || !message) return null;
    return { path, message };
  }

  // سبب من غير مسار — مينفعش نربطه بحقل
  return null;
};

/**
 * صيغتان:
 * - الموحّدة: [{ code, field, message, hint }]
 * - Zod القديمة: [{ path: [...], message }]
 */
const fromIssues = (issues: unknown[]): BackendFieldError[] => {
  const out: BackendFieldError[] = [];

  for (const issue of issues) {
    if (!isRecord(issue)) continue;
    const message = typeof issue['message'] === 'string' ? issue['message'].trim() : '';
    if (!message) continue;

    const rawPath = issue['field'] ?? issue['path'];
    const path = Array.isArray(rawPath)
      ? rawPath.map((p) => String(p)).join('.')
      : typeof rawPath === 'string'
        ? rawPath
        : '';

    out.push({
      path,
      message,
      code: typeof issue['code'] === 'string' ? issue['code'] : undefined,
      hint: typeof issue['hint'] === 'string' ? issue['hint'].trim() : undefined,
    });
  }

  return out;
};

/**
 * ✅ بيرجّع كل أسباب الـvalidation الحقيقية اللي الباك بعتها.
 *
 * @param error الـ`HttpErrorResponse` (أو أي error فيه `error` كـbody).
 * @returns قائمة `{ path, message }` — فاضية لو مافيش أخطاء حقول.
 */
export function extractBackendFieldErrors(error: unknown): BackendFieldError[] {
  if (!isRecord(error)) return [];

  const body = error['error'];
  if (!isRecord(body)) return [];

  /**
   * ✅ الرد الحالي من `middleware/validate.js` بيحط المسارات في
   *    `errorsByField` (كائن `path -> message`)، وبيحط في `errors`
   *    بس جمل عامة زي "البحث رقم 1: ... مطلوبة" من غير أي مسار.
   *
   *    فلازم نقرأ `errorsByField` الأول، وإلا هنضيّع كل reasons الحقول.
   */
  // الشكل الموحّد الجديد: { errors: [{ code, field, message, hint }] }
  const unified = body['errors'];
  if (
    Array.isArray(unified) &&
    unified.some(
      (item) => isRecord(item) && ('field' in item || 'hint' in item),
    )
  ) {
    const fromUnified = fromIssues(unified);
    if (fromUnified.length) return fromUnified;
  }

  const errorsByField = body['errorsByField'];
  if (isRecord(errorsByField)) {
    const fromMap = Object.keys(errorsByField)
      .map((path) => {
        const message = errorsByField[path];
        return typeof message === 'string' && message.trim()
          ? { path, message: message.trim() }
          : null;
      })
      .filter((x): x is BackendFieldError => x !== null);
    if (fromMap.length) return fromMap;
  }

  const issues = body['errors'] ?? body['issues'];

  if (Array.isArray(issues)) {
    const fromIssueList = fromIssues(issues);
    if (fromIssueList.length) return fromIssueList;

    // مصفوفة نصوص: "[path]: reason"
    const out: BackendFieldError[] = [];
    for (const item of issues) {
      if (typeof item !== 'string') continue;
      const parsed = splitPathAndMessage(item);
      if (parsed) out.push(parsed);
    }
    return out;
  }

  // شكل كائن: { "field.path": "reason" }
  if (isRecord(issues)) {
    return Object.keys(issues)
      .map((path) => {
        const message = issues[path];
        return typeof message === 'string' && message.trim()
          ? { path, message: message.trim() }
          : null;
      })
      .filter((x): x is BackendFieldError => x !== null);
  }

  return [];
}

/* ===================================================================
   ترجمة رسايل الـZod التقنية لعن عربي مفهوم
   =================================================================== */

/**
 * ⚠️ الباك بيرجّع رسايل Zod تقنية زي:
 *    "Invalid input: expected number, received undefined"
 *    "Invalid option: expected one of \"a\"|\"b\""
 *
 *    دي مش مفومة للمستخدم العادي، واللي كانت بتظهر في الـUI.
 *    هنا بنحوّلها لرسالة عربية بتقول بالظبط المطلوب يعمل إيه.
 */

/** نوع Zod → جملة عربية قصيرة بتكمّل جملة "لازم يكون ..." */
const ZOD_TYPE_PHRASES: Record<string, string> = {
  string: 'نص',
  number: 'رقم صحيح',
  date: 'تاريخ صحيح',
  boolean: 'قيمة صحيحة (مفعّل / غير مفعّل)',
  array: 'قائمة',
  object: 'بيانات',
};

const INVALID_TYPE =
  /invalid[_ ]?(?:type|input)\s*:?\s*expected\s+([a-z]+)\s*,?\s*received\s+([a-z]+)/i;

const INVALID_OPTION = /invalid[_ ]?option\s*:?\s*expected\s+one\s+of\s+(.+)$/i;

const REQUIRED_MESSAGE = /^(?:required|invalid_input.*required)\b/i;

/**
 * ✅ بيحوّل سبب الـvalidation لرسالة عربية مفهومة.
 *
 * @param message السبب كما جاء من الباك.
 * @returns رسالة عربية، أو نفس الأصل لو كانت بالعربي أصلاً.
 */
export function humanizeValidationMessage(message: string): string {
  if (typeof message !== 'string') return '';
  const raw = message.trim();
  if (!raw) return '';

  // 1) "Invalid option: expected one of "x"|"y"" → اختر قيمة من: x، y
  const option = raw.match(INVALID_OPTION);
  if (option) {
    const values = option[1]
      .split('|')
      .map((v) => v.trim().replace(/^["']|["']$/g, ''))
      .filter(Boolean);

    if (values.length) {
      return `اختر قيمة من: ${values.join('، ')}`;
    }
  }

  // 2) "Invalid input: expected number, received undefined"
  const type = raw.match(INVALID_TYPE);
  if (type) {
    const expected = type[1].toLowerCase();
    const phrase = ZOD_TYPE_PHRASES[expected];
    return phrase ? `لازم يكون ${phrase}` : 'القيمة المدخلة غير صالحة';
  }

  // 3) "Required" → مطلوب
  if (REQUIRED_MESSAGE.test(raw)) {
    return 'مطلوب — الحقل ده فاضي';
  }

  // 4) لو الباك بعت بالعربي (زي "معامل التأثير لا يمكن أن يتجاوز 100")
  //    بنمسحها زي ما هي — دي مفومة أصلاً.
  if (/[\u0600-\u06FF]/.test(raw)) return raw;

  // 5) أي رسالة تقنية تانية → بنخفيها خلف جملة عامة بدل ما نطلع jargon
  return 'القيمة المدخلة غير صالحة';
}

/**
 * ✅ الرسالة النهائية اللي بتظهر للمستخدم: اسم الحقل + السبب بالعربي.
 *
 * مثال: "البحث رقم 1 — المبلغ (رقم): لازم يكون رقم صحيح"
 */
export function formatValidationMessage(
  label: string,
  message: string
): string {
  const human = humanizeValidationMessage(message);
  return label ? `${label}: ${human}` : human;
}
