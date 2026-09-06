// services/auth.service.ts
import { Injectable } from '@angular/core';
import { HttpClient, HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { Observable, throwError, BehaviorSubject } from 'rxjs';
import { catchError, tap } from 'rxjs/operators';
import { Router } from '@angular/router';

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
  ResetPasswordRequest,
  ResetPasswordResponse,
  ResetPasswordVerifyRequest,
  ResetPasswordVerifyResponse,
  UpdateUserRequest,
  UpdateUserResponse,
  CreateApplicantRequest,
  CreateApplicantResponse,
  DeleteUserResponse,
  AuthError,
} from '../models/auth';

@Injectable({
  providedIn: 'root',
})
export class AuthService {
  private apiUrl = 'http://localhost:3000/api';
  private tokenKey = 'auth_token';
  private userKey = 'user_data';

  private currentUserSubject = new BehaviorSubject<User | null>(null);
  public currentUser$ = this.currentUserSubject.asObservable();

  private isAuthenticatedSubject = new BehaviorSubject<boolean>(false);
  public isAuthenticated$ = this.isAuthenticatedSubject.asObservable();

  constructor(private http: HttpClient, private router: Router) {
    this.loadStoredUser();
  }

  // ---------- Storage Management ----------
  private loadStoredUser(): void {
    const token = this.getToken();
    const userData = localStorage.getItem(this.userKey);
    if (token && userData) {
      try {
        const user = JSON.parse(userData) as User;
        this.currentUserSubject.next(user);
        this.isAuthenticatedSubject.next(true);
      } catch (error) {
        this.clearAuthData();
      }
    }
  }

  private setAuthData(token: string, user: User): void {
    localStorage.setItem(this.tokenKey, token);
    localStorage.setItem(this.userKey, JSON.stringify(user));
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

  // ---------- Helper method for headers ----------
  private getAuthHeaders(token?: string | null): HttpHeaders {
    const authToken = token || this.getToken();
    return new HttpHeaders({
      'Content-Type': 'application/json',
      ...(authToken ? { Authorization: `Bearer ${authToken}` } : {})
    });
  }

  // ---------- Error Handling ----------
  private handleError(error: HttpErrorResponse): Observable<never> {
    let errorMessage = 'An error occurred';
    let errorDetails: AuthError = { message: errorMessage };

    if (error.error instanceof ErrorEvent) {
      errorMessage = error.error.message;
      errorDetails = { message: errorMessage };
    } else {
      if (error.status === 0) {
        errorMessage = 'Network error. Please check your connection.';
      } else {
        errorMessage = error.error?.message || error.message || `Error ${error.status}`;
        errorDetails = {
          message: errorMessage,
          error: error.error?.error,
        };
      }
    }

    console.error('Auth Error:', errorDetails);
    return throwError(() => errorDetails);
  }

  // ---------- Authentication Methods ----------

  /**
   * Step 1: Register with email only
   * Sends OTP to email for verification
   * POST /api/register/first
   */
  firstRegister(email: string): Observable<RegisterFirstResponse> {
    const request: RegisterFirstRequest = { email };
    return this.http
      .post<RegisterFirstResponse>(`${this.apiUrl}/register/first`, request)
      .pipe(catchError(this.handleError));
  }

  /**
   * Step 2: Verify email with OTP
   * Returns JWT token after successful verification
   * POST /api/register/verify
   */
  verifyEmail(userId: string, otp: string): Observable<VerifyEmailResponse> {
    const request: VerifyEmailRequest = { userId, otp };
    return this.http
      .post<VerifyEmailResponse>(`${this.apiUrl}/register/verify`, request)
      .pipe(
        tap((response) => {
          if (response.userId) {
            sessionStorage.setItem('temp_userId', response.userId);
          }
        }),
        catchError(this.handleError)
      );
  }

  /**
   * Step 3: Complete registration with all user data
   * Stores token and user data after successful completion
   * POST /api/register/complete
   */
  registerComplete(registerData: RegisterCompleteRequest): Observable<RegisterCompleteResponse> {
    return this.http
      .post<RegisterCompleteResponse>(`${this.apiUrl}/register/complete`, registerData)
      .pipe(
        tap((response) => {
          if (response.token && response.user) {
            this.setAuthData(response.token, response.user);
            sessionStorage.removeItem('temp_userId');
          }
        }),
        catchError(this.handleError)
      );
  }

  /**
   * Resend OTP for email verification
   * POST /api/register/resend
   * Note: Backend expects userId in body or params
   */
  resendOTP(userId: string): Observable<ResendOTPResponse> {
    return this.http
      .post<ResendOTPResponse>(`${this.apiUrl}/register/resend`, { userId })
      .pipe(catchError(this.handleError));
  }

  /**
   * Login user
   * Stores token and user data on success
   * POST /api/login
   */
  login(email: string, password: string): Observable<LoginResponse> {
    const request: LoginRequest = { email, password };
    return this.http
      .post<LoginResponse>(`${this.apiUrl}/login`, request)
      .pipe(
        tap((response) => {
          if (response.token && response.user) {
            this.setAuthData(response.token, response.user);
          }
        }),
        catchError(this.handleError)
      );
  }

  /**
   * Logout user
   * Clears all stored auth data
   * POST /api/logout (requires auth token)
   */
  logout(): Observable<{ message: string }> {
    const token = this.getToken();
    if (!token) {
      this.clearAuthData();
      this.router.navigate(['/signin']);
      return new Observable((observer) => {
        observer.next({ message: 'Logged out' });
        observer.complete();
      });
    }

    const headers = this.getAuthHeaders(token);
    return this.http
      .post<{ message: string }>(
        `${this.apiUrl}/logout`,
        {},
        { headers }
      )
      .pipe(
        tap(() => {
          this.clearAuthData();
          this.router.navigate(['/signin']);
        }),
        catchError((error) => {
          this.clearAuthData();
          this.router.navigate(['/signin']);
          return this.handleError(error);
        })
      );
  }

  /**
   * Send password reset OTP
   * POST /api/password/forgot
   */
  sendForgotPasswordOTP(email: string): Observable<ForgotPasswordResponse> {
    const request: ForgotPasswordRequest = { email };
    return this.http
      .post<ForgotPasswordResponse>(`${this.apiUrl}/password/forgot`, request)
      .pipe(catchError(this.handleError));
  }

  /**
   * Verify password reset OTP
   * Returns a resetToken for resetting password
   * POST /api/password/reset/verify
   */
  verifyResetOTP(userId: string, otp: string): Observable<ResetPasswordVerifyResponse> {
    const request: ResetPasswordVerifyRequest = { userId, otp };
    return this.http
      .post<ResetPasswordVerifyResponse>(`${this.apiUrl}/password/reset/verify`, request)
      .pipe(
        tap((response) => {
          if (response.resetToken) {
            sessionStorage.setItem('resetToken', response.resetToken);
          }
          if (response.userId) {
            sessionStorage.setItem('temp_userId', response.userId);
          }
        }),
        catchError(this.handleError)
      );
  }

  /**
   * Reset password using resetToken (from verifyResetOTP)
   * POST /api/password/reset
   */
  resetPassword(resetToken: string, newpassword: string): Observable<ResetPasswordResponse> {
    return this.http
      .post<ResetPasswordResponse>(`${this.apiUrl}/password/reset`, { resetToken, newpassword })
      .pipe(
        tap(() => {
          sessionStorage.removeItem('resetToken');
          sessionStorage.removeItem('temp_userId');
        }),
        catchError(this.handleError)
      );
  }

  /**
   * Update user profile
   * Returns new token and updated user data
   * PUT /api/users/:id (requires auth token)
   */
  updateUser(
    userId: string,
    updateData: UpdateUserRequest,
    token?: string
  ): Observable<UpdateUserResponse> {
    const headers = this.getAuthHeaders(token);
    return this.http
      .put<UpdateUserResponse>(`${this.apiUrl}/users/${userId}`, updateData, { headers })
      .pipe(
        tap((response) => {
          if (response.token && response.user) {
            this.setAuthData(response.token, response.user);
          }
        }),
        catchError(this.handleError)
      );
  }

  /**
   * Admin: Create applicant account
   * Requires admin role
   * POST /api/admin/applicants
   */
  createApplicant(
    applicantData: CreateApplicantRequest,
    token?: string
  ): Observable<CreateApplicantResponse> {
    const headers = this.getAuthHeaders(token);
    return this.http
      .post<CreateApplicantResponse>(`${this.apiUrl}/admin/applicants`, applicantData, { headers })
      .pipe(catchError(this.handleError));
  }

  /**
   * Admin: Delete user
   * Requires admin role
   * DELETE /api/users/:id
   */
  deleteUser(userId: string, token?: string): Observable<DeleteUserResponse> {
    const headers = this.getAuthHeaders(token);
    return this.http
      .delete<DeleteUserResponse>(`${this.apiUrl}/users/${userId}`, { headers })
      .pipe(catchError(this.handleError));
  }

  /**
   * Get all users (Admin only)
   * GET /api/users
   */
  getAllUsers(page: number = 1, limit: number = 20, role?: string): Observable<any> {
    const token = this.getToken();
    const headers = this.getAuthHeaders(token);

    let url = `${this.apiUrl}/users?page=${page}&limit=${limit}`;
    if (role) {
      url += `&role=${role}`;
    }

    return this.http
      .get<any>(url, { headers })
      .pipe(catchError(this.handleError));
  }

  /**
   * Get user by ID (requires auth)
   * GET /api/users/:id
   */
  getUserById(userId: string): Observable<{ user: User }> {
    const token = this.getToken();
    const headers = this.getAuthHeaders(token);
    return this.http
      .get<{ user: User }>(`${this.apiUrl}/users/${userId}`, { headers })
      .pipe(catchError(this.handleError));
  }

  /**
   * Get users by department (requires auth)
   * GET /api/users/department/:department
   */
  getUsersByDepartment(department: string): Observable<{ count: number; users: User[] }> {
    const token = this.getToken();
    const headers = this.getAuthHeaders(token);
    return this.http
      .get<{ count: number; users: User[] }>(`${this.apiUrl}/users/department/${encodeURIComponent(department)}`, { headers })
      .pipe(catchError(this.handleError));
  }

  /**
   * Get users by college (requires auth)
   * GET /api/users/college/:college
   */
  getUsersByCollege(college: string): Observable<{ count: number; users: User[] }> {
    const token = this.getToken();
    const headers = this.getAuthHeaders(token);
    return this.http
      .get<{ count: number; users: User[] }>(`${this.apiUrl}/users/college/${encodeURIComponent(college)}`, { headers })
      .pipe(catchError(this.handleError));
  }

  // ---------- Helper Methods ----------

  /**
   * Check if user has specific role
   */
  hasRole(role: string): boolean {
    const user = this.getCurrentUser();
    return user?.role === role;
  }

  /**
   * Check if user is admin
   */
  isAdmin(): boolean {
    return this.hasRole('admin');
  }

  /**
   * Check if user is authenticated
   */
  isAuthenticated(): boolean {
    return this.isAuthenticatedSubject.value;
  }

  /**
   * Get user ID from current user or from temporary storage
   */
  getUserId(): string | null {
    const user = this.getCurrentUser();
    if (user?.id) return user.id;

    const tempUserId = sessionStorage.getItem('temp_userId');
    if (tempUserId) return tempUserId;

    return null;
  }

  /**
   * Get reset token from session storage
   */
  getResetToken(): string | null {
    return sessionStorage.getItem('resetToken');
  }
}
