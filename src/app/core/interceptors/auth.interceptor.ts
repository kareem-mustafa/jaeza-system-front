// interceptors/auth.interceptor.ts
//
// معترض واحد يتولى حالات 401 / 403 / 409 / 429:
//  - يُرفق رسالة عربية واضحة على الخطأ (من global-error-messages.ts)
//    بحيث تعرض أي صفحة الرسالة الصحيحة.
//  - ويعيد توجيه المستخدم في حال انتهاء الجلسة أو عدم السماح بالصلاحية.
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
import { getSafeErrorMessage, RATE_LIMITED_MESSAGE } from '../utils/error-message';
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
      // /register/complete محمي بالـauth في الباك: المستخدم الجديد لسه
      // معندوش جلسة، فبنبعت توكن التحقق المؤقت اللي رجّعه /register/verify
      // (من غيره الباك بيرفض الإكمال بـUNAUTHENTICATED: «غير مسجّلين في النظام»)
      const token =
        this.authService.getToken() ??
        (isRegisterComplete ? this.authService.getTempToken() : null);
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

        // التوكن اللي الطلب ده اتبعت بيه فعلًا — بنقارنه بالمتخزن
        // دلوقتي عشان تاب تاني بدّل الجلسة (دخول/تجديد) أثناء الطلب
        // ميتمسحش توكّنه الجديد بخطأ طلب قديم.
        const sentToken =
          authReq.headers.get('Authorization')?.replace(/^Bearer\s+/i, '') ??
          null;

        if (error.status === 401) {
          const isSessionEnded =
            code === 'SESSION_EXPIRED' ||
            code === 'TOKEN_INVALID' ||
            code === 'UNAUTHENTICATED';

          this.applyArabicMessage(error, 401, code);

          // أي 401 على طلب كان مرفقًا بتوكن يعني الجلسة انتهت/اترفضت —
          // نمسحها ونطلّع المستخدم من غير انتظار كود خطأ معين من الباك،
          // وإلا يفضل الواجهة فاكرة إنه مسجل بتوكن ميت. (طلبات الدخول
          // نفسها مستثناة بـshouldSkipAuth فلا تتأثر محاولات الدخول.)
          const hadAuthToken =
            !shouldSkipAuth && authReq.headers.has('Authorization');

          // لو التوكن المتخزن دلوقتي مختلف عن اللي اتبعت بيه الطلب،
          // يبقى تاب تاني جدّد الجلسة أثناء الطلب — الطلب ده فشل
          // بتوكنه القديم بس، والجلسة الحالية سليمة فمنمسحهاش
          // ومنحوّلش لصفحة الدخول. (المسح نفسه مشروط بالتوكن
          // المرفوض كطبقة حماية تانية في AuthService.)
          const currentToken = this.authService.getToken();
          const tokenRotated = !!currentToken && currentToken !== sentToken;

          // إكمال التسجيل مستثنى: لو توكن التحقق اترفض، الخطأ يظهر في
          // صفحة التسجيل نفسها — مش تحويل لصفحة الدخول في نص التسجيل
          if (
            !isRegisterComplete &&
            !tokenRotated &&
            (isSessionEnded || hadAuthToken)
          ) {
            this.authService.clearAuthData(sentToken ?? undefined);
            if (!this.router.url.startsWith('/sign-in')) {
              this.router.navigate(['/sign-in'], {
                queryParams: { reason: 'session_expired' },
              });
            }
          }
        }

        if (error.status === 403) {
          this.applyArabicMessage(error, 403, code);

          // الطلبات الموسومة بـ`X-Silent-Error` (الاستدعاءات الاختيارية من الصفحات)
          // لا تؤدي إلى إعادة توجيه عامة — والصفحة المرسِلة هي التي تقرر
          // طريقة عرض الخطأ.
          if (req.headers.has('X-Silent-Error')) {
            return throwError(() => error);
          }

          // القفل بعد بدء التحكيم: تُعرض الرسالة العربية دون إعادة توجيه المستخدم
          if (code === 'APPLICATION_LOCKED' || code === 'EVALUATION_LOCKED') {
            return throwError(() => error);
          }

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
            this.authService.clearAuthData(sentToken ?? undefined);
            this.router.navigate(['/sign-in'], {
              queryParams: {
                reason: 'account_not_allowed'
              },
            });
          }
          // أي 403 تاني معناه «صلاحية ناقصة على المورد ده» بس —
          // الجلسة نفسها صالحة، فمنحوّلش المستخدم لصفحة الدخول:
          // الخطأ بيترمي تحت والصفحة الحالية تعرض رسالته العربية.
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
   * يُرفق الرسالة العربية على جسم الخطأ (message + hint)
   * بحيث تعرض الإشعارات المنبثقة والصفحات النصّ نفسه.
   */
  private applyArabicMessage(
    error: HttpErrorResponse,
    status: number,
    code: string
  ): void {
    const fromCode = globalErrorForCode(code);
    const fromStatus = HTTP_STATUS_MESSAGES[status];
    // 429: الرسالة الموحدة دائمًا، مهما قال الباك في جسم الرد.
    const message =
      status === 429
        ? RATE_LIMITED_MESSAGE
        : fromCode.message || fromStatus?.message || globalErrorMessage('generic');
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
      // في حال كان الخطأ غير قابل للتعديل يُترك على ما هو عليه
    }
  }
}
