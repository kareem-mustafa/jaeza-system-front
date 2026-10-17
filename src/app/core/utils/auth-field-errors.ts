/**
 * بيحوّل أخطاء الـbackend في صفحات الـauth (تسجيل / دخول / استعادة كلمة المرور)
 * إلى أخطاء حقول تقدر تظهر inline تحت كل فيلد، ورسالة عامة للـbanner.
 *
 * الـbackend بيرد بثلاث أشكال مختلفة، والتلاتة بيتعاملوا معاهم هنا:
 *
 * 1) أخطاء zod (من `middleware/validate.js`) — 400:
 *    { success: false, message: 'بيانات غير صالحة',
 *      errors: ['[email]: البريد الإلكتروني غير صالح', ...] }
 *    المفاتيح هنا هي أسماء الطلب بالإنجليزي، وكل رسالة بتقول المطلوب إيه.
 *
 * 2) أخطاء الـcontrollers — 400/401/403/404/409 ودي من غير `errors` خالص:
 *    { success: false, message: 'البريد الإلكتروني مستخدم بالفعل' }
 *    الرسالة هنا واضحة بس مفيهاش اسم حقل، فبنعرف الحقل من قواعد معروفة.
 *
 * 3) أخطاء Mongoose (unique index / ValidationError) — 400:
 *    { success: false, message: 'القيمة مسجلة بالفعل (NID)' }
 *    اسم الحقل جوّه أقواس، فنستخرجه من الرسالة.
 */

import { parseFieldErrors, normalizeFieldName } from './field-errors';

export interface AuthFieldErrorsOptions {
  /**
   * أسماء الـcontrols الموجودة في الخطوة الحالية بالظبط.
   * أي حقل من الـbackend مش موجود في القائمة دي بيتعامل معاه كخطأ عام
   * (زي `userId` و `resetToken`)، عشان ما نلصقهاش تحت فيلد غلط.
   */
  fields: readonly string[];
  /** رسالة الصفحة لو الـbackend ماردعش حاجة مفهومة. */
  fallback: string;
  /** نفس `getUserErrorMessage` — بنمررها من برة عشان تفضل هي مصدر الحقيقة. */
  toMessage: (error: unknown, fallback: string) => string;
}

export interface AuthFieldErrors {
  /** المفتاح = اسم الـcontrol في الـtemplate. */
  fields: Record<string, string>;
  /** الرسالة العامة للـbanner (فاضية لو كل الأخطاء رايحة على حقول). */
  message: string;
}

/**
 * تطبيع اسم الحقل للمقارنة موجود في `field-errors.ts`
 * (`normalizeFieldName`) وبيستورد معاه من هناك عشان مفيش نسختين.
 */

/**
 * أسماء الـbackend ممكن تختلف عن اسم الـcontrol، فبنجرب بدائل معروفة.
 * المطابقة المباشرة (بنفس الاسم بعد التطبيع) بتتجرّب الأول ودي غالباً كافي.
 */
const FIELD_ALIASES: Record<string, string[]> = {
  // الـbackend بيبعت `newpassword` في إعادة التعيين والـcontrol اسمه `newPassword`.
  newpassword: ['password'],
  password: ['newpassword'],
  nid: ['nationalid', 'nationalnumber'],
  fullname: ['name'],
  phonenumber: ['phone', 'mobile'],
  email: ['emailaddress', 'mail'],
  otp: ['code', 'verificationcode'],
};

/** اسم الحقل جوه الأقواس في رسالة تكرار Mongoose (11000). */
const DUPLICATE_FIELD_PATTERN = /القيمة مسجلة بالفعل\s*\(\s*([^)]+?)\s*\)/;

/**
 * رسائل الـcontrollers الراجعة بدون اسم حقل، واللي بتخص فيلد معروف.
 * لازم تكون محددة (مش كلمة عامة) عشان ما نلصقش رسالة غلط تحت فيلد.
 * النص حرفي زي `back-end-jaeza-system/controller/global/auth.js`.
 */
const MESSAGE_FIELD_RULES: ReadonlyArray<{ field: string; pattern: RegExp }> = [
  // FirstRegister: "البريد الإلكتروني مستخدم بالفعل"
  { field: 'email', pattern: /البريد الإلكتروني\s+مستخدم\s+بالفعل/ },
  // sendForgotPasswordOTP: "البريد الإلكتروني غير مسجل"
  { field: 'email', pattern: /البريد الإلكتروني\s+غير\s+مسجّ?ل/ },
  // toHttpError (كود 11000): `${FIELD_LABELS[field]} مسجل بالفعل`
  { field: 'email', pattern: /البريد الإلكتروني\s+مسجّ?ل\s+بالفعل/ },
  { field: 'nationalId', pattern: /الرقم القومي\s+مسجّ?ل\s+بالفعل/ },
  // findValidOtp
  { field: 'otp', pattern: /^رمز التحقق غير صحيح$/ },
  { field: 'otp', pattern: /^انتهت صلاحية (?:رمز التحقق|الرمز)/ },
  { field: 'otp', pattern: /تجاوزت عدد المحاولات المسموح بها/ },
];

/**
 * رسايل عامة مالهاش لازمة تظهر في الـbanner لمّا كل فيلد واصله رسالته،
 * زي 'بيانات غير صالحة' اللي الـbackend بيبعتها مع كل أخطاء zod —
 * والنسخة المعدودة منها (`بيانات غير صالحة (3 أخطاء)`) من
 * `buildSummaryMessage` في `middleware/validate.js`.
 */
const GENERIC_BANNER_PATTERN =
  /^(?:بيانات غير صالحة|غير صالح(?:ة)?|خطأ|حدث خطأ|validation error|bad request|invalid data|unauthorized|forbidden|error)(?:\s*\(\s*\d+\s*(?:error|errors|خطأ|أخطاء|خطا)\s*\))?\.?$/i;

const readMessage = (
  error: unknown,
  fallback: string,
  toMessage: AuthFieldErrorsOptions['toMessage']
): string => {
  const message = toMessage(error, fallback).trim();
  return message && !GENERIC_BANNER_PATTERN.test(message) ? message : '';
};

/**
 * بياخد المفتاح اللي جاي من الـbackend ويرجّع اسم الـcontrol المطابق
 * في الخطوة الحالية، أو نص فاضي لو مفيش حقل ظاهر يقابله.
 */
const resolveField = (key: string, allowed: readonly string[]): string => {
  const normalized = normalizeFieldName(key);
  if (!normalized) return '';

  const direct = allowed.find((field) => normalizeFieldName(field) === normalized);
  if (direct) return direct;

  for (const alias of FIELD_ALIASES[normalized] ?? []) {
    const match = allowed.find((field) => normalizeFieldName(field) === alias);
    if (match) return match;
  }

  return '';
};

/** بيلاقي الحقل اللي الرسالة العامة بتتكلم عنه (من قواعد معروفة أو تكرار Mongoose). */
const resolveFieldFromMessage = (
  message: string,
  allowed: readonly string[]
): string => {
  const duplicate = DUPLICATE_FIELD_PATTERN.exec(message);
  if (duplicate) {
    return resolveField(duplicate[1], allowed);
  }

  for (const rule of MESSAGE_FIELD_RULES) {
    if (rule.pattern.test(message)) {
      return resolveField(rule.field, allowed);
    }
  }

  return '';
};

/**
 * البوابهة الأساسية لصفحات الـauth: بتقسم خطأ الـbackend إلى
 * { أخطاء حقول، رسالة للـbanner }.
 *
 * @param error الخطأ اللي راجع من `AuthService` (متغلّف في `AuthError`).
 * @param.options الحقول المتاحة في الخطوة الحالية + رسالة الـfallback.
 */
export const parseAuthFieldErrors = (
  error: unknown,
  options: AuthFieldErrorsOptions
): AuthFieldErrors => {
  const { fields: allowed, fallback, toMessage } = options;
  const parsed = parseFieldErrors(error);
  const fields: Record<string, string> = {};
  const extraGlobals: string[] = [];

  // 1) أخطاء zod: المفاتيح بترجّع لأسماء الـcontrols، وأي مفتاح مالهوش
  //    حقل ظاهر (root / userId / resetToken) بيتحول لرسالة عامة.
  Object.keys(parsed.fields).forEach((key) => {
    const field = resolveField(key, allowed);
    if (field) {
      if (!fields[field]) fields[field] = parsed.fields[key];
      return;
    }

    if (parsed.fields[key]) extraGlobals.push(parsed.fields[key]);
  });

  // 2) الرسالة العامة نفسها ممكن تكون بتخص حقل معيّن
  //    (زي 'البريد الإلكتروني مستخدم بالفعل').
  const message = readMessage(error, fallback, toMessage);
  let consumedMessage = false;

  if (message) {
    const field = resolveFieldFromMessage(message, allowed);
    if (field) {
      fields[field] = message;
      consumedMessage = true;
    }
  }

  // 3) الـbanner: رسايل عامة بس. لو كل الخطأ رايح على حقول، ما نكررش
  //    نفس الكلام في-banner و تحت كل فيلد.
  const bannerParts = [...extraGlobals];
  if (parsed.global) bannerParts.push(parsed.global);
  if (message && !consumedMessage) bannerParts.push(message);

  const banner = bannerParts.join('، ');

  // 4) الـbackend ما بعتش أي حاجة مفهومة (رد من غير message، أو رسالته كلها
  //    عامة ومكرّرة تحت الحقول) — بنستخدم رسالة الصفحة بدل ما نسيب المستخدم
  //    من غير أي تغذية راجعة.
  if (!banner && Object.keys(fields).length === 0) {
    return { fields, message: fallback.trim() };
  }

  return { fields, message: banner };
};
