import { Component, OnInit, OnDestroy } from '@angular/core';
import {
  FormBuilder,
  FormGroup,
  Validators,
  AbstractControl,
  ValidationErrors
} from '@angular/forms';
import { Subject, takeUntil } from 'rxjs';
import { AuthService } from '../../../core/services/auth.service';
import { User, UserRole, UpdateUserRequest } from '../../../core/models/auth';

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
  errorMessage = '';
  successMessage = '';

  // Password visibility toggles
  showPassword = false;
  showConfirmPassword = false;

  // Form
  profileForm!: FormGroup;

  private destroy$ = new Subject<void>();

  constructor(
    private authService: AuthService,
    private fb: FormBuilder
  ) {}

  ngOnInit(): void {
    this.initForm();
    this.loadUser();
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
      phoneNumber: ['', [Validators.pattern(/^(01)(0|1|2|5)[0-9]{8}$/)]],
      NID:         ['', [Validators.pattern(/^\d{14}$/)]],

      // ===== Password fields =====
      password:        ['', [
        Validators.minLength(8),
        Validators.pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).+$/)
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
            username:    user.username    || '',
            phoneNumber: user.phoneNumber || '',
            NID:         user.NID         || ''
          });
        }
      });
  }

  // =========================================================
  // Getters
  // =========================================================

  get fullName()        { return this.profileForm.get('fullName'); }
  get username()        { return this.profileForm.get('username'); }
  get phoneNumber()     { return this.profileForm.get('phoneNumber'); }
  get nid()             { return this.profileForm.get('NID'); }
  get password()        { return this.profileForm.get('password'); }
  get confirmPassword() { return this.profileForm.get('confirmPassword'); }

  // =========================================================
  // Edit mode
  // =========================================================

  startEdit(): void {
    this.isEditing = true;
    this.errorMessage = '';
    this.successMessage = '';

    // صفّر حقول الباسورد عند فتح التعديل
    this.profileForm.get('password')?.reset('');
    this.profileForm.get('confirmPassword')?.reset('');
  }

  cancelEdit(): void {
    this.isEditing = false;
    this.errorMessage = '';

    if (this.currentUser) {
      this.profileForm.patchValue({
        fullName:    this.currentUser.fullName    || '',
        username:    this.currentUser.username    || '',
        phoneNumber: this.currentUser.phoneNumber || '',
        NID:         this.currentUser.NID         || ''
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

    const v = this.profileForm.value;

    // ===== بناء الـ payload =====
    const updateData: UpdateUserRequest = {
      fullName:    v.fullName?.trim(),
      username:    v.username?.trim(),
      phoneNumber: v.phoneNumber?.trim() || undefined,
      NID:         v.NID?.trim()         || undefined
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
          this.errorMessage = err?.message || 'فشل تحديث البيانات';
        }
      });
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

  get roleClass(): string {
    return `role-${this.currentUser?.role || 'default'}`;
  }
}
