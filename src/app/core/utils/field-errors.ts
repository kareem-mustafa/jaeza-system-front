/**
 * بيفكّك أخطاء الـbackend المرتبطة بحقول معينة ويربطها بالـform controls.
 *
 * الباك بيبعت كذا شكل، والـparser ده بيلفّهم كلهم:
 *
 * 1) `errorsByField` (الشكل الأفضل، من `middleware/validate.js`):
 *    { success: false, message: 'بيانات غير صالحة',
 *      errorsByField: { email: 'البريد الإلكتروني مطلوب',
 *                       'internationalResearchEvaluation.0.journalTitle': '...' } }
 *
 * 2) `errors` — مصفوفة نصوص بالشكل ده:
 *    ['[email]: البريد الإلكتروني مطلوب', ...]
 *
 * 3) أخطاء Mongoose كمصفوفة كائنات:
 *    [{ path: 'email', message: '...' }]
 *
 * 4) خريطة حقل/رسالة عادية:
 *    { email: '...' } | { email: ['...'] } | { email: { message: '...' } }
 *
 * 5) `global` — رسايل على مستوى الـroot (مالهاش حقل)، بتظهر في الـbanner.
 *
 * كل مفتاح بيرجع **المسار كامل** مش أول جزء بس، عشان الـforms اللي فيها
 * `FormArray` يقدروا يوصلوا للبحث الصحيح جوّه المصفوفة.
 * يعني `internationalResearchEvaluation.0.journalTitle` بيفضل زي ما هو.
 * الحقول المسطّحة (زي `email`) بتفضل `email` زي ما هي.
 *
 * ملاحظة: صفحات الـauth بتستخدم `parseAuthFieldErrors` من
 * `auth-field-errors.ts` فوق الـparser ده، عشان تربط المسارات
 * بأسماء الـcontrols وتعرف الرسالة العامة بتخص فيلد ولا لأ.
 */

export interface ParsedFieldError {
  field: string;
  message: string;
  hint: string;
  code: string;
}

export interface ParsedFieldErrors {
  /** المفتاح = مسار الحقل من الـbackend (زى `internationalResearchEvaluation.0.journalTitle`). */
  fields: Record<string, string>;
  /** تلميح كل حقل كما أرسله الباك (مش مكتوب يدويًا في الفرونت). */
  hints: Record<string, string>;
  /** كل الأخطاء بالترتيب، للـbanner والـfocus. */
  list: ParsedFieldError[];
  /** رسايل مالها حقل بتتكلم عنه، بتظهر في الـbanner. */
  global: string;
}

const isRecord = (value: unknown): value is Record<string, any> =>
  typeof value === 'object' && value !== null;

/** شكل zod/validate القديم: "[email]: الرسالة" */
const FIELD_ITEM_PATTERN = /^\[([^\]]+)\]\s*:\s*(.+)$/s;

/* ------------------------------------------------------------------ */
/* ترجمة رسائل Zod v4 (الإنجليزية) للعربي                              */
/* ------------------------------------------------------------------ */

/**
 * الباك كان شغال على Zod v3 syntax والـmessages المكتوبة بالعربي كانت
 * بتتجاهل تمامًا في v4، فكان بيرجع `Invalid input: expected string…`.
 * لو أي فيلد لسه بيرجع إنجليزي (Enum مثلاً، أو باك قديم منتشر)،
 * بنترجمه هنا عشان المستخدم ميشوفش إنجليزي.
 */
const TYPE_LABELS: Record<string, string> = {
  string: 'نص',
  number: 'رقم',
  boolean: 'قيمة صحيحة أو خاطئة',
  array: 'قائمة',
  object: 'مجموعة بيانات',
  date: 'تاريخ',
  record: 'مجموعة بيانات',
  url: 'رابط',
  email: 'بريد إلكتروني',
  undefined: 'فارغ',
  null: 'فارغ',
};

const labelOf = (raw: string): string => TYPE_LABELS[raw] ?? raw;

const translateZodMessage = (message: string): string => {
  // Invalid input: expected <type>, received <type>
  const expected = /^Invalid input: expected ([\w.]+), received ([\w.]+)/.exec(message);
  if (expected) {
    const [, want, got] = expected;
    if (got === 'undefined' || got === 'null') return 'هذه القيمة مطلوبة';
    return `يجب أن تكون ${labelOf(want)} (المُرسَل ${labelOf(got)})`;
  }

  // Invalid option: expected one of "a"|"b"|"c"
  const option = /^Invalid option: expected one of (.+)$/.exec(message);
  if (option) {
    const values = option[1]
      .split('|')
      .map((raw) => raw.trim().replace(/^"|"$/g, ''))
      .filter(Boolean);
    return `القيمة غير مسموح بها. القيم المتاحة: ${values.join('، ')}`;
  }

  // Unrecognized key(s) in object: 'x'
  const unknownKey = /^Unrecognized key\(s\) in object: (.+)$/.exec(message);
  if (unknownKey) {
    const keys = unknownKey[1].split(',').map((raw) => raw.trim().replace(/^'|'$/g, ''));
    return `حقل غير معروف: ${keys.join('، ')}`;
  }

  if (/^Invalid date$/.test(message)) return 'تاريخ غير صالح';
  if (/^Invalid uuid$/.test(message)) return 'معرّف غير صالح';

  // لو الرسالة أصلاً عربية، سايبها زي ما هي.
  return message;
};

/* ------------------------------------------------------------------ */
/* قراءة المصدر                                                        */
/* ------------------------------------------------------------------ */

const readRawErrorsByField = (error: unknown): unknown => {
  if (!isRecord(error)) return null;
  if (isRecord(error['errorsByField'])) return error['errorsByField'];
  const body = error['error'];
  if (isRecord(body) && isRecord(body['errorsByField'])) return body['errorsByField'];
  return null;
};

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

/**
 * رسايل الـroot اللي بيبعتها الـbackend في `global`.
 *
 * الـbackend بيبعتها كنص واحد (`global: 'الرسالة'`)، بس احنا بنقبل
 * كمان مصفوفة عشان الـcontrollers القديمة كانت ممكن تبعت كذا رسالة.
 */
const readRawGlobal = (error: unknown): unknown => {
  if (!isRecord(error)) return null;

  const body = error['error'];
  const raw = isRecord(body) && body['global'] !== undefined ? body['global'] : error['global'];

  if (Array.isArray(raw)) return raw;
  // نص واحد بسطر واحد — مش مصفوفة، وبنلفّه عشان يتعامل معاه زي ما هو
  if (typeof raw === 'string') return raw.trim() ? [raw] : null;
  return null;
};

const readString = (value: unknown): string =>
  typeof value === 'string' ? value.trim() : '';

/* ------------------------------------------------------------------ */
/* تطبيع المسارات                                                      */
/* ------------------------------------------------------------------ */

/**
 * الـbackend بيبعت المسارات بنقطتين (`a.0.b`) في الـJSON، لكن الـ
 * multipart بيبعتهم بأقواس مربّعة (`a[0][b]`). الاتنين لازم يوصلوا
 * لنفس الـFormArray control، فبنوحّدهم.
 *
 * كمان بنشيل `root` و`_id` من الأول، لأنهم مش حقول form.
 */
export const normalizeFieldPath = (path: string): string => {
  const unified = path
    .trim()
    .replace(/\[([^\]]+)\]/g, '.$1')
    .replace(/^\./, '')
    .replace(/\.$/, '');

  return unified
    .split('.')
    .filter((segment) => segment !== '' && segment !== 'root')
    .join('.');
};

/**
 * اسم الحقل بس من غير أي مسار (أول جزء في المسار).
 * مفيد للـforms المسطّحة.
 */
export const rootFieldOf = (path: string): string =>
  normalizeFieldPath(path).split('.')[0] ?? '';

/**
 * تطبيع اسم الحقل للمقارنة: `phoneNumber` / `phone_number` / `phone-number`
 * كلهم لازم يبقوا نفس الحقل. وبيخلّي `NID` و `nid` متساويين كمان.
 */
export const normalizeFieldName = (value: string): string =>
  value.trim().toLowerCase().replace(/[\s_-]/g, '');

/* ------------------------------------------------------------------ */
/* الـparser                                                           */
/* ------------------------------------------------------------------ */

/**
 * بيرجع { fields, global } من أي شكل للـerror اللي بيرميه الـHTTP.
 * أول رسالة لكل حقل هي اللي بتتاخد (هي الأدق والأكثر تحديدًا).
 */
export const parseFieldErrors = (error: unknown): ParsedFieldErrors => {
  const fields: Record<string, string> = {};
  const hints: Record<string, string> = {};
  const list: ParsedFieldError[] = [];
  const globals: string[] = [];

  const pushField = (
    field: string,
    message: string,
    hint = '',
    code = '',
  ): void => {
    const key = normalizeFieldPath(field);
    const text = readString(message);
    if (!key || !text) return;
    if (!fields[key]) {
      fields[key] = translateZodMessage(text);
      if (hint) hints[key] = hint;
    }
    list.push({ field: key, message: fields[key], hint, code });
  };

  const pushGlobal = (message: unknown, hint = '', code = ''): void => {
    if (Array.isArray(message)) {
      message.forEach((item) => pushGlobal(item, hint, code));
      return;
    }
    const text = readString(message);
    if (text) {
      const translated = translateZodMessage(text);
      globals.push(translated);
      list.push({ field: '', message: translated, hint, code });
    }
  };

  // 0) الشكل الموحّد: { errors: [{ code, field, message, hint }] }
  const body = isRecord(error) && isRecord(error['error']) ? error['error'] : error;
  const unified = isRecord(body) ? body['errors'] : null;
  if (
    Array.isArray(unified) &&
    unified.some(
      (item) => isRecord(item) && ('field' in item || 'hint' in item),
    )
  ) {
    unified.forEach((item) => {
      if (!isRecord(item)) return;
      const field = readString(item['field'] ?? item['path']);
      const message = readString(item['message']);
      const hint = readString(item['hint']);
      const code = readString(item['code']);
      if (field) pushField(field, message, hint, code);
      else pushGlobal(message, hint, code);
    });
    return { fields, hints, list, global: globals.join('، ') };
  }

  // 1) `errorsByField` — توافق خلفي مع الردود الأقدم.
  const byField = readRawErrorsByField(error);
  if (isRecord(byField)) {
    Object.keys(byField).forEach((key) => {
      const value = byField[key];
      if (typeof value === 'string') {
        pushField(key, value);
      } else if (Array.isArray(value)) {
        pushField(key, readString(value[0]));
      } else if (isRecord(value)) {
        pushField(key, readString(value['message']));
      }
    });
  }

  // 2) `errors` — كل الأشكال التانية.
  const raw = readRawErrors(error);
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
  } else if (isRecord(raw) && !isRecord(byField)) {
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

  // 3) `global` من الـbackend.
  pushGlobal(readRawGlobal(error));

  return {
    fields,
    hints,
    list,
    global: globals.join('، '),
  };
};

/* ------------------------------------------------------------------ */
/* مساعدات للـforms اللي فيها FormArray                                */
/* ------------------------------------------------------------------ */

/**
 * لو المسار متداخل جوّه مصفوفة، بيرجّع رقم العنصر.
 * مثال: `internationalResearchEvaluation.0.journalTitle` → `0`
 */
export const arrayIndexOfPath = (path: string): number | null => {
  const segments = normalizeFieldPath(path).split('.');
  const index = segments.findIndex((segment) => /^\d+$/.test(segment));
  return index === -1 ? null : Number(segments[index]);
};

/**
 * بيرجّع الحقول بس اللي بتخص عنصر معيّن من الـFormArray.
 * مثال: `filterPathsByIndex('internationalResearchEvaluation.2.journalTitle', 2)`
 * → `{ 'journalTitle': '...' }`
 *
 * لو المسار مالوش رقم ترتيب (حقل ثابت زي `awardId`)، بيرجّعه زي ما هو.
 */
export const filterPathsByIndex = (
  fields: Record<string, string>,
  index: number
): Record<string, string> => {
  const result: Record<string, string> = {};

  Object.keys(fields).forEach((path) => {
    const pathIndex = arrayIndexOfPath(path);
    if (pathIndex === null) {
      result[path] = fields[path];
      return;
    }
    if (pathIndex !== index) return;

    const segments = normalizeFieldPath(path).split('.');
    const at = segments.indexOf(String(pathIndex));
    // كل اللي بعد الفهرس هو مسار جوّه عنصر واحد.
    const rest = segments.slice(at + 1);
    if (rest.length) result[rest.join('.')] = fields[path];
  });

  return result;
};
