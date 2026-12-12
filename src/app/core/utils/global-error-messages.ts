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
  unauthorized: 'انتهت صلاحية الجلسة، يُرجى تسجيل الدخول من جديد.',
  forbidden: 'غير مسموح لكم بالوصول إلى هذا المورد',
  notFound: 'العنصر المطلوب غير موجود',
  tooManyRequests: 'حاول تاني بعد دقيقة',
  invalidData: 'البيانات المدخلة غير صحيحة',
  duplicate: 'هذه البيانات مسجّلة من قبل',
  locked: 'لا يمكن التعديل بعد بدء التحكيم',
  awardClosed: 'لا يمكن تعيين المحكمين قبل إغلاق باب التقديم على الجائزة',
  generic: 'حدث خطأ غير متوقع',
};

const DEFAULT_HINTS: Record<GlobalErrorKey, string> = {
  network:
    'يُرجى التأكد من الاتصال بالإنترنت ثم إعادة المحاولة. إن استمرت المشكلة، يُرجى التواصل مع الدعم الفني.',
  timeout: 'الطلب كبير أو الشبكة بطيئة — يُرجى تقليل حجم الطلب ثم إعادة المحاولة.',
  server:
    'المشكلة من الخادم وليست من بياناتكم. يُرجى إعادة المحاولة بعد قليل، وإن استمرت المشكلة يُرجى إبلاغ مدير النظام.',
  unauthorized: 'يُرجى تسجيل الدخول من جديد ثم العودة إلى الصفحة التي كنتم فيها.',
  forbidden: 'إذا لم تكن لديكم صلاحية، يُرجى التواصل مع رئيس اللجنة أو مدير النظام المسؤول.',
  notFound: 'ربما تم حذفه أو تغييره — يُرجى تحديث الصفحة ثم إعادة المحاولة.',
  tooManyRequests: 'يُرجى الانتظار قليلًا قبل تقديم طلب جديد.',
  invalidData: 'يُرجى مراجعة الحقول المطلوبة في الاستمارة ثم إعادة المحاولة.',
  duplicate: 'يُرجى استخدام بيانات أخرى أو تعديل السجل الموجود.',
  locked: 'أُغلق الطلب للتعديل لأن التحكيم قد بدأ — يُرجى الانتظار حتى ينهي جميع المحكّمين عملهم.',
  awardClosed: 'انتهى وقت التقديم على الجائزة. يُرجى إغلاق باب التقديم ثم إعادة المحاولة.',
  generic: 'يُرجى إعادة المحاولة، وإن استمرت المشكلة يُرجى إبلاغ الدعم الفني.',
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
    // رسالة 429 موحدة في الواجهة («حاول تاني بعد دقيقة») — لا يستبدلها نص الباك.
    if (key === 'tooManyRequests') return;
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
