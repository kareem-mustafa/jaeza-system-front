// auth/sign-up/sign-up.component.ts
import { Component, OnInit, OnDestroy } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { getUserErrorMessage } from '../../core/utils/user-error-message';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';

@Component({
  selector: 'app-sign-up',
  templateUrl: './sign-up.component.html',
  styleUrls: ['./sign-up.component.css']
})
export class SignUpComponent implements OnInit, OnDestroy {
  currentStep = 1; // 1: Email, 2: Verify OTP, 3: Personal Data, 4: Success
  email = '';
  userId = '';
  otp = '';
  timer = 60;
  timerInterval: any;
  isLoading = false;
  error = '';
  success = '';

  // Step 3: Personal Data Form
  personalForm: FormGroup;

  // Password visibility
  showPassword = false;
  showConfirmPassword = false;

  constructor(
    private fb: FormBuilder,
    private authService: AuthService,
    private router: Router
  ) {
    this.personalForm = this.fb.group({
      username: ['', [Validators.required, Validators.minLength(3)]],
      fullName: ['', [Validators.required]],
      // ✅ الحد الأدنى 6 أحرف (متوافق مع مخطط Mongoose)
      password: ['', [Validators.required, Validators.minLength(6)]],
      confirmPassword: ['', [Validators.required]],
      phoneNumber: ['', [Validators.required]],
      NID: ['', [Validators.required, Validators.minLength(14), Validators.maxLength(14)]],
      college: ['', [Validators.required]],
      department: ['', [Validators.required]]
    }, {
      validator: this.passwordMatchValidator
    });
  }

  // Custom validator for password match
  passwordMatchValidator(group: FormGroup): any {
    const password = group.get('password')?.value;
    const confirm = group.get('confirmPassword')?.value;
    return password === confirm ? null : { mismatch: true };
  }

  // Getters for form controls
  get username() { return this.personalForm.get('username'); }
  get fullName() { return this.personalForm.get('fullName'); }
  get password() { return this.personalForm.get('password'); }
  get confirmPassword() { return this.personalForm.get('confirmPassword'); }
  get phoneNumber() { return this.personalForm.get('phoneNumber'); }
  get NID() { return this.personalForm.get('NID'); }
  get college() { return this.personalForm.get('college'); }
  get department() { return this.personalForm.get('department'); }

  ngOnInit(): void {
    // Check if there's a stored userId from previous attempt
    const storedUserId = sessionStorage.getItem('temp_userId');
    if (storedUserId) {
      this.userId = storedUserId;
      this.email = sessionStorage.getItem('temp_email') || '';
      // If we have userId, user might be in middle of process
    }
  }

  // ============= STEP 1: Send Email =============
  onSubmitEmail(): void {
    if (!this.email) {
      this.error = 'البريد الإلكتروني مطلوب';
      return;
    }

    // Validate email format
    const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
    if (!emailRegex.test(this.email)) {
      this.error = 'الرجاء إدخال بريد إلكتروني صحيح';
      return;
    }

    this.isLoading = true;
    this.error = '';

    this.authService.firstRegister(this.email).subscribe({
      next: (response) => {
        this.isLoading = false;
        this.userId = response.userId;
        sessionStorage.setItem('temp_userId', this.userId);
        sessionStorage.setItem('temp_email', this.email);
        this.currentStep = 2;
        this.startTimer();
        this.error = '';
      },
      error: (error: unknown) => {
        this.isLoading = false;
        this.error = getUserErrorMessage(
          error,
          'تعذّر إرسال رمز التحقق إلى بريدك الإلكتروني. تأكد من صحة البريد ثم حاول مرة أخرى.'
        );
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

    this.authService.verifyEmail(this.userId, this.otp).subscribe({
      next: (response) => {
        this.isLoading = false;
        this.userId = response.userId;
        this.currentStep = 3;
        this.error = '';
        this.success = 'تم التحقق من البريد الإلكتروني بنجاح!';
        sessionStorage.setItem('temp_userId', this.userId);
      },
      error: (error: unknown) => {
        this.isLoading = false;
        this.error = getUserErrorMessage(
          error,
          'رمز التحقق غير صحيح أو انتهت صلاحيته. اطلب رمزًا جديدًا وحاول مرة أخرى.'
        );
      }
    });
  }

  resendOTP(): void {
    this.isLoading = true;
    this.error = '';
    this.success = '';

    this.authService.resendOTP(this.userId).subscribe({
      next: () => {
        this.isLoading = false;
        this.success = 'تم إعادة إرسال رمز التحقق';
        this.startTimer();
      },
      error: (error: unknown) => {
        this.isLoading = false;
        this.error = getUserErrorMessage(
          error,
          'تعذّر إعادة إرسال الرمز. انتظر قليلًا ثم حاول مرة أخرى.'
        );
      }
    });
  }

  // ============= STEP 3: Personal Data =============
  onSubmitPersonalData(): void {
    if (this.personalForm.invalid) {
      // Mark all fields as touched
      Object.keys(this.personalForm.controls).forEach(key => {
        const control = this.personalForm.get(key);
        control?.markAsTouched();
      });
      return;
    }

    this.isLoading = true;
    this.error = '';

    const formData = this.personalForm.value;

    this.authService.registerComplete({
      userId: this.userId,
      username: formData.username,
      fullName: formData.fullName,
      password: formData.password,
      phoneNumber: formData.phoneNumber,
      NID: formData.NID,
      college: formData.college,
      department: formData.department
    }).subscribe({
      next: (response) => {
        this.isLoading = false;
        this.currentStep = 4;
        this.success = 'تم إنشاء الحساب بنجاح!';
        // Clear session data
        sessionStorage.removeItem('temp_userId');
        sessionStorage.removeItem('temp_email');
        // Auto redirect after 3 seconds
        setTimeout(() => {
          this.router.navigate(['/sign-in']);
        }, 3000);
      },
      error: (error: unknown) => {
        this.isLoading = false;
        this.error = getUserErrorMessage(
          error,
          'تعذّر إكمال إنشاء الحساب. راجع البيانات المدخلة وحاول مرة أخرى.'
        );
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
    }
  }

  goToSignIn(): void {
    this.router.navigate(['/sign-in']);
  }

  togglePasswordVisibility(): void {
    this.showPassword = !this.showPassword;
  }

  toggleConfirmPasswordVisibility(): void {
    this.showConfirmPassword = !this.showConfirmPassword;
  }

  ngOnDestroy(): void {
    if (this.timerInterval) {
      clearInterval(this.timerInterval);
    }
  }
}
