import {
  DEFAULT_ERROR_MESSAGE,
  getSafeErrorMessage,
} from './error-message';
import { getUserErrorMessage } from './user-error-message';

export type ErrorPresentationOwner =
  | 'global'
  | 'component'
  | 'suppressed'
  | 'silent';

export interface ErrorPresentationContext {
  method?: string;
  url?: string;
}

interface ErrorPresentationMetadata {
  key: string;
  owner: ErrorPresentationOwner;
}

const metadata = new WeakMap<object, ErrorPresentationMetadata>();

const isObject = (value: unknown): value is Record<string, any> =>
  typeof value === 'object' && value !== null;

const firstString = (value: unknown): string => {
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number') return String(value);
  return '';
};

const readBody = (error: unknown): Record<string, any> | null => {
  if (!isObject(error)) return null;
  return isObject(error['error']) ? error['error'] : null;
};

const readCode = (value: unknown, depth = 0): string => {
  if (depth > 3 || !isObject(value)) return '';

  for (const key of ['code', 'errorCode', 'statusCode', 'type']) {
    const candidate = firstString(value[key]);
    if (candidate) return candidate;
  }

  for (const key of ['error', 'data', 'details']) {
    const candidate = readCode(value[key], depth + 1);
    if (candidate) return candidate;
  }

  return '';
};

const readStatus = (error: unknown): string => {
  if (!isObject(error)) return '';
  return firstString(error['status']);
};

export const getErrorCode = (error: unknown): string => {
  const body = readBody(error);
  return readCode(body) || readCode(error);
};

const normalizeUrl = (value: string): string => {
  if (!value) return '';

  try {
    const parsed = new URL(value, 'http://local.invalid');
    return `${parsed.pathname}${parsed.search}`;
  } catch {
    return value.split('#')[0];
  }
};

/**
 * Builds a stable key for one API/runtime failure.
 * The URL is used only internally for ownership/deduplication; it is never
 * rendered in a user-facing message.
 */
export const getErrorPresentationKey = (
  error: unknown,
  context: ErrorPresentationContext = {}
): string => {
  if (isObject(error)) {
    const existing = metadata.get(error);
    if (existing) return existing.key;
  }

  const body = readBody(error);
  const method = firstString(
    context.method || (isObject(error) ? error['method'] : '')
  ).toUpperCase();
  const url = normalizeUrl(
    context.url || firstString(isObject(error) ? error['url'] : '')
  );
  const status = readStatus(error);
  const code = readCode(body);
  const message = getSafeErrorMessage(error);

  return [method, url, status, code, message].join('|');
};

export const markErrorPresentationOwner = (
  error: unknown,
  owner: ErrorPresentationOwner,
  context: ErrorPresentationContext = {}
): void => {
  if (!isObject(error)) return;
  metadata.set(error, {
    key: getErrorPresentationKey(error, context),
    owner,
  });
};

export const copyErrorPresentationMetadata = (
  source: unknown,
  target: unknown
): void => {
  if (!isObject(source) || !isObject(target)) return;
  const sourceMetadata = metadata.get(source);
  if (sourceMetadata) {
    metadata.set(target, { ...sourceMetadata });
  }
};

export const isErrorPresented = (error: unknown): boolean => {
  if (!isObject(error)) return false;
  const owner = metadata.get(error)?.owner;
  return owner === 'global' || owner === 'component';
};

export const isErrorPresentedGlobally = (error: unknown): boolean =>
  isObject(error) && metadata.get(error)?.owner === 'global';

export const isErrorOwnedByComponent = (error: unknown): boolean =>
  isObject(error) && metadata.get(error)?.owner === 'component';

export const isErrorSuppressed = (error: unknown): boolean =>
  isObject(error) && metadata.get(error)?.owner === 'suppressed';

export const isErrorSilent = (error: unknown): boolean =>
  isObject(error) && metadata.get(error)?.owner === 'silent';

/**
 * Use this only at component/API boundaries. Local validation errors are not
 * marked by the interceptor and therefore continue to render inline normally.
 * A suppressed HTTP error is claimed by the first component boundary that
 * actually renders it; otherwise the global handler may still display it.
 */
export const getComponentErrorMessage = (
  error: unknown,
  fallback: string = DEFAULT_ERROR_MESSAGE
): string => {
  if (isErrorPresentedGlobally(error)) return '';

  if (isErrorSuppressed(error) || isErrorSilent(error)) {
    markErrorPresentationOwner(error, 'component');
  }

  // رسالة الـbackend بتتعرض زي ما هي؛ الرسايل التقنية/الشبكة بس بتتبدل
  // برسائل واضحة من getUserErrorMessage.
  return getUserErrorMessage(error, fallback);
};
