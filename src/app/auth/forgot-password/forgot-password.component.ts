// auth/forgot-password/forgot-password.component.ts

import { Component, OnDestroy, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { AuthService } from '../../core/services/auth.service';
import { universityEmailValidator } from '../../core/utils/email-pattern';
import { isValidOtp, OTP_ERROR } from '../../core/utils/otp-pattern';
import {
  getUserErrorMessage,
  isExpiredError,
} from '../../core/utils/user-error-message';
import { getSplitErrorMessage } from '../../core/utils/field-errors';

@Component({
  selector: 'app-forgot-password',
  templateUrl: './forgot-password.component.html',
  styleUrls: ['./forgot-password.component.css']
})
export class ForgotPasswordComponent implements OnInit, OnDestroy {

  // 1 = Email
  // 2 = OTP
  // 3 = New Password
  // 4 = Success
  currentStep = 1;

  email = '';
  userId = '';
  resetToken = '';

  otp = '';
  otpError = '';
  newPassword = '';
  confirmPassword = '';

  // ===== Password Visibility Toggles =====
  showNewPassword = false;
  showConfirmPassword = false;

  isLoading = false;

  error = '';
  success = '';

  // أخطاء الـbackend المرتبطة بحقل معين (تظهر inline تحت الحقل)
  fieldErrors: Record<string, string> = {};

  timer = 60;
  timerInterval: ReturnType<typeof setInterval> | null = null;

  emailForm: FormGroup;

  constructor(
    private fb: FormBuilder,
    private authService: AuthService,
    private router: Router
  ) {
    this.emailForm = this.fb.group({
      email: [
        '',
        [
          Validators.required,
          universityEmailValidator()
        ]
      ]
    });
  }

  // =========================================================
  // GETTERS
  // =========================================================

  get emailControl() {
    return this.emailForm.get('email');
  }

  /** رسالة خطأ الـbackend الخاصة بحقل معين (لو موجودة). */
  serverError(field: string): string | null {
    return this.fieldErrors[field] || null;
  }

  /**
   * بيفكّك الخطأ: أخطاء الحقول بتتخزن في fieldErrors (تظهر inline)،
   * والرسالة العامة بتظهر في الـbanner بس لو مفيش خطأ حقل.
   */
  private applyError(error: unknown, fallback: string): void {
    const split = getSplitErrorMessage(error, fallback, getUserErrorMessage);
    this.fieldErrors = split.fields;
    this.error = split.message;
  }

  // =========================================================
  // INIT
  // =========================================================

  ngOnInit(): void {
    this.restoreResetSession();
  }

  // =========================================================
  // RESTORE SESSION
  // =========================================================

  private restoreResetSession(): void {
    const storedUserId = sessionStorage.getItem('reset_userId');
    const storedEmail = sessionStorage.getItem('reset_email');
    const storedResetToken = sessionStorage.getItem('resetToken');

    if (storedUserId) {
      this.userId = storedUserId;
    }

    if (storedEmail) {
      this.email = storedEmail;

      this.emailForm.patchValue({
        email: storedEmail
      });
    }

    if (storedResetToken) {
      this.resetToken = storedResetToken;

      // عند وجود resetToken نقدر نكمل من خطوة
      // إدخال كلمة المرور الجديدة
      this.currentStep = 3;
    } else if (storedUserId && storedEmail) {
      // عند وجود userId + email بدون resetToken
      // نرجع لخطوة OTP
      this.currentStep = 2;
    }
  }

  // =========================================================
  // STEP 1
  // SEND FORGOT PASSWORD OTP
  // =========================================================

  onSubmitEmail(): void {

    if (this.isLoading) {
      return;
    }

    if (this.emailForm.invalid) {
      this.emailControl?.markAsTouched();

      this.error = 'يرجى إدخال بريد إلكتروني صحيح';

      return;
    }

    const emailValue = this.emailControl?.value;

    if (!emailValue) {
      this.error = 'يرجى إدخال البريد الإلكتروني';

      return;
    }

    this.email = emailValue.trim().toLowerCase();

    this.isLoading = true;
    this.error = '';
    this.success = '';
    this.fieldErrors = {};

    // Clear old reset data before starting a new request
    this.clearResetToken();

    this.authService.sendForgotPasswordOTP(this.email).subscribe({

      next: (response) => {

        this.isLoading = false;

        /*
         * Backend response:
         *
         * {
         *   success: true,
         *   message: "...",
         *   userId?: "..."
         * }
         *
         * لا يوجد response.exists
         */

        if (response.userId) {

          this.userId = response.userId;

          sessionStorage.setItem(
            'reset_userId',
            this.userId
          );

          sessionStorage.setItem(
            'reset_email',
            this.email
          );

          sessionStorage.removeItem('resetToken');

          this.resetToken = '';

          this.currentStep = 2;

          this.startTimer();

          this.error = '';

          this.success =
            response.message ||
            'تم إرسال رمز التحقق إلى البريد الإلكتروني';

        } else {

          /*
           * الـ backend لم يرجع userId.
           *
           * لا ننتقل إلى OTP لأن verifyResetOTP
           * يحتاج userId.
           */

          this.error =
            response.message ||
            'تعذر بدء عملية استعادة كلمة المرور';

        }
      },

      error: (error: unknown) => {

        this.isLoading = false;

        this.applyError(
          error,
          'تعذّر إرسال رمز التحقق إلى بريدك. تأكد من صحة البريد ثم حاول مرة أخرى.'
        );

      }
    });
  }

  // =========================================================
  // STEP 2
  // VERIFY OTP
  // =========================================================

  onVerifyOTP(): void {

    if (this.isLoading) {
      return;
    }

    const cleanOtp = this.otp.trim();

    if (!isValidOtp(cleanOtp)) {
      this.error = '';
      this.otpError = cleanOtp ? OTP_ERROR : 'يرجى إدخال رمز التحقق';

      return;
    }

    this.otpError = '';

    if (!this.userId) {
      this.error =
        'انتهت جلسة استعادة كلمة المرور، يرجى المحاولة مرة أخرى';

      this.currentStep = 1;

      this.clearResetSession();

      return;
    }

    this.isLoading = true;
    this.error = '';
    this.success = '';
    this.fieldErrors = {};

    this.authService
      .verifyResetOTP(this.userId, cleanOtp)
      .subscribe({

        next: (response) => {

          this.isLoading = false;

          if (!response.resetToken) {

            this.error =
              'تم التحقق من الرمز ولكن لم يتم إنشاء رمز إعادة التعيين';

            return;
          }

          this.resetToken = response.resetToken;

          // Save reset token
          sessionStorage.setItem(
            'resetToken',
            this.resetToken
          );

          // Keep userId
          sessionStorage.setItem(
            'reset_userId',
            this.userId
          );

          this.currentStep = 3;

          this.error = '';

          this.success =
            'تم التحقق بنجاح، أدخل كلمة المرور الجديدة';

          this.stopTimer();
        },

        error: (error: unknown) => {

          this.isLoading = false;

          this.applyError(
            error,
            'رمز التحقق غير صحيح أو منتهي الصلاحية. اطلب رمزًا جديدًا وحاول مرة أخرى.'
          );

        }
      });
  }

  // =========================================================
  // RESEND OTP
  // =========================================================

  resendOTP(): void {

    if (this.isLoading) {
      return;
    }

    if (!this.email) {
      this.error =
        'يرجى إدخال البريد الإلكتروني مرة أخرى';

      this.currentStep = 1;

      return;
    }

    if (this.timer > 0) {
      return;
    }

    this.isLoading = true;
    this.error = '';
    this.success = '';

    this.authService
      .sendForgotPasswordOTP(this.email)
      .subscribe({

        next: (response) => {

          this.isLoading = false;

          /*
           * OTP جديد يعني أن resetToken القديم
           * غير صالح للاستخدام في هذه العملية.
           */

          this.resetToken = '';

          sessionStorage.removeItem('resetToken');

          /*
           * Backend يرجع userId إذا كان الحساب موجوداً.
           * نحافظ على الـ userId الحالي إذا لم يرجعه
           * في إعادة الإرسال.
           */

          if (response.userId) {

            this.userId = response.userId;

            sessionStorage.setItem(
              'reset_userId',
              this.userId
            );
          }

          sessionStorage.setItem(
            'reset_email',
            this.email
          );

          this.currentStep = 2;

          this.startTimer();

          this.success =
            response.message ||
            'تم إعادة إرسال رمز التحقق';

        },

        error: (error: unknown) => {

          this.isLoading = false;

          this.applyError(
            error,
            'تعذّر إعادة إرسال رمز التحقق. انتظر قليلًا ثم حاول مرة أخرى.'
          );

        }
      });
  }

  // =========================================================
  // STEP 3
  // RESET PASSWORD
  // =========================================================

  onResetPassword(): void {

    if (this.isLoading) {
      return;
    }

    this.error = '';
    this.success = '';

    // Check password
    if (!this.newPassword) {

      this.error =
        'يرجى إدخال كلمة المرور الجديدة';

      return;
    }

    // Minimum password length
    if (this.newPassword.length < 6) {

      this.error =
        'كلمة المرور يجب أن تكون 6 أحرف على الأقل';

      return;
    }

    // Confirm password
    if (this.newPassword !== this.confirmPassword) {

      this.error =
        'كلمة المرور غير متطابقة';

      return;
    }

    // Check reset token
    if (!this.resetToken) {

      this.error =
        'انتهت جلسة إعادة تعيين كلمة المرور، يرجى طلب رمز جديد';

      this.currentStep = 2;

      sessionStorage.removeItem('resetToken');

      return;
    }

    this.isLoading = true;
    this.fieldErrors = {};

    this.authService
      .resetPassword(
        this.resetToken,
        this.newPassword
      )
      .subscribe({

        next: (response) => {

          this.isLoading = false;

          this.currentStep = 4;

          this.error = '';

          this.success =
            response.message ||
            'تم تغيير كلمة المرور بنجاح';

          // Clear reset session
          this.clearResetSession();

          /*
           * Redirect to login after 3 seconds
           */

          setTimeout(() => {

            this.router.navigate(['/sign-in']);

          }, 3000);
        },

        error: (error: unknown) => {

          this.isLoading = false;

          this.applyError(
            error,
            'تعذّر تغيير كلمة المرور. تأكد من الرمز وكلمة المرور الجديدة ثم حاول مرة أخرى.'
          );

          /*
           * لو الـ resetToken انتهت صلاحيته
           */

          if (
            this.isResetTokenExpired(error)
          ) {

            this.currentStep = 2;

            this.resetToken = '';

            sessionStorage.removeItem(
              'resetToken'
            );

            this.startTimer();
          }
        }
      });
  }

  // =========================================================
  // PASSWORD VISIBILITY TOGGLES
  // =========================================================

  toggleNewPasswordVisibility(): void {
    this.showNewPassword = !this.showNewPassword;
  }

  toggleConfirmPasswordVisibility(): void {
    this.showConfirmPassword = !this.showConfirmPassword;
  }

  // =========================================================
  // TIMER
  // =========================================================

  startTimer(): void {

    this.stopTimer();

    this.timer = 60;

    this.timerInterval = setInterval(() => {

      if (this.timer > 0) {

        this.timer--;

      } else {

        this.stopTimer();

      }

    }, 1000);
  }

  stopTimer(): void {

    if (this.timerInterval) {

      clearInterval(this.timerInterval);

      this.timerInterval = null;
    }
  }

  // =========================================================
  // GO BACK
  // =========================================================

  goBackToStep(step: number): void {

    if (step >= this.currentStep) {
      return;
    }

    this.error = '';
    this.success = '';
    this.otpError = '';

    /*
     * Going back to Email
     */

    if (step === 1) {

      this.currentStep = 1;

      this.stopTimer();

      this.otp = '';

      this.resetToken = '';

      this.clearResetSession();

      return;
    }

    /*
     * Going back to OTP
     */

    if (step === 2) {

      this.currentStep = 2;

      this.resetToken = '';

      this.otp = '';

      sessionStorage.removeItem(
        'resetToken'
      );

      if (this.timer <= 0) {
        this.startTimer();
      }
    }
  }

  // =========================================================
  // GO TO SIGN IN
  // =========================================================

  goToSignIn(): void {

    this.clearResetSession();

    this.router.navigate([
      '/sign-in'
    ]);
  }

  // =========================================================
  // SESSION HELPERS
  // =========================================================

  private clearResetToken(): void {

    sessionStorage.removeItem(
      'resetToken'
    );

    this.resetToken = '';
  }

  private clearResetSession(): void {

    sessionStorage.removeItem(
      'reset_userId'
    );

    sessionStorage.removeItem(
      'reset_email'
    );

    sessionStorage.removeItem(
      'resetToken'
    );

    this.userId = '';
    this.email = '';
    this.resetToken = '';

    this.otp = '';
    this.otpError = '';
  }

  // =========================================================
  // ERROR HELPERS
  // =========================================================

  private isResetTokenExpired(error: unknown): boolean {
    return isExpiredError(error);
  }

  // =========================================================
  // DESTROY
  // =========================================================

  ngOnDestroy(): void {

    this.stopTimer();
  }
}
