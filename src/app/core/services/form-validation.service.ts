import { Injectable } from '@angular/core';
import { AbstractControl, FormGroup } from '@angular/forms';
import {
  FormFieldError,
  FormKey,
  FormRulesService,
} from './form-rules.service';
import { ParsedFieldError, parseFieldErrors } from '../utils/field-errors';

/** الخطأ الذي أعاده الباك ووُضع على الـcontrol. */
export const SERVER_ERROR_KEY = 'server';

export interface FieldDisplayError {
  message: string;
  hint: string;
}

/**
 * خدمة مساعدة للـforms:
 *  - تحوّل أخطاء الباك ({ code, field, message, hint }) لأخطاء حقول جاهزة للعرض.
 *  - تضعها على الـcontrols (دون المساس بالـvalidators الأصلية).
 *  - تركّز على أول حقل خطأ.
 *
 * كل الرسائل والتلميحات تأتي من الباك (GET /api/config/form-rules) — لا يوجد
 * أي نص مكتوب يدوي هنا.
 */
@Injectable({ providedIn: 'root' })
export class FormValidationService {
  constructor(private rules: FormRulesService) {}

  /**
   * يحوّل رد الـHTTP لأخطاء حقول جاهزة.
   *
   * @param error الـHttpErrorResponse
   * @param formKey مفتاح الفورم في قواعد الباك
   * @param roots خريطة: اسم الـAPI → اسم الـcontrol في الفورم
   */
  fromResponse(
    error: unknown,
    formKey: FormKey,
    roots: Record<string, string> = {}
  ): FormFieldError[] {
    const parsed: ParsedFieldError[] = parseFieldErrors(error).list;
    const out: FormFieldError[] = [];

    for (const item of parsed) {
      const controlKey = this.toControlPath(item.field, roots);
      if (!controlKey) {
        out.push({
          key: '',
          path: item.field,
          label: item.field,
          message: item.message,
          hint: item.hint || '',
          code: item.code,
        });
        continue;
      }

      const apiPath = this.toApiPath(controlKey, roots);
      out.push({
        key: controlKey,
        path: apiPath,
        label: this.rules.label(formKey, apiPath) || item.field,
        message: item.message,
        hint: item.hint || this.rules.hint(formKey, apiPath),
        code: item.code,
      });
    }

    return out;
  }

  /** يحوّل خطأ HTTP لشخص واحد — للبنر العام. */
  globalMessage(error: unknown): string {
    const parsed = parseFieldErrors(error);
    if (parsed.global) return parsed.global;
    const code = this.codeOf(error);
    const fromBackend = code ? this.rules.globalError(code) : undefined;
    return fromBackend?.message || '';
  }

  globalHint(error: unknown): string {
    const code = this.codeOf(error);
    const fromBackend = code ? this.rules.globalError(code) : undefined;
    return fromBackend?.hint || '';
  }

  /** كود الخطأ في رد الباك. */
  codeOf(error: unknown): string {
    if (!error || typeof error !== 'object') return '';
    const body = (error as Record<string, any>)['error'];
    const source = body && typeof body === 'object' ? body : error;
    const code = (source as Record<string, any>)['code'];
    return typeof code === 'string' ? code : '';
  }

  /**
   * يضع أخطاء الباك على الـcontrols.
   * نستخدم `setErrors` مع دمج لكي لا نضيّع الـvalidators الأصلية.
   */
  applyToForm(form: FormGroup, errors: FormFieldError[]): void {
    this.clearFromForm(form);

    for (const error of errors) {
      if (!error.key) continue;
      const control = form.get(error.key);
      if (!control) continue;
      control.setErrors({
        ...(control.errors || {}),
        [SERVER_ERROR_KEY]: {
          code: error.code || '',
          message: error.message,
          hint: error.hint,
        },
      });
      control.markAsTouched();
      control.markAsDirty();
    }
  }

  /** يشيل أخطاء الباك من الـcontrols (قبل إعادة الفحص). */
  clearFromForm(form: FormGroup): void {
    const visit = (control: AbstractControl): void => {
      if (control.errors && control.errors[SERVER_ERROR_KEY]) {
        const next = { ...control.errors };
        delete next[SERVER_ERROR_KEY];
        control.setErrors(Object.keys(next).length ? next : null);
      }
      const group = control as unknown as { controls?: AbstractControl[] };
      if (Array.isArray(group.controls)) {
        group.controls.forEach(visit);
      }
    };
    visit(form);
  }

  /**
   * يبني ملخص الأخطاء من الـform نفسه (قبل الإرسال).
   * كل خطأ: { key, path, label, message, hint } — الرسالة والهينت من الباك.
   *
   * @param form الفورم
   * @param formKey مفتاح الفورم في قواعد الباك
   * @param roots خريطة: اسم الـAPI → اسم الـcontrol
   */
  summaryFromForm(
    form: FormGroup,
    formKey: FormKey,
    roots: Record<string, string> = {}
  ): FormFieldError[] {
    const out: FormFieldError[] = [];

    const visit = (control: AbstractControl, path: string): void => {
      if (control.errors && Object.keys(control.errors).length) {
        const apiPath = this.toApiPath(path, roots);
        const display = this.display(control, formKey, apiPath);
        if (display.message) {
          out.push({
            key: path,
            path: apiPath,
            label: this.rules.label(formKey, apiPath) || path,
            message: display.message,
            hint: display.hint,
          });
        }
      }

      const group = control as unknown as {
        controls?: { [key: string]: AbstractControl };
      };
      if (group.controls && typeof group.controls === 'object') {
        Object.keys(group.controls).forEach((key) => {
          visit(group.controls![key], path ? `${path}.${key}` : key);
        });
      }
    };

    visit(form, '');
    return out;
  }

  /**
   * رسالة + هينت الحقل للعرض.
   * أولوية: خطأ الباك → خطأ Angular (الرسالة من الباك) → رسالة جاهزة جواه.
   */
  display(
    control: AbstractControl | null,
    formKey: FormKey,
    path: string
  ): FieldDisplayError {
    if (!control || !control.errors) return { message: '', hint: '' };

    const server = control.errors[SERVER_ERROR_KEY] as
      | { message?: string; hint?: string }
      | undefined;
    if (server?.message) {
      return {
        message: server.message,
        hint: server.hint || this.rules.hint(formKey, path),
      };
    }

    const errorKeys = Object.keys(control.errors);
    for (const errorKey of errorKeys) {
      const message = this.rules.errorMessage(
        formKey,
        path,
        errorKey,
        control.errors[errorKey]
      );
      if (message) {
        return { message, hint: this.rules.hint(formKey, path) };
      }
    }

    return { message: '', hint: '' };
  }

  /** أول control فيه خطأ (بالترتيب الذي عُرض في الفورم). */
  firstInvalidKey(form: FormGroup): string | null {
    const invalid: string[] = [];
    const visit = (control: AbstractControl, path: string): void => {
      if (control.errors && Object.keys(control.errors).length) {
        invalid.push(path);
      }
      const group = control as unknown as { controls?: { [key: string]: AbstractControl } };
      if (group.controls && typeof group.controls === 'object') {
        Object.keys(group.controls).forEach((key) => {
          visit(group.controls![key], path ? `${path}.${key}` : key);
        });
      }
    };
    visit(form, '');
    return invalid.length ? invalid[0] : null;
  }

  /** يعمل focus على أول حقل خطأ (ويحرّك التمرير إليه). */
  focusFirstInvalid(
    form: FormGroup,
    container?: HTMLElement | null
  ): string | null {
    const key = this.firstInvalidKey(form);
    if (!key) return null;
    this.focusControl(key, container);
    return key;
  }

  /** يعمل focus على control معيّن (بالـkey الخاصة بالـform). */
  focusControl(key: string, container?: HTMLElement | null): void {
    const scope = container ?? document;
    const element = scope.querySelector<HTMLElement>(
      `[data-field-key="${CSS.escape(key)}"]`
    );
    if (!element) return;
    element.scrollIntoView({ behavior: 'smooth', block: 'center' });
    const focusable = element.matches('input, select, textarea')
      ? element
      : element.querySelector<HTMLElement>('input, select, textarea');
    (focusable ?? element).focus({ preventScroll: true });
  }

  /** مسار الـcontrol → مسار الـAPI (عكس roots). */
  private toApiPath(controlKey: string, roots: Record<string, string>): string {
    const [first, ...rest] = controlKey.split('.');
    const apiRoot = Object.keys(roots).find((key) => roots[key] === first);
    return apiRoot ? [apiRoot, ...rest].join('.') : controlKey;
  }

  /** مسار الـAPI (من الباك) → مسار الـcontrol في الفورم. */
  private toControlPath(
    fieldPath: string,
    roots: Record<string, string>
  ): string {
    if (!fieldPath) return '';
    const [first, ...rest] = fieldPath.split('.');
    const mapped = roots[first] || first;
    return [mapped, ...rest].join('.');
  }
}
