/**
 * استخراج أسباب الـvalidation من رد الـbackend
 * ===================================================================
 * الباك يعيد 400 بالشكل التالي:
 *
 *   { success: false, message: "بيانات غير صالحة",
 *     errors: [
 *       "[internationalResearchEvaluation.0.impactFactor]: معامل التأثير لا يمكن أن يتجاوز 100",
 *       "[internationalResearchEvaluation.0.financialDetails.payment.valueWords]: Invalid input: expected string, received undefined"
 *     ] }
 *
 * ⚠️ المشكلة: `message` عام ("بيانات غير صالحة") ويغطي الأسباب
 *    الحقيقية الموجودة في `errors[]`، فكانت الواجهة تعرض العام
 *    ولا يعرف المستخدم أصلًا ما حدث.
 *
 * ⚠️ لا يوجد أي تعديل على الباك ولا على الـinterceptor العام — هذه
 *    قراءة فقط للسبب، والقرار في العرض يبقى للصفحة.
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

/** يزيل بادئة `[path]:` ويحوّل الـsnake_case لغيرها كما هي */
const splitPathAndMessage = (raw: string): BackendFieldError | null => {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // الشكل "[a.b.c]: reason" — قد تحتوي الرسالة على نقاط وشرطات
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

  // سبب من غير مسار — لا يمكن ربطه بحقل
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
 * ✅ يعيد كل أسباب الـvalidation الحقيقية التي أرسلها الباك.
 *
 * @param error الـ`HttpErrorResponse` (أو أي error فيه `error` كـbody).
 * @returns قائمة `{ path, message }` — فارغة إذا لم تكن هناك أخطاء حقول.
 */
export function extractBackendFieldErrors(error: unknown): BackendFieldError[] {
  if (!isRecord(error)) return [];

  const body = error['error'];
  if (!isRecord(body)) return [];

  /**
   * ✅ الرد الحالي من `middleware/validate.js` يضع المسارات في
   *    `errorsByField` (كائن `path -> message`)، ويضع في `errors`
   *    جملًا عامة فقط مثل "البحث رقم 1: ... مطلوبة" من دون أي مسار.
   *
   *    لذا يجب قراءة `errorsByField` أولًا، وإلا سنفقد كل أسباب الحقول.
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
   ترجمة رسائل الـZod التقنية إلى عربي مفهوم
   =================================================================== */

/**
 * ⚠️ يعيد الباك رسائل Zod تقنية مثل:
 *    "Invalid input: expected number, received undefined"
 *    "Invalid option: expected one of \"a\"|\"b\""
 *
 *    وهي غير مفهومة للمستخدم العادي، وكانت تظهر في الـUI.
 *    نحوّلها هنا إلى رسالة عربية تقول بالضبط ما المطلوب فعله.
 */

/** نوع Zod → جملة عربية قصيرة تكمل جملة "يجب أن يكون ..." */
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
 * ✅ يحوّل سبب الـvalidation إلى رسالة عربية مفهومة.
 *
 * @param message السبب كما جاء من الباك.
 * @returns رسالة عربية، أو نفس الأصل إذا كانت بالعربي أصلًا.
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
      return `يُرجى اختيار قيمة من: ${values.join('، ')}`;
    }
  }

  // 2) "Invalid input: expected number, received undefined"
  const type = raw.match(INVALID_TYPE);
  if (type) {
    const expected = type[1].toLowerCase();
    const phrase = ZOD_TYPE_PHRASES[expected];
    return phrase ? `يجب أن يكون ${phrase}` : 'القيمة المدخلة غير صالحة';
  }

  // 3) "Required" → مطلوب
  if (REQUIRED_MESSAGE.test(raw)) {
    return 'يُرجى إدخال قيمة لهذا الحقل.';
  }

  // 4) إذا أرسل الباك بالعربية (مثل "معامل التأثير لا يمكن أن يتجاوز 100")
  //    نمررها كما هي — فهي مفهومة أصلًا.
  if (/[\u0600-\u06FF]/.test(raw)) return raw;

  // 5) أي رسالة تقنية أخرى → نخفيها خلف جملة عامة بدلًا من إظهار مصطلحات تقنية (jargon)
  return 'القيمة المدخلة غير صالحة';
}

/**
 * ✅ الرسالة النهائية التي تظهر للمستخدم: اسم الحقل + السبب بالعربية.
 *
 * مثال: "البحث رقم 1 — المبلغ (رقم): يجب أن يكون رقم صحيح"
 */
export function formatValidationMessage(
  label: string,
  message: string
): string {
  const human = humanizeValidationMessage(message);
  return label ? `${label}: ${human}` : human;
}
