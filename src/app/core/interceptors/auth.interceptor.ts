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
import { catchError, switchMap } from 'rxjs/operators';
import { AuthService } from '../services/auth.service';
import { Router } from '@angular/router';

@Injectable()
export class AuthInterceptor implements HttpInterceptor {
  constructor(private authService: AuthService, private router: Router) {}

  intercept(req: HttpRequest<any>, next: HttpHandler): Observable<HttpEvent<any>> {
    // Skip adding token for login and register endpoints (except complete registration)
    const skipAuth = [
      '/register/first',
      '/register/verify',
      '/login',
      '/password/forgot',
      '/password/reset',
    ];

    const shouldSkipAuth = skipAuth.some((endpoint) => req.url.includes(endpoint));
    const isRegisterComplete = req.url.includes('/register/complete');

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
        // Handle 401 Unauthorized - token expired or invalid
        if (error.status === 401) {
          this.authService.clearAuthData();
          this.router.navigate(['/login']);
        }
        return throwError(() => error);
      })
    );
  }
}
