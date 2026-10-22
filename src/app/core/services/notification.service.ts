import { Injectable, inject } from '@angular/core';
import { ToastrService } from 'ngx-toastr';
import { take } from 'rxjs/operators';

import { DEFAULT_ERROR_MESSAGE, sanitizeErrorMessage } from '../utils/error-message';
import { getUserErrorMessage } from '../utils/user-error-message';
import { globalErrorHintForCode } from '../utils/global-error-messages';
import {
  ErrorPresentationContext,
  getErrorPresentationKey,
  markErrorPresentationOwner,
} from '../utils/error-presentation';

@Injectable({ providedIn: 'root' })
export class NotificationService {
  private readonly activeErrorKeys = new Map<string, number>();
  private nextToastId = 0;

  /**
   * ToastrService معروض من الـroot (providedIn: 'root') لكنه بيعتمد على
   * ToastConfig اللي ممكن مايكونش موجود (زي بيئة الاختبار). لو فشل
   * الـresolution بنرجّع null والعرض يتشال — العرض عمره ما يكسر الـDI.
   */
  private toastr: ToastrService | null;

  constructor() {
    try {
      this.toastr = inject(ToastrService);
    } catch {
      this.toastr = null;
    }
  }

  /**
   * The only global error renderer. A key stays active until its Toastr
   * instance is actually hidden, so repeated emissions during the same
   * operation are ignored without suppressing a later, independent failure.
   */
  showError(
    error: unknown,
    fallback: string = DEFAULT_ERROR_MESSAGE,
    context: ErrorPresentationContext = {}
  ): boolean {
    const key = getErrorPresentationKey(error, context);
    const message = this.resolveMessage(error, fallback);
    // ✅ الهينت من الباك (message + hint) — بيتعرض مع بعض في التوست.
    const hint = this.resolveHint(error, message);
    const body = hint && hint !== message ? `${message} — ${hint}` : message;

    if (this.activeErrorKeys.has(key)) {
      markErrorPresentationOwner(error, 'global', context);
      return false;
    }

    try {
      const toast = this.toastr?.error(body, 'خطأ', {
        positionClass: 'toast-top-end',
        closeButton: true,
        enableHtml: false,
        progressBar: true,
        newestOnTop: true,
        timeOut: 7000,
        progressAnimation: 'decreasing',
        tapToDismiss: true,
        toastClass: 'ngx-toastr app-toast app-toast-error',
        titleClass: 'app-toast-title',
        messageClass: 'app-toast-message',
      });

      if (!toast) return false;

      const toastId = ++this.nextToastId;
      this.activeErrorKeys.set(key, toastId);

      try {
        toast.onHidden.pipe(take(1)).subscribe(() => {
          if (this.activeErrorKeys.get(key) === toastId) {
            this.activeErrorKeys.delete(key);
          }
        });
        markErrorPresentationOwner(error, 'global', context);
        return true;
      } catch {
        this.activeErrorKeys.delete(key);
        return false;
      }
    } catch {
      // Error rendering must never replace or swallow the original failure.
      return false;
    }
  }

  showHttpError(
    error: unknown,
    context: ErrorPresentationContext = {}
  ): boolean {
    return this.showError(error, DEFAULT_ERROR_MESSAGE, context);
  }

  /**
   * الموقع كله بيبعت نص رسالة جاهز هنا — الكومبوننتات بتصلّح رسالة الـbackend
   * الأول (`getComponentErrorMessage` / `parseAuthFieldErrors`) وبترجع
   * `showError(value, value)`.
   *
   * `getUserErrorMessage` مش بيعرف يقرا نص عادي: بيرجع `hasResponse = false`
   * وبيسقط على `USER_ERROR_MESSAGES.generic`، فكان الرد الصح من الباك
   * (`البريد الإلكتروني أو كلمة المرور غير صحيحة`) بيتحوّل لـ
   * `حدث خطأ غير متوقع`. فبنحترم النص الجاهز أولًا، وبنستخدم
   * `getUserErrorMessage` بس مع الـerror objects الخام.
   */
  private resolveMessage(error: unknown, fallback: string): string {
    if (typeof error === 'string') {
      return (
        sanitizeErrorMessage(error) ||
        sanitizeErrorMessage(fallback) ||
        DEFAULT_ERROR_MESSAGE
      );
    }

    return getUserErrorMessage(error, fallback || DEFAULT_ERROR_MESSAGE);
  }

  /**
   * الهينت المقابل للخطأ — من الباك:
   *  1) `hint` في جسم الرد (أخطاء الحقول).
   *  2) هينت الخطأ العام حسب `code` في الرد (403/404/500/شبكة).
   */
  private resolveHint(error: unknown, message: string): string {
    if (typeof error === 'string') return '';

    const body = (error as any)?.error;
    const source = body && typeof body === 'object' ? body : error;

    const rawHint = source?.hint;
    if (typeof rawHint === 'string' && rawHint.trim()) return rawHint.trim();

    const code = typeof source?.code === 'string' ? source.code : '';
    const hint = globalErrorHintForCode(code);
    return hint && hint !== message ? hint : '';
  }

  /**
   * رسالة تنبيه (مش error) — بتستخدم نفس استايل الـtoast الحالي
   * عشان مافيش UI تاني. مالهاش dedupe key لأنها مش خطأ.
   */
  showWarning(message: string, title = 'تنبيه'): boolean {
    if (typeof message !== 'string' || !message.trim()) return false;

    try {
      const toast = this.toastr?.warning(message, title, {
        positionClass: 'toast-top-end',
        closeButton: true,
        enableHtml: false,
        progressBar: true,
        newestOnTop: true,
        timeOut: 6000,
        progressAnimation: 'decreasing',
        tapToDismiss: true,
        toastClass: 'ngx-toastr app-toast app-toast-warning',
        titleClass: 'app-toast-title',
        messageClass: 'app-toast-message',
      });

      return !!toast;
    } catch {
      // العرض مينفعش أبداً مايلغيشش النتيجة الأصلية
      return false;
    }
  }

  /**
   * رسالة نجاح — نفس استايل الـtoast الحالي (مش شريط alert جوه الصفحة).
   * الشكل ده بيحل محل الـbanner البسيط اللي كان بيظهر تحت الـheader.
   */
  showSuccess(message: string, title = 'تم بنجاح'): boolean {
    if (typeof message !== 'string' || !message.trim()) return false;

    try {
      const toast = this.toastr?.success(message, title, {
        positionClass: 'toast-top-end',
        closeButton: true,
        enableHtml: false,
        progressBar: true,
        newestOnTop: true,
        timeOut: 4000,
        progressAnimation: 'decreasing',
        tapToDismiss: true,
        toastClass: 'ngx-toastr app-toast app-toast-success',
        titleClass: 'app-toast-title',
        messageClass: 'app-toast-message',
      });

      return !!toast;
    } catch {
      return false;
    }
  }
}
