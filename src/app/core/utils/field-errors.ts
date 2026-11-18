/**
 * يفكّك أخطاء الـbackend المرتبطة بحقول معينة ويربطها بالـform controls.
 *
 * يرسل الباك عدة أشكال، ويحلّل هذا الـparser كلها:
 *
 * 1) `errorsByField` (الشكل الأفضل، من `middleware/validate.js`):
 *    { success: false, message: 'بيانات غير صالحة',
 *      errorsByField: { email: 'البريد الإلكتروني مطلوب',
 *                       'internationalResearchEvaluation.0.journalTitle': '...' } }
 *
 * 2) `errors` — مصفوفة نصوص بهذا الشكل:
 *    ['[email]: البريد الإلكتروني مطلوب', ...]
 *
 * 3) أخطاء Mongoose كمصفوفة كائنات:
 *    [{ path: 'email', message: '...' }]
 *
 * 4) خريطة حقل/رسالة عادية:
 *    { email: '...' } | { email: ['...'] } | { email: { message: '...' } }
 *
 * 5) `global` — رسائل على مستوى الـroot (بلا حقل)، تظهر في الـbanner.
 *
 * كل مفتاح يُرجِع **المسار كامل** لا أول جزء فقط، لكي تصل الـforms التي فيها
 * `FormArray` إلى البحث الصحيح داخل المصفوفة.
 * أي `internationalResearchEvaluation.0.journalTitle` يبقى كما هو.
 * الحقول المسطّحة (مثل `email`) تبقى `email` كما هي.
 *
 * ملاحظة: صفحات الـauth تستخدم `parseAuthFieldErrors` من
 * `auth-field-errors.ts` فوق هذا الـparser، لتربط المسارات
 * بأسماء الـcontrols وتعرف إن كانت الرسالة العامة تخص فيلدًا أم لا.
 */

export interface ParsedFieldError {
  field: string;
  message: string;
  hint: string;
  code: string;
}

export interface ParsedFieldErrors {
  /** المفتاح = مسار الحقل من الـbackend (مثل `internationalResearchEvaluation.0.journalTitle`). */
  fields: Record<string, string>;
  /** تلميح كل حقل كما أرسله الباك (غير مكتوب يدويًا في الفرونت). */
  hints: Record<string, string>;
  /** كل الأخطاء بالترتيب، للـbanner والـfocus. */
  list: ParsedFieldError[];
  /** رسائل بلا حقل تتحدث عنه، تظهر في الـbanner. */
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
 * الباك كان يعمل على Zod v3 syntax، ولم تتنفّذ الـmessages المكتوبة بالعربي
 * إطلاقًا في v4، فكان يُرجِع `Invalid input: expected string…`.
 * إذا كان أي فيلد لا يزال يُرجِع الإنجليزية (Enum مثلًا، أو باك قديم منتشر)،
 * نترجمه هنا لكي لا يرى المستخدم الإنجليزية.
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

  // إذا كانت الرسالة عربية أصلًا، نتركها كما هي.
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
 * رسائل الـroot التي يُرسلها الـbackend في `global`.
 *
 * يرسلها الـbackend كنص واحد (`global: 'الرسالة'`)، لكننا نقبل
 * مصفوفة كذلك لأن الـcontrollers القديمة كان يمكن أن تُرسل عدة رسائل.
 */
const readRawGlobal = (error: unknown): unknown => {
  if (!isRecord(error)) return null;

  const body = error['error'];
  const raw = isRecord(body) && body['global'] !== undefined ? body['global'] : error['global'];

  if (Array.isArray(raw)) return raw;
  // نص واحد بسطر واحد — ليس مصفوفة، ونغلّفه ليعامَل كما هو
  if (typeof raw === 'string') return raw.trim() ? [raw] : null;
  return null;
};

const readString = (value: unknown): string =>
  typeof value === 'string' ? value.trim() : '';

/* ------------------------------------------------------------------ */
/* تطبيع المسارات                                                      */
/* ------------------------------------------------------------------ */

/**
 * يرسل الـbackend المسارات بنقطتين (`a.0.b`) في الـJSON، لكن الـ
 * multipart يرسلها بأقواس مربّعة (`a[0][b]`). يجب أن يصلا
 * إلى نفس الـFormArray control، فنوحّدهما.
 *
 * ونزيل `root` و`_id` من البداية، لأنهما ليسا حقول form.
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
 * اسم الحقل فقط بلا أي مسار (أول جزء في المسار).
 * مفيد للـforms المسطّحة.
 */
export const rootFieldOf = (path: string): string =>
  normalizeFieldPath(path).split('.')[0] ?? '';

/**
 * تطبيع اسم الحقل للمقارنة: `phoneNumber` / `phone_number` / `phone-number`
 * يجب أن تبقى كلها نفس الحقل. ويجعل `NID` و `nid` متساويين كذلك.
 */
export const normalizeFieldName = (value: string): string =>
  value.trim().toLowerCase().replace(/[\s_-]/g, '');

/* ------------------------------------------------------------------ */
/* الـparser                                                           */
/* ------------------------------------------------------------------ */

/**
 * يُرجِع { fields, global } من أي شكل للـerror يرميه الـHTTP.
 * أول رسالة لكل حقل هي التي تُؤخذ (هي الأدق والأكثر تحديدًا).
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

  // 2) `errors` — كل الأشكال الأخرى.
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
/* مساعدات للـforms التي فيها FormArray                                */
/* ------------------------------------------------------------------ */

/**
 * إذا كان المسار متداخلًا داخل مصفوفة، يُرجِع رقم العنصر.
 * مثال: `internationalResearchEvaluation.0.journalTitle` → `0`
 */
/* ------------------------------------------------------------------ */
/* تسميات الأخطاء بالعربية (بدل المسارات الخام)                        */
/* ------------------------------------------------------------------ */

const ARRAY_PREFIX_LABELS: Record<string, string> = {
  internationalResearchEvaluation: 'الأبحاث الدولية',
  councilApprovedResearch: 'أبحاث المجلس الأعلى للجامعات',
};

const FIELD_LABELS: Record<string, string> = {
  researcherRole: 'دور الباحث',
  journalRole: 'دور الباحث',
  quartile: 'الربع (Quartile)',
  isSpecialized: 'متخصصة',
  researchAuthors: 'قائمة المؤلفين',
  impactFactor: 'معامل التأثير',
  researchTitle: 'عنوان البحث',
  journalTitle: 'عنوان المجلة',
  journalUrl: 'رابط المجلة',
  researchUrl: 'رابط البحث',
  publishDate: 'تاريخ النشر',
  journal_ISSN: 'رقم المجلة',
  pageCountFrom: 'رقم الصفحة الابتدائية',
  pageCountTo: 'رقم الصفحة النهائية',
  DOIFactor: 'DOI',
  councilRatingBand: 'تقييم المجلس الأعلى',
  wosQuartile: 'تصنيف WOS',
  scopusQuartile: 'تصنيف Scopus',
  pdf: 'ملف الإثبات',
  image: 'صورة الإثبات',
};

/** أسماء بنود النشاط كما تظهر للمستخدم (مفاتيح ملفات الإثبات). */
const ACTIVITY_ITEM_LABELS: Record<string, string> = {
  'scientificActivity.awardsGrantsPatents.isGlobal.award': 'جوائز عالمية',
  'scientificActivity.awardsGrantsPatents.isGlobal.grants': 'منح عالمية',
  'scientificActivity.awardsGrantsPatents.isGlobal.patents': 'براءات اختراع عالمية',
  'scientificActivity.awardsGrantsPatents.isRegional.award': 'جوائز إقليمية',
  'scientificActivity.awardsGrantsPatents.isRegional.grants': 'منح إقليمية',
  'scientificActivity.awardsGrantsPatents.isLocal.award': 'جوائز محلية',
  'scientificActivity.scientificBodyMembership.isInternational': 'عضوية هيئة علمية دولية',
  'scientificActivity.scientificBodyMembership.isSpecial': 'عضوية جمعية علمية متخصصة',
  'scientificActivity.scientificBodyMembership.isLocal': 'عضوية هيئة علمية محلية',
  'scientificActivity.conferenceParticipation.isInternationalConference': 'مؤتمر دولي',
  'scientificActivity.conferenceParticipation.isLocalConference': 'مؤتمر محلي',
  'scientificActivity.conferenceParticipation.isParticipatingConference': 'مشاركة في مؤتمر',
  'scientificActivity.conferenceParticipation.isInternationalArtsExhibition': 'معرض فني دولي',
  'scientificActivity.conferenceParticipation.isLocalArtsExhibition': 'معرض فني محلي',
  'scientificActivity.thesisSupervision.isSupervised': 'الإشراف على رسائل علمية',
  'scientificActivity.academicActivities.thesisSupervision.isSupervised': 'الإشراف على رسائل علمية',
  'scientificActivity.reviewActivities.isInternational': 'تحكيم مجلات دولية',
  'scientificActivity.reviewActivities.isLocal': 'تحكيم مجلات محلية',
  'scientificActivity.reviewActivities.isThesis': 'تحكيم رسائل علمية',
  'scientificActivity.reviewActivities.isBook': 'تحكيم كتب',
  'scientificActivity.reviewActivities.isPromotionCommittee': 'لجان ترقيات',
  'scientificActivity.academicActivities.reviewActivities.isInternational': 'تحكيم مجلات دولية',
  'scientificActivity.fundedResearch.isMain': 'باحث رئيسي في بحث ممول',
  'scientificActivity.fundedResearch.isParticipant': 'مشارك في بحث ممول',
  'scientificActivity.fundedResearch.isCenterOrLab': 'عمل في مركز أو معمل بحثي',
  'scientificActivity.fundedResearch.isUni': 'بحث ممول من الجامعة',
};

/**
 * اسم عربي مقروء لمسار خطأ من الـbackend.
 * أمثلة:
 *   internationalResearchEvaluation.0        → الأبحاث الدولية — البحث رقم 1
 *   councilApprovedResearch.2.journalTitle  → أبحاث المجلس الأعلى للجامعات — البحث رقم 3 — عنوان المجلة
 *   scientificActivity...isGlobal.award     → «جوائز عالمية»
 */
export const errorFieldLabel = (path: string, fallback = ''): string => {
  const normalized = normalizeFieldPath(path);
  if (!normalized) return fallback;

  if (ACTIVITY_ITEM_LABELS[normalized]) {
    return `«${ACTIVITY_ITEM_LABELS[normalized]}»`;
  }

  const segments = normalized.split('.');
  const rootLabel = ARRAY_PREFIX_LABELS[segments[0]];
  if (rootLabel) {
    const index = segments.findIndex((segment) => /^\d+$/.test(segment));
    const number = index === -1 ? null : Number(segments[index]) + 1;
    const rest = index === -1 ? '' : segments.slice(index + 1).join('.');
    const restLabel = rest ? FIELD_LABELS[rest] || rest : '';
    return [rootLabel, number ? `البحث رقم ${number}` : '', restLabel]
      .filter(Boolean)
      .join(' — ');
  }

  const publishedWork = /^scientificActivity\.publishedWorks\.(\d+)$/.exec(normalized);
  if (publishedWork) return `مؤلف علمي رقم ${Number(publishedWork[1]) + 1}`;

  if (fallback && fallback !== path && !fallback.includes('.')) return fallback;

  const last = segments[segments.length - 1] ?? '';
  return FIELD_LABELS[last] || fallback || last;
};

/** يمنع تكرار نفس الخطأ (نفس المسار + نفس الرسالة). */
export const dedupeErrorList = <
  T extends { message: string; path?: string; field?: string },
>(
  list: T[],
): T[] => {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const item of list) {
    const key = `${item.field ?? item.path ?? ''}|${String(item.message || '').trim()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
};

export const arrayIndexOfPath = (path: string): number | null => {
  const segments = normalizeFieldPath(path).split('.');
  const index = segments.findIndex((segment) => /^\d+$/.test(segment));
  return index === -1 ? null : Number(segments[index]);
};

/**
 * يُرجِع الحقول فقط التي تخص عنصرًا معيّنًا من الـFormArray.
 * مثال: `filterPathsByIndex('internationalResearchEvaluation.2.journalTitle', 2)`
 * → `{ 'journalTitle': '...' }`
 *
 * إذا كان المسار بلا رقم ترتيب (حقل ثابت مثل `awardId`)، يُرجِعه كما هو.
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
    // كل ما بعد الفهرس هو مسار داخل عنصر واحد.
    const rest = segments.slice(at + 1);
    if (rest.length) result[rest.join('.')] = fields[path];
  });

  return result;
};
