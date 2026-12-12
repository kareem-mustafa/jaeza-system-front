export const DEFAULT_ERROR_MESSAGE = 'حدث خطأ';

/** الرسالة الموحدة لخطأ 429 — لا تُستبدل بنص الباك ولا بكائن الخطأ أبدًا. */
export const RATE_LIMITED_MESSAGE = 'حاول تاني بعد دقيقة';

/** حالة HTTP من أي شكل للخطأ (HttpErrorResponse أو جسم رد). */
export const readErrorStatus = (error: unknown): number => {
  if (!isRecord(error)) return 0;
  const status = Number(error['status'] ?? error['statusCode'] ?? 0);
  return Number.isFinite(status) ? status : 0;
};

export const isRateLimitedError = (error: unknown): boolean =>
  readErrorStatus(error) === 429;

const parseRetryAfterValue = (value: unknown): number => {
  if (typeof value === 'number' && Number.isFinite(value)) return Math.max(0, Math.ceil(value));
  if (typeof value !== 'string' || !value.trim()) return 0;
  const trimmed = value.trim();
  if (/^\d+$/.test(trimmed)) return Number(trimmed);
  const asDate = Date.parse(trimmed);
  if (!Number.isNaN(asDate)) return Math.max(0, Math.ceil((asDate - Date.now()) / 1000));
  return 0;
};

/**
 * ثواني الانتظار قبل إعادة المحاولة بعد 429 — من هيدر `Retry-After`
 * (HttpHeaders أو كائن هيدرز عادي) أو من حقل `retryAfter` في جسم الرد.
 * تُرجع 0 عند غياب المعلومة.
 */
export const getRetryAfterSeconds = (error: unknown): number => {
  if (!isRecord(error)) return 0;

  const headers: any = error['headers'];
  const headerValue =
    headers && typeof headers.get === 'function'
      ? headers.get('Retry-After')
      : headers && typeof headers === 'object'
        ? headers['retry-after'] ?? headers['Retry-After']
        : null;
  const fromHeader = parseRetryAfterValue(headerValue);
  if (fromHeader > 0) return fromHeader;

  const body = error['error'];
  if (isRecord(body)) {
    const fromBody = parseRetryAfterValue(body['retryAfter'] ?? body['Retry-After']);
    if (fromBody > 0) return fromBody;
  }

  return fromHeader;
};

type UnknownRecord = Record<string, any>;

const URL_PATTERN = /(?:[a-z][a-z0-9+.-]*:\/\/|(?:mailto|data|blob|file):[^\s<>"']+|\/\/|(?:www\.)|(?:localhost|\d{1,3}(?:\.\d{1,3}){3})|(?:[a-z0-9-]+\.)+(?:com|org|net|io|dev|co|eg|sa|gov|edu)|[a-z][a-z0-9-]*:\d{2,5})(?::\d+)?(?:[/?#][^\s<>"']*)?/gi;
const HTML_TAG_PATTERN = /<[^>]*>/g;
const GENERIC_ERROR_PATTERN = /^(?:error|unknown error|request failed(?:\s+for)?|failed to fetch|network error|http failure response.*|\[object object\]|\d{3})$/i;

const isRecord = (value: unknown): value is UnknownRecord =>
  typeof value === 'object' && value !== null;

const parseJsonIfPossible = (value: string): unknown => {
  const trimmed = value.trim();

  if (!trimmed || (!trimmed.startsWith('{') && !trimmed.startsWith('['))) {
    return value;
  }

  try {
    return JSON.parse(trimmed);
  } catch {
    return value;
  }
};

/**
 * حقول تقنية فقط تُزال من أي رسالة، لكي لا تصل للمستخدم.
 * `url`/`stack`/`status` تفاصيل نظام لا تُقال للزائر.
 */
const EXCLUDED_KEYS = new Set([
  'url',
  'stack',
  'trace',
  'status',
  'statuscode',
  'statustext',
  'name',
  'type',
  'ok',
  'headers',
  // الأكواد وأسماء الحقول ليست رسائل للمستخدم: بدون هذا كان
  // `normalizeHttpError` يستبدل رسالة الباك العربية بكود مثل
  // INCOMPLETE_PENDING أو باسم حقل مثل researches.
  'code',
  'errorcode',
  'field',
  'path',
  'param',
]);

const collectMessageCandidates = (
  value: unknown,
  candidates: string[],
  depth = 0,
  seen = new Set<unknown>()
): void => {
  if (depth > 4 || value == null || seen.has(value)) return;
  seen.add(value);

  if (typeof value === 'string') {
    const parsed = parseJsonIfPossible(value);
    if (parsed !== value) {
      collectMessageCandidates(parsed, candidates, depth + 1, seen);
      return;
    }

    candidates.push(value);
    return;
  }

  if (Array.isArray(value)) {
    value.forEach((item) =>
      collectMessageCandidates(item, candidates, depth + 1, seen)
    );
    return;
  }

  if (!isRecord(value)) return;

  // Every nested field is walked (e.g. `error.errors.fieldName`) so that
  // validation messages are found whatever their key is called.
  Object.keys(value).forEach((key) => {
    if (EXCLUDED_KEYS.has(key.toLowerCase())) return;
    collectMessageCandidates(value[key], candidates, depth + 1, seen);
  });
};

/**
 * Extracts only user-facing message fields from an HTTP/API error.
 * It intentionally never considers `url`, `stack`, or arbitrary response data.
 */
export const extractBackendMessage = (error: unknown): string => {
  const candidates: string[] = [];

  if (isRecord(error) && 'error' in error) {
    collectMessageCandidates(error['error'], candidates);
  }

  collectMessageCandidates(error, candidates);

  for (const candidate of candidates) {
    const message = sanitizeErrorMessage(candidate);
    if (message) return message;
  }

  return '';
};

/**
 * A domain that directly follows `@` is part of an email address, not a link.
 * The backend's own university-email rule says:
 *   "البريد الإلكتروني يجب أن ينتهي بـ @svu.edu.eg أو @svnu.edu.eg"
 * and stripping that text would leave the user with "... ينتهي بـ @ أو @".
 */
const isEmailDomain = (value: string, offset: number): boolean => {
  if (offset <= 0) return false;

  const previous = value[offset - 1];
  return previous === '@' || previous === '.' || /[\w]/.test(previous);
};

/**
 * Removes URLs and technical wrappers before an error is shown to a user.
 */
export const sanitizeErrorMessage = (value: unknown): string => {
  if (typeof value !== 'string') return '';

  const firstLine =
    value
      .replace(HTML_TAG_PATTERN, ' ')
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find(Boolean) || '';

  const message = firstLine
    .replace(URL_PATTERN, (match: string, ...rest: unknown[]) => {
      // The last two replacer arguments are the offset and the whole string.
      const offset = rest[rest.length - 2] as number;
      return isEmailDomain(firstLine, offset) ? match : ' ';
    })
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[\s:;,.-]+|[\s:;,]+$/g, '')
    .trim()
    .replace(/^(?:error|exception)\s*:\s*/i, '')
    .trim();

  if (!message || GENERIC_ERROR_PATTERN.test(message)) return '';

  return message.slice(0, 500);
};

export const getSafeErrorMessage = (
  error: unknown,
  fallback: string = DEFAULT_ERROR_MESSAGE
): string => {
  // 429 له رسالة موحدة دائمًا — لا نص الباك ولا كائن الخطأ يصل للمستخدم.
  if (isRateLimitedError(error)) return RATE_LIMITED_MESSAGE;
  return (
    extractBackendMessage(error) ||
    sanitizeErrorMessage(fallback) ||
    DEFAULT_ERROR_MESSAGE
  );
};

const sanitizeMessageTree = (
  value: unknown,
  fallback: string,
  depth = 0,
  seen = new Set<unknown>()
): void => {
  if (depth > 4 || value == null || seen.has(value)) return;
  seen.add(value);

  if (Array.isArray(value)) {
    value.forEach((item, index) => {
      if (typeof item === 'string') {
        // Validation arrays are kept in place; only their text is sanitized.
        value[index] = sanitizeErrorMessage(item) || fallback;
        return;
      }
      sanitizeMessageTree(item, fallback, depth + 1, seen);
    });
    return;
  }

  if (!isRecord(value)) return;

  Object.keys(value).forEach((key) => {
    if (EXCLUDED_KEYS.has(key.toLowerCase())) return;

    if (typeof value[key] === 'string') {
      value[key] = sanitizeErrorMessage(value[key]) || fallback;
      return;
    }

    sanitizeMessageTree(value[key], fallback, depth + 1, seen);
  });
};

/**
 * Sanitizes the common HttpErrorResponse fields before subscribers handle them.
 * This prevents existing inline error templates from accidentally rendering URLs
 * while preserving response status and structured field-validation data.
 */
export const normalizeHttpError = <T>(error: T): T => {
  if (!isRecord(error)) return error;

  const mutableError = error as unknown as UnknownRecord;
  const safeMessage = getSafeErrorMessage(error);
  const body = mutableError['error'];

  try {
    if (typeof Blob !== 'undefined' && body instanceof Blob) {
      // Blob errors are parsed by FileService.parseBlobError.
    } else if (isRecord(body)) {
      sanitizeMessageTree(body, safeMessage);
      body['message'] = safeMessage;
    } else if (typeof body === 'string') {
      mutableError['error'] = getSafeErrorMessage({ error: body }, safeMessage);
    } else {
      mutableError['error'] = { message: safeMessage };
    }

    mutableError['message'] = safeMessage;
  } catch {
    // HttpErrorResponse should be mutable, but never let error normalization
    // replace the original error if a third-party object is read-only.
  }

  return error;
};
