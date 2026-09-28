import { Component, OnInit, OnDestroy } from '@angular/core';
import {
  AbstractControl,
  FormBuilder,
  FormGroup,
  ValidationErrors,
  Validators
} from '@angular/forms';
import { Subject, takeUntil } from 'rxjs';
import { AuthService } from '../../../core/services/auth.service';
import { User, UserRole } from '../../../core/models/auth'; 
import { getComponentErrorMessage } from '../../../core/utils/error-presentation';
import { parseFieldErrors } from '../../../core/utils/field-errors';
import { FirebaseMessagingService } from 'src/app/app/services/firebase-messaging.service';


@Component({
  selector: 'app-applicant-profile',
  templateUrl: './applicant-profile.component.html',
  styleUrls: ['./applicant-profile.component.css']
})
export class ApplicantProfileComponent implements OnInit, OnDestroy {

  currentUser: User | null = null;

isSaving = false;
isEditing = false;
errorMessage = '';
// أخطاء الـbackend المرتبطة بحقل معين (تظهر inline تحت الحقل)
serverFieldErrors: Record<string, string> = {};
successMessage = '';
notificationsEnabled = false;
isEnablingNotifications = false;
isDisablingNotifications = false;

  // ===== iOS install detection =====
  isIOS = false;                 // الجهاز آيفون/آيباد؟
  isStandalone = false;          // التطبيق مفتوح من الشاشة الرئيسية (مثبّت)؟
  showIOSInstallGuide = false;   // نعرض رسالة التوجيه بتاعة آيفون؟

  // ===== Password visibility toggles =====
  showPassword = false;
  showConfirmPassword = false;

  profileForm!: FormGroup;

  private destroy$ = new Subject<void>();

  constructor(
    private authService: AuthService,
    private fb: FormBuilder,
    private firebaseMessagingService: FirebaseMessagingService
  ) {}

  ngOnInit(): void {
    this.initForm();
    this.loadUser();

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
      username:    ['', [Validators.required, Validators.minLength(3), Validators.maxLength(30)]],
      email:       [{ value: '', disabled: true }],
      phoneNumber: ['', [Validators.pattern(/^(01)(0|1|2|5)[0-9]{8}$/)]],
      NID:         ['', [Validators.pattern(/^\d{14}$/)]],
      college:     [''],
      department:  [''],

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
      // امسح أي error قديم على confirmPassword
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
            username:    user.username    || '',
            email:       user.email       || '',
            phoneNumber: user.phoneNumber || '',
            NID:         user.NID         || '',
            college:     user.college     || '',
            department:  user.department  || ''
          });
        }
      });
  }

  // =========================================================
  // Getters
  // =========================================================

  get fullName()        { return this.profileForm.get('fullName'); }
  get username()        { return this.profileForm.get('username'); }
  get email()           { return this.profileForm.get('email'); }
  get phoneNumber()     { return this.profileForm.get('phoneNumber'); }
  get nid()             { return this.profileForm.get('NID'); }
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
    this.serverFieldErrors = {};

    // صفّر حقول الباسورد عند فتح التعديل
    this.profileForm.get('password')?.reset('');
    this.profileForm.get('confirmPassword')?.reset('');
  }

  cancelEdit(): void {
    this.isEditing = false;
    this.errorMessage = '';
    this.serverFieldErrors = {};

    if (this.currentUser) {
      this.profileForm.patchValue({
        fullName:    this.currentUser.fullName    || '',
        username:    this.currentUser.username    || '',
        phoneNumber: this.currentUser.phoneNumber || '',
        NID:         this.currentUser.NID         || '',
        college:     this.currentUser.college     || '',
        department:  this.currentUser.department  || ''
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
    this.serverFieldErrors = {};

    const v = this.profileForm.value;

    // ===== بناء الـ payload =====
    const updateData: any = {
      fullName:    v.fullName?.trim(),
      username:    v.username?.trim(),
      phoneNumber: v.phoneNumber?.trim() || undefined,
      NID:         v.NID?.trim()         || undefined,
      college:     v.college?.trim()     || undefined,
      department:  v.department?.trim()  || undefined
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
          const parsed = parseFieldErrors(err);
          this.serverFieldErrors = parsed.fields;
          // أخطاء الحقول بتظهر inline تحت كل حقل، والbanner للباقي بس
          this.errorMessage = Object.keys(parsed.fields).length
            ? parsed.global
            : getComponentErrorMessage(
                err,
                'فشل تحديث البيانات'
              );
        }
      });
  }

  /** رسالة خطأ الـbackend الخاصة بحقل معين (لو موجودة). */
  serverError(field: string): string | null {
    return this.serverFieldErrors[field] || null;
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
    const name = this.currentUser?.fullName || this.currentUser?.username || '?';
    return name.charAt(0).toUpperCase();
  }

  // =========================================================
  // Notifications
  // =========================================================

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

  async enableNotifications(): Promise<void> {

    // آيفون ومش installed => نوريله رسالة توجيهية بدل ما نطلب الإذن ونفشل بصمت
    if (this.isIOS && !this.isStandalone) {
      this.showIOSInstallGuide = true;
      return;
    }

    this.isEnablingNotifications = true;

    try {

      const enabled =
        await this.firebaseMessagingService.requestPermission();

      this.notificationsEnabled = enabled;

    } finally {

      this.isEnablingNotifications = false;

    }
  }

  private checkNotificationStatus(): void {
    if (!('Notification' in window)) {
      this.notificationsEnabled = false;
      return;
    }
    this.notificationsEnabled = Notification.permission === 'granted';
  }

  async disableNotifications(): Promise<void> {
    this.isDisablingNotifications = true;

    try {
      const disabled =
        await this.firebaseMessagingService.disableNotifications();

      if (disabled) {
        this.notificationsEnabled = false;
      }
    } finally {
      this.isDisablingNotifications = false;
    }
  }

  dismissIOSGuide(): void {
    this.showIOSInstallGuide = false;
  }

}