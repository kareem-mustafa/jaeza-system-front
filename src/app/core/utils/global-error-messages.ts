/**
 * سجل رسائل الأخطاء العامة (403 / 404 / 500 / شبكة / تسجيل دخول).
 *
 * المصدر الحقيقي هو الباك: `GET /api/config/form-rules` → `globalErrors`.
 * الـ`FormRulesService` يملأ السجل أول ما تُحمّل rules.
 *
 * القيم الافتراضية هنا مجرد fallback إذا لم يصل الـmetadata بعد
 * (أي أن الـbackend لا يعمل) — في التشغيل الطبيعي الباك هو الذي يحدد.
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
  | 'awardClosed'
  | 'generic';

const DEFAULT_MESSAGES: Record<GlobalErrorKey, string> = {
  network: 'لا يوجد اتصال بالخادم',
  timeout: 'الطلب استغرق وقتًا طويلًا',
  server: 'حدث خطأ في الخادم',
  unauthorized: 'انتهت صلاحية الجلسة، سجّل الدخول مرة أخرى',
  forbidden: 'غير مسموح لك بالوصول إلى هذا المورد',
  notFound: 'العنصر المطلوب غير موجود',
  tooManyRequests: 'عدد الطلبات كبير، انتظر قليلًا ثم حاول مرة أخرى',
  invalidData: 'البيانات المدخلة غير صحيحة',
  duplicate: 'هذه البيانات مسجّلة من قبل',
  locked: 'لا يمكن التعديل بعد بدء التحكيم',
  awardClosed: 'لا يمكن تعيين المحكمين قبل إغلاق باب التقديم على الجائزة',
  generic: 'حدث خطأ غير متوقع',
};

const DEFAULT_HINTS: Record<GlobalErrorKey, string> = {
  network: 'تأكد من الاتصال بالإنترنت وحاول مرة أخرى. إن استمرت المشكلة، تواصل مع الدعم الفني.',
  timeout: 'الطلب كبير أو الشبكة بطيئة — قلّل حجم الطلب وحاول مرة أخرى.',
  server:
    'المشكلة من الخادم وليست من بياناتك. حاول مرة أخرى بعد قليل، وإن استمرت المشكلة فأبلغ مدير النظام.',
  unauthorized: 'سجّل الدخول من جديد ثم ارجع إلى الصفحة التي كنت فيها.',
  forbidden: 'إذا لم يكن لديك صلاحية، فتواصل مع رئيس اللجنة أو مدير النظام المسؤول.',
  notFound: 'ربما تم حذفه أو تغييره — حدّث الصفحة وحاول مرة أخرى.',
  tooManyRequests: 'انتظر قليلًا قبل تقديم طلب جديد.',
  invalidData: 'راجع الحقول المطلوبة في الاستمارة وحاول مرة أخرى.',
  duplicate: 'استخدم بيانات أخرى أو عدّل السجل الموجود.',
  locked: 'أُغلق الطلب للتعديل لأن التحكيم قد بدأ — انتظر حتى ينهي جميع المحكّمين عملهم.',
  awardClosed: 'انتهى وقت التقديم على الجائزة. أغلق باب التقديم ثم أعد المحاولة.',
  generic: 'حاول مرة أخرى، وإن استمرت المشكلة فأبلغ الدعم الفني.',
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
  AWARD_STILL_OPEN: 'awardClosed',
};

const messages: Record<GlobalErrorKey, string> = { ...DEFAULT_MESSAGES };
const hints: Record<GlobalErrorKey, string> = { ...DEFAULT_HINTS };

/** يملأ السجل من `globalErrors` التي يبعثها الباك. */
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

/** تلميح الخطأ العام (ما الواجب فعله بعد الخطأ). */
export const globalErrorHint = (key: GlobalErrorKey): string =>
  hints[key] ?? DEFAULT_HINTS[key];

/** تلميح الخطأ العام حسب كود الباك. */
export const globalErrorHintForCode = (code: string | null | undefined): string => {
  if (!code) return '';
  const key = KEY_BY_BACKEND_CODE[code];
  return key ? globalErrorHint(key) : '';
};

/** المفتاح المحلي المقابل لكود الباك (يستخدمه الـinterceptor). */
export const globalErrorKeyForCode = (
  code: string | null | undefined
): GlobalErrorKey | null => {
  if (!code) return null;
  return KEY_BY_BACKEND_CODE[code] ?? null;
};

/** رسالة + تلميح الخطأ العام حسب كود الباك. */
export const globalErrorForCode = (
  code: string | null | undefined
): { message: string; hint: string } => {
  const key = globalErrorKeyForCode(code);
  if (!key) return { message: '', hint: '' };
  return { message: globalErrorMessage(key), hint: globalErrorHint(key) };
};

/**
 * رسالة كل حالة HTTP (401/403/409/429) — مصدرها واحد.
 * تستخدمها الصفحات عندما تريد عرض رسالة واضحة بدل نص تقني.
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
