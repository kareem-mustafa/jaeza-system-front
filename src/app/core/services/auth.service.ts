import { Injectable } from '@angular/core';
import {
  HttpClient,
  HttpErrorResponse
} from '@angular/common/http';

import {
  Observable,
  BehaviorSubject,
  throwError
} from 'rxjs';

import {
  catchError,
  tap
} from 'rxjs/operators';

import { Router } from '@angular/router';

import { environment } from '../../environments/environment';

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

    const token = this.getToken();
    const userData = localStorage.getItem(this.userKey);

    if (!token || !userData) {
      return;
    }

    try {

      const user = JSON.parse(userData) as User;

      this.currentUserSubject.next(user);
      this.isAuthenticatedSubject.next(true);

    } catch (error) {

      this.clearAuthData();
    }
  }
private updateStoredUser(
  user: User
): void {

  localStorage.setItem(
    this.userKey,
    JSON.stringify(user)
  );

  this.currentUserSubject.next(user);
}
  private setAuthData(
    token: string,
    user: User
  ): void {

    localStorage.setItem(
      this.tokenKey,
      token
    );

    localStorage.setItem(
      this.userKey,
      JSON.stringify(user)
    );

    this.currentUserSubject.next(user);
    this.isAuthenticatedSubject.next(true);
  }

  clearAuthData(): void {

    localStorage.removeItem(this.tokenKey);
    localStorage.removeItem(this.userKey);

    this.currentUserSubject.next(null);
    this.isAuthenticatedSubject.next(false);
  }

  getToken(): string | null {
    return localStorage.getItem(this.tokenKey);
  }

  getCurrentUser(): User | null {
    return this.currentUserSubject.value;
  }

  // =========================================================
  // Error Handling
  // =========================================================

  private handleError(
    error: HttpErrorResponse
  ): Observable<never> {

    let errorMessage = 'حدث خطأ غير متوقع';

    let errorDetails: AuthError = {
      message: errorMessage
    };

    if (error.error instanceof ErrorEvent) {

      errorMessage = error.error.message;

      errorDetails = {
        message: errorMessage
      };

    } else {

      if (error.status === 0) {

        errorMessage =
          'تعذر الاتصال بالخادم، تأكد من اتصال الإنترنت';

      } else {

        errorMessage =
          error.error?.message ||
          error.message ||
          `Error ${error.status}`;

        errorDetails = {
          message: errorMessage,
          error: error.error?.error
        };
      }
    }

    console.error(
      'Auth Error:',
      errorDetails
    );

    return throwError(
      () => errorDetails
    );
  }

  // =========================================================
  // Register
  // =========================================================

  firstRegister(
    email: string
  ): Observable<RegisterFirstResponse> {

    const request: RegisterFirstRequest = {
      email
    };

    return this.http
      .post<RegisterFirstResponse>(
        `${this.apiUrl}/register/first`,
        request
      )
      .pipe(
        catchError(
          (error) => this.handleError(error)
        )
      );
  }

  verifyEmail(
    userId: string,
    otp: string
  ): Observable<VerifyEmailResponse> {

    const request: VerifyEmailRequest = {
      userId,
      otp
    };

    return this.http
      .post<VerifyEmailResponse>(
        `${this.apiUrl}/register/verify`,
        request
      )
      .pipe(
        tap((response) => {

          if (response.userId) {

            sessionStorage.setItem(
              'temp_userId',
              response.userId
            );
          }

        }),
        catchError(
          (error) => this.handleError(error)
        )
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
        tap((response) => {

          if (
            response.token &&
            response.user
          ) {

            this.setAuthData(
              response.token,
              response.user
            );

            sessionStorage.removeItem(
              'temp_userId'
            );
          }

        }),
        catchError(
          (error) => this.handleError(error)
        )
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
        catchError(
          (error) => this.handleError(error)
        )
      );
  }

  // =========================================================
  // Login
  // =========================================================

  login(
    email: string,
    password: string
  ): Observable<LoginResponse> {

    const request: LoginRequest = {
      email,
      password
    };

    return this.http
      .post<LoginResponse>(
        `${this.apiUrl}/login`,
        request
      )
      .pipe(
        tap((response) => {

          if (
            response.token &&
            response.user
          ) {

            this.setAuthData(
              response.token,
              response.user
            );
          }

        }),
        catchError(
          (error) => this.handleError(error)
        )
      );
  }

  // =========================================================
  // Logout
  // =========================================================

  logout(): Observable<LogoutResponse> {
  return this.http
    .post<LogoutResponse>(`${this.apiUrl}/logout`, {})
    .pipe(
      tap(() => {
        this.clearAuthData();
        this.router.navigate(['/sign-in']);   // ← عدّلها
      }),
      catchError((error) => {
        this.clearAuthData();
        this.router.navigate(['/sign-in']);   // ← عدّلها
        return this.handleError(error);
      })
    );
}

  // =========================================================
  // Forgot Password
  // =========================================================

  sendForgotPasswordOTP(
    email: string
  ): Observable<ForgotPasswordResponse> {

    const request: ForgotPasswordRequest = {
      email
    };

    return this.http
      .post<ForgotPasswordResponse>(
        `${this.apiUrl}/password/forgot`,
        request
      )
      .pipe(
        catchError(
          (error) => this.handleError(error)
        )
      );
  }

  verifyResetOTP(
    userId: string,
    otp: string
  ): Observable<ResetPasswordVerifyResponse> {

    const request: ResetPasswordVerifyRequest = {
      userId,
      otp
    };

    return this.http
      .post<ResetPasswordVerifyResponse>(
        `${this.apiUrl}/password/reset/verify`,
        request
      )
      .pipe(
        tap((response) => {

          if (response.resetToken) {

            sessionStorage.setItem(
              'resetToken',
              response.resetToken
            );
          }

          if (response.userId) {

            sessionStorage.setItem(
              'temp_userId',
              response.userId
            );
          }

        }),
        catchError(
          (error) => this.handleError(error)
        )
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

          sessionStorage.removeItem(
            'resetToken'
          );

          sessionStorage.removeItem(
            'temp_userId'
          );

        }),
        catchError(
          (error) => this.handleError(error)
        )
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

        // حدّث التوكن/الداتا المحلية بس لو اليوزر بيعدل بياناته هو نفسه
        if (userId === currentUserId) {

          if (response.token && response.user) {
            this.setAuthData(
              response.token,
              response.user
            );
          } else if (response.user) {
            this.updateStoredUser(
              response.user
            );
          }
        }
        // لو أدمن بيعدل يوزر تاني -> منلمسش التوكن/الـ session بتاعته خالص
      }),
      catchError(
        (error) => this.handleError(error)
      )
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
        catchError(
          (error) => this.handleError(error)
        )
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
        catchError(
          (error) => this.handleError(error)
        )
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
        catchError(
          (error) => this.handleError(error)
        )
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
        catchError(
          (error) => this.handleError(error)
        )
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
        catchError(
          (error) => this.handleError(error)
        )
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
        catchError(
          (error) => this.handleError(error)
        )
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
        catchError(
          (error) => this.handleError(error)
        )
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
        catchError(
          (error) => this.handleError(error)
        )
      );
  }

  // =========================================================
  // Helpers
  // =========================================================

  hasRole(
    role: UserRole
  ): boolean {

    const user =
      this.getCurrentUser();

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

  isAuthenticated(): boolean {
    return this.isAuthenticatedSubject.value;
  }

  getUserId(): string | null {

    const user =
      this.getCurrentUser();

    if (user?.id) {
      return user.id;
    }

    return sessionStorage.getItem(
      'temp_userId'
    );
  }

  getResetToken(): string | null {

    return sessionStorage.getItem(
      'resetToken'
    );
  }
}
