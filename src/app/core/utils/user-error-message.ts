import {
  DEFAULT_ERROR_MESSAGE,
  extractBackendMessage,
  sanitizeErrorMessage,
} from './error-message';
import {
  globalErrorHint,
  globalErrorMessage,
  GlobalErrorKey,
} from './global-error-messages';

/**
 * رسالة الـbackend هي مصدر الحقيقة — بنعرضها زي ما هي.
 *
 * التنظيف الوحيد اللي بيحصل (sanitizeErrorMessage): شيل الروابط والوسوم
 * والأسطر التقنية، عشان ما يوصلش للمستخدم رابط أو كود تقني.
 *
 * الرسايل اللي هنا بتتل استخدام بس لما مفيش أي رسالة راجعة من الباك:
 * فشل الاتصال، timeout، أو رد من غير body — وهي نفسها coming من الباك
 * عبر `globalErrors` (الـFormRulesService بيملا السجل من الـmetadata).
 */

/**
 * الرسالة العامة لنوع الخطأ — بتتقرأ من سجل الأخطاء العام وقت الاستخدام
 * (السجل بيتملا من `globalErrors` في الـmetadata اللي الباك بيبعته).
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
 * بيجمع نص الـbackend عشان نعرف لو ده فشل اتصال أو لأ — النص ده كله
 * بيتنضف قبل ما يترجع للمستخدم.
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
 * فشل الاتصال نفسه (مش رد من السيرفر خالص):
 * `status: 0` أو `ErrorEvent` أو نص زي "Failed to fetch".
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
 * رسالة بديلة من الـstatus — بتتستخدم بس لما الرد مفيهوش message.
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
 * هل الشكل ده جسم رد من الـbackend مش مجرد كائن عادي؟
 *
 * `hasResponse` كان بيعتمد على `error['error']` و status بس، فلما الـcomponent
 * يبعت جسم الرد مباشرة (`{ success: false, message: '...' }`) — زي ما بيعمل
 * `upload-signed-report` — كان بيرجع `false` وبيسقط على `generic`، والرسالة
 * الحقيقية من الباك بتضيع. الإشارات دي مميزة كفاية إنها تمنع ده، وفي نفس
 * الوقت مش بتشتغل على أخطاء الـJS العادية (`Error` مثلاً).
 */
const looksLikeApiBody = (error: unknown): boolean =>
  isRecord(error) &&
  (error['success'] === false ||
    error['errors'] !== undefined ||
    error['errorsByField'] !== undefined);

/**
 * الرسالة النهائية للمستخدم:
 * 1) فشل اتصال → رسالتنا عن الشبكة (مفيش رد أصلًا).
 * 2) فيه رد من الـbackend → رسالته زي ما هي.
 * 3) مفيش رسالة في الرد → من الـstatus.
 * 4) ولا حاجة → fallback بتاع الصفحة (ولو عام جدًا نستخدم رسالتنا).
 *
 * @param error الخطأ الأصلي (من الـAPI أو من المتصفح).
 * @param fallback الرسالة اللي الصفحة مدهّاها لنفسها.
 */
export const getUserErrorMessage = (
  error: unknown,
  fallback: string = DEFAULT_ERROR_MESSAGE
): string => {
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
