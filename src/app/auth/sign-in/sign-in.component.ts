// auth/sign-in/sign-in.component.ts
import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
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

  // Getters for form controls
  get email() { return this.loginForm.get('email'); }
  get password() { return this.loginForm.get('password'); }
  get rememberMe() { return this.loginForm.get('rememberMe'); }

  ngOnInit(): void {
    // Check for saved credentials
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
        const control = this.loginForm.get(key);
        control?.markAsTouched();
      });
      return;
    }

    this.isLoading = true;
    this.error = '';
    this.success = '';

    const { email, password, rememberMe } = this.loginForm.value;

    // Save credentials if "Remember Me" is checked
    if (rememberMe) {
      localStorage.setItem('saved_email', email);
      localStorage.setItem('remember_me', 'true');
    } else {
      localStorage.removeItem('saved_email');
      localStorage.setItem('remember_me', 'false');
    }

    // استخدام الدالة الموجودة في AuthService
    this.authService.login(email, password).subscribe({
      next: (response: any) => {
        this.isLoading = false;
        this.success = 'تم تسجيل الدخول بنجاح! جاري التحويل...';

        // تخزين بيانات المستخدم
        if (response.token) {
          localStorage.setItem('auth_token', response.token);
        }
        if (response.user) {
          localStorage.setItem('user_data', JSON.stringify(response.user));
        }

        setTimeout(() => {
          this.router.navigate(['/select-award']);
        }, );
      },
      error: (error: any) => {
        this.isLoading = false;
        this.error = error.message || 'فشل تسجيل الدخول. يرجى التحقق من بياناتك';
      }
    });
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
