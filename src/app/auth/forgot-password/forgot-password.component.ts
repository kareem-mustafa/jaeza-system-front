// auth/forgot-password/forgot-password.component.ts
import { Component, OnInit, OnDestroy } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';

@Component({
  selector: 'app-forgot-password',
  templateUrl: './forgot-password.component.html',
  styleUrls: ['./forgot-password.component.css']
})
export class ForgotPasswordComponent implements OnInit, OnDestroy {
  currentStep = 1; // 1: Email, 2: OTP, 3: New Password, 4: Success
  email = '';
  userId = '';
  resetToken = ''; // ✅ JWT token received after OTP verification
  otp = '';
  newPassword = '';
  confirmPassword = '';
  isLoading = false;
  error = '';
  success = '';
  timer = 60;
  timerInterval: any;

  emailForm: FormGroup;

  constructor(
    private fb: FormBuilder,
    private authService: AuthService,
    private router: Router
  ) {
    this.emailForm = this.fb.group({
      email: ['', [Validators.required, Validators.email]]
    });
  }

  get emailControl() { return this.emailForm.get('email'); }

  ngOnInit(): void {
    // Check if there's stored data from previous attempt
    const storedUserId = sessionStorage.getItem('reset_userId');
    const storedEmail = sessionStorage.getItem('reset_email');
    const storedResetToken = sessionStorage.getItem('resetToken');

    if (storedUserId) {
      this.userId = storedUserId;
    }
    if (storedEmail) {
      this.email = storedEmail;
    }
    if (storedResetToken) {
      this.resetToken = storedResetToken;
      // If we have a resetToken, we can go directly to step 3
      this.currentStep = 3;
    }
  }

  // ============= STEP 1: Send Email =============
  onSubmitEmail(): void {
    if (this.emailForm.invalid) {
      this.emailControl?.markAsTouched();
      return;
    }

    this.isLoading = true;
    this.error = '';
    this.email = this.emailControl?.value;

    this.authService.sendForgotPasswordOTP(this.email).subscribe({
      next: (response) => {
        this.isLoading = false;
        if (response.exists) {
          this.userId = response.userId || '';
          sessionStorage.setItem('reset_userId', this.userId);
          sessionStorage.setItem('reset_email', this.email);
          // ✅ Clear any old reset token
          sessionStorage.removeItem('resetToken');
          this.currentStep = 2;
          this.startTimer();
          this.error = '';
          this.success = '';
        } else {
          this.error = 'البريد الإلكتروني غير موجود';
        }
      },
      error: (error) => {
        this.isLoading = false;
        this.error = error.message || 'فشل إرسال رمز التحقق';
      }
    });
  }

  // ============= STEP 2: Verify OTP =============
  onVerifyOTP(): void {
    if (!this.otp || this.otp.length !== 6) {
      this.error = 'يرجى إدخال رمز التحقق المكون من 6 أرقام';
      return;
    }

    this.isLoading = true;
    this.error = '';

    // ✅ Use verifyResetOTP which returns a resetToken
    this.authService.verifyResetOTP(this.userId, this.otp).subscribe({
      next: (response) => {
        this.isLoading = false;
        this.resetToken = response.resetToken;
        // ✅ Store resetToken in sessionStorage
        sessionStorage.setItem('resetToken', this.resetToken);
        // ✅ Store userId for reference
        sessionStorage.setItem('reset_userId', this.userId);

        this.currentStep = 3;
        this.error = '';
        this.success = 'تم التحقق بنجاح، أدخل كلمة المرور الجديدة';
        console.log('✅ OTP verified, resetToken received');
      },
      error: (error) => {
        this.isLoading = false;
        this.error = error.message || 'رمز التحقق غير صحيح أو منتهي الصلاحية';
        console.error('❌ OTP verification failed:', error);
      }
    });
  }

  // ============= Resend OTP =============
  resendOTP(): void {
    this.isLoading = true;
    this.error = '';
    this.success = '';

    this.authService.sendForgotPasswordOTP(this.email).subscribe({
      next: (response) => {
        this.isLoading = false;
        this.success = 'تم إعادة إرسال رمز التحقق';
        this.startTimer();
        // ✅ Clear old reset token when resending
        sessionStorage.removeItem('resetToken');
        this.resetToken = '';
      },
      error: (error) => {
        this.isLoading = false;
        this.error = error.message || 'فشل إعادة إرسال الرمز';
      }
    });
  }

  // ============= STEP 3: New Password =============
  onResetPassword(): void {
    if (this.newPassword !== this.confirmPassword) {
      this.error = 'كلمة المرور غير متطابقة';
      return;
    }

    if (this.newPassword.length < 6) {
      this.error = 'كلمة المرور يجب أن تكون 6 أحرف على الأقل';
      return;
    }

    this.isLoading = true;
    this.error = '';

    // ✅ Use resetToken instead of userId + otp
    this.authService.resetPassword(this.resetToken, this.newPassword).subscribe({
      next: (response) => {
        this.isLoading = false;
        this.currentStep = 4;
        this.success = 'تم تغيير كلمة المرور بنجاح';

        // ✅ Clean up session storage
        sessionStorage.removeItem('reset_userId');
        sessionStorage.removeItem('reset_email');
        sessionStorage.removeItem('resetToken');

        // ✅ Navigate to sign-in after 3 seconds
        setTimeout(() => {
          this.router.navigate(['/sign-in']);
        }, 3000);
      },
      error: (error) => {
        this.isLoading = false;
        this.error = error.message || 'فشل تغيير كلمة المرور';
        // ✅ If resetToken expired, go back to step 2
        if (error.message?.includes('انتهت صلاحية')) {
          this.currentStep = 2;
          sessionStorage.removeItem('resetToken');
          this.resetToken = '';
          this.startTimer();
        }
      }
    });
  }

  // ============= Helpers =============
  startTimer(): void {
    this.timer = 60;
    if (this.timerInterval) clearInterval(this.timerInterval);
    this.timerInterval = setInterval(() => {
      this.timer--;
      if (this.timer <= 0) {
        clearInterval(this.timerInterval);
      }
    }, 1000);
  }

  goBackToStep(step: number): void {
    if (step < this.currentStep) {
      this.currentStep = step;
      this.error = '';
      this.success = '';

      // If going back from step 3 to step 2, clear resetToken
      if (step === 2) {
        sessionStorage.removeItem('resetToken');
        this.resetToken = '';
      }
    }
  }

  goToSignIn(): void {
    // Clean up any stored data
    sessionStorage.removeItem('reset_userId');
    sessionStorage.removeItem('reset_email');
    sessionStorage.removeItem('resetToken');
    this.router.navigate(['/sign-in']);
  }

  ngOnDestroy(): void {
    if (this.timerInterval) {
      clearInterval(this.timerInterval);
    }
  }
}
