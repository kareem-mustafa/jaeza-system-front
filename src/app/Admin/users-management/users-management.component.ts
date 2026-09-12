import { Component, OnInit, OnDestroy } from '@angular/core';
import { FormBuilder, FormGroup, Validators, AbstractControl } from '@angular/forms';
import { Subject, takeUntil } from 'rxjs';
import { AuthService } from '../../core/services/auth.service';
import { User, UserRole, UserStats } from '../../core/models/auth';

type ModalMode = 'create' | 'edit' | 'view' | null;

interface ConfirmState {
  visible: boolean;
  title: string;
  message: string;
  confirmText: string;
  type: 'danger' | 'success';
  loading: boolean;
  onConfirm: (() => void) | null;
}

@Component({
  selector: 'app-users-management',
  templateUrl: './users-management.component.html',
  styleUrls: ['./users-management.component.css']
})
export class UsersManagementComponent implements OnInit, OnDestroy {

  // Data from server
  allUsers: User[] = [];
  filteredUsers: User[] = [];

  stats: UserStats | null = null;

  // Pagination
  page = 1;
  limit = 10;
  total = 0;
  pages = 1;

  // State
  isLoading = false;
  isSaving = false;
  errorMessage = '';
  successMessage = '';

  // Filters
  filterForm!: FormGroup;

  // ============ Modal ============
  modalMode: ModalMode = null;
  modalTitle = '';
  selectedUser: User | null = null;
  userForm!: FormGroup;
  modalErrorMessage = '';

  // ============ Role Selection ============
  /** الدور المختار حالياً */
  selectedRole: UserRole = 'applicant';
  /** هل تم اختيار الدور؟ (في وضع الإضافة فقط) */
  roleSelected = false;

  // ============ Password Visibility ============
  /** هل كلمة المرور ظاهرة؟ */
  showPassword = false;

  // ============ Confirm Modal ============
  confirmState: ConfirmState = {
    visible: false,
    title: '',
    message: '',
    confirmText: 'تأكيد',
    type: 'danger',
    loading: false,
    onConfirm: null
  };

  // الأدوار المتاحة للإضافة
  createRoles: { value: UserRole; label: string; icon: string; desc: string }[] = [
    {
      value: 'applicant',
      label: 'متقدم',
      icon: 'fa-user-graduate',
      desc: 'جميع البيانات مطلوبة'
    },
    {
      value: 'judge',
      label: 'محكّم',
      icon: 'fa-gavel',
      desc: 'البريد وكلمة المرور فقط'
    },
    {
      value: 'supervisor',
      label: 'مشرف',
      icon: 'fa-chalkboard-teacher',
      desc: 'البريد وكلمة المرور فقط'
    },
    {
      value: 'admin',
      label: 'مدير نظام',
      icon: 'fa-user-shield',
      desc: 'بيانات كاملة بدون كلية/قسم'
    }
  ];

  roles: { value: UserRole | ''; label: string }[] = [
    { value: '',           label: 'جميع الأدوار' },
    { value: 'applicant',  label: 'متقدم' },
    { value: 'judge',      label: 'محكّم' },
    { value: 'supervisor', label: 'مشرف' },
    { value: 'admin',      label: 'مدير نظام' }
  ];

  statuses = [
    { value: '',         label: 'جميع الحالات' },
    { value: 'active',   label: 'نشط' },
    { value: 'inactive', label: 'غير نشط' }
  ];

  private destroy$ = new Subject<void>();

  constructor(
    private authService: AuthService,
    private fb: FormBuilder
  ) {}

  ngOnInit(): void {
    this.filterForm = this.fb.group({
      search: [''],
      role: [''],
      status: ['']
    });

    this.filterForm.valueChanges
      .pipe(takeUntil(this.destroy$))
      .subscribe(() => this.applyClientFilters());

    this.initUserForm();

    this.loadStats();
    this.loadUsers();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  // =========================================================
  // User Form (modal)
  // =========================================================

  private initUserForm(): void {
    this.userForm = this.fb.group({
      email:       [''],
      username:    [''],
      fullName:    [''],
      password:    [''],
      phoneNumber: [''],
      NID:         [''],
      college:     [''],
      department:  [''],
      role:        ['applicant' as UserRole, Validators.required]
    });

    // تطبيق قواعد التحقق الأولية
    this.applyRoleValidators('applicant');

    // تنظيف المدخلات
    this.setupInputSanitizers();
  }

  /**
   * اختيار الدور من الكروت (في وضع الإضافة)
   */
  selectRole(role: UserRole): void {
    this.selectedRole = role;
    this.roleSelected = true;

    // إعادة تعيين النموذج مع الدور الجديد
    this.userForm.reset({
      email: '',
      username: '',
      fullName: '',
      password: '',
      phoneNumber: '',
      NID: '',
      college: '',
      department: '',
      role: role
    });

    this.showPassword = false;
    this.applyRoleValidators(role);
  }

  /**
   * الرجوع لاختيار الدور
   */
  changeRole(): void {
    this.roleSelected = false;
    this.selectedRole = 'applicant';
    this.showPassword = false;
    this.userForm.reset({
      email: '',
      username: '',
      fullName: '',
      password: '',
      phoneNumber: '',
      NID: '',
      college: '',
      department: '',
      role: 'applicant'
    });
    this.applyRoleValidators('applicant');
  }

  /**
   * إظهار/إخفاء كلمة المرور
   */
  togglePasswordVisibility(): void {
    this.showPassword = !this.showPassword;
  }

  /**
   * تطبيق قواعد التحقق حسب الدور المحدد
   */
  private applyRoleValidators(role: UserRole): void {
    const emailCtrl = this.userForm.get('email');
    const usernameCtrl = this.userForm.get('username');
    const fullNameCtrl = this.userForm.get('fullName');
    const passwordCtrl = this.userForm.get('password');
    const phoneCtrl = this.userForm.get('phoneNumber');
    const nidCtrl = this.userForm.get('NID');
    const collegeCtrl = this.userForm.get('college');
    const departmentCtrl = this.userForm.get('department');

    // إعادة تعيين جميع القواعد
    emailCtrl?.clearValidators();
    usernameCtrl?.clearValidators();
    fullNameCtrl?.clearValidators();
    passwordCtrl?.clearValidators();
    phoneCtrl?.clearValidators();
    nidCtrl?.clearValidators();
    collegeCtrl?.clearValidators();
    departmentCtrl?.clearValidators();

    // قواعد مشتركة لجميع الأدوار
    emailCtrl?.setValidators([
      Validators.required,
      Validators.email,
      this.universityEmailValidator()
    ]);
    passwordCtrl?.setValidators([
      Validators.required,
      Validators.minLength(6)
    ]);

    switch (role) {
      case 'judge':
        // للمحكم: email + password مطلوبين، الباقي اختياري
        phoneCtrl?.setValidators([Validators.pattern(/^(01)(0|1|2|5)[0-9]{8}$/)]);
        break;

      case 'supervisor':
        // للمشرف: email + password مطلوبين، الباقي اختياري
        phoneCtrl?.setValidators([Validators.pattern(/^(01)(0|1|2|5)[0-9]{8}$/)]);
        break;

      case 'admin':
        // للادمن: email + username + fullName + password + phoneNumber + NID مطلوبين
        // college + department غير مطلوبين
        usernameCtrl?.setValidators([Validators.required]);
        fullNameCtrl?.setValidators([Validators.required]);
        phoneCtrl?.setValidators([
          Validators.required,
          Validators.pattern(/^(01)(0|1|2|5)[0-9]{8}$/)
        ]);
        nidCtrl?.setValidators([
          Validators.required,
          Validators.pattern(/^\d{14}$/)
        ]);
        break;

      case 'applicant':
      default:
        // للمتقدم: جميع الحقول مطلوبة
        usernameCtrl?.setValidators([Validators.required]);
        fullNameCtrl?.setValidators([Validators.required]);
        phoneCtrl?.setValidators([
          Validators.required,
          Validators.pattern(/^(01)(0|1|2|5)[0-9]{8}$/)
        ]);
        nidCtrl?.setValidators([
          Validators.required,
          Validators.pattern(/^\d{14}$/)
        ]);
        collegeCtrl?.setValidators([Validators.required]);
        departmentCtrl?.setValidators([Validators.required]);
        break;
    }

    // تحديث الحالة
    Object.keys(this.userForm.controls).forEach((key) => {
      this.userForm.get(key)?.updateValueAndValidity({ emitEvent: false });
    });
  }

  /**
   * Validator مخصص للتحقق من البريد الإلكتروني الجامعي
   */
  private universityEmailValidator() {
    return (control: AbstractControl): { [key: string]: any } | null => {
      if (!control.value) return null;

      const email = control.value.toLowerCase();
      const isValidDomain = email.endsWith('@svu.edu.eg') || email.endsWith('@svnu.edu.eg');

      return isValidDomain ? null : { invalidUniversityEmail: true };
    };
  }

  /**
   * تحديد أرقام فقط + الحد الأقصى للطول
   */
  private setupInputSanitizers(): void {
    // رقم الهاتف
    const phoneCtrl = this.userForm.get('phoneNumber');
    phoneCtrl?.valueChanges
      .pipe(takeUntil(this.destroy$))
      .subscribe((value: string) => {
        if (value == null) return;
        const cleaned = String(value).replace(/\D/g, '').slice(0, 11);
        if (cleaned !== value) {
          phoneCtrl.setValue(cleaned, { emitEvent: false });
        }
      });

    // الرقم القومي
    const nidCtrl = this.userForm.get('NID');
    nidCtrl?.valueChanges
      .pipe(takeUntil(this.destroy$))
      .subscribe((value: string) => {
        if (value == null) return;
        const cleaned = String(value).replace(/\D/g, '').slice(0, 14);
        if (cleaned !== value) {
          nidCtrl.setValue(cleaned, { emitEvent: false });
        }
      });
  }

  // =========================================================
  // Load from server
  // =========================================================

  loadUsers(): void {
    this.isLoading = true;
    this.errorMessage = '';

    const role = this.filterForm.value.role || undefined;

    this.authService
      .getAllUsers(this.page, this.limit, role)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (response) => {
          this.allUsers = response.users;
          this.total = response.total;
          this.pages = response.pages;
          this.isLoading = false;
          this.applyClientFilters();
        },
        error: (err) => {
          this.errorMessage = err.message || 'فشل تحميل المستخدمين';
          this.isLoading = false;
        }
      });
  }

  loadStats(): void {
    this.authService
      .getUserStats()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (response) => (this.stats = response.data),
        error: () => {}
      });
  }

  // =========================================================
  // Client-side filters
  // =========================================================

  private applyClientFilters(): void {
    const { search, status } = this.filterForm.value;

    this.filteredUsers = this.allUsers.filter((user) => {
      if (status === 'active' && !user.isActive) return false;
      if (status === 'inactive' && user.isActive) return false;

      if (search && search.trim()) {
        const term = search.trim().toLowerCase();
        const haystack = [user.fullName, user.username, user.email]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();

        if (!haystack.includes(term)) return false;
      }

      return true;
    });
  }

  // =========================================================
  // Filter handlers
  // =========================================================

  onRoleChange(role: UserRole | ''): void {
    this.filterForm.patchValue({ role });
    this.page = 1;
    this.loadUsers();
  }

  onStatusChange(status: string): void {
    this.filterForm.patchValue({ status });
  }

  onSearchInput(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.filterForm.patchValue({ search: value });
  }

  resetFilters(): void {
    this.filterForm.reset({ search: '', role: '', status: '' });
    this.page = 1;
    this.loadUsers();
  }

  filterByRole(role: UserRole): void {
    this.filterForm.patchValue({ role });
    this.page = 1;
    this.loadUsers();
  }

  filterByStatus(status: 'active' | 'inactive'): void {
    this.filterForm.patchValue({ status });
    this.applyClientFilters();
  }

  // =========================================================
  // Pagination
  // =========================================================

  goToPage(page: number): void {
    if (page < 1 || page > this.pages || page === this.page) return;
    this.page = page;
    this.loadUsers();
  }

  nextPage(): void { this.goToPage(this.page + 1); }
  prevPage(): void { this.goToPage(this.page - 1); }

  get pagesArray(): number[] {
    return Array.from({ length: this.pages }, (_, i) => i + 1);
  }

  // =========================================================
  // Modal: open / close
  // =========================================================

  openCreateModal(): void {
    this.modalMode = 'create';
    this.modalTitle = 'إضافة مستخدم جديد';
    this.selectedUser = null;
    this.modalErrorMessage = '';

    // في وضع الإضافة: نبدأ بدون دور محدد
    this.roleSelected = false;
    this.selectedRole = 'applicant';
    this.showPassword = false;

    this.userForm.reset({
      email: '',
      username: '',
      fullName: '',
      password: '',
      phoneNumber: '',
      NID: '',
      college: '',
      department: '',
      role: 'applicant'
    });

    this.applyRoleValidators('applicant');
  }

  openEditModal(user: User): void {
    this.modalMode = 'edit';
    this.modalTitle = 'تعديل بيانات المستخدم';
    this.selectedUser = user;
    this.modalErrorMessage = '';

    // في وضع التعديل: الدور محدد مسبقاً
    this.roleSelected = true;
    this.selectedRole = user.role;
    this.showPassword = false;

    this.userForm.reset({
      email:       user.email || '',
      username:    user.username || '',
      fullName:    user.fullName || '',
      password:    '',
      phoneNumber: user.phoneNumber || '',
      NID:         user.NID || '',
      college:     user.college || '',
      department:  user.department || '',
      role:        user.role
    });

    // كلمة المرور اختيارية في وضع التعديل
    this.applyRoleValidators(user.role);
    this.userForm.get('password')?.setValidators([Validators.minLength(6)]);
    this.userForm.get('password')?.updateValueAndValidity({ emitEvent: false });
  }

  openViewModal(user: User): void {
    this.modalMode = 'view';
    this.modalTitle = 'عرض بيانات المستخدم';
    this.selectedUser = user;
    this.modalErrorMessage = '';
    this.showPassword = false;

    this.userForm.reset({
      email:       user.email || '',
      username:    user.username || '',
      fullName:    user.fullName || '',
      password:    '',
      phoneNumber: user.phoneNumber || '',
      NID:         user.NID || '',
      college:     user.college || '',
      department:  user.department || '',
      role:        user.role
    });
  }

  closeModal(): void {
    this.modalMode = null;
    this.selectedUser = null;
    this.modalErrorMessage = '';
    this.isSaving = false;
    this.roleSelected = false;
    this.showPassword = false;
  }

  // =========================================================
  // Modal: save (create / edit)
  // =========================================================

  saveUser(): void {
    if (this.modalMode === 'view') return;

    if (this.userForm.invalid) {
      this.userForm.markAllAsTouched();
      return;
    }

    const v = this.userForm.value;
    this.isSaving = true;
    this.modalErrorMessage = '';

    if (this.modalMode === 'create') {
      this.createUserByRole(v);
    } else if (this.modalMode === 'edit' && this.selectedUser) {
      this.updateUser(this.selectedUser.id, v);
    }
  }

  private createUserByRole(v: any): void {
    const base: any = {
      username:    v.username || v.email.split('@')[0],
      email:       v.email,
      password:    v.password,
      fullName:    v.fullName || undefined,
      phoneNumber: v.phoneNumber || undefined,
      NID:         v.NID || undefined
    };

    let request$;

    switch (v.role) {
      case 'admin':
        request$ = this.authService.createAdmin(base);
        break;
      case 'supervisor':
        request$ = this.authService.createSupervisor(base);
        break;
      case 'judge':
        request$ = this.authService.createJudge({
          ...base,
          college:    v.college || undefined,
          department: v.department || undefined
        });
        break;
      case 'applicant':
      default:
        request$ = this.authService.createApplicant({
          ...base,
          college:    v.college || undefined,
          department: v.department || undefined
        });
        break;
    }

    request$.pipe(takeUntil(this.destroy$)).subscribe({
      next: () => {
        this.isSaving = false;
        this.closeModal();
        this.showSuccess('تم إضافة المستخدم بنجاح');
        this.loadUsers();
        this.loadStats();
      },
      error: (err) => {
        this.isSaving = false;
        this.modalErrorMessage = err.message || 'فشل إضافة المستخدم';
      }
    });
  }

  private updateUser(userId: string, v: any): void {
    const payload: any = {
      username:    v.username || undefined,
      fullName:    v.fullName || undefined,
      phoneNumber: v.phoneNumber || undefined,
      NID:         v.NID || undefined,
      college:     v.college || undefined,
      department:  v.department || undefined,
      role:        v.role
    };

    if (v.password && v.password.trim().length >= 6) {
      payload.password = v.password;
    }

    this.authService.updateUser(userId, payload)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: () => {
          this.isSaving = false;
          this.closeModal();
          this.showSuccess('تم تعديل المستخدم بنجاح');
          this.loadUsers();
          this.loadStats();
        },
        error: (err) => {
          this.isSaving = false;
          this.modalErrorMessage = err.message || 'فشل تعديل المستخدم';
        }
      });
  }

  // =========================================================
  // Row actions
  // =========================================================

  viewUser(user: User): void {
    this.openViewModal(user);
  }

  editUser(user: User): void {
    this.openEditModal(user);
  }

  toggleUserStatus(user: User): void {
    const name = user.fullName || user.username || user.email;
    const newStatus = !user.isActive;
    const actionText = newStatus ? 'تفعيل' : 'تعطيل';

    this.openConfirm({
      title: `${actionText} المستخدم`,
      message: `هل أنت متأكد من ${actionText} المستخدم "${name}"؟`,
      confirmText: actionText,
      type: newStatus ? 'success' : 'danger',
      onConfirm: () => this.executeToggleStatus(user, newStatus, actionText)
    });
  }

  private executeToggleStatus(user: User, newStatus: boolean, actionText: string): void {
    this.confirmState.loading = true;

    this.authService.updateUser(user.id, { isActive: newStatus })
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (response) => {
          this.closeConfirm();

          if (response.user) {
            const idx = this.allUsers.findIndex(u => u.id === user.id);
            if (idx !== -1) {
              this.allUsers[idx] = { ...this.allUsers[idx], ...response.user };
              this.applyClientFilters();
            }
          } else {
            this.loadUsers();
          }

          this.showSuccess(`تم ${actionText} المستخدم بنجاح`);
          this.loadStats();
        },
        error: (err) => {
          this.closeConfirm();
          this.errorMessage = err.message || `فشل ${actionText} المستخدم`;
        }
      });
  }

  // =========================================================
  // Confirm Modal
  // =========================================================

  private openConfirm(config: Partial<ConfirmState>): void {
    this.confirmState = {
      visible: true,
      title: 'تأكيد الإجراء',
      message: '',
      confirmText: 'تأكيد',
      type: 'danger',
      loading: false,
      onConfirm: null,
      ...config
    };
  }

  cancelConfirm(): void {
    if (this.confirmState.loading) return;
    this.confirmState.visible = false;
    this.confirmState.onConfirm = null;
  }

  private closeConfirm(): void {
    this.confirmState.visible = false;
    this.confirmState.loading = false;
    this.confirmState.onConfirm = null;
  }

  // =========================================================
  // Helpers
  // =========================================================

  getRoleLabel(role: UserRole): string {
    const map: Record<UserRole, string> = {
      applicant:  'متقدم',
      judge:      'محكّم',
      supervisor: 'مشرف',
      admin:      'مدير نظام'
    };
    return map[role] || role;
  }

  getRoleClass(role: UserRole): string {
    return `role-${role}`;
  }

  /** تحذير "الحقل مطلوب" — يظهر فقط لو الحقل فاضي وتم لمسه */
  isFieldRequired(field: string): boolean {
    const ctrl = this.userForm.get(field);
    if (!ctrl || !ctrl.touched) return false;
    return ctrl.hasError('required');
  }

  /** تحذير "القيمة غير صحيحة" — يظهر فقط لو الحقل فيه قيمة وتم لمسه */
  isFieldFormatInvalid(field: string): boolean {
    const ctrl = this.userForm.get(field);
    if (!ctrl || !ctrl.touched) return false;

    const value = ctrl.value;
    if (value === null || value === undefined || value === '') return false;

    return ctrl.hasError('pattern')
        || ctrl.hasError('email')
        || ctrl.hasError('invalidUniversityEmail')
        || ctrl.hasError('minlength')
        || ctrl.hasError('maxlength');
  }

  /** التحقق من خطأ البريد الجامعي */
  isUniversityEmailInvalid(field: string): boolean {
    const ctrl = this.userForm.get(field);
    if (!ctrl || !ctrl.touched) return false;
    return ctrl.hasError('invalidUniversityEmail');
  }

  /** هل الحقل مطلوب حسب الدور الحالي؟ */
  isFieldRequiredByRole(field: string): boolean {
    const ctrl = this.userForm.get(field);
    return ctrl?.hasError('required') ?? false;
  }

  private showSuccess(message: string): void {
    this.successMessage = message;
    setTimeout(() => (this.successMessage = ''), 3000);
  }

  trackByUserId(_: number, user: User): string {
    return user.id;
  }
}
