// auth/sign-in/sign-in.component.ts
import { Component, OnDestroy, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { AuthService } from '../../core/services/auth.service';
import { getUserErrorMessage } from '../../core/utils/user-error-message';
import { parseAuthFieldErrors } from '../../core/utils/auth-field-errors';
import { universityEmailValidator } from '../../core/utils/email-pattern';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';

/**
 * ليه المستخدم اتحوّل لصفحة الدخول حسب `?reason=` اللي الـinterceptor بيبعته.
 * `account_not_allowed` بيترسمل، فبنمسح الـquery فورًا عشان ماتفضلش
 * في الـURL بعد Refresh.
 */
const REDIRECT_REASONS: Record<string, string> = {
  session_expired: 'انتهت صلاحية الجلسة. سجّل الدخول من جديد.',
  forbidden: 'ليست لديك صلاحية للوصول للصفحة دي.',
  account_not_allowed: 'الحساب ده مش مسموح له بالدخول للنظام. تواصل مع المشرف.',
};

@Component({
  selector: 'app-sign-in',
  templateUrl: './sign-in.component.html',
  styleUrls: ['./sign-in.component.css']
})
export class SignInComponent implements OnInit, OnDestroy {
  /** الـcontrols الموجودة في الصفحة — بتحدد أي خطأ الـbackend يطلع inline. */
  private static readonly FIELDS = ['email', 'password'];

  loginForm: FormGroup;
  isLoading = false;
  error = '';
  success = '';
  showPassword = false;
  // أخطاء الـbackend المرتبطة بحقل معين (تظهر inline تحت الحقل)
  fieldErrors: Record<string, string> = {};

  private subscriptions = new Subscription();

  constructor(
    private fb: FormBuilder,
    private authService: AuthService,
    private router: Router,
    private route: ActivatedRoute
  ) {
    this.loginForm = this.fb.group({
      email: ['', [Validators.required, universityEmailValidator()]],
      // الحد الأدنى 6 أحرف (متوافق مع مخطط Mongoose)
      password: ['', [Validators.required, Validators.minLength(6)]]
    });
  }

  get email() { return this.loginForm.get('email'); }
  get password() { return this.loginForm.get('password'); }

  ngOnInit(): void {
    this.readRedirectReason();

    const savedEmail = localStorage.getItem('saved_email');
    const savedRemember = localStorage.getItem('remember_me') === 'true';

    if (savedEmail && savedRemember) {
      this.loginForm.patchValue({ email: savedEmail });
    }

    // أول ما المستخدم يعدّل فيلد، الخطأ القديم بتاعه يروح فورًا
    // عشان ميتقفلش على رسالة خطأ من محاولة سابقة.
    SignInComponent.FIELDS.forEach((field) => {
      this.subscriptions.add(
        this.loginForm.get(field)?.valueChanges.subscribe(() => {
          this.clearFieldError(field);
        }) ?? new Subscription()
      );
    });
  }

  onSubmit(): void {
    if (this.loginForm.invalid) {
      Object.keys(this.loginForm.controls).forEach(key => {
        this.loginForm.get(key)?.markAsTouched();
      });
      return;
    }

    this.isLoading = true;
    this.error = '';
    this.success = '';
    this.fieldErrors = {};

    const { email, password } = this.loginForm.value;

    this.authService.login(email, password).subscribe({
      next: (response) => {
        this.isLoading = false;
        this.success = response?.message || 'تم تسجيل الدخول بنجاح! جاري التحويل...';

        // ✅ كل المستخدمين يوجهوا لاختيار الجائزة
        setTimeout(() => {
          this.router.navigate(['/select-prize']);
        }, 500);
      },
      error: (error: unknown) => {
        this.isLoading = false;
        this.applyError(
          error,
          'تعذّر تسجيل الدخول. تأكد من البريد الإلكتروني وكلمة المرور ثم حاول مرة أخرى.'
        );
      }
    });
  }

  /** رسالة خطأ الـbackend الخاصة بحقل معين (لو موجودة). */
  serverError(field: string): string | null {
    return this.fieldErrors[field] || null;
  }

  /** الفيلد عليه خطأ؟ (من الـbackend أو من الفاليديشن المحلي). */
  hasError(field: string, control = this.loginForm.get(field)): boolean {
    return Boolean(this.serverError(field)) || Boolean(control?.invalid && control?.touched);
  }

  togglePasswordVisibility(): void {
    this.showPassword = !this.showPassword;
  }

  goToSignUp(): void {
    this.router.navigate(['/sign-up']);
  }

  goToForgotPassword(): void {
    this.router.navigate(['/forgot-password']);
  }

  ngOnDestroy(): void {
    this.subscriptions.unsubscribe();
  }

  /**
   * بيفكّك الخطأ: أخطاء الحقول بتظهر inline تحت كل فيلد، والرسالة العامة
   * بتظهر في الـbanner بس لو مفيش خطأ حقل.
   */
  private applyError(error: unknown, fallback: string): void {
    const split = parseAuthFieldErrors(error, {
      fields: SignInComponent.FIELDS,
      fallback,
      toMessage: getUserErrorMessage
    });
    this.fieldErrors = split.fields;
    this.error = split.message;
  }

  private clearFieldError(field: string): void {
    if (!this.fieldErrors[field]) return;
    delete this.fieldErrors[field];
  }

  private readRedirectReason(): void {
    const reason = this.route.snapshot.queryParamMap.get('reason');
    const message = reason ? REDIRECT_REASONS[reason] : undefined;
    if (!message) return;

    this.error = message;
    this.router.navigate(['/sign-in'], { replaceUrl: true });
  }
}
