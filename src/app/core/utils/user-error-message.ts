import {
  DEFAULT_ERROR_MESSAGE,
  extractBackendMessage,
  isRateLimitedError,
  RATE_LIMITED_MESSAGE,
  sanitizeErrorMessage,
} from './error-message';

export { getRetryAfterSeconds } from './error-message';
import {
  globalErrorHint,
  globalErrorMessage,
  GlobalErrorKey,
} from './global-error-messages';

/**
 * رسالة الـbackend هي مصدر الحقيقة — نعرضها كما هي.
 *
 * التنظيف الوحيد الذي يحدث (sanitizeErrorMessage): يزال الروابط والوسوم
 * والأسطر التقنية، لكي لا يصل للمستخدم رابط أو كود تقني.
 *
 * الرسائل هنا لا تُستخدم إلا عندما لا توجد أي رسالة راجعة من الباك:
 * فشل الاتصال، timeout، أو رد بلا body — وهي نفسها قادمة من الباك
 * عبر `globalErrors` (يملأ الـFormRulesService السجل من الـmetadata).
 */

/**
 * الرسالة العامة لنوع الخطأ — تُقرأ من سجل الأخطاء العام وقت الاستخدام
 * (يُملأ السجل من `globalErrors` في الـmetadata التي يبعثها الباك).
 */
export const USER_ERROR_MESSAGES = {
  get network() {
    return globalErrorMessage('network');
  },
  get timeout() {
    return globalErrorMessage('timeout');
  },
  get server() {
    return globalErrorMessage('server');
  },
  get unauthorized() {
    return globalErrorMessage('unauthorized');
  },
  get forbidden() {
    return globalErrorMessage('forbidden');
  },
  get conflict() {
    return globalErrorMessage('duplicate');
  },
  get notFound() {
    return globalErrorMessage('notFound');
  },
  get tooManyRequests() {
    return globalErrorMessage('tooManyRequests');
  },
  get invalidData() {
    return globalErrorMessage('invalidData');
  },
  get duplicate() {
    return globalErrorMessage('duplicate');
  },
  get generic() {
    return globalErrorMessage('generic');
  },
} as const;

/** الهينت المقابل لكل خطأ عام (من الباك). */
export const USER_ERROR_HINTS = {
  get network() {
    return globalErrorHint('network');
  },
  get timeout() {
    return globalErrorHint('timeout');
  },
  get server() {
    return globalErrorHint('server');
  },
  get unauthorized() {
    return globalErrorHint('unauthorized');
  },
  get forbidden() {
    return globalErrorHint('forbidden');
  },
  get notFound() {
    return globalErrorHint('notFound');
  },
  get tooManyRequests() {
    return globalErrorHint('tooManyRequests');
  },
  get invalidData() {
    return globalErrorHint('invalidData');
  },
  get duplicate() {
    return globalErrorHint('duplicate');
  },
  get generic() {
    return globalErrorHint('generic');
  },
} as const;

/** رسائل fallback العامة غير المفيدة للمستخدم. */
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
 * يجمع نص الـbackend لكي نعرف إن كان فشل اتصال أم لا — يُنظّف هذا النص كله
 * قبل أن يصل إلى المستخدم.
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

/**
 * فشل الاتصال نفسه (وليس ردًا من السيرفر إطلاقًا):
 * `status: 0` أو `ErrorEvent` أو نص مثل "Failed to fetch".
 */
const TRANSPORT_TEXT_PATTERN =
  /(network\s*error|failed\s*to\s*fetch|err_(?:internet|network)|econnrefused|تعذّر? الاتصال|تعذر? الاتصال|فشل الاتصال)/i;

const isTransportError = (error: unknown): boolean => {
  if (typeof error === 'string') return TRANSPORT_TEXT_PATTERN.test(error);
  if (!isRecord(error)) return false;
  if (error['name'] === 'ErrorEvent') return true;

  const searchable = readSearchableText(error);
  if (searchable && TRANSPORT_TEXT_PATTERN.test(searchable)) return true;

  return readStatus(error) === 0 && !searchable;
};

const EXPIRED_PATTERN =
  /(expired|expiry|invalid\s*token|token\s*(?:is\s*)invalid|انتهت|منتهي|منقضي|صالحية)/i;

/**
 * هل هذا الخطأ بسبب انتهاء صلاحية الجلسة/الرمز؟
 * مفيد للصفحات التي تحوّل المستخدم لخطوة أخرى عندما تنتهي صلاحيته.
 */
export const isExpiredError = (error: unknown): boolean => {
  const status = readStatus(error);
  if (status === 401 || status === 403 || status === 410) return true;

  const searchable = readSearchableText(error);
  return Boolean(searchable) && EXPIRED_PATTERN.test(searchable);
};

/**
 * رسالة بديلة من الـstatus — تُستخدم فقط عندما يكون الرد بلا message.
 */
const messageForStatus = (status: number): string => {
  if (status === 401) return USER_ERROR_MESSAGES.unauthorized;
  if (status === 403) return USER_ERROR_MESSAGES.forbidden;
  if (status === 404) return USER_ERROR_MESSAGES.notFound;
  if (status === 408 || status === 504) return USER_ERROR_MESSAGES.timeout;
  if (status === 409) return USER_ERROR_MESSAGES.conflict;
  if (status === 422) return USER_ERROR_MESSAGES.invalidData;
  if (status === 429) return USER_ERROR_MESSAGES.tooManyRequests;
  if (status >= 500) return USER_ERROR_MESSAGES.server;
  return '';
};

/**
 * هل هذا جسم رد من الـbackend لا مجرد كائن عادي؟
 *
 * `hasResponse` كان يعتمد على `error['error']` و status فقط، فعندما يرسل الـcomponent
 * جسم الرد مباشرة (`{ success: false, message: '...' }`) — كما يعمل
 * `upload-signed-report` — كان يعيد `false` ويسقط على `generic`، وتضيع
 * الرسالة الحقيقية من الباك. الإشارات هذه مميزة بما يكفي لمنع ذلك، وفي الوقت نفسه
 * لا تعمل على أخطاء الـJS العادية (`Error` مثلًا).
 */
const looksLikeApiBody = (error: unknown): boolean =>
  isRecord(error) &&
  (error['success'] === false ||
    error['errors'] !== undefined ||
    error['errorsByField'] !== undefined);

/**
 * الرسالة النهائية للمستخدم:
 * 1) فشل اتصال → رسالتنا عن الشبكة (لا رد أصلًا).
 * 2) يوجد رد من الـbackend → رسالته كما هي.
 * 3) لا رسالة في الرد → من الـstatus.
 * 4) ولا شيء → fallback الخاص بالصفحة (وإذا كان عامًا جدًا نستخدم رسالتنا).
 *
 * @param error الخطأ الأصلي (من الـAPI أو من المتصفح).
 * @param fallback الرسالة التي أعطتها الصفحة نفسها.
 */
export const getUserErrorMessage = (
  error: unknown,
  fallback: string = DEFAULT_ERROR_MESSAGE
): string => {
  // 429: رسالة موحدة مهما كان نص الباك أو شكل الخطأ — ولا كائن أبدًا في رسالة.
  if (isRateLimitedError(error)) return RATE_LIMITED_MESSAGE;

  if (isTransportError(error)) return USER_ERROR_MESSAGES.network;

  const status = readStatus(error);
  const body = isRecord(error) ? error['error'] : undefined;
  const hasResponse =
    status >= 400 ||
    (body !== null && body !== undefined) ||
    looksLikeApiBody(error);

  if (hasResponse) {
    const backendMessage = extractBackendMessage(error);
    if (backendMessage && !GENERIC_FALLBACK_PATTERN.test(backendMessage)) {
      return backendMessage;
    }
  }

  const statusMessage = messageForStatus(status);
  if (statusMessage) return statusMessage;

  const safeFallback = sanitizeErrorMessage(fallback);
  if (safeFallback && !GENERIC_FALLBACK_PATTERN.test(safeFallback)) {
    return safeFallback;
  }

  return USER_ERROR_MESSAGES.generic;
};
