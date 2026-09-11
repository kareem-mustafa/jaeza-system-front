import { Component, OnInit, OnDestroy } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { Subject, takeUntil } from 'rxjs';
import { AuthService } from '../../core/services/auth.service';
import { User, UserRole } from '../../core/models/auth';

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
  successMessage = '';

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
      email:       [{ value: '', disabled: true }],   // ← جديد
      phoneNumber: ['', [Validators.pattern(/^(01)(0|1|2|5)[0-9]{8}$/)]],
      NID:         ['', [Validators.pattern(/^\d{14}$/)]],
      college:     [''],                              // ← جديد
      department:  ['']                               // ← جديد
    });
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
            email:       user.email       || '',   // ← جديد
            phoneNumber: user.phoneNumber || '',
            NID:         user.NID         || '',
            college:     user.college     || '',   // ← جديد
            department:  user.department  || ''    // ← جديد
          });
        }
      });
  }

  // =========================================================
  // Getters
  // =========================================================

  get fullName()    { return this.profileForm.get('fullName'); }
  get username()    { return this.profileForm.get('username'); }
  get email()       { return this.profileForm.get('email'); }      // ← جديد
  get phoneNumber() { return this.profileForm.get('phoneNumber'); }
  get nid()         { return this.profileForm.get('NID'); }
  get college()     { return this.profileForm.get('college'); }    // ← جديد
  get department()  { return this.profileForm.get('department'); } // ← جديد

  // =========================================================
  // Edit mode
  // =========================================================

  startEdit(): void {
    this.isEditing = true;
    this.errorMessage = '';
    this.successMessage = '';
  }

  cancelEdit(): void {
    this.isEditing = false;
    this.errorMessage = '';

    if (this.currentUser) {
      this.profileForm.patchValue({
        fullName:    this.currentUser.fullName    || '',
        username:    this.currentUser.username    || '',
        phoneNumber: this.currentUser.phoneNumber || '',
        NID:         this.currentUser.NID         || '',
        college:     this.currentUser.college     || '',   // ← جديد
        department:  this.currentUser.department  || ''    // ← جديد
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

    const v = this.profileForm.value;

    const updateData = {
      fullName:    v.fullName?.trim(),
      username:    v.username?.trim(),
      phoneNumber: v.phoneNumber?.trim() || undefined,
      NID:         v.NID?.trim()         || undefined,
      college:     v.college?.trim()     || undefined,   // ← جديد
      department:  v.department?.trim()  || undefined    // ← جديد
    };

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
}
