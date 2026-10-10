import { Component, OnInit, OnDestroy, inject } from '@angular/core';
import {
  FormBuilder,
  FormGroup,
  Validators,
  AbstractControl,
  ValidationErrors
} from '@angular/forms';
import { Subject, takeUntil } from 'rxjs';
import { AuthService } from '../../../core/services/auth.service';
import { CollegeDepartmentService } from '../../../core/services/college-department.service';
import {
  User,
  UserRole,
  UpdateUserRequest,
  SCIENTIFIC_DEGREES
} from '../../../core/models/auth';
import { University, academicId, academicTitle } from '../../../core/models/college-department';
import { ServerFieldErrorState } from '../../../core/utils/server-field-error-state';
import { NotificationService } from '../../../core/services/notification.service';
import { FirebaseMessagingService } from 'src/app/app/services/firebase-messaging.service';

// ⚠️ عدّل المسار ده لو مكان الملف عندك مختلف

@Component({
  selector: 'app-profile',
  templateUrl: './supervisor-profile.component.html',
  styleUrls: ['./supervisor-profile.component.css']
})
export class SupervisorProfileComponent implements OnInit, OnDestroy {

  currentUser: User | null = null;

  // State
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

  // Password visibility toggles
  showPassword = false;
  showConfirmPassword = false;

  // =========================================================
  // Notifications state
  // =========================================================
  notificationsSupported = true;   // المتصفح أصلاً بيدعم Notification API؟
  notificationsEnabled = false;    // الإذن ممنوح حاليًا؟
  isTogglingNotifications = false; // في نص عملية تفعيل/إيقاف؟

  isIOS = false;                   // الجهاز آيفون/آيباد؟
  isStandalone = false;            // التطبيق مفتوح من الشاشة الرئيسية (مثبّت)؟
  showIOSInstallGuide = false;     // نعرض رسالة التوجيه بتاعة آيفون؟

  // Form
  profileForm!: FormGroup;

  /** قائمة الجامعات — `GET /colleges/with-departments` (`universities`) */
  universities: University[] = [];
  /** الدرجات العلمية المعتمدة — نفس قائمة الباك اند */
  readonly scientificDegrees = SCIENTIFIC_DEGREES;
  /** لعرض عنوان الجامعة (وضع العرض قبل الضغط على "تعديل") */
  readonly academicTitle = academicTitle;

  private destroy$ = new Subject<void>();

  constructor(
    private authService: AuthService,
    private fb: FormBuilder,
    private cdService: CollegeDepartmentService,
    private firebaseMessaging: FirebaseMessagingService
  ) {}

  ngOnInit(): void {
    this.initForm();
    this.loadUser();
    this.loadUniversities();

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
      fullName:    ['', [Validators.required, Validators.minLength(3), Validators.maxLength(80)]],
      phoneNumber: ['', [Validators.pattern(/^(01)(0|1|2|5)[0-9]{8}$/)]],
      NID:         ['', [Validators.pattern(/^\d{14}$/)]],
      university:  [''],
      scientificDegree: [''],

      // ===== Password fields =====
      password:        ['', [
        Validators.minLength(6)
      ]],
      confirmPassword: ['']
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

    // لو الاتنين فاضيين (المستخدم مش عايز يغيّر الباسورد)
    if (!pass && !confirm) {
      if (confirmCtrl?.hasError('mismatch')) {
        const errors = { ...(confirmCtrl.errors || {}) };
        delete errors['mismatch'];
        confirmCtrl.setErrors(Object.keys(errors).length ? errors : null);
      }
      return null;
    }

    // لو في باسورد مكتوب لكن التأكيد مش متطابق
    if (pass !== confirm) {
      confirmCtrl?.setErrors({ ...(confirmCtrl.errors || {}), mismatch: true });
      return { mismatch: true };
    }

    // متطابقين — امسح الـ mismatch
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
            phoneNumber: user.phoneNumber || '',
            NID:         user.NID         || '',
            university:  academicId(user.university),
            scientificDegree: user.scientificDegree || ''
          });
        }
      });
  }

  /** تحميل قائمة الجامعات للـdropdown (الدرجة العلمية ثابتة من SCIENTIFIC_DEGREES) */
  private loadUniversities(): void {
    this.cdService.getUniversities()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => (this.universities = res.data || []),
        error: () => (this.universities = []),
      });
  }

  // =========================================================
  // Getters
  // =========================================================

  get fullName()        { return this.profileForm.get('fullName'); }
  get phoneNumber()     { return this.profileForm.get('phoneNumber'); }
  get nid()             { return this.profileForm.get('NID'); }
  get university()      { return this.profileForm.get('university'); }
  get scientificDegree() { return this.profileForm.get('scientificDegree'); }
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
        university:  academicId(this.currentUser.university),
        scientificDegree: this.currentUser.scientificDegree || ''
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

  save(): void {
    if (!this.currentUser) return;

    if (this.profileForm.invalid) {
      this.profileForm.markAllAsTouched();
      return;
    }

    this.isSaving = true;
    this.errorMessage = '';
    this.successMessage = '';
    this.serverErrors.clearAll();

    const v = this.profileForm.value;

    // ===== بناء الـ payload =====
    const updateData: UpdateUserRequest = {
      fullName:    v.fullName?.trim(),
      phoneNumber: v.phoneNumber?.trim() || undefined,
      NID:         v.NID?.trim()         || undefined,
      university:  v.university          || undefined,
      scientificDegree: v.scientificDegree || undefined
    };

    // ===== ضيف الباسورد بس لو المستخدم كتبه =====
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
          // أخطاء الحقول بتظهر inline تحت كل حقل، والbanner للباقي بس
          this.errorMessage = this.serverErrors.apply(err, 'فشل تحديث البيانات');
        }
      });
  }

  /**
   * الرسالة اللي بتظهر تحت الحقل: خطأ الـbackend الأول (هو الأدق)،
   * وبعده خطأ الـclient لو الـbackend مدافيش حاجة.
   */
  fieldError(controlName: 'fullName' | 'phoneNumber' | 'NID' | 'password' | 'confirmPassword'): string {
    const serverError = this.serverErrors.message(controlName);
    if (serverError) return serverError;

    const control = this.profileForm.get(controlName);
    if (!control?.touched) return '';

    if (control.hasError('required')) return 'هذا الحقل مطلوب';
    if (control.hasError('minlength')) {
      return `الحد الأدنى ${control.getError('minlength').requiredLength} أحرف`;
    }
    if (control.hasError('maxlength')) {
      return `الحد الأقصى ${control.getError('maxlength').requiredLength} حرف`;
    }
    if (control.hasError('pattern')) {
      if (controlName === 'phoneNumber') return 'رقم الهاتف لازم يكون 11 رقم ويبدأ بـ 010 / 011 / 012 / 015';
      if (controlName === 'NID') return 'الرقم القومي لازم يكون 14 رقم';
      return 'الصيغة غير صحيحة';
    }
    if (control.hasError('mismatch')) return 'كلمة المرور وتأكيدها مش متطابقين';

    return '';
  }

  /** المستخدم عدّل الحقل → الخطأ يتحمل على طول */
  onFieldInput(controlName: 'fullName'  | 'phoneNumber' | 'NID' | 'password' | 'confirmPassword'): void {
    this.serverErrors.clear(controlName);
  }

  // =========================================================
  // Notifications
  // =========================================================

  /**
   * بيتشيك حالة الإذن الحالية (granted / denied / default) عشان نظبط شكل الزرار
   * من أول ما الصفحة تفتح.
   */
  private checkNotificationStatus(): void {
    if (typeof Notification === 'undefined') {
      this.notificationsSupported = false;
      this.notificationsEnabled = false;
      return;
    }

    this.notificationsSupported = true;
    this.notificationsEnabled = Notification.permission === 'granted';
  }

  /**
   * كشف آيفون/آيباد. آيباد من iOS 13+ بيبعت User-Agent بتاع Mac،
   * فمحتاجين نتأكد كمان بعدد نقط اللمس.
   */
  private detectIOS(): boolean {
    const ua = window.navigator.userAgent;
    const isIOSDevice = /iPad|iPhone|iPod/.test(ua) && !(window as any).MSStream;
    const isIPadOS = navigator.platform === 'MacIntel' && (navigator.maxTouchPoints || 0) > 1;
    return isIOSDevice || isIPadOS;
  }

  /**
   * هل التطبيق شغال بعد ما اتفتح من أيقونة الشاشة الرئيسية (installed)،
   * ولا لسه شغال جوه تاب متصفح عادي؟
   */
  private detectStandalone(): boolean {
    const iosStandalone = (window.navigator as any).standalone === true;
    const displayModeStandalone = window.matchMedia('(display-mode: standalone)').matches;
    return iosStandalone || displayModeStandalone;
  }

  /**
   * الزرار الرئيسي بتاع تفعيل/إيقاف الإشعارات.
   */
  async toggleNotifications(): Promise<void> {
    if (this.isTogglingNotifications) return;

    this.errorMessage = '';
    this.successMessage = '';

    // ===== إيقاف الإشعارات =====
    if (this.notificationsEnabled) {
      this.isTogglingNotifications = true;
      const success = await this.firebaseMessaging.disableNotifications();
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

    // ===== تفعيل الإشعارات: آيفون ومش installed => نوريله رسالة توجيهية بدل الطلب =====
    if (this.isIOS && !this.isStandalone) {
      this.showIOSInstallGuide = true;
      return;
    }

    this.isTogglingNotifications = true;
    const granted = await this.firebaseMessaging.requestPermission();
    this.isTogglingNotifications = false;

    if (granted) {
      this.notificationsEnabled = true;
      this.successMessage = 'تم تفعيل الإشعارات بنجاح';
      setTimeout(() => (this.successMessage = ''), 3000);
    } else {
      this.errorMessage = 'لم يتم منح إذن الإشعارات. تأكد من إعدادات المتصفح.';
    }
  }

  dismissIOSGuide(): void {
    this.showIOSInstallGuide = false;
  }

  // =========================================================
  // Helpers
  // =========================================================

  getRoleLabel(): string {
    const map: Record<UserRole, string> = {
      applicant: 'متقدم',
      judge: 'محكّم',
      supervisor: 'مشرف',
      admin: 'مدير نظام'
    };
    return this.currentUser?.role ? map[this.currentUser.role] : '';
  }

  getUserInitial(): string {
    const name = this.currentUser?.fullName || '?';
    return name.charAt(0).toUpperCase();
  }

  get roleClass(): string {
    return `role-${this.currentUser?.role || 'default'}`;
  }
}