/**
 * سجل رسائل الأخطاء العامة (403 / 404 / 500 / شبكة / تسجيل دخول).
 *
 * المصدر الحقيقي هو الباك: `GET /api/config/form-rules` → `globalErrors`.
 * الـ`FormRulesService` بيملا السجل ده أول ما rules تتحمّل.
 *
 * القيم الافتراضية هنا مجرد fallback لو الـmetadata لسه ما وصلتش
 * (يعني الـbackend مش شغال) — في التشغيل الطبيعي الباك هو اللي بيحدد.
 */

export type GlobalErrorKey =
  | 'network'
  | 'timeout'
  | 'server'
  | 'unauthorized'
  | 'forbidden'
  | 'notFound'
  | 'tooManyRequests'
  | 'invalidData'
  | 'duplicate'
  | 'locked'
  | 'generic';

const DEFAULT_MESSAGES: Record<GlobalErrorKey, string> = {
  network: 'مفيش اتصال بالسيرفر',
  timeout: 'الطلب استغرق وقتًا طويلًا',
  server: 'حدث خطأ في الخادم',
  unauthorized: 'انتهت صلاحية الجلسة، سجّل الدخول مرة أخرى',
  forbidden: 'غير مسموح لك بالوصول إلى هذا المورد',
  notFound: 'العنصر المطلوب غير موجود',
  tooManyRequests: 'عدد الطلبات كبير أوي، استنى شوية وحاول تاني',
  invalidData: 'البيانات المدخلة غير صحيحة',
  duplicate: 'هذه البيانات مسجّلة من قبل',
  locked: 'لا يمكن التعديل بعد بدء التحكيم',
  generic: 'حدث خطأ غير متوقع',
};

const DEFAULT_HINTS: Record<GlobalErrorKey, string> = {
  network: 'اتأكد من الإنترنت وجرّب تاني. لو فشلت، كلّم الدعم الفني.',
  timeout: 'الطلب كبير أوي أو الشبكة بطيئة — قلّل حجم الطلب وجرّب تاني.',
  server:
    'المشكلة من السيرفر مش من بياناتك. جرّب تاني بعد شوية، ولو فضلت قوم بلّغ الأدمن.',
  unauthorized: 'سجّل الدخول من جديد ثم ارجع للصفحة اللي كنت فيها.',
  forbidden: 'لو معندكش صلاحية، كلّم رئيس اللجنة أو الأدمن المسؤول.',
  notFound: 'يمكن يكون اتحذف أو اتغيّر — حدّث الصفحة وحاول تاني.',
  tooManyRequests: 'استنى شوية قبل ما تطلب تاني.',
  invalidData: 'راجع الحقول المطلوبة في الفورم وحاول تاني.',
  duplicate: 'استخدم بيانات تانية أو عدّل السجل الموجود.',
  locked: 'الطلب اتقفل للتعديل لأن التحكيم بدأ — استنى لما اللجنة تخلص.',
  generic: 'جرّب تاني، ولو فضلت المشكلة قوم بلّغ الدعم الفني.',
};

/* خريطة: كود الباك → المفتاح المحلي */
const KEY_BY_BACKEND_CODE: Record<string, GlobalErrorKey> = {
  NETWORK_ERROR: 'network',
  TIMEOUT: 'timeout',
  INTERNAL_ERROR: 'server',
  UNAUTHENTICATED: 'unauthorized',
  SESSION_EXPIRED: 'unauthorized',
  TOKEN_INVALID: 'unauthorized',
  FORBIDDEN: 'forbidden',
  NOT_FOUND: 'notFound',
  RESOURCE_NOT_FOUND: 'notFound',
  RATE_LIMITED: 'tooManyRequests',
  FILE_TOO_LARGE: 'invalidData',
  CONFLICT: 'duplicate',
  DUPLICATE: 'duplicate',
  INVALID_DATA: 'invalidData',
  APPLICATION_LOCKED: 'locked',
  EVALUATION_LOCKED: 'locked',
};

const messages: Record<GlobalErrorKey, string> = { ...DEFAULT_MESSAGES };
const hints: Record<GlobalErrorKey, string> = { ...DEFAULT_HINTS };

/** يملا السجل من `globalErrors` اللي الباك بيبعته. */
export const setGlobalErrorMessages = (
  fromBackend: Record<string, { message: string; hint: string }> | undefined
): void => {
  if (!fromBackend) return;
  Object.entries(fromBackend).forEach(([code, entry]) => {
    const key = KEY_BY_BACKEND_CODE[code];
    if (!key) return;
    if (entry?.message) messages[key] = entry.message;
    if (entry?.hint) hints[key] = entry.hint;
  });
};

/** رسالة الخطأ العام. */
export const globalErrorMessage = (key: GlobalErrorKey): string =>
  messages[key] ?? DEFAULT_MESSAGES[key];

/** هينت الخطأ العام (إيه الصح بعد الخطأ). */
export const globalErrorHint = (key: GlobalErrorKey): string =>
  hints[key] ?? DEFAULT_HINTS[key];

/** هينت الخطأ العام حسب كود الباك. */
export const globalErrorHintForCode = (code: string | null | undefined): string => {
  if (!code) return '';
  const key = KEY_BY_BACKEND_CODE[code];
  return key ? globalErrorHint(key) : '';
};

/** المفتاح المحلي المقابل لكود الباك (بيستخدمه الـinterceptor). */
export const globalErrorKeyForCode = (
  code: string | null | undefined
): GlobalErrorKey | null => {
  if (!code) return null;
  return KEY_BY_BACKEND_CODE[code] ?? null;
};

/** رسالة + هينت الخطأ العام حسب كود الباك. */
export const globalErrorForCode = (
  code: string | null | undefined
): { message: string; hint: string } => {
  const key = globalErrorKeyForCode(code);
  if (!key) return { message: '', hint: '' };
  return { message: globalErrorMessage(key), hint: globalErrorHint(key) };
};

/**
 * رسالة كل حالة HTTP (401/403/409/429) — مصدرها واحد.
 * بتستخدمها الصفحات لما تبي تعرض رسالة واضحة بدل نص تقني.
 */
export const HTTP_STATUS_MESSAGES: Record<number, { message: string; hint: string }> =
  {
    401: { message: globalErrorMessage('unauthorized'), hint: globalErrorHint('unauthorized') },
    403: { message: globalErrorMessage('forbidden'), hint: globalErrorHint('forbidden') },
    409: { message: globalErrorMessage('duplicate'), hint: globalErrorHint('duplicate') },
    429: {
      message: globalErrorMessage('tooManyRequests'),
      hint: globalErrorHint('tooManyRequests'),
    },
  };
