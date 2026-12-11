/**
 * يحوّل أخطاء الـbackend في صفحات الـauth (تسجيل / دخول / استعادة كلمة المرور)
 * إلى أخطاء حقول يمكن أن تظهر inline تحت كل فيلد، ورسالة عامة للـbanner.
 *
 * يردّ الـbackend بثلاثة أشكال مختلفة، وتعالجها الثلاثة هنا:
 *
 * 1) أخطاء zod (من `middleware/validate.js`) — 400:
 *    { success: false, message: 'بيانات غير صالحة',
 *      errors: ['[email]: البريد الإلكتروني غير صالح', ...] }
 *    المفاتيح هنا أسماء الطلب بالإنجليزية، وكل رسالة تقول ما المطلوب.
 *
 * 2) أخطاء الـcontrollers — 400/401/403/404/409 وهي بلا `errors` إطلاقًا:
 *    { success: false, message: 'البريد الإلكتروني مستخدم بالفعل' }
 *    الرسالة هنا واضحة لكن بلا اسم حقل، فنعرف الحقل من قواعد معروفة.
 *
 * 3) أخطاء Mongoose (unique index / ValidationError) — 400:
 *    { success: false, message: 'القيمة مسجلة بالفعل (NID)' }
 *    اسم الحقل جوّه أقواس، فنستخرجه من الرسالة.
 */

import { parseFieldErrors, normalizeFieldName } from './field-errors';

export interface AuthFieldErrorsOptions {
  /**
   * أسماء الـcontrols الموجودة في الخطوة الحالية بالضبط.
   * أي حقل من الـbackend غير موجود في هذه القائمة يُعامل كخطأ عام
   * (مثل `userId` و `resetToken`)، لكي لا نلصقه تحت فيلد خطأ.
   */
  fields: readonly string[];
  /** رسالة الصفحة إذا لم يردّ الـbackend بشيء مفهوم. */
  fallback: string;
  /** نفس `getUserErrorMessage` — نمرّرها من الخارج لتبقى هي مصدر الحقيقة. */
  toMessage: (error: unknown, fallback: string) => string;
}

export interface AuthFieldErrors {
  /** المفتاح = اسم الـcontrol في الـtemplate. */
  fields: Record<string, string>;
  /** الرسالة العامة للـbanner (فارغة إذا ذهب كل الأخطاء إلى حقول). */
  message: string;
}

/**
 * تطبيع اسم الحقل للمقارنة موجود في `field-errors.ts`
 * (`normalizeFieldName`) ويُستورَد معها من هناك لتفادي وجود نسختين.
 */

/**
 * أسماء الـbackend قد تختلف عن اسم الـcontrol، فنجرّب بدائل معروفة.
 * المطابقة المباشرة (بنفس الاسم بعد التطبيع) تُجرّب أولًا وهي غالبًا كافية.
 */
const FIELD_ALIASES: Record<string, string[]> = {
  // الـbackend يرسل `newpassword` في إعادة التعيين والـcontrol اسمه `newPassword`.
  newpassword: ['password'],
  password: ['newpassword'],
  nid: ['nationalid', 'nationalnumber'],
  fullname: ['name'],
  phonenumber: ['phone', 'mobile'],
  email: ['emailaddress', 'mail'],
  otp: ['code', 'verificationcode'],
};

/** اسم الحقل داخل الأقواس في رسالة تكرار Mongoose (11000). */
const DUPLICATE_FIELD_PATTERN = /القيمة مسجلة بالفعل\s*\(\s*([^)]+?)\s*\)/;

/**
 * رسائل الـcontrollers الراجعة بدون اسم حقل، والتي تخص فيلدًا معروفًا.
 * يجب أن تكون محددة (لا كلمة عامة) لكي لا نلصق رسالة خطأ تحت فيلد.
 * النص حرفي مطابق لـ `back-end-jaeza-system/controller/global/auth.js`.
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
 * رسائل عامة لا لزوم لها في الـbanner عندما يصل كل فيلد إلى رسالته،
 * مثل 'بيانات غير صالحة' التي يرسلها الـbackend مع كل أخطاء zod —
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
 * يأخذ المفتاح الآتي من الـbackend ويعيد اسم الـcontrol المطابق
 * في الخطوة الحالية، أو نصًا فارغًا إذا لم يوجد حقل ظاهر يقابله.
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

/** يجد الحقل الذي تتحدث عنه الرسالة العامة (من قواعد معروفة أو تكرار Mongoose). */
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
 * البوابة الأساسية لصفحات الـauth: تُقسّم خطأ الـbackend إلى
 * { أخطاء حقول، رسالة للـbanner }.
 *
 * @param error الخطأ الراجع من `AuthService` (مُغلَّف في `AuthError`).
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

  // 1) أخطاء zod: تُرجَع المفاتيح لأسماء الـcontrols، وأي مفتاح بلا
  //    حقل ظاهر (root / userId / resetToken) يتحول لرسالة عامة.
  Object.keys(parsed.fields).forEach((key) => {
    const field = resolveField(key, allowed);
    if (field) {
      if (!fields[field]) fields[field] = parsed.fields[key];
      return;
    }

    if (parsed.fields[key]) extraGlobals.push(parsed.fields[key]);
  });

  // 2) الرسالة العامة نفسها قد تخص حقلًا معيّنًا
  //    (مثل 'البريد الإلكتروني مستخدم بالفعل').
  const message = readMessage(error, fallback, toMessage);
  let consumedMessage = false;

  if (message) {
    const field = resolveFieldFromMessage(message, allowed);
    if (field) {
      fields[field] = message;
      consumedMessage = true;
    }
  }

  // 3) الـbanner: رسائل عامة فقط. إذا ذهب الخطأ كله إلى حقول، فلا نكرر
  //    نفس الكلام في-banner و تحت كل فيلد.
  const bannerParts = [...extraGlobals];
  if (parsed.global) bannerParts.push(parsed.global);
  if (message && !consumedMessage) bannerParts.push(message);

  const banner = bannerParts.join('، ');

  // 4) لم يرسل الـbackend أي شيء مفهوم (رد بلا message، أو رسالته كلها
  //    عامة ومكرّرة تحت الحقول) — نستخدم رسالة الصفحة بدل ترك المستخدم
  //    بدون أي تغذية راجعة.
  if (!banner && Object.keys(fields).length === 0) {
    return { fields, message: fallback.trim() };
  }

  return { fields, message: banner };
};
