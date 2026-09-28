// auth/sign-in/sign-in.component.ts
import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { getUserErrorMessage } from '../../core/utils/user-error-message';
import { getSplitErrorMessage } from '../../core/utils/field-errors';
import { universityEmailValidator } from '../../core/utils/email-pattern';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';

@Component({
  selector: 'app-sign-in',
  templateUrl: './sign-in.component.html',
  styleUrls: ['./sign-in.component.css']
})
export class SignInComponent implements OnInit {
  loginForm: FormGroup;
  isLoading = false;
  error = '';
  success = '';
  showPassword = false;
  // أخطاء الـbackend المرتبطة بحقل معين (تظهر inline تحت الحقل)
  fieldErrors: Record<string, string> = {};

  constructor(
    private fb: FormBuilder,
    private authService: AuthService,
    private router: Router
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
    const savedEmail = localStorage.getItem('saved_email');
    const savedRemember = localStorage.getItem('remember_me') === 'true';

    if (savedEmail && savedRemember) {
      this.loginForm.patchValue({ email: savedEmail });
    }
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
        const split = getSplitErrorMessage(
          error,
          'تعذّر تسجيل الدخول. تأكد من البريد الإلكتروني وكلمة المرور ثم حاول مرة أخرى.',
          getUserErrorMessage
        );
        this.fieldErrors = split.fields;
        this.error = split.message;
      }
    });
  }

  /** رسالة خطأ الـbackend الخاصة بحقل معين (لو موجودة). */
  serverError(field: string): string | null {
    return this.fieldErrors[field] || null;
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
}
