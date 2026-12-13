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
  private readonly resetTokenKey = 'resetToken';

  private currentUserSubject =
    new BehaviorSubject<User | null>(null);

  public currentUser$ =
    this.currentUserSubject.asObservable();

  private isAuthenticatedSubject =
    new BehaviorSubject<boolean>(false);

  public isAuthenticated$ =
    this.isAuthenticatedSubject.asObservable();

  constructor(
    private http: HttpClient,
    private router: Router
  ) {
    this.loadStoredUser();
  }

  // =========================================================
  // Storage
  // =========================================================

  private loadStoredUser(): void {

    // الزوج (token + user) من نفس وسيلة التخزين — session أولًا لو الاتنين موجودين
    const pair = this.getStoredPair();

    if (!pair) {
      this.clearAuthData();
      return;
    }

    // ✅ التحقق من صلاحية التوكن قبل اعتبار المستخدم مسجّلاً
    if (this.isTokenExpired(pair.token)) {
      this.clearAuthData();
      return;
    }

    try {
      const user = JSON.parse(pair.userData) as User;

      this.currentUserSubject.next(user);
      this.isAuthenticatedSubject.next(true);
    } catch {
      this.clearAuthData();
    }
  }

  /**
   * ✅ فحص صلاحية JWT بدون الحاجة لمكتبة خارجية
   * يفك الـ payload و يقارن exp مع الوقت الحالي
   */
  private isTokenExpired(token: string): boolean {

    try {
      const payloadPart = token.split('.')[1];

      if (!payloadPart) {
        return true;
      }

      // base64url → base64
      const base64 = payloadPart
        .replace(/-/g, '+')
        .replace(/_/g, '/');

      const payload = JSON.parse(atob(base64));

      if (!payload.exp) {
        return false;
      }

      // exp بالثواني، نحولها مللي ثانية
      return payload.exp * 1000 <= Date.now();
    } catch {
      return true;
    }
  }

  private updateStoredUser(user: User): void {

    // نفس وسيلة تخزين الجلسة الحالية — جلسة session متتحولش إلى local
    this.currentAuthStorage().setItem(
      this.userKey,
      JSON.stringify(user)
    );

    this.currentUserSubject.next(user);

    // ✅ إذا عُطّل المستخدم، يجب أن يخرج فورًا
    if (user.isActive === false) {
      this.clearAuthData();
    }
  }

  /**
   * وسيلة تخزين الجلسة حسب اختيار «تذكرني»:
   * مختار → localStorage (تستمر بعد إعادة الفتح)، غير مختار → sessionStorage (جلسة تبويب).
   */
  private authStorage(remember: boolean): Storage {
    return remember ? localStorage : sessionStorage;
  }

  /** وسيلة تخزين الجلسة القائمة حاليًا (session تلقائيًا أولًا لو فيها توكن). */
  private currentAuthStorage(): Storage {
    return sessionStorage.getItem(this.tokenKey) ? sessionStorage : localStorage;
  }

  /**
   * الزوج (auth_token + user_data) من نفس وسيلة التخزين حصرًا —
   * session أولًا لو الاتنين موجودين، ومن غير خلط token من مكان وuser من مكان آخر.
   * يدعم جلسات localStorage القديمة الصالحة كما هي.
   */
  private getStoredPair(): { token: string; userData: string } | null {
    const sessionToken = sessionStorage.getItem(this.tokenKey);
    const sessionUser = sessionStorage.getItem(this.userKey);
    if (sessionToken && sessionUser) {
      return { token: sessionToken, userData: sessionUser };
    }

    const localToken = localStorage.getItem(this.tokenKey);
    const localUser = localStorage.getItem(this.userKey);
    if (localToken && localUser) {
      return { token: localToken, userData: localUser };
    }

    return null;
  }

  private setAuthData(
    token: string,
    user: User,
    remember?: boolean
  ): void {

    // عند تحديد الاختيار صراحةً (من login): نحفظ في الوسيلة المقابلة
    // ونمسح الزوج القديم من الوسيلة التانية فقط (مش كل مفاتيحها).
    // من غير تحديد (استبدال توكن في updateUser): نفس وسيلة الجلسة الحالية.
    const storage = remember === undefined
      ? this.currentAuthStorage()
      : this.authStorage(remember);

    if (remember !== undefined) {
      const other = remember ? sessionStorage : localStorage;
      other.removeItem(this.tokenKey);
      other.removeItem(this.userKey);
    }

    storage.setItem(this.tokenKey, token);

    storage.setItem(
      this.userKey,
      JSON.stringify(user)
    );

    this.currentUserSubject.next(user);
    this.isAuthenticatedSubject.next(true);
  }

  clearAuthData(): void {

    // انتهاء/فساد الجلسة أو logout: مسح مفاتيح المصادقة من الاتنين
    localStorage.removeItem(this.tokenKey);
    localStorage.removeItem(this.userKey);
    sessionStorage.removeItem(this.tokenKey);
    sessionStorage.removeItem(this.userKey);

    this.currentUserSubject.next(null);
    this.isAuthenticatedSubject.next(false);
  }

  getToken(): string | null {
    return this.getStoredPair()?.token ?? null;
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
          // ✅ لا نحفظ الـ token بعد التسجيل — المستخدم هيسجّل دخوله يدوياً
          sessionStorage.removeItem(this.tempUserIdKey);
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
    // اختيار داخلي فقط لتحديد مكان تخزين الجلسة — لا يُرسل في جسم الطلب
    rememberMe: boolean = false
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

    return this.http
      .get<GetAllUsersResponse>(url)
      .pipe(
        catchError((error) => this.handleError(error))
      );
  }

  // =========================================================
  // Get User By ID
  // =========================================================

  getUserById(
    userId: string
  ): Observable<GetUserByIdResponse> {

    return this.http
      .get<GetUserByIdResponse>(
        `${this.apiUrl}/users/${userId}`
      )
      .pipe(
        catchError((error) => this.handleError(error))
      );
  }

  // =========================================================
  // User Stats
  // =========================================================

  getUserStats(): Observable<UserStatsResponse> {

    return this.http
      .get<UserStatsResponse>(
        `${this.apiUrl}/stats`
      )
      .pipe(
        catchError((error) => this.handleError(error))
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
    return this.isAuthenticatedSubject.value;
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

}
