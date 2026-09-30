import {
  parseFieldErrors,
  normalizeFieldPath,
  normalizeFieldName,
} from './field-errors';
import { getUserErrorMessage } from './user-error-message';

/**
 * حالة أخطاء الحقول القادمة من الـbackend.
 *
 * كل component بياخد instance من الكلاس ده، ويستخدمها في 3 حاجات بس:
 *
 * 1) في catch بتاعة الحفظ/التعديل:
 *    `this.modalErrorMessage = this.serverErrors.apply(err);`
 *    بترجّع رسالة الـbanner (فاضية لو كل الخطأ راح على حقول معروفة).
 *
 * 2) في الـtemplate تحت كل حقل:
 *    `*ngIf="serverErrors.message('title')"`
 *    `{{ serverErrors.message('title') }}`
 *
 * 3) لما المستخدم يعدّل الحقل، عشان الخطأ يتشال:
 *    `this.serverErrors.clear('title')`
 *
 * الميزة إن كل صفحة بتاخد نفس السلوك بالظبط: أول رسالة لكل حقل،
 * مطابقة case-insensitive، ودعم المسارات المتداخلة في الـFormArray.
 */
export class ServerFieldErrorState {
  /** المسار الأصلي من الـbackend → الرسالة. بنحتفظ بيه عشان `clearByPrefix`. */
  private fields: Record<string, string> = {};

  /** نفس الرسائل بس بمفتاح متطبّع، عشان المطابقة case-insensitive. */
  private byNormalizedKey: Record<string, string> = {};

  /**
   * بياخد الـerror ويرجّع رسالة الـbanner.
   *
   * تلات حالات:
   * 1) الخطأ كله على حقول معروفة → banner فاضي، والحقول بتعرض رسائلها.
   *    (بنرجّع فاضي عشان ما نكررش نفس الكلام مرتين)
   * 2) فيه `global` → بيرجعها زي ما هي.
   * 3) الـcontroller رجع `{ message }` بس من غير `errors` (زي الحذف
   *    والصلاحيات) → بيرجع الرسالة دي، لأنها المصدر الوحيد للمعلومة.
   *
   * @param fallback الرسالة اللي نعرضها لو الـbackend مبعتش حاجة مفهومة.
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

    // مفيش أخطاء حقول → الرسالة العامة هي كل اللي عندنا.
    if (!this.hasAny) {
      const message = getUserErrorMessage(error, fallback).trim();
      if (message && !banner.includes(message)) banner.push(message);
    }

    return banner.join('، ');
  }

  /**
   * الرسالة اللي بتظهر تحت الحقل، أو نص فاضي لو مفيش خطأ عليه.
   * @param path اسم الـcontrol أو مساره في الـFormArray
   *             (زي `internationalResearchEvaluation.0.journalTitle`).
   */
  message(path: string): string {
    const key = normalizeFieldPath(path);
    if (!key) return '';

    if (this.fields[key]) return this.fields[key];

    // المطابقة المتطبّعة بتغطي `NID` مقابل `nid` و `newPassword` مقابل `newpassword`.
    return this.byNormalizedKey[normalizeFieldName(key)] ?? '';
  }

  /** هل الحقل ده عليه خطأ من الـbackend؟ */
  has(path: string): boolean {
    return !!this.message(path);
  }

  /** بيشيل خطأ حقل واحد (لما المستخدم يعدّله). */
  clear(path: string): void {
    const key = normalizeFieldPath(path);
    if (!key) return;

    delete this.fields[key];
    delete this.byNormalizedKey[normalizeFieldName(key)];
  }

  /**
   * بيشيل كل الأخطاء اللي تحت مسار معيّن.
   * للـFormArray: `clearByPrefix('internationalResearchEvaluation.2')`
   * بيمسح أخطاء كل حقول العنصر رقم 2 بس، مش العناصر التانية.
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

  /** بيشيل كل الأخطاء (لما الـmodal يتقفل أو الطلب ينجح). */
  clearAll(): void {
    this.fields = {};
    this.byNormalizedKey = {};
  }

  /** كل الأخطاء الحالية — مفيدة للـbanner لما Backend يبعت رسالة عامة واحدة. */
  get messages(): string[] {
    return Object.values(this.fields);
  }

  /** عدد الحقول اللي عليها خطأ. */
  get count(): number {
    return Object.keys(this.fields).length;
  }

  get hasAny(): boolean {
    return this.count > 0;
  }

  /**
   * نسخة كاملة من أخطاء الحقول، مفيدة للـdebug أو للـbanner المطوّل.
   * بترجّع نسخة جديدة عشان الـcaller ميفدرش يعدّل حالتنا من برّه.
   */
  snapshot(): Record<string, string> {
    return { ...this.fields };
  }
}
