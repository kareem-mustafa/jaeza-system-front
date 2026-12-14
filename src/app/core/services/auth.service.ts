import { Injectable } from '@angular/core';
import {
  HttpClient,
  HttpErrorResponse
} from '@angular/common/http';

import {
  Observable,
  BehaviorSubject,
  throwError,
  of
} from 'rxjs';

import {
  catchError,
  tap
} from 'rxjs/operators';

import { Router } from '@angular/router';

import { environment } from '../../environments/environment';
import { DEFAULT_ERROR_MESSAGE } from '../utils/error-message';
import { getUserErrorMessage } from '../utils/user-error-message';
import { copyErrorPresentationMetadata } from '../utils/error-presentation';
import { SessionListCache } from '../utils/session-list-cache';

import {
  User,
  LoginRequest,
  LoginResponse,
  RegisterFirstRequest,
  RegisterFirstResponse,
  VerifyEmailRequest,
  VerifyEmailResponse,
  RegisterCompleteRequest,
  RegisterCompleteResponse,
  ResendOTPResponse,
  ForgotPasswordRequest,
  ForgotPasswordResponse,
  ResetPasswordVerifyRequest,
  ResetPasswordVerifyResponse,
  ResetPasswordRequest,
  ResetPasswordResponse,
  UpdateUserRequest,
  UpdateUserResponse,
  CreateApplicantRequest,
  CreateApplicantResponse,
  CreateAdminRequest,
  CreateAdminResponse,
  CreateSupervisorRequest,
  CreateSupervisorResponse,
  CreateJudgeRequest,
  CreateJudgeResponse,
  DeleteUserResponse,
  GetUserByIdResponse,
  GetAllUsersResponse,
  UserStatsResponse,
  UserRole,
  AuthError,
  LogoutResponse
} from '../models/auth';

@Injectable({
  providedIn: 'root'
})
export class AuthService {

  private readonly apiUrl = `${environment.apiUrl}`;

  private readonly tokenKey = 'auth_token';
  private readonly userKey = 'user_data';

  private readonly tempUserIdKey = 'temp_userId';
  // توكن التحقق من البريد — يُستخدم مرة واحدة فقط في إكمال التسجيل
  // (الباك بيحمي /register/complete بالـauth، والتوكن ده هو إثبات التحقق)
  private readonly tempTokenKey = 'temp_token';
  private readonly resetTokenKey = 'resetToken';

  /** صفحات المستخدمين مكاشفة بمفتاح (صفحة/حجم/دور) — تُبطل عند أي إنشاء/تعديل/حذف مستخدم. */
  private readonly usersListCache = new SessionListCache();

  private currentUserSubject =
    new BehaviorSubject<User | null>(null);

  public currentUser$ =
    this.currentUserSubject.asObservable();

  private isAuthenticatedSubject =
    new BehaviorSubject<boolean>(false);

  public isAuthenticated$ =
    this.isAuthenticatedSubject.asObservable();

  /** مؤقّت إنهاء الجلسة تلقائيًا لحظة انتهاء التوكن (`exp`). */
  private expiryTimer: ReturnType<typeof setTimeout> | null = null;

  /**
   * مزامنة الجلسة بين التبويبات: تسجيل الدخول/الخروج في تبويب ينعكس فورًا
   * على باقي التبويبات (`storage` event بيشتغل على localStorage فقط،
   * ولهذا الجلسة نفسها عايشة في localStorage المشتركة أصلًا).
   */
  private readonly handleStorageEvent = (event: StorageEvent): void => {
    if (event.key !== this.tokenKey && event.key !== this.userKey) {
      return;
    }

    const valid = this.getValidStoredPair();

    if (!valid) {
      const stored = this.getStoredPair();
      if (stored) {
        // كل النسخ المخزنة منتهية — نمسح بالتوكن اللي شفناه ده بس
        this.clearAuthData(stored.token);
        return;
      }

      // التوكن اتمسح من تبويب آخر (تسجيل خروج) — نزامن الحالة المحلية
      // وننزّل أي نسخة قديمة من sessionStorage بتاعة التاب ده، وإلا
      // كانت هتبعث الجلسة من جديد أول ما التاب ده يتحمّل تاني.
      sessionStorage.removeItem(this.tokenKey);
      sessionStorage.removeItem(this.userKey);
      this.setLoggedOutState();
      return;
    }

    if (!this.adoptStoredPair(valid)) {
      this.clearAuthData(valid.token);
    }
  };

  constructor(
    private http: HttpClient,
    private router: Router
  ) {
    this.loadStoredUser();
    if (typeof window !== 'undefined') {
      window.addEventListener('storage', this.handleStorageEvent);
    }
  }

  // =========================================================
  // Storage
  // =========================================================

  private loadStoredUser(): void {

    const valid = this.getValidStoredPair();

    if (valid) {
      if (!this.adoptStoredPair(valid)) {
        this.clearAuthData(valid.token);
      }
      return;
    }

    const stored = this.getStoredPair();
    if (stored) {
      // فيه زوج مخزن لكنه منتهي (أو الحمل بتاعه تالف) — نمسحه هو بس
      this.clearAuthData(stored.token);
    }
    // مفيش جلسة خالص: منمسحش التخزين هنا أبدًا. تاب جديد بيتحمّل دلوقتي
    // ممكن يسبق تاب تاني بيكتب جلسة جديدة، ومسحنا كان هيقتل الجلسة دي
    // قبل ما صاحبها يكمل كتابتها. الحالة الابتدائية أصلًا «غير مسجل».
  }

  /**
   * فكّ payload الـJWT بدون مكتبة خارجية.
   * الـbase64url بيكون من غير padding (`=`)، و`atob` بيرمي خطأ على بعض
   * الأطوال — فنكمل الـpadding يدويًا قبل الفك (ده كان بيعتبر توكنات
   * صالحة منتهية على إعادة التحميل).
   */
  private decodeTokenPayload(token: string): Record<string, any> | null {
    try {
      const payloadPart = token.split('.')[1];

      if (!payloadPart) {
        return null;
      }

      // base64url → base64 + استكمال الـpadding الناقص
      const base64 = payloadPart
        .replace(/-/g, '+')
        .replace(/_/g, '/');
      const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);

      return JSON.parse(atob(padded)) as Record<string, any>;
    } catch {
      return null;
    }
  }

  /**
   * وقت انتهاء التوكن بالمللي ثانية، أو `null` لو التوكن من غير `exp`
   * (توكن لا ينتهي)، أو `0` لو التوكن غير قابل للفك (منتهي فعليًا).
   */
  private tokenExpiryMs(token: string): number | null {
    const payload = this.decodeTokenPayload(token);

    if (!payload) {
      return 0;
    }

    // exp بالثواني، نحولها مللي ثانية
    return typeof payload['exp'] === 'number' ? payload['exp'] * 1000 : null;
  }

  private isTokenExpired(token: string): boolean {
    const expMs = this.tokenExpiryMs(token);
    return expMs !== null && expMs <= Date.now();
  }

  private clearExpiryTimer(): void {
    if (this.expiryTimer !== null) {
      clearTimeout(this.expiryTimer);
      this.expiryTimer = null;
    }
  }

  /**
   * يجدول إنهاء الجلسة تلقائيًا لحظة انتهاء التوكن — فالمستخدم يفضل
   * مسجلًا حتى انتهاء التوكن بالظبط، مش لحد أول تفاعل بعده.
   */
  private scheduleTokenExpiry(token: string): void {
    this.clearExpiryTimer();

    const expMs = this.tokenExpiryMs(token);
    if (expMs === null) {
      return;
    }

    const delay = expMs - Date.now();
    if (delay <= 0) {
      this.clearAuthData(token);
      return;
    }

    // setTimeout ليه حد أقصى (~24.8 يوم) — أكبر من كده نعيد الجدولة
    this.expiryTimer = setTimeout(() => {
      this.expiryTimer = null;

      if (this.getStoredPair()?.token !== token) {
        // التوكن اتبدّل في جلسة أحدث (دخول/تجديد من تاب تاني) —
        // نعتمد الجلسة الحالية الصالحة من غير نشر مسح عام
        // يقتل الجلسة الجديدة.
        const valid = this.getValidStoredPair();
        if (valid) {
          this.adoptStoredPair(valid);
        }
        return;
      }

      if (this.isTokenExpired(token)) {
        this.clearAuthData(token);
        if (!this.router.url.startsWith('/sign-in')) {
          this.router.navigate(['/sign-in'], {
            queryParams: { reason: 'session_expired' },
          });
        }
      } else {
        this.scheduleTokenExpiry(token);
      }
    }, Math.min(delay, 2147483647));
  }

  private updateStoredUser(user: User): void {

    // الجلسة عايشة في localStorage المشتركة — نكتب بيانات المستخدم فيها
    // وننزّل أي نسخة قديمة من sessionStorage بتاعة التاب ده.
    localStorage.setItem(this.userKey, JSON.stringify(user));
    sessionStorage.removeItem(this.tokenKey);
    sessionStorage.removeItem(this.userKey);

    this.currentUserSubject.next(user);

    // ✅ إذا عُطّل المستخدم، يجب أن يخرج فورًا
    if (user.isActive === false) {
      this.clearAuthData();
    }
  }

  /** الزوج (auth_token + user_data) الكامل من وسيلة تخزين واحدة، أو null. */
  private readStoredPair(
    storage: Storage
  ): { token: string; userData: string } | null {
    const token = storage.getItem(this.tokenKey);
    const userData = storage.getItem(this.userKey);
    return token && userData ? { token, userData } : null;
  }

  /**
   * الزوج المخزن حاليًا: localStorage أولًا لأنها المشتركة بين كل التابات.
   * sessionStorage بيُقرأ للترحيل/التنظيف فقط (جلسات قديمة قبل التوحيد)،
   * ومش من حقه يحجب جلسة local أحدث — ده كان بيخلي تاب قديم بتوكن منتهٍ
   * يمسح جلسة جديدة سليمة من كل التابات.
   */
  private getStoredPair(): { token: string; userData: string } | null {
    return (
      this.readStoredPair(localStorage) ??
      this.readStoredPair(sessionStorage)
    );
  }

  /** أول زوج صالح (مش منتهٍ) — زوج منتهٍ في وسيلة لا يحجب زوجًا صالحًا في التانية. */
  private getValidStoredPair(): { token: string; userData: string } | null {
    const local = this.readStoredPair(localStorage);
    if (local && !this.isTokenExpired(local.token)) {
      return local;
    }

    const session = this.readStoredPair(sessionStorage);
    if (session && !this.isTokenExpired(session.token)) {
      return session;
    }

    return null;
  }

  /**
   * اعتماد زوج مخزن كالجلسة الحالية: يُرحَّل إلى localStorage المشتركة
   * (لو كان جاي من sessionStorage قديمة) وتتمسح نسخة التاب ده منها،
   * وتتزامن الـsubjects والمؤقّت. بيرجّع false لو بيانات المستخدم تالفة.
   */
  private adoptStoredPair(pair: { token: string; userData: string }): boolean {
    try {
      const user = JSON.parse(pair.userData) as User;
      localStorage.setItem(this.tokenKey, pair.token);
      localStorage.setItem(this.userKey, pair.userData);
      sessionStorage.removeItem(this.tokenKey);
      sessionStorage.removeItem(this.userKey);
      this.currentUserSubject.next(user);
      this.isAuthenticatedSubject.next(true);
      this.scheduleTokenExpiry(pair.token);
      return true;
    } catch {
      return false;
    }
  }

  private setAuthData(
    token: string,
    user: User,
    // `_remember` بيُقبل للتوافق مع توقيع login القديم بس — مكان التخزين
    // مش بيختلف بـ«تذكرني» بعد التوحيد (انظر getStoredPair).
    _remember?: boolean
  ): void {

    // الجلسة دايمًا في localStorage: sessionStorage خاصة بكل تاب لوحدها،
    // فأي جلسة فيها التاب الجديد يلاقي نفسه بره الحساب من غير سبب،
    // و«storage event» مبيوصلهاش أصلًا فالتابات مبتتزامنش. عمر الجلسة
    // بيتحكم فيه انتهاء التوكن نفسه (exp)، مش وسيلة التخزين.
    localStorage.setItem(this.tokenKey, token);
    localStorage.setItem(this.userKey, JSON.stringify(user));
    sessionStorage.removeItem(this.tokenKey);
    sessionStorage.removeItem(this.userKey);

    this.currentUserSubject.next(user);
    this.isAuthenticatedSubject.next(true);
    this.scheduleTokenExpiry(token);
  }

  /** حالة محلية «غير مسجل» من غير لمس التخزين (المزامنة مع تاب تاني). */
  private setLoggedOutState(): void {
    this.clearExpiryTimer();
    this.currentUserSubject.next(null);
    this.isAuthenticatedSubject.next(false);
  }

  /**
   * مسح الجلسة — مشروط اختياريًا بالتوكن اللي ثبت إنه ميت:
   * لو التخزين بقى فيه توكن صالح مختلف (تاب تاني سجّل دخول أو جدّد
   * الجلسة أثناء ما الطلب ده كان ماشي)، نعتمد الجلسة الجديدة دي
   * بدل مسحها. من غير باراميتر (تسجيل خروج صريح) المسح غير مشروط.
   */
  clearAuthData(expectedToken?: string): void {

    if (expectedToken !== undefined) {
      const valid = this.getValidStoredPair();
      if (
        valid &&
        valid.token !== expectedToken &&
        this.adoptStoredPair(valid)
      ) {
        return;
      }
    }

    this.clearExpiryTimer();

    // انتهاء/فساد الجلسة أو logout: مسح مفاتيح المصادقة من الاتنين
    // (sessionStorage للتنظيف بس — الجلسة الحية في localStorage)
    localStorage.removeItem(this.tokenKey);
    localStorage.removeItem(this.userKey);
    sessionStorage.removeItem(this.tokenKey);
    sessionStorage.removeItem(this.userKey);

    this.setLoggedOutState();
  }

  getToken(): string | null {
    const valid = this.getValidStoredPair();
    if (valid) {
      return valid.token;
    }

    // كل النسخ المخزنة منتهية (مثلًا التبويب كان نايم وقت الانتهاء):
    // نمسحها مشروطًا بتوكنها ولا نرجّع توكن ميت أبدًا
    const stored = this.getStoredPair();
    if (stored) {
      this.clearAuthData(stored.token);
    }

    return null;
  }

  getCurrentUser(): User | null {
    return this.currentUserSubject.value;
  }

  // =========================================================
  // Error Handling
  // =========================================================

  private handleError(error: HttpErrorResponse): Observable<never> {
    // رسالة الـbackend تُعرض كما هي؛ الرسائل التقنية/الشبكة فقط تُبدَل
    // برسائل واضحة من getUserErrorMessage.
    const errorMessage =
      error.error instanceof ErrorEvent
        ? getUserErrorMessage(error.error.message, DEFAULT_ERROR_MESSAGE)
        : getUserErrorMessage(error, DEFAULT_ERROR_MESSAGE);

    // نمرّر أخطاء الـbackend كما هي (`errors` / `errorsByField` / `global`)
    // لكي يربط `parseAuthFieldErrors` كل رسالة بحقلها بدلًا من أن تروح رسالة عامة.
    const body =
      error.error && typeof error.error === 'object'
        ? (error.error as Record<string, any>)
        : null;

    const rawErrors =
      body && body['errors'] !== undefined && body['errors'] !== null
        ? body['errors']
        : undefined;

    const errorsByField =
      body && typeof body['errorsByField'] === 'object' && body['errorsByField'] !== null
        ? (body['errorsByField'] as Record<string, string>)
        : undefined;

    const rawGlobal = body ? body['global'] : undefined;
    const global =
      Array.isArray(rawGlobal) && rawGlobal.length > 0
        ? (rawGlobal as string[])
        : undefined;

    const errorDetails: AuthError = {
      message: errorMessage,
      status: error.status,
      ...(rawErrors !== undefined ? { errors: rawErrors } : {}),
      ...(errorsByField !== undefined ? { errorsByField } : {}),
      ...(global !== undefined ? { global } : {}),
    };
    copyErrorPresentationMetadata(error, errorDetails);

    return throwError(() => errorDetails);
  }

  // =========================================================
  // Register
  // =========================================================

  firstRegister(
    email: string
  ): Observable<RegisterFirstResponse> {

    const request: RegisterFirstRequest = { email };

    return this.http
      .post<RegisterFirstResponse>(
        `${this.apiUrl}/register/first`,
        request
      )
      .pipe(
        catchError((error) => this.handleError(error))
      );
  }

  verifyEmail(
    userId: string,
    otp: string
  ): Observable<VerifyEmailResponse> {

    const request: VerifyEmailRequest = { userId, otp };

    return this.http
      .post<VerifyEmailResponse>(
        `${this.apiUrl}/register/verify`,
        request
      )
      .pipe(
        tap((response) => {
          if (response.userId) {
            sessionStorage.setItem(
              this.tempUserIdKey,
              response.userId
            );
          }

          // الباك بيرجّع توكن بعد التحقق — لازم نحفظه ونبعته مع
          // /register/complete وإلا الباك بيرفض الإكمال (UNAUTHENTICATED)
          if (response.token) {
            sessionStorage.setItem(
              this.tempTokenKey,
              response.token
            );
          }
        }),
        catchError((error) => this.handleError(error))
      );
  }

  registerComplete(
    registerData: RegisterCompleteRequest
  ): Observable<RegisterCompleteResponse> {

    return this.http
      .post<RegisterCompleteResponse>(
        `${this.apiUrl}/register/complete`,
        registerData
      )
      .pipe(
        tap(() => {
          this.usersListCache.invalidate();
          // ✅ لا نحفظ جلسة بعد التسجيل — المستخدم هيسجّل دخوله يدوياً،
          // بس نمسح توكن التحقق المؤقت بعد استخدامه مرة واحدة
          sessionStorage.removeItem(this.tempUserIdKey);
          sessionStorage.removeItem(this.tempTokenKey);
        }),
        catchError((error) => this.handleError(error))
      );
  }

  resendOTP(
    userId: string
  ): Observable<ResendOTPResponse> {

    return this.http
      .post<ResendOTPResponse>(
        `${this.apiUrl}/register/resend`,
        { userId }
      )
      .pipe(
        catchError((error) => this.handleError(error))
      );
  }

  // =========================================================
  // Login
  // =========================================================

  login(
    email: string,
    password: string,
    // الباراميتر موجود للتوافق مع المُستدعين القدامى فقط — لا يُرسل في
    // جسم الطلب، ومبيختلفش مكان التخزين بيه: الجلسة دايمًا في
    // localStorage المشتركة بين كل التابات، وعمرها بيتحكم فيه exp التوكن.
    rememberMe: boolean = true
  ): Observable<LoginResponse> {

    const request: LoginRequest = { email, password };

    return this.http
      .post<LoginResponse>(
        `${this.apiUrl}/login`,
        request
      )
      .pipe(
        tap((response) => {
          if (response.token && response.user) {
            this.setAuthData(
              response.token,
              response.user,
              rememberMe
            );
          }
        }),
        catchError((error) => this.handleError(error))
      );
  }

  // =========================================================
  // Logout
  // =========================================================

  logout(): Observable<LogoutResponse> {

    return this.http
      .post<LogoutResponse>(
        `${this.apiUrl}/logout`,
        {}
      )
      .pipe(
        catchError(() => {
          // ✅ حتى إذا فشل الطلب، نعمل logout محلي بدون رمي error
          return of<LogoutResponse>({
            success: true,
            message: 'تم تسجيل الخروج محلياً'
          });
        }),
        tap(() => {
          this.clearAuthData();
          this.router.navigate(['/sign-in']);
        })
      );
  }

  // =========================================================
  // Forgot Password
  // =========================================================

  sendForgotPasswordOTP(
    email: string
  ): Observable<ForgotPasswordResponse> {

    const request: ForgotPasswordRequest = { email };

    return this.http
      .post<ForgotPasswordResponse>(
        `${this.apiUrl}/password/forgot`,
        request
      )
      .pipe(
        catchError((error) => this.handleError(error))
      );
  }

  verifyResetOTP(
    userId: string,
    otp: string
  ): Observable<ResetPasswordVerifyResponse> {

    const request: ResetPasswordVerifyRequest = { userId, otp };

    return this.http
      .post<ResetPasswordVerifyResponse>(
        `${this.apiUrl}/password/reset/verify`,
        request
      )
      .pipe(
        tap((response) => {
          if (response.resetToken) {
            sessionStorage.setItem(
              this.resetTokenKey,
              response.resetToken
            );
          }

          if (response.userId) {
            sessionStorage.setItem(
              this.tempUserIdKey,
              response.userId
            );
          }
        }),
        catchError((error) => this.handleError(error))
      );
  }

  resetPassword(
    resetToken: string,
    newpassword: string
  ): Observable<ResetPasswordResponse> {

    const request: ResetPasswordRequest = {
      resetToken,
      newpassword
    };

    return this.http
      .post<ResetPasswordResponse>(
        `${this.apiUrl}/password/reset`,
        request
      )
      .pipe(
        tap(() => {
          sessionStorage.removeItem(this.resetTokenKey);
          sessionStorage.removeItem(this.tempUserIdKey);
        }),
        catchError((error) => this.handleError(error))
      );
  }

  // =========================================================
  // Update User
  // =========================================================

  updateUser(
    userId: string,
    updateData: UpdateUserRequest
  ): Observable<UpdateUserResponse> {

    return this.http
      .put<UpdateUserResponse>(
        `${this.apiUrl}/users/${userId}`,
        updateData
      )
      .pipe(
        tap((response) => {
          this.usersListCache.invalidate();
          const currentUserId = this.getUserId();

          if (userId === currentUserId) {
            if (response.token && response.user) {
              this.setAuthData(
                response.token,
                response.user
              );
            } else if (response.user) {
              this.updateStoredUser(response.user);
            }
          }
        }),
        catchError((error) => this.handleError(error))
      );
  }

  // =========================================================
  // Admin - Create Applicant
  // =========================================================

  createApplicant(
    applicantData: CreateApplicantRequest
  ): Observable<CreateApplicantResponse> {

    return this.http
      .post<CreateApplicantResponse>(
        `${this.apiUrl}/admin/applicants`,
        applicantData
      )
      .pipe(
        tap({ next: () => this.usersListCache.invalidate() }),
        catchError((error) => this.handleError(error))
      );
  }

  // =========================================================
  // Admin - Create Admin
  // =========================================================

  createAdmin(
    data: CreateAdminRequest
  ): Observable<CreateAdminResponse> {

    return this.http
      .post<CreateAdminResponse>(
        `${this.apiUrl}/admin/admins`,
        data
      )
      .pipe(
        tap({ next: () => this.usersListCache.invalidate() }),
        catchError((error) => this.handleError(error))
      );
  }

  // =========================================================
  // Admin - Create Supervisor
  // =========================================================

  createSupervisor(
    data: CreateSupervisorRequest
  ): Observable<CreateSupervisorResponse> {

    return this.http
      .post<CreateSupervisorResponse>(
        `${this.apiUrl}/admin/supervisors`,
        data
      )
      .pipe(
        tap({ next: () => this.usersListCache.invalidate() }),
        catchError((error) => this.handleError(error))
      );
  }

  // =========================================================
  // Admin - Create Judge
  // =========================================================

  createJudge(
    data: CreateJudgeRequest
  ): Observable<CreateJudgeResponse> {

    return this.http
      .post<CreateJudgeResponse>(
        `${this.apiUrl}/admin/judgments`,
        data
      )
      .pipe(
        tap({ next: () => this.usersListCache.invalidate() }),
        catchError((error) => this.handleError(error))
      );
  }

  // =========================================================
  // Admin - Delete User
  // =========================================================

  deleteUser(
    userId: string
  ): Observable<DeleteUserResponse> {

    return this.http
      .delete<DeleteUserResponse>(
        `${this.apiUrl}/users/${userId}`
      )
      .pipe(
        tap({ next: () => this.usersListCache.invalidate() }),
        catchError((error) => this.handleError(error))
      );
  }

  // =========================================================
  // Get All Users
  // =========================================================

  getAllUsers(
    page: number = 1,
    limit: number = 20,
    role?: UserRole
  ): Observable<GetAllUsersResponse> {

    let url =
      `${this.apiUrl}/users?page=${page}&limit=${limit}`;

    if (role) {
      url += `&role=${encodeURIComponent(role)}`;
    }

    return this.usersListCache.get(`users:${page}:${limit}:${role || 'all'}`, () =>
      this.http.get<GetAllUsersResponse>(url).pipe(
        catchError((error) => this.handleError(error)),
      ),
    );
  }

  // =========================================================
  // Get User By ID
  // =========================================================

  getUserById(
    userId: string
  ): Observable<GetUserByIdResponse> {
    // نفس كاش قوائم المستخدمين: أي إنشاء/تعديل/حذف يُبطل الكل معًا
    return this.usersListCache.get(`user:${userId}`, () =>
      this.http
        .get<GetUserByIdResponse>(`${this.apiUrl}/users/${userId}`)
        .pipe(catchError((error) => this.handleError(error))),
    );
  }

  // =========================================================
  // User Stats
  // =========================================================

  getUserStats(): Observable<UserStatsResponse> {
    return this.usersListCache.get('user-stats', () =>
      this.http
        .get<UserStatsResponse>(`${this.apiUrl}/stats`)
        .pipe(catchError((error) => this.handleError(error))),
    );
  }

  // =========================================================
  // Role Helpers
  // =========================================================

  hasRole(role: UserRole): boolean {
    const user = this.getCurrentUser();
    return user?.role === role;
  }

  isAdmin(): boolean {
    return this.hasRole('admin');
  }

  isJudge(): boolean {
    return this.hasRole('judge');
  }

  isSupervisor(): boolean {
    return this.hasRole('supervisor');
  }

  isApplicant(): boolean {
    return this.hasRole('applicant');
  }

  /**
   * ✅ method للاستخدام المتزامن (مثلاً في route guards)
   * ملاحظة: استخدم `isAuthenticated$` للـ reactive contexts
   */
  isLoggedIn(): boolean {
    if (!this.isAuthenticatedSubject.value) {
      return false;
    }

    // فحص حي لانتهاء التوكن: التبويب ممكن يفضل مفتوح بعد انتهاء الجلسة،
    // فالحالة المخزنة في الـsubject لوحدها مش كفاية للـguards.
    // بنبص على أي زوج صالح مخزن، مش نسخة واحدة ممكن تكون منتهية
    // في تاب قديم بينما جلسة أحدث صالحة موجودة في التخزين المشترك.
    if (!this.getValidStoredPair()) {
      const stored = this.getStoredPair();
      if (stored) {
        this.clearAuthData(stored.token);
      } else {
        // التخزين فاضي رغم إن الـsubject بيقول «مسجل» (تاب تاني أنهى
        // الجلسة): نزامن الحالة المحلية بس ومنمسحش التخزين، لأن تاب
        // تاني ممكن يكون بيكتب جلسة جديدة في اللحظة دي بالظبط.
        this.setLoggedOutState();
      }
      return false;
    }

    return true;
  }

  // =========================================================
  // Helpers
  // =========================================================

  getUserId(): string | null {

    const user = this.getCurrentUser();

    if (user?.id) {
      return user.id;
    }

    // fallback خاص بتدفق التسجيل فقط
    return sessionStorage.getItem(this.tempUserIdKey);
  }

  getResetToken(): string | null {
    return sessionStorage.getItem(this.resetTokenKey);
  }

  /** توكن التحقق المؤقت — بيتبعت بس مع /register/complete (مرة واحدة). */
  getTempToken(): string | null {
    return sessionStorage.getItem(this.tempTokenKey);
  }

}
