import { Injectable, inject } from '@angular/core';
import { ToastrService } from 'ngx-toastr';
import { take } from 'rxjs/operators';

import { DEFAULT_ERROR_MESSAGE } from '../utils/error-message';
import { getUserErrorMessage } from '../utils/user-error-message';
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
    _fallback: string = DEFAULT_ERROR_MESSAGE,
    context: ErrorPresentationContext = {}
  ): boolean {
    const key = getErrorPresentationKey(error, context);
    const message = getUserErrorMessage(error, DEFAULT_ERROR_MESSAGE);

    if (this.activeErrorKeys.has(key)) {
      markErrorPresentationOwner(error, 'global', context);
      return false;
    }

    try {
      const toast = this.toastr?.error(message, 'خطأ', {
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
