import { Injectable, Injector } from '@angular/core';
import {
  HttpErrorResponse,
  HttpEvent,
  HttpHandler,
  HttpInterceptor,
  HttpRequest,
  HttpResponse,
} from '@angular/common/http';
import { from, Observable, throwError } from 'rxjs';
import { catchError, map, switchMap } from 'rxjs/operators';

import { NotificationService } from '../services/notification.service';
import {
  DEFAULT_ERROR_MESSAGE,
  getSafeErrorMessage,
  normalizeHttpError,
} from '../utils/error-message';
import {
  ErrorPresentationContext,
  isErrorPresented,
  markErrorPresentationOwner,
} from '../utils/error-presentation';

@Injectable()
export class GlobalErrorInterceptor implements HttpInterceptor {
  constructor(private injector: Injector) {}

  intercept(
    request: HttpRequest<unknown>,
    next: HttpHandler
  ): Observable<HttpEvent<unknown>> {
    return next.handle(request).pipe(
      map((event) => {
        const body = event instanceof HttpResponse ? event.body : null;
        if (
          event instanceof HttpResponse &&
          body &&
          typeof body === 'object' &&
          (body as any).success === false
        ) {
          throw new HttpErrorResponse({
            status: event.status || 500,
            statusText: 'API request failed',
            url: event.url || request.url,
            error: body,
          });
        }

        return event;
      }),
      catchError((error: unknown) => {
        const normalizedError = normalizeHttpError(error);
        const body = (normalizedError as any)?.error;

        if (typeof Blob !== 'undefined' && body instanceof Blob) {
          return from(this.readBlobError(body)).pipe(
            map((payload) => {
              const safeMessage = getSafeErrorMessage(
                payload,
                DEFAULT_ERROR_MESSAGE
              );
              try {
                (normalizedError as any).message = safeMessage;
              } catch {
                // Keep the original error object if it is read-only.
              }
              return normalizedError;
            }),
            switchMap((safeError) => this.rethrow(request, safeError))
          );
        }

        return this.rethrow(request, normalizedError);
      })
    );
  }

  /**
   * طلبات عرض/تنزيل تقرير التقييم (PDF) — أخطاؤها تصل للكومبوننت ليعرض
   * رسالة لطيفة موحّدة (`getReportViewNotice`) بدل إيرور عام مكرر من هنا.
   */
  private isReportPdfRequest(url: string): boolean {
    const path = url.toLowerCase().split('?')[0];
    return (
      path.includes('/judge-pdf') ||
      path.includes('/supervisor-pdf') ||
      path.includes('/report/view') ||
      path.includes('/report/download') ||
      path.endsWith('/report')
    );
  }

  private rethrow(
    request: HttpRequest<unknown>,
    error: unknown
  ): Observable<never> {
    const context: ErrorPresentationContext = {
      method: request.method,
      url: request.url,
    };

    if (this.isReportPdfRequest(request.url)) {
      if (!isErrorPresented(error)) {
        markErrorPresentationOwner(error, 'suppressed', context);
      }
      return throwError(() => error);
    }

    const status = Number((error as any)?.status || 0);
    if (status === 404 && !request.headers.has('X-Silent-Error')) {
      try {
        const shown = this.injector
          .get(NotificationService)
          .showWarning('لم يتم العثور على البيانات المطلوبة', 'لم يتم العثور');
        if (!shown && !isErrorPresented(error)) {
          markErrorPresentationOwner(error, 'suppressed', context);
        }
      } catch {
        if (!isErrorPresented(error)) {
          markErrorPresentationOwner(error, 'suppressed', context);
        }
      }
      return throwError(() => error);
    }

    if (request.headers.has('X-Silent-Error')) {
      markErrorPresentationOwner(error, 'silent', context);
    } else if (this.shouldNotify(request, error)) {
      try {
        const displayed = this.injector
          .get(NotificationService)
          .showHttpError(error, context);

        if (!displayed && !isErrorPresented(error)) {
          markErrorPresentationOwner(error, 'suppressed', context);
        }
      } catch {
        if (!isErrorPresented(error)) {
          markErrorPresentationOwner(error, 'suppressed', context);
        }
      }
    } else {
      markErrorPresentationOwner(error, 'suppressed', context);
    }

    return throwError(() => error);
  }

  private async readBlobError(blob: Blob): Promise<unknown> {
    try {
      const text = await blob.text();
      try {
        return JSON.parse(text);
      } catch {
        return text;
      }
    } catch {
      return null;
    }
  }

  private shouldNotify(
    request: HttpRequest<unknown>,
    error: unknown
  ): boolean {
    if (request.headers.has('X-Silent-Error')) return false;

    const status = Number((error as any)?.status || 0);
    const url = request.url.toLowerCase();
    const isPublicAuthRequest =
      url.includes('/login') ||
      url.includes('/register') ||
      url.includes('/password') ||
      url.includes('/forgot') ||
      url.includes('/verify') ||
      url.includes('/resend');

    // Public auth pages already show their own inline validation message.
    if (isPublicAuthRequest) return false;
    if (url.includes('logout')) return false;

    // In-App Notifications: the bell badge and the background poll fail
    // silently on purpose. Matching the base path without the trailing
    // slash also covers `GET /notifications`, `GET /notifications/unread-count`
    // and `PATCH /notifications/mark-all-seen`.
    if (/\/notifications(\/|$)/.test(url)) return false;

    // Protected-route auth failures need a visible safe notification before
    // the existing auth interceptor redirects the user.
    if (status === 401 || status === 403) return true;

    // 404 = «مفيش حاجة بالمعرّف ده» مش عطل. ليه مسار عرض خاص في rethrow.
    if (status === 404) return false;

    // Structured field-validation errors are rendered inline by forms.
    const body = (error as any)?.error;
    if (
      body &&
      typeof body === 'object' &&
      body.errors &&
      Object.keys(body.errors).length > 0
    ) {
      return false;
    }

    return true;
  }
}
