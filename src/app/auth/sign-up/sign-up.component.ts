// auth/sign-up/sign-up.component.ts
import { Component, OnInit, OnDestroy } from '@angular/core';
import { Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { AuthService } from '../../core/services/auth.service';
import { NotificationService } from '../../core/services/notification.service';
import { CollegeDepartmentService } from '../../core/services/college-department.service';
import {
  CollegeWithDepartments,
  Department,
  University,
} from '../../core/models/college-department';
import { SCIENTIFIC_DEGREES } from '../../core/models/auth';
import { getUserErrorMessage } from '../../core/utils/user-error-message';
import { parseAuthFieldErrors } from '../../core/utils/auth-field-errors';
import { UNI_EMAIL_PATTERN, isValidUniversityEmail } from '../../core/utils/email-pattern';
import { EGYPT_PHONE_PATTERN } from '../../core/utils/phone-pattern';
import { NID_PATTERN } from '../../core/utils/nid-pattern';
import { isValidOtp, OTP_ERROR } from '../../core/utils/otp-pattern';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';

/**
 * حقول خطوة البيانات الشخصية. الـbackend بيبعّد أخطاء zod بالمفاتيح دي
 * بالظبط (`fullName`, `password`, `phoneNumber`, `NID`,
 * `scientificDegree`, `university`, `college`, `department`)، فأي خطأ
 * فيهم يظهر inline تحت الفيلد.
 * `confirmPassword` مش من حقول الـbackend — تحققّه محلي بس.
 */
const PERSONAL_DATA_FIELDS = [
  'fullName',
  'password',
  'phoneNumber',
  'NID',
  'scientificDegree',
  'university',
  'college',
  'department',
] as const;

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
  otpError = '';
  timer = 60;
  timerInterval: any;
  isLoading = false;

  /**
   * الرسائل العامة (error/success) بتتحوّل للتوستات فور تعيينها —
   * التعيين بقيمة فاضية (`''`) بس بيمسح من غير عرض.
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

  // التحقق من البريد (مطابق لـ regex الـbackend: svu.edu.eg / svnu.edu.eg)
  emailPattern = UNI_EMAIL_PATTERN;
  emailSubmitted = false;

  // Step 3: Personal Data Form
  personalForm: FormGroup;

  // Password visibility
  showPassword = false;
  showConfirmPassword = false;

  // أخطاء الـbackend المرتبطة بحقل معين (بتظهر inline تحت الحقل)
  fieldErrors: Record<string, string> = {};

  /**
   * شجرة الكليات وأقسامها (GET /colleges/with-departments — عامة،
   * عشان تتقرأ قبل تسجيل الدخول). الفورم بيبعت الـids زي ما هي.
   */
  colleges: CollegeWithDepartments[] = [];

  /** كل الجامعات — بتطلع مع نفس الشجرة (`universities`). */
  universities: University[] = [];

  /** الدرجات العلمية المسموح بها (مطابقة للباك). */
  readonly scientificDegrees = SCIENTIFIC_DEGREES;

  private subscriptions = new Subscription();

  constructor(
    private fb: FormBuilder,
    private authService: AuthService,
    private cdService: CollegeDepartmentService,
    private router: Router,
    private notificationService: NotificationService
  ) {
    this.personalForm = this.fb.group({
      fullName: ['', [Validators.required]],
      // ✅ الحد الأدنى 6 أحرف (متوافق مع مخطط Mongoose)
      password: ['', [Validators.required, Validators.minLength(6)]],
      confirmPassword: ['', [Validators.required]],
      phoneNumber: ['', [Validators.required, Validators.pattern(EGYPT_PHONE_PATTERN)]],
      NID: ['', [Validators.required, Validators.pattern(NID_PATTERN)]],
      scientificDegree: [''],
      university: ['', [Validators.required]],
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
  get fullName() { return this.personalForm.get('fullName'); }
  get password() { return this.personalForm.get('password'); }
  get confirmPassword() { return this.personalForm.get('confirmPassword'); }
  get phoneNumber() { return this.personalForm.get('phoneNumber'); }
  get NID() { return this.personalForm.get('NID'); }
  get scientificDegree() { return this.personalForm.get('scientificDegree'); }
  get university() { return this.personalForm.get('university'); }
  get college() { return this.personalForm.get('college'); }
  get department() { return this.personalForm.get('department'); }

  /**
   * كليات الجامعة المختارة (وبرجّع كمان الكليات القديمة اللي لسه ملهاش
   * `university` عشان القائمة متقفلش قبل عمل backfill للبيانات القديمة).
   */
  get availableColleges(): CollegeWithDepartments[] {
    const universityId = this.university?.value;
    if (!universityId) return [];
    return this.colleges.filter(
      (c) => !c.university || c.university === universityId
    );
  }

  /** أقسام الكلية المختارة حاليًا. */
  get availableDepartments(): Department[] {
    const collegeId = this.college?.value;
    if (!collegeId) return [];
    const college = this.colleges.find((c) => c._id === collegeId);
    return (college?.departments || []) as Department[];
  }

  /** نسبة إتمام خطوات التسجيل — شريط التقدم أعلى بطاقة النموذج. */
  get stepProgress(): number {
    return Math.round((this.currentStep / 4) * 100);
  }

  trackByCollegeId(_: number, college: CollegeWithDepartments): string {
    return college._id;
  }

  trackByUniversityId(_: number, university: University): string {
    return university._id;
  }

  trackByDepartmentId(_: number, department: Department): string {
    return department._id;
  }

  ngOnInit(): void {
    // Check if there's a stored userId from previous attempt
    const storedUserId = sessionStorage.getItem('temp_userId');
    if (storedUserId) {
      this.userId = storedUserId;
      this.email = sessionStorage.getItem('temp_email') || '';
      // If we have userId, user might be in middle of process
    }

    // أول ما المستخدم يعدّل فيلد، الخطأ القديم بتاعه يروح فورًا
    // عشان ميتقفلش على رسالة خطأ من محاولة سابقة.
    Object.keys(this.personalForm.controls).forEach((field) => {
      this.subscriptions.add(
        this.personalForm.get(field)?.valueChanges.subscribe(() => {
          this.clearFieldError(field);
        }) ?? new Subscription()
      );
    });

    // اختيار جامعة جديدة بيمسح الكلية والقسم (الكليات بتختلف من جامعة للتانية)
    this.subscriptions.add(
      this.personalForm.get('university')!.valueChanges.subscribe(() => {
        this.personalForm.get('college')?.setValue('', { emitEvent: false });
        this.personalForm.get('department')?.setValue('', { emitEvent: false });
        this.clearFieldError('college');
        this.clearFieldError('department');
      })
    );

    // اختيار كلية جديدة بيمسح القسم (الأقسام بتختلف من كلية للتانية)
    this.subscriptions.add(
      this.personalForm.get('college')!.valueChanges.subscribe(() => {
        this.personalForm.get('department')?.setValue('', { emitEvent: false });
        this.clearFieldError('department');
      })
    );

    this.loadColleges();
  }

  private loadColleges(): void {
    this.subscriptions.add(
      this.cdService.getCollegeDepartmentTree().subscribe({
        next: (res) => {
          this.colleges = res.data || [];
          this.universities = res.universities || [];
        },
        // فشل التحميل بيسيب القائمة فاضي — الخطأ بيظهر عند الإرسال
        error: () => {
          this.colleges = [];
          this.universities = [];
        },
      })
    );
  }

  // ============= STEP 1: Send Email =============
  onSubmitEmail(): void {
    this.emailSubmitted = true;
    this.error = '';
    this.fieldErrors = {};

    // Validate email format (مطابق للـbackend: لازم ينتهي بـ svu.edu.eg أو svnu.edu.eg)
    // الخطأ بيظهر inline تحت الحقل قبل الإرسال للسيرفر
    if (!isValidUniversityEmail(this.email)) {
      return;
    }

    this.isLoading = true;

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
        this.applyError(
          error,
          ['email'],
          'تعذّر إرسال رمز التحقق إلى بريدك الإلكتروني. تأكد من صحة البريد ثم حاول مرة أخرى.'
        );
      }
    });
  }

  // ============= STEP 2: Verify OTP =============
  /** أول ما المستخدم يعدّل البريد، خطأ البريد القديم يروح فورًا. */
  clearEmailError(): void {
    this.clearFieldError('email');
  }

  /** أول ما المستخدم يعدّل الرمز، خطأ الرمز القديم يروح فورًا. */
  clearOtpError(): void {
    this.otpError = '';
    this.clearFieldError('otp');
  }

  onVerifyOTP(): void {
    // مطابق للـbackend: 6 أرقام فقط (الحرف/الرقم العربي بيرفضوا)
    if (!isValidOtp(this.otp)) {
      this.error = '';
      this.otpError = OTP_ERROR;
      return;
    }
    this.otpError = '';
    this.isLoading = true;
    this.error = '';
    this.fieldErrors = {};

    this.authService.verifyEmail(this.userId, this.otp).subscribe({
      next: (response) => {
        this.isLoading = false;
        this.userId = response.userId;
        this.currentStep = 3;
        this.error = '';
        this.success = response?.message || 'تم التحقق من البريد الإلكتروني بنجاح!';
        sessionStorage.setItem('temp_userId', this.userId);
      },
      error: (error: unknown) => {
        this.isLoading = false;
        this.applyError(
          error,
          ['otp'],
          'رمز التحقق غير صحيح أو انتهت صلاحيته. اطلب رمزًا جديدًا وحاول مرة أخرى.'
        );
      }
    });
  }

  resendOTP(): void {
    this.isLoading = true;
    this.error = '';
    this.fieldErrors = {};
    this.success = '';

    this.authService.resendOTP(this.userId).subscribe({
      next: (response) => {
        this.isLoading = false;
        this.success = response?.message || 'تم إعادة إرسال رمز التحقق';
        this.startTimer();
      },
      error: (error: unknown) => {
        this.isLoading = false;
        this.applyError(error, ['otp'], 'تعذّر إعادة إرسال الرمز. انتظر قليلًا ثم حاول مرة أخرى.');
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
    this.fieldErrors = {};

    const formData = this.personalForm.value;

    this.authService.registerComplete({
      userId: this.userId,
      fullName: formData.fullName,
      password: formData.password,
      phoneNumber: formData.phoneNumber,
      NID: formData.NID,
      scientificDegree: formData.scientificDegree || undefined,
      university: formData.university,
      college: formData.college,
      department: formData.department
    }).subscribe({
      next: (response) => {
        this.isLoading = false;
        this.currentStep = 4;
        this.success = response?.message || 'تم إنشاء الحساب بنجاح!';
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
        this.applyError(
          error,
          PERSONAL_DATA_FIELDS,
          'تعذّر إكمال إنشاء الحساب. راجع البيانات المدخلة وحاول مرة أخرى.'
        );
      }
    });
  }

  // ============= Helpers =============
  /** رسالة خطأ الـbackend الخاصة بحقل معين (لو موجودة). */
  serverError(field: string): string | null {
    return this.fieldErrors[field] || null;
  }

  /** الفيلد عليه خطأ؟ (من الـbackend أو من الفاليديشن المحلي). */
  hasError(field: string, control = this.personalForm.get(field)): boolean {
    return Boolean(this.serverError(field)) || Boolean(control?.invalid && control?.touched);
  }

  /**
   * بيفكّك الخطأ: أخطاء الحقول بتتخزن في fieldErrors (تظهر inline)،
   * والرسالة العامة بتظهر في الـbanner بس لو مفيش خطأ حقل.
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

  private clearFieldError(field: string): void {
    if (!this.fieldErrors[field]) return;
    delete this.fieldErrors[field];
  }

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
      this.fieldErrors = {};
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
    this.subscriptions.unsubscribe();
    if (this.timerInterval) {
      clearInterval(this.timerInterval);
    }
  }
}
