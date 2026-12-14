// auth/forgot-password/forgot-password.component.ts

import {
  Component,
  ElementRef,
  OnDestroy,
  OnInit,
  QueryList,
  ViewChildren,
} from '@angular/core';
import { Router } from '@angular/router';
import {
  AbstractControl,
  FormBuilder,
  FormGroup,
} from '@angular/forms';
import { Subscription } from 'rxjs';
import { AuthService } from '../../core/services/auth.service';
import { NotificationService } from '../../core/services/notification.service';
import { FormRulesService, FormFieldError } from '../../core/services/form-rules.service';
import { FormValidationService } from '../../core/services/form-validation.service';
import {
  getUserErrorMessage,
  isExpiredError,
} from '../../core/utils/user-error-message';
import { parseAuthFieldErrors } from '../../core/utils/auth-field-errors';

/**
 * حقول كل خطوة. الخلفية لا تتحقق من `confirmPassword` (غير وارد في الطلب)،
 * والتحقق منه محلي فقط.
 */
const EMAIL_FIELDS = ['email'] as const;
const OTP_FIELDS = ['otp'] as const;
const PASSWORD_FIELDS = ['newPassword', 'confirmPassword'] as const;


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

  /**
   * رمز التحقق في 6 خانات — كل خانة رقم واحد، والقيمة المجمعة في `otp`
   * (الـsetter بيزامن الخانات مع أي تعيين خارجي للرمز زي تصفير الخطوة).
   */
  otpDigits: string[] = ['', '', '', '', '', ''];
  readonly otpBoxIndexes = [0, 1, 2, 3, 4, 5];

  @ViewChildren('otpBox') otpBoxes!: QueryList<ElementRef<HTMLInputElement>>;

  private _otp = '';
  get otp(): string { return this._otp; }
  set otp(value: string) {
    this._otp = value ?? '';
    const digits = this._otp.split('');
    this.otpDigits = this.otpBoxIndexes.map((i) => digits[i] ?? '');
  }

  otpError = '';
  newPassword = '';
  confirmPassword = '';

  // ===== Password Visibility Toggles =====
  showNewPassword = false;
  showConfirmPassword = false;

  isLoading = false;

  /**
   * تتحول الرسائل العامة (error/success) فور تعيينها إلى إشعارات منبثقة —
   * والتعيين بقيمة فارغة (`''`) يمسح دون عرض.
   */
  private _error = '';
  get error(): string { return this._error; }
  set error(value: string) {
    this._error = value;
    if (value) this.notificationService.showError(value, value);
  }

  private _success = '';
  get success(): string { return this._success; }
  set success(value: string) {
    this._success = value;
    if (value) this.notificationService.showSuccess(value);
  }

  // أخطاء الـbackend المرتبطة بحقل معين (تظهر inline تحت الحقل)
  fieldErrors: Record<string, string> = {};

  timer = 60;
  timerInterval: ReturnType<typeof setInterval> | null = null;

  emailForm: FormGroup;

  private subscriptions = new Subscription();

  constructor(
    private fb: FormBuilder,
    private authService: AuthService,
    private router: Router,
    private notificationService: NotificationService,
    private formRules: FormRulesService,
    private formValidation: FormValidationService
  ) {
    this.emailForm = this.fb.group({
      // ✅ القيود من قواعد الباك (GET /api/config/form-rules)
      email: ['', this.formRules.validators('auth', 'email')],
    });
  }

  /** ✅ رسالة الخطأ من الباك. */
  fieldMessage(field: string, kind: string): string {
    return this.formRules.errorMessage('auth', field, kind);
  }

  /** ✅ هينت الحقل من الباك. */
  fieldHint(field: string): string {
    return this.formRules.hint('auth', field);
  }

  /** ✅ الحد الأدنى لكلمة المرور — من الباك. */
  get passwordMinLength(): number {
    return this.formRules.safeRules.passwordMinLength;
  }

  /** ملخص الأخطاء (للـapp-error-summary). */
  summaryErrors: FormFieldError[] = [];

  /** يركّز على حقل (من ملخص الأخطاء). */
  focusField(key: string): void {
    this.formValidation.focusControl(key);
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

  /** الفيلد عليه خطأ؟ (من الـbackend أو من الفاليديشن المحلي). */
  hasError(field: string, control?: AbstractControl | null): boolean {
    return Boolean(this.serverError(field))
      || Boolean(control?.invalid && control?.touched);
  }

  /**
   * يفكّك الخطأ: تُخزَّن أخطاء الحقول في fieldErrors (وتظهر أسفل الحقول)،
   * وتظهر الرسالة العامة في شريط الخطأ فقط في حال عدم وجود خطأ حقل.
   */
  private applyError(
    error: unknown,
    fields: readonly string[],
    fallback: string
  ): void {
    const split = parseAuthFieldErrors(error, {
      fields,
      fallback,
      toMessage: getUserErrorMessage
    });
    this.fieldErrors = split.fields;
    this.error = split.message;
  }

  /** أول ما المستخدم يعدّل فيلد، الخطأ القديم بتاعه يروح فورًا. */
  private clearFieldError(field: string): void {
    if (!this.fieldErrors[field]) return;
    delete this.fieldErrors[field];
  }

  /** أول ما المستخدم يعدّل الرمز، خطأ الرمز القديم يروح فورًا. */
  clearOtpError(): void {
    this.otpError = '';
    this.clearFieldError('otp');
  }

  /** كتابة رقم في خانة: يوزع الأرقام (لصق/كتابة سريعة) وينقل للي بعدها. */
  onOtpDigit(value: string, index: number): void {
    this.clearOtpError();
    const digits = (value ?? '').replace(/\D/g, '');

    if (!digits) {
      this.otpDigits[index] = '';
      this.otp = this.otpDigits.join('');
      return;
    }

    let pos = index;
    for (const digit of digits) {
      if (pos > 5) break;
      this.otpDigits[pos++] = digit;
    }
    this.otp = this.otpDigits.join('');
    this.focusOtpBox(Math.min(pos, 5));
  }

  /** Backspace على خانة فاضية يرجع للخانة اللي قبلها ويمسحها. */
  onOtpKeydown(event: KeyboardEvent, index: number): void {
    if (event.key === 'Backspace' && !this.otpDigits[index] && index > 0) {
      event.preventDefault();
      this.clearOtpError();
      this.otpDigits[index - 1] = '';
      this.otp = this.otpDigits.join('');
      this.focusOtpBox(index - 1);
    }
  }

  /** لصق الرمز كاملًا بيتوزع على الخانات من الخانة الحالية. */
  onOtpPaste(event: ClipboardEvent, index: number): void {
    const text = event.clipboardData?.getData('text') ?? '';
    if (!/\d/.test(text)) return;
    event.preventDefault();
    this.onOtpDigit(text, index);
  }

  private focusOtpBox(index: number): void {
    this.otpBoxes?.get(index)?.nativeElement.focus();
    this.otpBoxes?.get(index)?.nativeElement.select();
  }

  trackByOtpBox(index: number): number {
    return index;
  }

  /** أول ما المستخدم يعدّل كلمة المرور، الخطأ القديم بتاعها يروح فورًا. */
  clearPasswordFieldError(field: 'newPassword' | 'confirmPassword'): void {
    this.clearFieldError(field);
  }

  // =========================================================
  // INIT
  // =========================================================

  ngOnInit(): void {
    this.restoreResetSession();

    this.subscriptions.add(
      this.emailControl?.valueChanges.subscribe(() => {
        this.clearFieldError('email');
      }) ?? new Subscription()
    );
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
      this.summaryErrors = this.formValidation.summaryFromForm(
        this.emailForm,
        'auth',
      );
      this.formValidation.focusFirstInvalid(this.emailForm);
      this.error = '';
      return;
    }

    const emailValue = this.emailControl?.value;

    if (!emailValue) {
      this.error = this.formRules.errorMessage('auth', 'email', 'required');
      return;
    }

    this.email = emailValue.trim().toLowerCase();

    this.isLoading = true;
    this.error = '';
    this.success = '';
    this.fieldErrors = {};
    this.summaryErrors = [];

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
          EMAIL_FIELDS,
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
    const otpPattern = this.formRules.regex('otp');
    const validOtp = otpPattern
      ? otpPattern.test(cleanOtp)
      : /^\d{6}$/.test(cleanOtp);

    if (!validOtp) {
      this.error = '';
      this.otpError = cleanOtp
        ? this.formRules.errorMessage('auth', 'otp', 'pattern')
        : this.formRules.errorMessage('auth', 'otp', 'required');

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
            OTP_FIELDS,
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
            EMAIL_FIELDS,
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
    this.fieldErrors = {};

    // يظهر التحقق المحلي أسفل الحقل نفسه، وليس في شريط الرسائل.
    if (!this.newPassword) {
      this.fieldErrors = {
        newPassword: this.formRules.errorMessage('auth', 'newPassword', 'required'),
      };
      return;
    }

    // الحد الأدنى لطول كلمة المرور (من الخلفية)
    if (this.newPassword.length < this.passwordMinLength) {
      this.fieldErrors = {
        newPassword: this.formRules.errorMessage('auth', 'newPassword', 'minLength'),
      };
      return;
    }

    // تطابق كلمة المرور
    if (this.newPassword !== this.confirmPassword) {
      this.fieldErrors = {
        confirmPassword: this.formRules.errorMessage(
          'auth',
          'confirmPassword',
          'passwordMatch',
        ),
      };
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
            PASSWORD_FIELDS,
            'تعذّر تغيير كلمة المرور. تأكد من الرمز وكلمة المرور الجديدة ثم حاول مرة أخرى.'
          );

          /*
           * في حال انتهاء صلاحية الـresetToken نعود إلى خطوة الرمز.
           * أما في حال كان الخطأ في الحقل نفسه (ككلمة مرور قصيرة)
           * فلا نعود — حيث يجب أن يصحح المستخدم كلمة المرور أولًا.
           */

          if (
            !Object.keys(this.fieldErrors).length &&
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
    this.fieldErrors = {};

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
    this.fieldErrors = {};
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

    this.subscriptions.unsubscribe();

    this.stopTimer();
  }
}
