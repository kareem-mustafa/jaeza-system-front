/**
 * بيفكّك أخطاء الـbackend المرتبطة بحقول معينة ويربطها بالـform controls.
 *
 * الشكل المتوقع من الـbackend (validate.js):
 *   { success: false, message: '...', errors: ['[email]: رسالة', ...] }
 * وكمان بيدعم:
 *   - errors كـ object: { email: 'رسالة' }
 *   - errors كـ Mongoose array: [{ path: 'email', message: 'رسالة' }]
 *
 * الرسائل اللي ملهاش حقل بتروح `global` (تظهر في الـbanner العام بس).
 */

export interface ParsedFieldErrors {
  fields: Record<string, string>;
  global: string;
}

const isRecord = (value: unknown): value is Record<string, any> =>
  typeof value === 'object' && value !== null;

/** شكل zod/validate: "[email]: الرسالة" */
const FIELD_ITEM_PATTERN = /^\[([^\]]+)\]\s*:\s*(.+)$/;

const readRawErrors = (error: unknown): unknown => {
  if (!isRecord(error)) return null;

  if (error['errors'] !== undefined && error['errors'] !== null) {
    return error['errors'];
  }

  const body = error['error'];
  if (isRecord(body) && body['errors'] !== undefined && body['errors'] !== null) {
    return body['errors'];
  }

  return null;
};

const readString = (value: unknown): string =>
  typeof value === 'string' ? value.trim() : '';

/**
 * بيرجع { fields, global } من أي شكل للـerror اللى بيرميه الـHTTP.
 */
export const parseFieldErrors = (error: unknown): ParsedFieldErrors => {
  const fields: Record<string, string> = {};
  const globals: string[] = [];
  const raw = readRawErrors(error);

  const pushField = (field: string, message: string): void => {
    const key = readString(field).split('.')[0];
    const text = readString(message);
    if (!key || !text) return;
    if (!fields[key]) fields[key] = text;
  };

  const pushGlobal = (message: string): void => {
    const text = readString(message);
    if (text) globals.push(text);
  };

  if (Array.isArray(raw)) {
    raw.forEach((item) => {
      if (typeof item === 'string') {
        const match = FIELD_ITEM_PATTERN.exec(item.trim());
        if (match) {
          pushField(match[1], match[2]);
        } else {
          pushGlobal(item);
        }
        return;
      }

      if (isRecord(item)) {
        const field = readString(
          item['path'] ?? item['field'] ?? item['name'] ?? item['param']
        );
        const message = readString(item['message'] ?? item['msg']);
        if (field && message) {
          pushField(field, message);
        } else {
          pushGlobal(message);
        }
      }
    });
  } else if (isRecord(raw)) {
    Object.keys(raw).forEach((key) => {
      const value = raw[key];
      if (typeof value === 'string') {
        pushField(key, value);
      } else if (Array.isArray(value)) {
        pushField(key, readString(value[0]));
      } else if (isRecord(value)) {
        pushField(key, readString(value['message']));
      }
    });
  }

  return { fields, global: globals.join('، ') };
};

/**
 * بيطلّع رسالة الخطأ المناسبة للمستخدم:
 * - لو فيه أخطاء حقول → الرسالة العامة (لو موجودة) بس، والحقول inline.
 * - لو مفيش → رسالة عامة واضحة من الـstatus/النوع.
 */
export const getSplitErrorMessage = (
  error: unknown,
  fallback: string,
  toMessage: (error: unknown, fallback: string) => string
): { fields: Record<string, string>; message: string } => {
  const parsed = parseFieldErrors(error);
  const hasFieldErrors = Object.keys(parsed.fields).length > 0;

  return {
    fields: parsed.fields,
    message: hasFieldErrors || parsed.global
      ? parsed.global
      : toMessage(error, fallback),
  };
};
