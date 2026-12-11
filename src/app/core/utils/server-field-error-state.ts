import {
  parseFieldErrors,
  normalizeFieldPath,
  normalizeFieldName,
} from './field-errors';
import { getUserErrorMessage } from './user-error-message';

/**
 * حالة أخطاء الحقول القادمة من الـbackend.
 *
 * كل component يأخذ instance من هذا الكلاس، ويستخدمه في 3 أمور فقط:
 *
 * 1) في catch الخاصة الحفظ/التعديل:
 *    `this.modalErrorMessage = this.serverErrors.apply(err);`
 *    وتُرجِع رسالة الـbanner (فارغة إذا ذهب الخطأ كلّه إلى حقول معروفة).
 *
 * 2) في الـtemplate تحت كل حقل:
 *    `*ngIf="serverErrors.message('title')"`
 *    `{{ serverErrors.message('title') }}`
 *
 * 3) عندما يعدّل المستخدم الحقل، لكي يُزال الخطأ:
 *    `this.serverErrors.clear('title')`
 *
 * الميزة أن كل صفحة تأخذ نفس السلوك بالضبط: أول رسالة لكل حقل،
 * مطابقة case-insensitive، ودعم المسارات المتداخلة في الـFormArray.
 */
export class ServerFieldErrorState {
  /** المسار الأصلي من الـbackend → الرسالة. نحتفظ به من أجل `clearByPrefix`. */
  private fields: Record<string, string> = {};

  /** نفس الرسائل لكن بمفتاح متطبّع، لكي تكون المطابقة case-insensitive. */
  private byNormalizedKey: Record<string, string> = {};

  /**
   * يأخذ الـerror ويعيد رسالة الـbanner.
   *
   * ثلاث حالات:
   * 1) الخطأ كلّه على حقول معروفة → banner فارغ، والحقول تعرض رسائلها.
   *    (نعيد فارغًا لكيلا نكرر نفس الكلام مرتين)
   * 2) يوجد `global` → يعيدها كما هي.
   * 3) أعاد الـcontroller `{ message }` فقط بلا `errors` (مثل الحذف
   *    والصلاحيات) → يعيد هذه الرسالة، لأنها المصدر الوحيد للمعلومة.
   *
   * @param fallback الرسالة التي نعرضها إذا لم يرسل الـbackend شيئًا مفهومًا.
   */
  apply(error: unknown, fallback = 'حدث خطأ، حاول مرة أخرى'): string {
    this.clearAll();

    const parsed = parseFieldErrors(error);
    const banner: string[] = [];

    Object.keys(parsed.fields).forEach((path) => {
      const message = parsed.fields[path];
      if (!message) return;

      this.fields[path] = message;
      this.byNormalizedKey[normalizeFieldName(path)] = message;
    });

    if (parsed.global) banner.push(parsed.global);

    // لا أخطاء حقول → الرسالة العامة هي كل ما عندنا.
    if (!this.hasAny) {
      const message = getUserErrorMessage(error, fallback).trim();
      if (message && !banner.includes(message)) banner.push(message);
    }

    return banner.join('، ');
  }

  /**
   * الرسالة التي تظهر تحت الحقل، أو نصًا فارغًا إذا لم يوجد خطأ عليه.
   * @param path اسم الـcontrol أو مساره في الـFormArray
   *             (مثل `internationalResearchEvaluation.0.journalTitle`).
   */
  message(path: string): string {
    const key = normalizeFieldPath(path);
    if (!key) return '';

    if (this.fields[key]) return this.fields[key];

    // المطابقة المتطبّعة بتغطي `NID` مقابل `nid` و `newPassword` مقابل `newpassword`.
    return this.byNormalizedKey[normalizeFieldName(key)] ?? '';
  }

  /** هل هذا الحقل عليه خطأ من الـbackend؟ */
  has(path: string): boolean {
    return !!this.message(path);
  }

  /** يزيل خطأ حقل واحد (عندما يعدّله المستخدم). */
  clear(path: string): void {
    const key = normalizeFieldPath(path);
    if (!key) return;

    delete this.fields[key];
    delete this.byNormalizedKey[normalizeFieldName(key)];
  }

  /**
   * يزيل كل الأخطاء تحت مسار معيّن.
   * للـFormArray: `clearByPrefix('internationalResearchEvaluation.2')`
   * يمسح أخطاء كل حقول العنصر رقم 2 فقط، لا العناصر الأخرى.
   */
  clearByPrefix(prefix: string): void {
    const normalizedPrefix = `${normalizeFieldName(normalizeFieldPath(prefix))}.`;

    Object.keys(this.byNormalizedKey).forEach((key) => {
      if (key === normalizeFieldName(prefix) || key.startsWith(normalizedPrefix)) {
        delete this.byNormalizedKey[key];
      }
    });

    Object.keys(this.fields).forEach((path) => {
      const key = normalizeFieldName(path);
      if (key === normalizeFieldName(prefix) || key.startsWith(normalizedPrefix)) {
        delete this.fields[path];
      }
    });
  }

  /** يزيل كل الأخطاء (عندما يُغلق الـmodal أو ينجح الطلب). */
  clearAll(): void {
    this.fields = {};
    this.byNormalizedKey = {};
  }

  /** كل الأخطاء الحالية — مفيدة للـbanner عندما يرسل الـbackend رسالة عامة واحدة. */
  get messages(): string[] {
    return Object.values(this.fields);
  }

  /** عدد الحقول التي عليها خطأ. */
  get count(): number {
    return Object.keys(this.fields).length;
  }

  get hasAny(): boolean {
    return this.count > 0;
  }

  /**
   * نسخة كاملة من أخطاء الحقول، مفيدة للـdebug أو للـbanner المطوّل.
   * تُرجِع نسخة جديدة لكيلا يستطيع الـcaller تعديل حالتنا من الخارج.
   */
  snapshot(): Record<string, string> {
    return { ...this.fields };
  }
}
