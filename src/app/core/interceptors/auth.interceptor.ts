// interceptors/auth.interceptor.ts
//
// interceptor واحد بيتعامل مع 401 / 403 / 409 / 429:
//  - بيحطّ رسالة عربية واضحة على الـerror (من global-error-messages.ts)
//    عشان أي صفحة بتعرضه تعرض الرسالة الصح.
//  - وبيوجّه المستخدم لو الجلسة انتهت أو الصلاحية مش مسموحة.
import { Injectable } from '@angular/core';
import {
  HttpInterceptor,
  HttpRequest,
  HttpHandler,
  HttpEvent,
  HttpErrorResponse,
} from '@angular/common/http';
import { Observable, throwError } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { AuthService } from '../services/auth.service';
import { Router } from '@angular/router';
import { getSafeErrorMessage } from '../utils/error-message';
import { getErrorCode } from '../utils/error-presentation';
import {
  globalErrorForCode,
  globalErrorMessage,
  HTTP_STATUS_MESSAGES,
} from '../utils/global-error-messages';

@Injectable()
export class AuthInterceptor implements HttpInterceptor {
  constructor(
    private authService: AuthService,
    private router: Router
  ) {}

  intercept(
    req: HttpRequest<any>,
    next: HttpHandler
  ): Observable<HttpEvent<any>> {

    const skipAuth = [
      '/register/first',
      '/register/verify',
      '/register/resend',
      '/login',
      '/password/forgot',
      '/password/reset',
      '/password/reset/verify',
    ];

    const urlPath = req.url.split('?')[0];

    const shouldSkipAuth = skipAuth.some((endpoint) =>
      urlPath.endsWith(endpoint)
    );

    const isRegisterComplete = urlPath.endsWith('/register/complete');

    let authReq = req;

    if (!shouldSkipAuth || isRegisterComplete) {
      const token = this.authService.getToken();
      if (token) {
        authReq = req.clone({
          setHeaders: {
            Authorization: `Bearer ${token}`,
          },
        });
      }
    }

    return next.handle(authReq).pipe(
      catchError((error: HttpErrorResponse) => {
        const code = getErrorCode(error);

        if (error.status === 401) {
          const isSessionEnded =
            code === 'SESSION_EXPIRED' ||
            code === 'TOKEN_INVALID' ||
            code === 'UNAUTHENTICATED';

          this.applyArabicMessage(error, 401, code);

          if (isSessionEnded) {
            this.authService.clearAuthData();
            this.router.navigate(['/sign-in'], {
              queryParams: { reason: 'session_expired' },
            });
          }
        }

        if (error.status === 403) {
          // القفل بعد بدء التحكيم: بنعرض الرسالة العربية ومبنوجّهش المستخدم
          if (code === 'APPLICATION_LOCKED' || code === 'EVALUATION_LOCKED') {
            this.applyArabicMessage(error, 403, code);
            return throwError(() => error);
          }

          this.applyArabicMessage(error, 403, code);

          const message: string = getSafeErrorMessage(
            error,
            'غير مسموح لك بالوصول إلى هذه البيانات',
          );
          const lowerMsg = message.toLowerCase();
          const isAccountNotAllowed =
            code === 'ACCOUNT_NOT_ALLOWED' ||
            lowerMsg.includes('not allowed to access this account') ||
            lowerMsg.includes('غير مسموح لك بالوصول إلى هذا الحساب');

          if (isAccountNotAllowed) {
            this.authService.clearAuthData();
            this.router.navigate(['/sign-in'], {
              queryParams: {
                reason: 'account_not_allowed'
              },
            });
          } else {
            this.router.navigate(['/sign-in'], {
              queryParams: { reason: 'forbidden' },
            });
          }
        }

        // 409 (تعارض) و 429 (طلبات كتير): رسالة عربية واضحة
        if (error.status === 409 || error.status === 429) {
          this.applyArabicMessage(error, error.status, code);
        }

        return throwError(() => error);
      })
    );
  }

  /**
   * بيحطّ الرسالة العربية على جسم الـerror (message + hint)
   * عشان التوست والصفحات يعرضوا نفس الكلام.
   */
  private applyArabicMessage(
    error: HttpErrorResponse,
    status: number,
    code: string
  ): void {
    const fromCode = globalErrorForCode(code);
    const fromStatus = HTTP_STATUS_MESSAGES[status];
    const message =
      fromCode.message || fromStatus?.message || globalErrorMessage('generic');
    const hint = fromCode.hint || fromStatus?.hint || '';

    try {
      const mutable = error as unknown as {
        error: unknown;
        message: string;
      };
      const body = mutable.error;
      if (body && typeof body === 'object') {
        const record = body as Record<string, unknown>;
        record['message'] = message;
        record['hint'] = hint;
        mutable.error = record;
      } else {
        mutable.error = { success: false, message, hint, code };
      }
      mutable.message = message;
    } catch {
      // لو الـerror مش قابل للتعديل نسيبه زي ما هو
    }
  }
}
