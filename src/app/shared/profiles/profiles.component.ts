import { Component, OnInit, OnDestroy, inject } from '@angular/core';
import {
  AbstractControl,
  FormBuilder,
  FormGroup,
  ValidationErrors
} from '@angular/forms';
import { Subject, takeUntil } from 'rxjs';
import { AuthService } from '../../core/services/auth.service';
import { CollegeDepartmentService } from '../../core/services/college-department.service';
import { FormRulesService, FormFieldError } from '../../core/services/form-rules.service';
import { FormValidationService } from '../../core/services/form-validation.service';
import { User, UserRole, SCIENTIFIC_DEGREES } from '../../core/models/auth';
import {
  CollegeWithDepartments,
  Department,
  University,
  academicId,
  academicTitle,
} from '../../core/models/college-department';
import { ServerFieldErrorState } from '../../core/utils/server-field-error-state';
import { NotificationService } from '../../core/services/notification.service';
import { FirebaseMessagingService } from '../../core/services/firebase-messaging.service';


@Component({
  selector: 'app-profiles',
  templateUrl: './profiles.component.html',
  styleUrls: ['./profiles.component.css']
})
export class ProfilesComponent implements OnInit, OnDestroy {

  currentUser: User | null = null;

isSaving = false;
isEditing = false;
private _errorMessage = '';
private readonly notificationService = inject(NotificationService);

get errorMessage(): string {
  return this._errorMessage;
}

set errorMessage(value: string) {
  this._errorMessage = value;
  if (value) {
    this.notificationService.showError(value, value);
  }
}
// أخطاء الـbackend المرتبطة بحقل معين (تظهر inline تحت الحقل)
  readonly serverErrors = new ServerFieldErrorState();

  /** ملخص الأخطاء (للـapp-error-summary). */
  summaryErrors: FormFieldError[] = [];

  /** يركّز على حقل (من ملخص الأخطاء). */
  focusField(key: string): void {
    this.formValidation.focusControl(key);
  }

private _successMessage = '';

get successMessage(): string {
  return this._successMessage;
}

set successMessage(value: string) {
  this._successMessage = value;
  if (value) {
    this.notificationService.showSuccess(value);
  }
}
  notificationsSupported = true;
  notificationsEnabled = false;
  isTogglingNotifications = false;

  // ===== iOS install detection =====
  isIOS = false;                 // الجهاز آيفون/آيباد؟
  isStandalone = false;          // التطبيق مفتوح من الشاشة الرئيسية (مثبّت)؟
  showIOSInstallGuide = false;   // هل نعرض رسالة التوجيه الخاصة بآيفون؟

  // ===== Password visibility toggles =====
  showPassword = false;
  showConfirmPassword = false;

  profileForm!: FormGroup;

  /** شجرة الكليات وأقسامها — `GET /colleges/with-departments` */
  colleges: CollegeWithDepartments[] = [];
  /** قائمة الجامعات — `universities` في نفس الـresponse */
  universities: University[] = [];
  /** الدرجات العلمية المعتمدة — نفس قائمة الباك اند */
  readonly scientificDegrees = SCIENTIFIC_DEGREES;

  /** لعرض عنوان الكلية/القسم (وضع العرض قبل الضغط على "تعديل") */
  readonly academicTitle = academicTitle;

  private destroy$ = new Subject<void>();

  constructor(
    private authService: AuthService,
    private fb: FormBuilder,
    private cdService: CollegeDepartmentService,
    private firebaseMessagingService: FirebaseMessagingService,
    private formRules: FormRulesService,
    private formValidation: FormValidationService
  ) {}

  ngOnInit(): void {
    this.initForm();
    this.loadUser();
    this.loadColleges();

    this.isIOS = this.detectIOS();
    this.isStandalone = this.detectStandalone();
    this.checkNotificationStatus();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  // =========================================================
  // Init Form
  // =========================================================

  private initForm(): void {
    this.profileForm = this.fb.group({
      // ✅ كل القيود من قواعد الباك (GET /api/config/form-rules)
      fullName:    ['', this.formRules.validators('profile', 'fullName')],
      email:       [{ value: '', disabled: true }],
      phoneNumber: ['', this.formRules.validators('profile', 'phoneNumber')],
      NID:         ['', this.formRules.validators('profile', 'NID')],
      university:  [''],
      scientificDegree: [''],
      college:     [''],
      department:  [''],

      // ===== Password fields =====
      password:        ['', this.formRules.validators('profile', 'password')],
      confirmPassword: ['', this.formRules.validators('profile', 'confirmPassword')],
    }, {
      validators: this.passwordMatchValidator.bind(this)
    });
  }

  // =========================================================
  // Custom validator: password === confirmPassword
  // =========================================================

  private passwordMatchValidator(group: AbstractControl): ValidationErrors | null {
    const pass = group.get('password')?.value;
    const confirmCtrl = group.get('confirmPassword');
    const confirm = confirmCtrl?.value;

    // إذا كان كلاهما فاضيًا (المستخدم لا يريد تغيير كلمة المرور)
    if (!pass && !confirm) {
      // امسح أي error قديم على confirmPassword
      if (confirmCtrl?.hasError('mismatch')) {
        const errors = { ...(confirmCtrl.errors || {}) };
        delete errors['mismatch'];
        confirmCtrl.setErrors(Object.keys(errors).length ? errors : null);
      }
      return null;
    }

    // إذا وُجد باسورد مكتوب لكن التأكيد غير متطابق
    if (pass !== confirm) {
      confirmCtrl?.setErrors({ ...(confirmCtrl.errors || {}), mismatch: true });
      return { mismatch: true };
    }

    // متطابقان — امسح الـ mismatch
    if (confirmCtrl?.hasError('mismatch')) {
      const errors = { ...(confirmCtrl.errors || {}) };
      delete errors['mismatch'];
      confirmCtrl.setErrors(Object.keys(errors).length ? errors : null);
    }
    return null;
  }

  // =========================================================
  // Load User
  // =========================================================

  private loadUser(): void {
    this.authService.currentUser$
      .pipe(takeUntil(this.destroy$))
      .subscribe((user) => {
        this.currentUser = user;
        if (user) {
          this.profileForm.patchValue({
            fullName:    user.fullName    || '',
            email:       user.email       || '',
            phoneNumber: user.phoneNumber || '',
            NID:         user.NID         || '',
            university:  this.universityIdForUser(user),
            scientificDegree: user.scientificDegree || '',
            college:     academicId(user.college)     || '',
            department:  academicId(user.department)  || ''
          });
        }
      });
  }

  private loadColleges(): void {
    this.cdService.getCollegeDepartmentTree()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          this.colleges = res.data || [];
          this.universities = res.universities || [];

          // إذا كان المستخدم القديم لا يملك حقل university صريحًا، نستخرجه من كلية
          // بعد تحميل الشجرة (emitEvent: false كي لا نمسح الكلية المختارة)
          if (this.currentUser && !this.university?.value) {
            const derived = this.universityIdForUser(this.currentUser);
            if (derived) this.university?.setValue(derived, { emitEvent: false });
          }
        },
        error: () => {
          this.colleges = [];
          this.universities = [];
        },
      });

    // تغيير الجامعة يمسح الكلية والقسم (الكليات تختلف من جامعة إلى أخرى)
    this.profileForm.get('university')!.valueChanges
      .pipe(takeUntil(this.destroy$))
      .subscribe(() => {
        this.profileForm.get('college')?.setValue('', { emitEvent: false });
        this.profileForm.get('department')?.setValue('', { emitEvent: false });
      });

    // اختيار كلية جديدة يمسح القسم (الأقسام تختلف من كلية إلى أخرى)
    this.profileForm.get('college')!.valueChanges
      .pipe(takeUntil(this.destroy$))
      .subscribe(() => {
        this.profileForm.get('department')?.setValue('', { emitEvent: false });
      });
  }

  /** كليات الجامعة المختارة حاليًا (القديمة بلا جامعة تظهر أيضًا). */
  get availableColleges(): CollegeWithDepartments[] {
    const universityId = this.university?.value;
    if (!universityId) return this.colleges;
    return this.colleges.filter((c) => c.university === universityId || !c.university);
  }

  /** أقسام الكلية المختارة حاليًا. */
  get availableDepartments(): Department[] {
    const collegeId = this.college?.value;
    if (!collegeId) return [];
    const college = this.colleges.find((c) => c._id === collegeId);
    return (college?.departments || []) as Department[];
  }

  /**
   * معرف الجامعة التابع للمستخدم: من حقل `university` مباشرة،
   * وإلا مستخرج من كليته (للمستخدمين الذين سجلوا قبل إضافة خاصية الجامعة).
   */
  private universityIdForUser(user: User): string {
    const direct = academicId(user.university);
    if (direct) return direct;
    const collegeId = academicId(user.college);
    if (!collegeId) return '';
    return this.colleges.find((c) => c._id === collegeId)?.university || '';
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

  // =========================================================
  // Getters
  // =========================================================

  get fullName()        { return this.profileForm.get('fullName'); }
  get email()           { return this.profileForm.get('email'); }
  get phoneNumber()     { return this.profileForm.get('phoneNumber'); }
  get nid()             { return this.profileForm.get('NID'); }
  get university()      { return this.profileForm.get('university'); }
  get scientificDegree() { return this.profileForm.get('scientificDegree'); }
  get college()         { return this.profileForm.get('college'); }
  get department()      { return this.profileForm.get('department'); }
  get password()        { return this.profileForm.get('password'); }
  get confirmPassword() { return this.profileForm.get('confirmPassword'); }

  // =========================================================
  // Edit mode
  // =========================================================

  startEdit(): void {
    this.isEditing = true;
    this.errorMessage = '';
    this.successMessage = '';
    this.serverErrors.clearAll();

    // صفّر حقول الباسورد عند فتح التعديل
    this.profileForm.get('password')?.reset('');
    this.profileForm.get('confirmPassword')?.reset('');
  }

  cancelEdit(): void {
    this.isEditing = false;
    this.errorMessage = '';
    this.serverErrors.clearAll();

    if (this.currentUser) {
      this.profileForm.patchValue({
        fullName:    this.currentUser.fullName    || '',
        phoneNumber: this.currentUser.phoneNumber || '',
        NID:         this.currentUser.NID         || '',
        university:  this.universityIdForUser(this.currentUser),
        scientificDegree: this.currentUser.scientificDegree || '',
        college:     academicId(this.currentUser.college)     || '',
        department:  academicId(this.currentUser.department)  || ''
      });
    }

    // صفّر حقول الباسورد
    this.profileForm.get('password')?.reset('');
    this.profileForm.get('confirmPassword')?.reset('');

    // اقفل إظهار الباسورد
    this.showPassword = false;
    this.showConfirmPassword = false;

    this.profileForm.markAsPristine();
    this.profileForm.markAsUntouched();
  }

  // =========================================================
  // Save
  // =========================================================

  /** البريد يُعرض للمتقدم فقط (readonly) — كما كان الأصليًا */
  get isApplicant(): boolean {
    return this.currentUser?.role === 'applicant';
  }

  /** الحقول الأكاديمية (الجامعة/الدرجة/الكلية/القسم) للمتقدم والمحكّم فقط */
  get isAcademicRole(): boolean {
    const role = this.currentUser?.role;
    return role === 'applicant' || role === 'judge';
  }

  save(): void {
    if (!this.currentUser) return;

    if (this.profileForm.invalid) {
      this.profileForm.markAllAsTouched();
      this.summaryErrors = this.formValidation.summaryFromForm(
        this.profileForm,
        'profile',
      );
      this.formValidation.focusFirstInvalid(this.profileForm);
      return;
    }

    this.isSaving = true;
    this.errorMessage = '';
    this.successMessage = '';
    this.serverErrors.clearAll();
    this.summaryErrors = [];

    const v = this.profileForm.value;

    // ===== بناء الـ payload =====
    const updateData: any = {
      fullName:    v.fullName?.trim(),
      phoneNumber: v.phoneNumber?.trim() || undefined,
      NID:         v.NID?.trim()         || undefined
    };

    // الحقول الأكاديمية تُرسل للمتقدم والمحكّم فقط
    // (الأدمن/رئيس اللجنة ليسا لهما هذه الحقول — لن نرسلها أصلًا)
    if (this.isAcademicRole) {
      updateData.university = v.university || undefined;
      updateData.scientificDegree = v.scientificDegree || undefined;
      updateData.college = v.college || undefined;
      updateData.department = v.department || undefined;
    }

    // ===== أضف الباسورد فقط إذا كتبه المستخدم =====
    if (v.password && v.password.trim() !== '') {
      updateData.password = v.password;
    }

    this.authService.updateUser(this.currentUser.id, updateData)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (response) => {
          this.isSaving = false;
          this.isEditing = false;
          this.successMessage = response.message || 'تم تحديث البيانات بنجاح';

          if (response.user) {
            this.currentUser = { ...this.currentUser, ...response.user };
          }

          // صفّر حقول الباسورد بعد النجاح
          this.profileForm.get('password')?.reset('');
          this.profileForm.get('confirmPassword')?.reset('');

          // اقفل إظهار الباسورد
          this.showPassword = false;
          this.showConfirmPassword = false;

          setTimeout(() => (this.successMessage = ''), 3000);
        },
        error: (err) => {
          this.isSaving = false;
          // أخطاء الحقول تظهر inline تحت كل حقل، والbanner للباقي فقط
          this.errorMessage = this.serverErrors.apply(err, 'فشل تحديث البيانات');
        }
      });
  }

  /**
   * الرسالة التي تظهر تحت الحقل: خطأ الـbackend أولًا (وهو الأدق)،
   * ثم خطأ الـclient إذا لم يوفّر الـbackend شيئًا.
   */
  fieldError(controlName: 'fullName'| 'phoneNumber' | 'NID' | 'password' | 'confirmPassword'): string {
    const serverError = this.serverErrors.message(controlName);
    if (serverError) return serverError;

    const control = this.profileForm.get(controlName);
    if (!control?.touched) return '';

    // ✅ كل الرسائل من الباك
    for (const errorKey of Object.keys(control.errors || {})) {
      const message = this.formRules.errorMessage(
        'profile',
        controlName,
        errorKey,
        control.errors?.[errorKey],
      );
      if (message) return message;
    }

    return '';
  }

  /** ✅ هينت الحقل من الباك. */
  fieldHint(controlName: string): string {
    return this.formRules.hint('profile', controlName);
  }

  /** المستخدم عدّل الحقل → الخطأ يتحمل على طول */
  onFieldInput(controlName: 'fullName' | 'phoneNumber' | 'NID' | 'password' | 'confirmPassword'): void {
    this.serverErrors.clear(controlName);
  }

  // =========================================================
  // Helpers
  // =========================================================

  getRoleLabel(): string {
    const map: Record<UserRole, string> = {
      applicant: 'متقدم',
      judge: 'محكّم',
      supervisor: 'رئيس لجنة',
      admin: 'مدير نظام'
    };
    return this.currentUser?.role ? map[this.currentUser.role] : '';
  }

  getUserInitial(): string {
    const name = this.currentUser?.fullName|| '?';
    return name.charAt(0).toUpperCase();
  }

  // =========================================================
  // Notifications
  // =========================================================

  /**
   * كشف آيفون/آيباد. آيباد من iOS 13+ يرسل User-Agent تابعًا لـMac،
   * فمحتاجين نتأكد كمان بعدد نقط اللمس.
   */
  private detectIOS(): boolean {
    const ua = window.navigator.userAgent;
    const isIOSDevice = /iPad|iPhone|iPod/.test(ua) && !(window as any).MSStream;
    const isIPadOS = navigator.platform === 'MacIntel' && (navigator.maxTouchPoints || 0) > 1;
    return isIOSDevice || isIPadOS;
  }

  /**
   * هل يعمل التطبيق بعد فتحه من أيقونة الشاشة الرئيسية (installed)،
   * أم أنه لا يزال يعمل داخل تبويب متصفح عادي؟
   */
  private detectStandalone(): boolean {
    const iosStandalone = (window.navigator as any).standalone === true;
    const displayModeStandalone = window.matchMedia('(display-mode: standalone)').matches;
    return iosStandalone || displayModeStandalone;
  }

  /**
   * زر تفعيل/إيقاف الإشعارات — نفس سلوك المحكّم ورئيس اللجنة والأدمن.
   * إذا مُنح الإذن نوقفها، وإذا رُفض نفعّلها من جديد.
   */
  async toggleNotifications(): Promise<void> {
    if (this.isTogglingNotifications) return;

    this.errorMessage = '';
    this.successMessage = '';

    // ===== إيقاف الإشعارات =====
    if (this.notificationsEnabled) {
      this.isTogglingNotifications = true;
      const success = await this.firebaseMessagingService.disableNotifications();
      this.isTogglingNotifications = false;

      if (success) {
        this.notificationsEnabled = false;
        this.successMessage = 'تم إيقاف الإشعارات';
        setTimeout(() => (this.successMessage = ''), 3000);
      } else {
        this.errorMessage = 'حدث خطأ أثناء إيقاف الإشعارات';
      }
      return;
    }

    // ===== تفعيل الإشعارات =====
    // آيفون وغير installed => نظهر له رسالة توجيهية بدل طلب الإذن والفشل بصمت
    if (this.isIOS && !this.isStandalone) {
      this.showIOSInstallGuide = true;
      return;
    }

    this.isTogglingNotifications = true;
    const granted = await this.firebaseMessagingService.requestPermission();
    this.isTogglingNotifications = false;

    if (granted) {
      this.notificationsEnabled = true;
      this.successMessage = 'تم تفعيل الإشعارات بنجاح';
      setTimeout(() => (this.successMessage = ''), 3000);
    } else {
      this.errorMessage = 'لم يتم منح إذن الإشعارات. تأكد من إعدادات المتصفح.';
    }
  }

  private checkNotificationStatus(): void {
    if (typeof Notification === 'undefined') {
      this.notificationsSupported = false;
      this.notificationsEnabled = false;
      return;
    }
    this.notificationsSupported = true;
    this.notificationsEnabled = Notification.permission === 'granted';
  }

  dismissIOSGuide(): void {
    this.showIOSInstallGuide = false;
  }

  /** CSS modifier class on the root element, drives the per-role accent color. */
  get roleClass(): string {
    return `role-${this.currentUser?.role || 'default'}`;
  }
}