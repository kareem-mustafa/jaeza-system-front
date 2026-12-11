// auth/sign-in/sign-in.component.ts
import { Component, OnDestroy, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { AuthService } from '../../core/services/auth.service';
import { NotificationService } from '../../core/services/notification.service';
import { getUserErrorMessage } from '../../core/utils/user-error-message';
import { parseAuthFieldErrors } from '../../core/utils/auth-field-errors';
import { FormRulesService } from '../../core/services/form-rules.service';
import { FormFieldError } from '../../core/services/form-rules.service';
import { FormValidationService } from '../../core/services/form-validation.service';
import { FormBuilder, FormGroup } from '@angular/forms';

/**
 * تعرَف أسباب تحويل المستخدم إلى صفحة الدخول وفق `?reason=` الذي ينقلها المعترض.
 * `account_not_allowed` يُرمز له، ولذا نمسح سلسلة الاستعلام فورًا كي لا تبقى
 * في الـURL بعد التحديث.
 */
const REDIRECT_REASONS: Record<string, string> = {
  session_expired: 'انتهت صلاحية الجلسة. سجّل الدخول من جديد.',
  forbidden: 'ليست لديك صلاحية للوصول إلى هذه الصفحة.',
  account_not_allowed: 'لا يُسمح لهذا الحساب بالدخول إلى النظام. تواصل مع رئيس اللجنة.',
};

@Component({
  selector: 'app-sign-in',
  templateUrl: './sign-in.component.html',
  styleUrls: ['./sign-in.component.css']
})
export class SignInComponent implements OnInit, OnDestroy {
  /** الحقول الموجودة في الصفحة — تحدد أي خطأ من الخلفية يعرض أسفل الحقل. */
  private static readonly FIELDS = ['email', 'password'];

  loginForm: FormGroup;
  isLoading = false;
  showPassword = false;
  // أخطاء الـbackend المرتبطة بحقل معين (تظهر inline تحت الحقل)
  fieldErrors: Record<string, string> = {};

  /** ملخص الأخطاء (للـapp-error-summary). */
  summaryErrors: FormFieldError[] = [];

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

  /**
   * المسار المطلوب بعد الدخول (`?returnUrl=`) — الـAuthGuard/RoleGuard بيبعتوه.
   * بيتسجّل قبل `readRedirectReason()` لأنها بتمسح الـqueryParams.
   */
  private returnUrl: string | null = null;

  private subscriptions = new Subscription();

  constructor(
    private fb: FormBuilder,
    private authService: AuthService,
    private router: Router,
    private route: ActivatedRoute,
    private notificationService: NotificationService,
    private formRules: FormRulesService,
    private formValidation: FormValidationService
  ) {
    this.loginForm = this.fb.group({
      // ✅ كل القيود من قواعد الباك (GET /api/config/form-rules)
      email: ['', this.formRules.validators('auth', 'email')],
      password: ['', this.formRules.validators('auth', 'password')],
    });
  }

  /** ✅ رسالة الخطأ من الباك (مطلوب / نمط / حد أدنى...). */
  fieldMessage(field: string, kind: string): string {
    return this.formRules.errorMessage('auth', field, kind);
  }

  /** ✅ هينت الحقل من الباك. */
  fieldHint(field: string): string {
    return this.formRules.hint('auth', field);
  }

  /** يركّز على حقل (من ملخص الأخطاء). */
  focusField(key: string): void {
    this.formValidation.focusControl(key);
  }

  get email() { return this.loginForm.get('email'); }
  get password() { return this.loginForm.get('password'); }

  ngOnInit(): void {
    this.returnUrl = this.sanitizeReturnUrl(
      this.route.snapshot.queryParamMap.get('returnUrl')
    );
    this.readRedirectReason();

    const savedEmail = localStorage.getItem('saved_email');
    const savedRemember = localStorage.getItem('remember_me') === 'true';

    if (savedEmail && savedRemember) {
      this.loginForm.patchValue({ email: savedEmail });
    }

    // فور تعديل المستخدم لأي حقل يُزال خطؤه القديم فورًا
    // كي لا يُغلق على رسالة خطأ من محاولة سابقة.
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
      this.summaryErrors = this.formValidation.summaryFromForm(
        this.loginForm,
        'auth',
      );
      this.formValidation.focusFirstInvalid(this.loginForm);
      return;
    }

    this.isLoading = true;
    this.error = '';
    this.success = '';
    this.fieldErrors = {};
    this.summaryErrors = [];

    const { email, password } = this.loginForm.value;

    this.authService.login(email, password).subscribe({
      next: (response) => {
        this.isLoading = false;
        this.success = response?.message || 'تم تسجيل الدخول بنجاح! جاري التحويل...';

        // ✅ لو فيه مسار مطلوب (?returnUrl=) نرجّعه، وإلا كل المستخدمين
        //    يوجهوا لاختيار الجائزة.
        setTimeout(() => {
          this.router.navigateByUrl(this.returnUrl || '/select-prize');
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
   * يفكّك الخطأ: تظهر أخطاء الحقول أسفل كل حقل، وتظهر الرسالة العامة
   * في شريط الخطأ فقط في حال عدم وجود خطأ حقل.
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
    // نمسح `reason` بس ونحافظ على `returnUrl` لو موجود.
    this.router.navigate(['/sign-in'], {
      replaceUrl: true,
      queryParams: this.returnUrl ? { returnUrl: this.returnUrl } : {},
    });
  }

  /**
   * يمنع التحويل إلى خارج التطبيق أو إلى صفحة الدخول نفسها:
   * يجب أن يبدأ بـ`/` واحد فقط (وليس `//`) وألّا يكون `/sign-in`.
   */
  private sanitizeReturnUrl(url: string | null): string | null {
    if (!url) return null;
    if (!url.startsWith('/') || url.startsWith('//')) return null;
    if (url.startsWith('/sign-in')) return null;
    return url;
  }
}
