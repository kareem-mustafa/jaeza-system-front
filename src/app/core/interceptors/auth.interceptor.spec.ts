import {
  HttpErrorResponse,
  HttpHandler,
  HttpRequest,
  HttpResponse,
} from '@angular/common/http';
import { Router } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';

import { AuthInterceptor } from './auth.interceptor';
import { AuthService } from '../services/auth.service';

const API = 'http://localhost:3000/api';

describe('AuthInterceptor — توكن التحقق في إكمال التسجيل', () => {
  let authService: jasmine.SpyObj<AuthService>;
  let router: jasmine.SpyObj<Router>;
  let interceptor: AuthInterceptor;

  beforeEach(() => {
    authService = jasmine.createSpyObj<AuthService>('AuthService', [
      'getToken',
      'getTempToken',
      'clearAuthData',
    ]);
    router = jasmine.createSpyObj<Router>('Router', ['navigate']);
    (router as any).url = '/sign-up';
    authService.getToken.and.returnValue(null);
    authService.getTempToken.and.returnValue('verify-token');

    interceptor = new AuthInterceptor(authService, router);
  });

  function run(req: HttpRequest<any>, handler: HttpHandler): void {
    interceptor.intercept(req, handler).subscribe({ error: () => undefined });
  }

  it('بيبعت توكن التحقق المؤقت مع /register/complete لما مفيش جلسة', () => {
    let captured: HttpRequest<any> | null = null;
    const handler: HttpHandler = {
      handle: (r: HttpRequest<any>) => {
        captured = r;
        return of(new HttpResponse({ status: 200 }));
      },
    };

    run(new HttpRequest('POST', `${API}/register/complete`, { userId: '1' }), handler);

    expect(captured!.headers.get('Authorization')).toBe('Bearer verify-token');
  });

  it('مش بيبعت أي توكن مع /login', () => {
    let captured: HttpRequest<any> | null = null;
    const handler: HttpHandler = {
      handle: (r: HttpRequest<any>) => {
        captured = r;
        return of(new HttpResponse({ status: 200 }));
      },
    };

    run(new HttpRequest('POST', `${API}/login`, {}), handler);

    expect(captured!.headers.has('Authorization')).toBeFalse();
  });

  it('توكن جلسة صالح بياخد أولوية على توكن التحقق', () => {
    authService.getToken.and.returnValue('session-token');
    let captured: HttpRequest<any> | null = null;
    const handler: HttpHandler = {
      handle: (r: HttpRequest<any>) => {
        captured = r;
        return of(new HttpResponse({ status: 200 }));
      },
    };

    run(new HttpRequest('POST', `${API}/register/complete`, { userId: '1' }), handler);

    expect(captured!.headers.get('Authorization')).toBe('Bearer session-token');
  });

  it('401 بتوكن قديم اتبدّل في تاب تاني أثناء الطلب مبيكسرش الجلسة الجديدة', () => {
    // أول نداء لـgetToken (وقت إرسال الطلب) بيرجّع التوكن القديم،
    // وتاني نداء (وقت معالجة الـ401) بيرجّع التوكن الجديد اللي
    // تاب تاني كتبه في التخزين المشترك في النص.
    authService.getToken.and.returnValues('old-token', 'new-token');
    const handler: HttpHandler = {
      handle: (): Observable<never> =>
        throwError(
          () =>
            new HttpErrorResponse({
              status: 401,
              url: `${API}/users/me`,
              error: { code: 'SESSION_EXPIRED', message: 'expired' },
            }),
        ),
    };

    run(new HttpRequest('GET', `${API}/users/me`), handler);

    expect(authService.clearAuthData).not.toHaveBeenCalled();
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('403 عادي (صلاحية على مورد) مبيحوّلش لصفحة الدخول ومبيمسحش الجلسة', () => {
    authService.getToken.and.returnValue('valid-token');
    const handler: HttpHandler = {
      handle: (): Observable<never> =>
        throwError(
          () =>
            new HttpErrorResponse({
              status: 403,
              url: `${API}/users/me`,
              error: { code: 'FORBIDDEN', message: 'forbidden' },
            }),
        ),
    };

    run(new HttpRequest('GET', `${API}/users/me`), handler);

    expect(authService.clearAuthData).not.toHaveBeenCalled();
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('401 على /register/complete مبيحوّلش لصفحة الدخول ومبيمسحش الجلسة', () => {
    const handler: HttpHandler = {
      handle: (): Observable<never> =>
        throwError(
          () =>
            new HttpErrorResponse({
              status: 401,
              url: `${API}/register/complete`,
              error: { code: 'UNAUTHENTICATED', message: 'unauthenticated' },
            }),
        ),
    };

    run(new HttpRequest('POST', `${API}/register/complete`, { userId: '1' }), handler);

    expect(authService.clearAuthData).not.toHaveBeenCalled();
    expect(router.navigate).not.toHaveBeenCalled();
  });
});
