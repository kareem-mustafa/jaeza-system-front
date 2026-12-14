// auth/sign-up/sign-up.component.ts
import {
  Component,
  ElementRef,
  OnInit,
  OnDestroy,
  QueryList,
  ViewChildren,
} from '@angular/core';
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
import { isValidUniversityEmail } from '../../core/utils/email-pattern';
import { FormRulesService, FormFieldError } from '../../core/services/form-rules.service';
import { FormValidationService } from '../../core/services/form-validation.service';
import { FormBuilder, FormGroup } from '@angular/forms';

/**
 * حقول خطوة البيانات الشخصية. تنقل الخلفية أخطاء zod بهذه المفاتيح
 * بالضبط (`fullName`, `password`, `phoneNumber`, `NID`,
 * `scientificDegree`, `university`, `college`, `department`)، ولذا يظهر
 * أي خطأ فيها أسفل الحقل.
 * `confirmPassword` ليس من حقول الخلفية — والتحقق منه محلي فقط.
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
  timer = 60;
  timerInterval: any;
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

  // التحقق من البريد (الـregex من الباك: svu.edu.eg / svnu.edu.eg)
  emailSubmitted = false;

  // Step 3: Personal Data Form
  personalForm: FormGroup;

  // Password visibility
  showPassword = false;
  showConfirmPassword = false;

  // أخطاء الـbackend المرتبطة بحقل معين (بتظهر inline تحت الحقل)
  fieldErrors: Record<string, string> = {};

  /**
   * شجرة الكليات وأقسامها (GET /colleges/with-departments — نقطة نهاية عامة
   * تُقرأ قبل تسجيل الدخول). ترسل الاستمارة المعرّفات (ids) كما هي.
   */
  colleges: CollegeWithDepartments[] = [];

  /** جميع الجامعات — تُستخرج مع الشجرة نفسها (`universities`). */
  universities: University[] = [];

  /** الدرجات العلمية المسموح بها (مطابقة للخلفية). */
  readonly scientificDegrees = SCIENTIFIC_DEGREES;

  private subscriptions = new Subscription();

  constructor(
    private fb: FormBuilder,
    private authService: AuthService,
    private cdService: CollegeDepartmentService,
    private router: Router,
    private notificationService: NotificationService,
    private formRules: FormRulesService,
    private formValidation: FormValidationService
  ) {
    this.personalForm = this.fb.group({
      // ✅ كل القيود من قواعد الباك (GET /api/config/form-rules)
      fullName: ['', this.formRules.validators('auth', 'fullName')],
      password: ['', this.formRules.validators('auth', 'password')],
      confirmPassword: ['', this.formRules.validators('auth', 'confirmPassword')],
      phoneNumber: ['', this.formRules.validators('auth', 'phoneNumber')],
      NID: ['', this.formRules.validators('auth', 'NID')],
      scientificDegree: ['', this.formRules.validators('auth', 'scientificDegree')],
      university: ['', this.formRules.validators('auth', 'university')],
      college: ['', this.formRules.validators('auth', 'college')],
      department: ['', this.formRules.validators('auth', 'department')],
    }, {
      validator: this.passwordMatchValidator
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

  /** ✅ regex البريد الجامعي — من الباك. */
  get emailPattern(): RegExp {
    return this.formRules.regex('universityEmail') ?? /^(?!.*@@)(?=.*@)\S*(svu|svnu)\.edu\.eg$/;
  }

  /** ✅ رسالة خطأ رمز التحقق — من الباك. */
  get otpErrorMessage(): string {
    return this.formRules.errorMessage('auth', 'otp', 'pattern');
  }

  /** ✅ رسالة عدم تطابق كلمة المرور — من الباك. */
  get passwordMismatchMessage(): string {
    return this.formRules.errorMessage('auth', 'confirmPassword', 'passwordMatch');
  }

  /** ملخص الأخطاء (للـapp-error-summary). */
  summaryErrors: FormFieldError[] = [];

  /** يركّز على حقل (من ملخص الأخطاء). */
  focusField(key: string): void {
    this.formValidation.focusControl(key);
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
   * كليات الجامعة المختارة (وتعيد كذلك الكليات القديمة التي لم تُربط
   * بعد بـ`university` كي لا تُغلق القائمة قبل ترقية البيانات القديمة).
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

  /** عنوان الخطوة الحالية لشريط التقدم أعلى البطاقة — من غير ترقيم. */
  get currentStepTitle(): string {
    const titles: Record<number, string> = {
      1: 'البريد الإلكتروني',
      2: 'التحقق من البريد',
      3: 'البيانات الشخصية',
    };
    return titles[this.currentStep] ?? '';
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

    // فور تعديل المستخدم لأي حقل يُزال خطؤه القديم فورًا
    // كي لا يُغلق على رسالة خطأ من محاولة سابقة.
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

    // التحقق من صيغة البريد (مطابق للخلفية: يجب أن ينتهي بـ svu.edu.eg أو svnu.edu.eg)
    // ويظهر الخطأ أسفل الحقل قبل الإرسال إلى الخادم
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

  onVerifyOTP(): void {
    // مطابق للخلفية: 6 أرقام فقط (الأرقام الإنجليزية فقط)
    const otpPattern = this.formRules.regex('otp');
    const valid = otpPattern
      ? otpPattern.test((this.otp || '').trim())
      : /^\d{6}$/.test((this.otp || '').trim());
    if (!valid) {
      this.error = '';
      this.otpError = this.otpErrorMessage;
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
      this.summaryErrors = this.formValidation.summaryFromForm(
        this.personalForm,
        'auth',
      );
      this.formValidation.focusFirstInvalid(this.personalForm);
      return;
    }

    this.isLoading = true;
    this.error = '';
    this.fieldErrors = {};
    this.summaryErrors = [];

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
