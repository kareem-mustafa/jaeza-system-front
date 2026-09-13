// auth/sign-in/sign-in.component.ts
import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { UserRole } from '../../core/models/auth';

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

  constructor(
    private fb: FormBuilder,
    private authService: AuthService,
    private router: Router
  ) {
    this.loginForm = this.fb.group({
      email: ['', [Validators.required, Validators.email]],
      password: ['', [Validators.required, Validators.minLength(8)]],
      rememberMe: [false]
    });
  }

  get email() { return this.loginForm.get('email'); }
  get password() { return this.loginForm.get('password'); }
  get rememberMe() { return this.loginForm.get('rememberMe'); }

  ngOnInit(): void {
    const savedEmail = localStorage.getItem('saved_email');
    const savedRemember = localStorage.getItem('remember_me') === 'true';

    if (savedEmail && savedRemember) {
      this.loginForm.patchValue({
        email: savedEmail,
        rememberMe: true
      });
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

    const { email, password, rememberMe } = this.loginForm.value;

    if (rememberMe) {
      localStorage.setItem('saved_email', email);
      localStorage.setItem('remember_me', 'true');
    } else {
      localStorage.removeItem('saved_email');
      localStorage.setItem('remember_me', 'false');
    }

    this.authService.login(email, password).subscribe({
      next: (response: any) => {
        this.isLoading = false;
        this.success = 'تم تسجيل الدخول بنجاح! جاري التحويل...';

        // ملاحظة: الـ AuthService.login() بالفعل بيحفظ التوكن واليوزر
        // عن طريق setAuthData() — فمش محتاج تكررها هنا

        const role: UserRole = response.user?.role;
        const targetRoute = this.getRouteByRole(role);

        setTimeout(() => {
          this.router.navigate([targetRoute]);
        }, 500);
      },
      error: (error: any) => {
        this.isLoading = false;
        this.error = error.message || 'فشل تسجيل الدخول. يرجى التحقق من بياناتك';
      }
    });
  }

  /**
   * تحديد الصفحة الرئيسية حسب دور المستخدم
   */
  private getRouteByRole(role: UserRole | undefined): string {
    switch (role) {
      case 'admin':
        return '/admin/dashboard';
      case 'supervisor':
        return '/supervisor/dashboard';
      case 'judge':
        return '/judge/dashboard';
      case 'applicant':
        return '/applicant/select-prize';
      default:
        return '/sign-in';
    }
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
