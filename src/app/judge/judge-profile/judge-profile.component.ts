import { Component, OnInit, OnDestroy } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { Subject, takeUntil } from 'rxjs';
import { AuthService } from '../../core/services/auth.service';
import { User } from '../../core/models/auth';

@Component({
  selector: 'app-judge-profile',
  templateUrl: './judge-profile.component.html',
  styleUrls: ['./judge-profile.component.css']
})
export class JudgeProfileComponent implements OnInit, OnDestroy {

  currentUser: User | null = null;

  // State
  isLoading = false;
  isSaving = false;
  isEditing = false;
  errorMessage = '';
  successMessage = '';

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
  // Init
  // =========================================================

  private initForm(): void {
    this.profileForm = this.fb.group({
      fullName:    ['', [Validators.required, Validators.minLength(3), Validators.maxLength(80)]],
      username:    ['', [Validators.required, Validators.minLength(3), Validators.maxLength(30)]],
      email:       [{ value: '', disabled: true }],   // الإيميل مينفعش يتغير
      phoneNumber: ['', [Validators.pattern(/^(01)(0|1|2|5)[0-9]{8}$/)]],
      NID:         ['', [Validators.pattern(/^\d{14}$/)]],
      college:     [''],
      department:  ['']
    });
  }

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

  get fullName()    { return this.profileForm.get('fullName'); }
  get username()    { return this.profileForm.get('username'); }
  get phoneNumber() { return this.profileForm.get('phoneNumber'); }
  get nid()         { return this.profileForm.get('NID'); }
  get college()     { return this.profileForm.get('college'); }
  get department()  { return this.profileForm.get('department'); }

  // =========================================================
  // Mode toggle
  // =========================================================

  startEdit(): void {
    this.isEditing = true;
    this.errorMessage = '';
    this.successMessage = '';
  }

  cancelEdit(): void {
    this.isEditing = false;
    this.errorMessage = '';

    // رجّع القيم الأصلية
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

    const v = this.profileForm.getRawValue();

    const updateData = {
      fullName:    v.fullName?.trim(),
      username:    v.username?.trim(),
      phoneNumber: v.phoneNumber?.trim() || undefined,
      NID:         v.NID?.trim()         || undefined,
      college:     v.college?.trim()     || undefined,
      department:  v.department?.trim()  || undefined
    };

    this.authService.updateUser(this.currentUser.id, updateData)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (response) => {
          this.isSaving = false;
          this.isEditing = false;
          this.successMessage = response.message || 'تم تحديث البيانات بنجاح';
          this.currentUser = response.user;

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
    const map: Record<string, string> = {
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

  formatDate(date?: string): string {
    if (!date) return '-';
    const d = new Date(date);
    if (isNaN(d.getTime())) return '-';
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}/${mm}/${dd}`;
  }
}
