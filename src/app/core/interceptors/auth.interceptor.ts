// interceptors/auth.interceptor.ts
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

        // 401 - التوكن منتهي أو غير صالح
        if (error.status === 401) {
          this.authService.clearAuthData();
          this.router.navigate(['/sign-in'], {
            queryParams: { reason: 'session_expired' },
          });
        }

        // 403 - صلاحيات غير كافية
        if (error.status === 403) {
          const message: string = getSafeErrorMessage(
            error,
            'غير مصرح لك بالدخول'
          );
          const lowerMsg = message.toLowerCase();

          // الحساب غير مصرّح له
          if (lowerMsg.includes('not allowed to access this account')) {
            this.authService.clearAuthData();
            this.router.navigate(['/sign-in'], {
              queryParams: {
                reason: 'account_not_allowed'
              },
            });
          } else {
            // صلاحيات غير كافية (دور مختلف) — إعادة التوجيه لصفحة الدخول
            this.router.navigate(['/sign-in'], {
              queryParams: { reason: 'forbidden' },
            });
          }
        }

        return throwError(() => error);
      })
    );
  }
}
