import { TestBed } from '@angular/core/testing';
import {
  HttpClientTestingModule,
  HttpTestingController,
} from '@angular/common/http/testing';
import { Router } from '@angular/router';

import { AuthService } from './auth.service';
import { environment } from '../../environments/environment';

/** JWT تجريبي من غير padding — زي توكنات الباك بالظبط. */
function makeToken(payload: Record<string, unknown>): string {
  const b64 = (value: unknown): string =>
    btoa(JSON.stringify(value))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
  return `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64(payload)}.signature`;
}

function plantSession(token: string): void {
  localStorage.clear();
  sessionStorage.clear();
  localStorage.setItem('auth_token', token);
  localStorage.setItem(
    'user_data',
    JSON.stringify({ id: '1', role: 'applicant', fullName: 'مستخدم تجريبي' }),
  );
}

describe('AuthService — بقاء الجلسة لحد انتهاء التوكن', () => {
  let service: AuthService;
  let httpMock: HttpTestingController;

  const reloadStoredUser = (): void =>
    (service as any).loadStoredUser();

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();

    const router = jasmine.createSpyObj<Router>('Router', ['navigate']);
    (router as any).url = '/applicant/dashboard';

    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
      providers: [AuthService, { provide: Router, useValue: router }],
    });

    service = TestBed.inject(AuthService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    service.clearAuthData();
    localStorage.clear();
    sessionStorage.clear();
    httpMock.verify();
  });

  it('يبقي المستخدم مسجلًا بتوكن صالح payloadه من غير padding كامل', () => {
    // نطوّل الـ payload لحد ما طوله ميبقاش من مضاعفات 4
    let token = makeToken({ sub: '1', exp: Math.floor(Date.now() / 1000) + 3600 });
    for (let i = 0; token.split('.')[1].length % 4 === 0; i++) {
      token = makeToken({
        sub: `1${'x'.repeat(i + 1)}`,
        exp: Math.floor(Date.now() / 1000) + 3600,
      });
    }

    plantSession(token);
    reloadStoredUser();

    expect(service.isLoggedIn()).toBeTrue();
    expect(service.getToken()).toBe(token);
  });

  it('يمسح الجلسة فورًا لو التوكن منتهي', () => {
    plantSession(makeToken({ sub: '1', exp: Math.floor(Date.now() / 1000) - 3600 }));
    reloadStoredUser();

    expect(service.isLoggedIn()).toBeFalse();
    expect(localStorage.getItem('auth_token')).toBeNull();
    expect(localStorage.getItem('user_data')).toBeNull();
  });

  it('يفحص الانتهاء حيًا: جلسة صالحة بتنتهي لما التوكن ينتهي حتى والتبويب مفتوح', () => {
    plantSession(makeToken({ sub: '1', exp: Math.floor(Date.now() / 1000) + 3600 }));
    reloadStoredUser();
    expect(service.isLoggedIn()).toBeTrue();

    // الزمن عدّى: التوكن المخزن بقى منتهي من غير إعادة تحميل للصفحة
    plantSession(makeToken({ sub: '1', exp: Math.floor(Date.now() / 1000) - 10 }));

    expect(service.isLoggedIn()).toBeFalse();
    expect(service.getToken()).toBeNull();
    expect(localStorage.getItem('auth_token')).toBeNull();
  });

  it('توكن من غير exp لا يُعتبر منتهيًا', () => {
    plantSession(makeToken({ sub: '1' }));
    reloadStoredUser();

    expect(service.isLoggedIn()).toBeTrue();
  });

  it('توكن تالف يُمسح ولا يُبقي الجلسة', () => {
    plantSession('not-a-jwt');
    reloadStoredUser();

    expect(service.isLoggedIn()).toBeFalse();
    expect(localStorage.getItem('auth_token')).toBeNull();
  });

  it('تسجيل الدخول الافتراضي يحفظ الجلسة في localStorage لحد انتهاء التوكن', () => {
    const token = makeToken({ sub: '1', exp: Math.floor(Date.now() / 1000) + 3600 });
    const user = { id: '1', role: 'applicant', fullName: 'مستخدم تجريبي' } as any;

    service.login('user@svu.edu.eg', 'secret6').subscribe();

    const req = httpMock.expectOne(`${environment.apiUrl}/login`);
    expect(req.request.method).toBe('POST');
    // rememberMe اختيار داخلي فقط — لا يتسرب لجسم الطلب
    expect(req.request.body).toEqual({ email: 'user@svu.edu.eg', password: 'secret6' });
    req.flush({ token, user });

    expect(localStorage.getItem('auth_token')).toBe(token);
    expect(sessionStorage.getItem('auth_token')).toBeNull();
    expect(service.isLoggedIn()).toBeTrue();
  });

  it('تسجيل الدخول من غير «تذكرني» بيتحفظ برضه في التخزين المشترك بين التابات', () => {
    const token = makeToken({ sub: '1', exp: Math.floor(Date.now() / 1000) + 3600 });
    const user = { id: '1', role: 'applicant', fullName: 'مستخدم تجريبي' } as any;

    service.login('user@svu.edu.eg', 'secret6', false).subscribe();

    const req = httpMock.expectOne(`${environment.apiUrl}/login`);
    req.flush({ token, user });

    // sessionStorage خاصة بكل تاب — لو الجلسة اتحطت فيها، أي تاب
    // جديد هيتسأل تسجيل الدخول من تاني. لازم تكون مشتركة.
    expect(localStorage.getItem('auth_token')).toBe(token);
    expect(sessionStorage.getItem('auth_token')).toBeNull();
    expect(service.isLoggedIn()).toBeTrue();
  });

  it('جلسة sessionStorage قديمة بتترحّل لـlocalStorage أول ما التاب يتحمّل', () => {
    const token = makeToken({ sub: '1', exp: Math.floor(Date.now() / 1000) + 3600 });
    sessionStorage.setItem('auth_token', token);
    sessionStorage.setItem(
      'user_data',
      JSON.stringify({ id: '1', role: 'applicant', fullName: 'مستخدم تجريبي' }),
    );

    reloadStoredUser();

    expect(localStorage.getItem('auth_token')).toBe(token);
    expect(sessionStorage.getItem('auth_token')).toBeNull();
    expect(service.isLoggedIn()).toBeTrue();
    expect(service.getToken()).toBe(token);
  });

  it('نسخة sessionStorage منتهية في تاب قديم مبتقتلش جلسة localStorage الصالحة', () => {
    const validToken = makeToken({ sub: '1', exp: Math.floor(Date.now() / 1000) + 3600 });
    const expiredToken = makeToken({ sub: '1', exp: Math.floor(Date.now() / 1000) - 3600 });

    plantSession(validToken);
    sessionStorage.setItem('auth_token', expiredToken);
    sessionStorage.setItem(
      'user_data',
      JSON.stringify({ id: '1', role: 'applicant', fullName: 'نسخة قديمة' }),
    );

    reloadStoredUser();

    expect(service.isLoggedIn()).toBeTrue();
    expect(service.getToken()).toBe(validToken);
    expect(localStorage.getItem('auth_token')).toBe(validToken);
  });

  it('clearAuthData بتوكن قديم مبتكسرش توكن أحدث كتبه تاب تاني', () => {
    const currentToken = makeToken({ sub: '1', exp: Math.floor(Date.now() / 1000) + 3600 });
    plantSession(currentToken);
    reloadStoredUser();

    service.clearAuthData('stale-token-from-another-tab');

    expect(localStorage.getItem('auth_token')).toBe(currentToken);
    expect(service.getToken()).toBe(currentToken);
    expect(service.isLoggedIn()).toBeTrue();
  });

  it('تسجيل الخروج من تاب تاني بيزامن التاب ده ومفيش نسخة منتهية بتبعث الجلسة', () => {
    const token = makeToken({ sub: '1', exp: Math.floor(Date.now() / 1000) + 3600 });
    plantSession(token);
    reloadStoredUser();
    expect(service.isLoggedIn()).toBeTrue();

    // تاب تاني مسح الجلسة المشتركة، وساب وراه نسخة منتهية في التاب ده
    localStorage.removeItem('auth_token');
    localStorage.removeItem('user_data');
    sessionStorage.setItem(
      'auth_token',
      makeToken({ sub: '1', exp: Math.floor(Date.now() / 1000) - 3600 }),
    );
    sessionStorage.setItem(
      'user_data',
      JSON.stringify({ id: '1', role: 'applicant', fullName: 'نسخة قديمة' }),
    );

    (service as any).handleStorageEvent({ key: 'auth_token' });

    expect(service.isLoggedIn()).toBeFalse();
    expect(sessionStorage.getItem('auth_token')).toBeNull();
    expect(localStorage.getItem('auth_token')).toBeNull();
  });

  it('verifyEmail بيخزن توكن التحقق مؤقتًا عشان إكمال التسجيل', () => {
    service.verifyEmail('user-1', '123456').subscribe();

    const req = httpMock.expectOne(`${environment.apiUrl}/register/verify`);
    req.flush({ success: true, message: 'ok', token: 'verify-token', userId: 'user-1', email: 'a@svu.edu.eg' });

    expect(sessionStorage.getItem('temp_token')).toBe('verify-token');
    expect(service.getTempToken()).toBe('verify-token');
    // توكن التحقق مش جلسة دخول — المستخدم لسه مش مسجل
    expect(service.isLoggedIn()).toBeFalse();
  });

  it('registerComplete بيمسح توكن التحقق المؤقت بعد الاستخدام', () => {
    sessionStorage.setItem('temp_token', 'verify-token');
    sessionStorage.setItem('temp_userId', 'user-1');

    service.registerComplete({
      userId: 'user-1',
      fullName: 'مستخدم تجريبي',
      password: 'secret6',
      phoneNumber: '01012345678',
      NID: '12345678901234',
      university: 'u1',
      college: 'c1',
      department: 'd1',
    }).subscribe();

    const req = httpMock.expectOne(`${environment.apiUrl}/register/complete`);
    req.flush({ success: true, message: 'ok', token: 'final-token', user: { id: 'user-1' } });

    expect(sessionStorage.getItem('temp_token')).toBeNull();
    expect(sessionStorage.getItem('temp_userId')).toBeNull();
  });
});
