import {
  DEFAULT_ERROR_MESSAGE,
  extractBackendMessage,
  sanitizeErrorMessage,
} from './error-message';

/**
 * كل رسالة خطأ بتظهر للمستخدم لازم تكون بالعربي ومكتوبة عندنا.
 *
 * نص الـbackend بيتقرأ هنا للمطابقة بس (عشان نعرف الخطأ ده نوعه إيه)،
 * ومبيتعرضش للمستخدم أبدًا — عشان ما يشوفش رسائل إنجليزية أو
 * تفاصيل تقنية زي رابط أو كود خطأ.
 */

export const USER_ERROR_MESSAGES = {
  network:
    'تعذّر الاتصال بالإنترنت. تحقّق من الشبكة وحاول مرة أخرى.',
  timeout: 'استغرق الطلب وقتًا طويلًا. حاول مرة أخرى.',
  server: 'خدمة النظام غير متاحة حاليًا. حاول بعد قليل.',
  unauthorized: 'انتهت جلستك أو ليس لديك صلاحية. سجّل الدخول من جديد.',
  notFound: 'البيانات المطلوبة غير موجودة.',
  tooManyRequests: 'محاولات كثيرة في وقت قصير. انتظر قليلًا ثم حاول مرة أخرى.',
  invalidData: 'البيانات المدخلة غير صحيحة. راجع الحقول المطلوبة.',
  duplicate: 'هذه البيانات مسجّلة من قبل.',
  generic: 'حدث خطأ غير متوقع. حاول مرة أخرى.',
} as const;

interface MessageRule {
  pattern: RegExp;
  message: string;
}

/**
 * الترتيب مهم: الأنواع المحدّدة قبل العامة.
 * كل رسالة هنا مكتوبة للمستخدم مباشرة.
 */
const MESSAGE_RULES: MessageRule[] = [
  {
    // Transports
    pattern:
      /(network\s*error|failed\s*to\s*fetch|err_(?:internet|network)|econnrefused|تعذّر? الاتصال|تعذر? الاتصال|فشل الاتصال)/i,
    message: USER_ERROR_MESSAGES.network,
  },
  {
    pattern: /(timeout|timed\s*out|etimedout)/i,
    message: USER_ERROR_MESSAGES.timeout,
  },
  {
    pattern: /(too\s*many\s*requests|rate\s*limit|429)/i,
    message: USER_ERROR_MESSAGES.tooManyRequests,
  },

  // Business rules
  {
    pattern:
      /(?:e-?mail|بريد)[^\n]{0,40}(?:exist|already|taken|used|register|duplicate|موجود|مسجّل|مسجل|مكرر)/i,
    message:
      'البريد الإلكتروني مسجّل من قبل. سجّل الدخول بدلًا من إنشاء حساب جديد.',
  },
  {
    pattern:
      /(?:otp|code|token|رمز|كود)[^\n]{0,40}(?:invalid|incorrect|wrong|not\s*match|expired|خطأ|خطيء|غير صحيح|منتهي|غير صالح)/i,
    message:
      'رمز التحقق غير صحيح أو منتهي الصلاحية. اطلب رمزًا جديدًا وحاول مرة أخرى.',
  },
  {
    pattern:
      /(?:password|كلمة\s*المرور)[^\n]{0,40}(?:invalid|incorrect|wrong|mismatch|not\s*match|خطأ|خاطئة|غير صحيحة|غير متطابق)/i,
    message: 'كلمة المرور غير صحيحة. تأكد منها وحاول مرة أخرى.',
  },
  {
    pattern:
      /(?:user|account|حساب|مستخدم)[^\n]{0,40}(?:not\s*found|does\s*n[o']?t\s*exist|no\s*user|غير موجود|لا يوجد|غير مسجل)/i,
    message: 'الحساب غير موجود. تأكد من البيانات المدخلة.',
  },
  {
    pattern: /(?:e11000|duplicate\s*key|duplicate\s*entry)/i,
    message: USER_ERROR_MESSAGES.duplicate,
  },
  {
    pattern:
      /(?:file|attachment|ملف|مرفق)[^\n]{0,40}(?:large|size|too\s*big|exceed|limit|كبير|حجم)/i,
    message: 'حجم الملف أكبر من الحد المسموح. جرّب ملفًا أصغر.',
  },
  {
    pattern:
      /(?:unauthor|forbidden|not\s*authenticated|access\s*denied|401|403|غير مصرح|غير مسموح)/i,
    message: USER_ERROR_MESSAGES.unauthorized,
  },
  {
    pattern:
      /(?:not\s*found|404|الغير موجودة|غير موجود)/i,
    message: USER_ERROR_MESSAGES.notFound,
  },
  {
    pattern:
      /(?:validation|invalid\s*(?:field|input|data|value)|is\s*required|missing\s*field|required|قيمة غير صالحة|قيمة غير صحيحة|بيانات غير صحيحة|بيانات غير صالحة|حقول مطلوبة|حقل مطلوب|بيانات ناقصة)/i,
    message: USER_ERROR_MESSAGES.invalidData,
  },
  {
    pattern:
      /(?:internal\s*server|service\s*unavailable|bad\s*gateway|500|502|503|504)/i,
    message: USER_ERROR_MESSAGES.server,
  },
];

/** رسائل fallback العامة اللي مش مفيدة للمستخدم. */
const GENERIC_FALLBACK_PATTERN = /^حدث خطأ( غير متوقع)?\.?$/;

const isRecord = (value: unknown): value is Record<string, any> =>
  typeof value === 'object' && value !== null;

const readStatus = (error: unknown): number => {
  if (typeof error === 'number') return error;
  if (!isRecord(error)) return 0;

  const status = Number(error['status'] ?? error['statusCode'] ?? 0);
  return Number.isFinite(status) ? status : 0;
};

/**
 * بيجمع نص الـbackend للمطابقة فقط — النص ده عمره ما بيتعرض.
 */
const readSearchableText = (error: unknown): string => {
  if (typeof error === 'string') return error;
  if (!isRecord(error)) return '';

  const parts = [error['message'], error['name'], error['error']];

  for (const part of parts) {
    const extracted = extractBackendMessage(part);
    if (extracted) return extracted;
  }

  return '';
};

const messageForStatus = (status: number): string => {
  if (status === 401 || status === 403) return USER_ERROR_MESSAGES.unauthorized;
  if (status === 404) return USER_ERROR_MESSAGES.notFound;
  if (status === 429) return USER_ERROR_MESSAGES.tooManyRequests;
  if (status >= 500) return USER_ERROR_MESSAGES.server;
  return '';
};

/**
 * فشل الاتصال نفسه (مش خطأ من السيرفر ولا خطأ في البيانات):
 * `status: 0` أو `ErrorEvent` أو طلب ما وصلش OrigIn.
 */
const isTransportError = (error: unknown): boolean => {
  if (!isRecord(error)) return false;
  if (error['name'] === 'ErrorEvent') return true;
  if (readStatus(error) === 0 && !readSearchableText(error)) return true;
  return false;
};

const EXPIRED_PATTERN =
  /(expired|expiry|invalid\s*token|token\s*(?:is\s*)?invalid|انتهت|منتهي|منقضي|صالحية)/i;

/**
 * هل الخطأ ده بسبب انتهاء صلاحية الجلسة/الرمز؟
 * مفيد للصفحات اللي بتحوّل المستخدم لخطوة تانية لما صلاحيته تخلص.
 */
export const isExpiredError = (error: unknown): boolean => {
  const status = readStatus(error);
  if (status === 401 || status === 403 || status === 410) return true;

  const searchable = readSearchableText(error);
  return Boolean(searchable) && EXPIRED_PATTERN.test(searchable);
};

/**
 * الرسالة النهائية للمستخدم: دايمًا نص عربي واضح بتوعّد عليه الصفحة.
 *
 * @param error الخطأ الأصلي (من الـAPI أو من المتصفح).
 * @param fallback الرسالة الواضحة اللي الصفحة مدهّاها لنفسها.
 */
export const getUserErrorMessage = (
  error: unknown,
  fallback: string = DEFAULT_ERROR_MESSAGE
): string => {
  const searchable = readSearchableText(error);

  for (const rule of MESSAGE_RULES) {
    if (searchable && rule.pattern.test(searchable)) return rule.message;
  }

  const statusMessage = messageForStatus(readStatus(error));
  if (statusMessage) return statusMessage;

  if (isTransportError(error)) return USER_ERROR_MESSAGES.network;

  const safeFallback = sanitizeErrorMessage(fallback);
  if (safeFallback && !GENERIC_FALLBACK_PATTERN.test(safeFallback)) {
    return safeFallback;
  }

  return USER_ERROR_MESSAGES.generic;
};
