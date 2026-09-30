import { Component, OnInit, OnDestroy } from '@angular/core';
import { FormBuilder, FormGroup, Validators, AbstractControl } from '@angular/forms';
import { Subject, takeUntil, forkJoin } from 'rxjs';
import { AuthService } from '../../../core/services/auth.service';
import { User, UserRole, UserStats } from '../../../core/models/auth';
import { getComponentErrorMessage } from '../../../core/utils/error-presentation';
import { ServerFieldErrorState } from '../../../core/utils/server-field-error-state';

type ModalMode = 'create' | 'edit' | 'view' | null;
type TabValue = 'all' | 'applicant' | 'judge' | 'active' | 'inactive';

interface ConfirmState {
  visible: boolean;
  title: string;
  message: string;
  confirmText: string;
  type: 'danger' | 'success';
  loading: boolean;
  onConfirm: (() => void) | null;
}

interface TabItem {
  value: TabValue;
  label: string;
  icon: string;
  count: number;
  category: 'role' | 'status';
}

@Component({
  selector: 'app-sv-user-management',
  templateUrl: './sv-user-management.component.html',
  styleUrls: ['./sv-user-management.component.css']
})
export class SVUserManagementComponent implements OnInit, OnDestroy {

  // ✅ الأدوار المسموح للمشرف برؤيتها/التعامل معها فقط
  private readonly ALLOWED_ROLES: UserRole[] = ['applicant', 'judge'];

  // Data
  allUsers: User[] = [];
  filteredUsers: User[] = [];
  stats: UserStats | null = null;

  // ✅ إجمالي المتقدمين + المحكّمين (اللي المشرف مسموح له بيهم)
  get totalAllowedUsers(): number {
    if (!this.stats) return 0;
    return (this.stats.usersByRole?.applicants || 0)
         + (this.stats.usersByRole?.judges || 0);
  }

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

  // ✅ Tabs — يبدأ على "الإجمالي" كافتراضي
  activeTab: TabValue = 'all';

  roleTabs: TabItem[] = [
    { value: 'applicant', label: 'المتقدمون', icon: 'fa-user-graduate', count: 0, category: 'role' },
    { value: 'judge',     label: 'المحكّمون', icon: 'fa-gavel',         count: 0, category: 'role' }
  ];

  statusTabs: TabItem[] = [
    { value: 'active',   label: 'نشط',      icon: 'fa-user-check', count: 0, category: 'status' },
    { value: 'inactive', label: 'غير نشط',  icon: 'fa-user-slash', count: 0, category: 'status' }
  ];

  // Modal
  modalMode: ModalMode = null;
  modalTitle = '';
  selectedUser: User | null = null;
  userForm!: FormGroup;
  modalErrorMessage = '';
  /** أخطاء الـbackend على الحقول — بتظهر inline تحت كل حقل */
  readonly serverErrors = new ServerFieldErrorState();

  // Role Selection
  selectedRole: UserRole = 'applicant';
  roleSelected = false;

  // Password
  showPassword = false;

  // Confirm
  confirmState: ConfirmState = {
    visible: false,
    title: '',
    message: '',
    confirmText: 'تأكيد',
    type: 'danger',
    loading: false,
    onConfirm: null
  };

  // ✅ الأدوار المسموح للمشرف بإنشائها فقط
  createRoles: { value: UserRole; label: string; icon: string; desc: string }[] = [
    { value: 'applicant', label: 'متقدم', icon: 'fa-user-graduate', desc: 'جميع البيانات مطلوبة' },
    { value: 'judge',     label: 'محكّم', icon: 'fa-gavel',         desc: 'جميع البيانات مطلوبة' }
  ];

  private destroy$ = new Subject<void>();

  constructor(
    private authService: AuthService,
    private fb: FormBuilder
  ) {}

  ngOnInit(): void {
    this.filterForm = this.fb.group({
      search: [''],
      role: [''],            // ✅ يبدأ فاضي (الإجمالي)
      status: ['']
    });

    this.filterForm.valueChanges
      .pipe(takeUntil(this.destroy$))
      .subscribe(() => this.applyClientFilters());

    this.initUserForm();
    this.loadStats();
    this.loadAllAllowedUsers();   // ✅ يبدأ بتحميل الإجمالي
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  // =========================================================
  // Permissions Helpers
  // =========================================================

  /** ✅ هل الدور ده مسموح للمشرف؟ */
  private isAllowedRole(role: UserRole): boolean {
    return this.ALLOWED_ROLES.includes(role);
  }

  canViewUser(user: User): boolean {
    return this.isAllowedRole(user.role);
  }

  canCreateRole(role: UserRole): boolean {
    return this.isAllowedRole(role);
  }

  canEditUser(user: User): boolean {
    return this.isAllowedRole(user.role);
  }

  canToggleUser(user: User): boolean {
    return this.isAllowedRole(user.role);
  }

  canDeleteUser(user: User): boolean {
    return this.isAllowedRole(user.role);
  }

  // =========================================================
  // Tabs
  // =========================================================

  switchTab(value: TabValue): void {
    if (this.activeTab === value) return;
    this.activeTab = value;

    if (value === 'all') {
      this.showAllAllowed();
      return;
    }

    const isRoleTab   = ['applicant', 'judge'].includes(value);
    const isStatusTab = ['active', 'inactive'].includes(value);

    if (isRoleTab) {
      this.filterForm.patchValue(
        { role: value, status: '' },
        { emitEvent: false }
      );
      this.page = 1;
      this.loadUsers();
    } else if (isStatusTab) {
      // لو الفلتر الحالي مش دور مسموح، خليه applicant تلقائي
      const currentRole = this.filterForm.value.role;
      if (!this.ALLOWED_ROLES.includes(currentRole)) {
        this.filterForm.patchValue({ role: 'applicant' }, { emitEvent: false });
      }
      this.filterForm.patchValue({ status: value }, { emitEvent: false });
      this.applyClientFilters();
    }
  }

  private updateTabCounts(): void {
    if (!this.stats) return;

    this.roleTabs = this.roleTabs.map((tab) => {
      let count = 0;
      switch (tab.value) {
        case 'applicant':  count = this.stats!.usersByRole.applicants; break;
        case 'judge':      count = this.stats!.usersByRole.judges;     break;
      }
      return { ...tab, count };
    });

    this.statusTabs = this.statusTabs.map((tab) => {
      let count = 0;
      switch (tab.value) {
        case 'active':   count = this.stats!.usersByStatus.active;   break;
        case 'inactive': count = this.stats!.usersByStatus.inactive; break;
      }
      return { ...tab, count };
    });
  }

  // =========================================================
  // User Form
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

    this.applyRoleValidators('applicant');
    this.setupInputSanitizers();
  }

  selectRole(role: UserRole): void {
    if (!this.canCreateRole(role)) return;

    this.selectedRole = role;
    this.roleSelected = true;
    // تبديل الدور بيمسح الـform، فأي خطأ باقٍ من الدور القديم مالوش معنى
    this.serverErrors.clearAll();

    this.userForm.reset({
      email: '', username: '', fullName: '', password: '',
      phoneNumber: '', NID: '', college: '', department: '',
      role
    });

    this.showPassword = false;
    this.applyRoleValidators(role);
  }

  changeRole(): void {
    this.roleSelected = false;
    this.selectedRole = 'applicant';
    this.showPassword = false;
    this.serverErrors.clearAll();
    this.userForm.reset({
      email: '', username: '', fullName: '', password: '',
      phoneNumber: '', NID: '', college: '', department: '',
      role: 'applicant'
    });
    this.applyRoleValidators('applicant');
  }

  togglePasswordVisibility(): void {
    this.showPassword = !this.showPassword;
  }

  /**
   * ✅ المشرف يتعامل فقط مع applicant و judge
   * والاثنان يتطلبان جميع البيانات (اسم، بريد، كلمة مرور، هاتف، رقم قومي، كلية، قسم)
   */
  private applyRoleValidators(role: UserRole): void {
    const emailCtrl      = this.userForm.get('email');
    const usernameCtrl   = this.userForm.get('username');
    const fullNameCtrl   = this.userForm.get('fullName');
    const passwordCtrl   = this.userForm.get('password');
    const phoneCtrl      = this.userForm.get('phoneNumber');
    const nidCtrl        = this.userForm.get('NID');
    const collegeCtrl    = this.userForm.get('college');
    const departmentCtrl = this.userForm.get('department');

    [emailCtrl, usernameCtrl, fullNameCtrl, passwordCtrl, phoneCtrl,
     nidCtrl, collegeCtrl, departmentCtrl].forEach(c => c?.clearValidators());

    emailCtrl?.setValidators([
      Validators.required,
      Validators.email,
      this.universityEmailValidator()
    ]);
    passwordCtrl?.setValidators([
      Validators.required,
      Validators.minLength(6)
    ]);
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

    Object.keys(this.userForm.controls).forEach((key) => {
      this.userForm.get(key)?.updateValueAndValidity({ emitEvent: false });
    });
  }

  private universityEmailValidator() {
    return (control: AbstractControl): { [key: string]: any } | null => {
      if (!control.value) return null;
      const email = control.value.toLowerCase();
      const ok = email.endsWith('@svu.edu.eg') || email.endsWith('@svnu.edu.eg');
      return ok ? null : { invalidUniversityEmail: true };
    };
  }

  private setupInputSanitizers(): void {
    const phoneCtrl = this.userForm.get('phoneNumber');
    phoneCtrl?.valueChanges
      .pipe(takeUntil(this.destroy$))
      .subscribe((value: string) => {
        if (value == null) return;
        const cleaned = String(value).replace(/\D/g, '').slice(0, 11);
        if (cleaned !== value) phoneCtrl.setValue(cleaned, { emitEvent: false });
      });

    const nidCtrl = this.userForm.get('NID');
    nidCtrl?.valueChanges
      .pipe(takeUntil(this.destroy$))
      .subscribe((value: string) => {
        if (value == null) return;
        const cleaned = String(value).replace(/\D/g, '').slice(0, 14);
        if (cleaned !== value) nidCtrl.setValue(cleaned, { emitEvent: false });
      });
  }

  // =========================================================
  // Load
  // =========================================================

  loadUsers(): void {
    this.isLoading = true;
    this.errorMessage = '';

    // ✅ لو الفلتر فاضي على الدور → نجيب كل الأدوار المسموحة
    const filterRole = this.filterForm.value.role;
    if (!filterRole || !this.ALLOWED_ROLES.includes(filterRole)) {
      this.loadAllAllowedUsers();
      return;
    }

    const role = filterRole;

    this.authService
      .getAllUsers(this.page, this.limit, role)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (response) => {
          // ✅ حماية إضافية: نستبعد أي مستخدم بدور غير مسموح
          this.allUsers = (response.users || []).filter(u => this.isAllowedRole(u.role));
          this.total = response.total;
          this.pages = response.pages;
          this.isLoading = false;
          this.applyClientFilters();
        },
        error: (err) => {
          this.errorMessage = getComponentErrorMessage(err, 'فشل تحميل المستخدمين');
          this.isLoading = false;
        }
      });
  }

  /**
   * ✅ تحميل المستخدمين من دورين مسموحين (applicant + judge) بالتوازي
   * يُستخدم عند عرض "الإجمالي"
   */
  private loadAllAllowedUsers(): void {
    this.isLoading = true;
    this.errorMessage = '';

    forkJoin({
      applicants: this.authService.getAllUsers(1, 1000, 'applicant'),
      judges:     this.authService.getAllUsers(1, 1000, 'judge')
    })
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: ({ applicants, judges }) => {
          const merged = [
            ...(applicants.users || []).filter(u => this.isAllowedRole(u.role)),
            ...(judges.users || []).filter(u => this.isAllowedRole(u.role))
          ];

          this.allUsers = merged;
          this.total = merged.length;
          this.pages = 1;
          this.page = 1;
          this.isLoading = false;
          this.applyClientFilters();
        },
        error: (err) => {
          this.errorMessage = getComponentErrorMessage(err, 'فشل تحميل المستخدمين');
          this.isLoading = false;
        }
      });
  }

  loadStats(): void {
    this.authService
      .getUserStats()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (response) => {
          this.stats = response.data;
          this.updateTabCounts();
        },
        error: () => {}
      });
  }

  // =========================================================
  // Filters
  // =========================================================

  private applyClientFilters(): void {
    const { search, role, status } = this.filterForm.value;

    this.filteredUsers = this.allUsers.filter((user) => {
      // ✅ فلترة إجبارية بالأدوار المسموحة
      if (!this.isAllowedRole(user.role)) return false;

      // ✅ فلترة بالدور المختار (لو موجود)
      if (role && user.role !== role) return false;

      // فلترة بالحالة
      if (status === 'active' && !user.isActive) return false;
      if (status === 'inactive' && user.isActive) return false;

      // فلترة بالبحث
      if (search && search.trim()) {
        const term = search.trim().toLowerCase();
        const haystack = [user.fullName, user.username, user.email]
          .filter(Boolean).join(' ').toLowerCase();
        if (!haystack.includes(term)) return false;
      }

      return true;
    });
  }

  onSearchInput(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.filterForm.patchValue({ search: value });
  }

  resetFilters(): void {
    // ✅ إعادة التعيين ترجع على "الإجمالي"
    this.activeTab = 'all';
    this.filterForm.reset({ search: '', role: '', status: '' });
    this.page = 1;
    this.loadAllAllowedUsers();
  }

  filterByRole(role: UserRole): void {
    if (!this.isAllowedRole(role)) return;
    this.activeTab = role as TabValue;
    this.filterForm.patchValue({ role, status: '' }, { emitEvent: false });
    this.page = 1;
    this.loadUsers();
  }

  filterByStatus(status: 'active' | 'inactive'): void {
    this.activeTab = status;
    const currentRole = this.filterForm.value.role;
    if (!this.ALLOWED_ROLES.includes(currentRole)) {
      this.filterForm.patchValue({ role: 'applicant' }, { emitEvent: false });
    }
    this.filterForm.patchValue({ status }, { emitEvent: false });
    this.applyClientFilters();
  }

  /** ✅ عرض كل الأدوار المسموحة (متقدمون + محكّمون) */
  showAllAllowed(): void {
    this.activeTab = 'all';
    this.filterForm.patchValue(
      { role: '', status: '', search: '' },
      { emitEvent: false }
    );
    this.page = 1;
    this.loadAllAllowedUsers();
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
  // Modal
  // =========================================================

  openCreateModal(): void {
    this.modalMode = 'create';
    this.modalTitle = 'إضافة مستخدم جديد';
    this.selectedUser = null;
    this.modalErrorMessage = '';
    this.serverErrors.clearAll();
    this.roleSelected = false;
    this.selectedRole = 'applicant';
    this.showPassword = false;

    this.userForm.reset({
      email: '', username: '', fullName: '', password: '',
      phoneNumber: '', NID: '', college: '', department: '',
      role: 'applicant'
    });

    this.applyRoleValidators('applicant');
  }

  openEditModal(user: User): void {
    if (!this.canEditUser(user)) {
      this.errorMessage = 'لا تملك صلاحية تعديل هذا المستخدم';
      return;
    }

    this.modalMode = 'edit';
    this.modalTitle = 'تعديل بيانات المستخدم';
    this.selectedUser = user;
    this.modalErrorMessage = '';
    this.serverErrors.clearAll();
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

    this.applyRoleValidators(user.role);

    // في التعديل كلمة المرور اختيارية
    this.userForm.get('password')?.setValidators([Validators.minLength(6)]);
    this.userForm.get('password')?.updateValueAndValidity({ emitEvent: false });
  }

  openViewModal(user: User): void {
    if (!this.canViewUser(user)) return;

    this.modalMode = 'view';
    this.modalTitle = 'عرض بيانات المستخدم';
    this.selectedUser = user;
    this.modalErrorMessage = '';
    this.serverErrors.clearAll();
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
    this.serverErrors.clearAll();
    this.isSaving = false;
    this.roleSelected = false;
    this.showPassword = false;
  }

  // =========================================================
  // Save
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
    if (!this.canCreateRole(v.role)) {
      this.isSaving = false;
      this.modalErrorMessage = 'لا تملك صلاحية إنشاء هذا النوع من المستخدمين';
      return;
    }

    const base: any = {
      username: v.username?.trim() || v.email.split('@')[0],
      email:    v.email.trim(),
      password: v.password
    };

    if (v.fullName?.trim())    base.fullName    = v.fullName.trim();
    if (v.phoneNumber?.trim()) base.phoneNumber = v.phoneNumber.trim();
    if (v.NID?.trim())         base.NID         = v.NID.trim();
    if (v.college?.trim())     base.college     = v.college.trim();
    if (v.department?.trim())  base.department  = v.department.trim();

    let request$;

    switch (v.role) {
      case 'judge':
        request$ = this.authService.createJudge(base);
        break;
      case 'applicant':
      default:
        request$ = this.authService.createApplicant(base);
        break;
    }

    request$.pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.isSaving = false;
        this.closeModal();
        this.showSuccess(res?.message || 'تم إضافة المستخدم بنجاح');
        this.refreshCurrentView();
        this.loadStats();
      },
      error: (err) => {
        this.isSaving = false;
        this.modalErrorMessage = this.serverErrors.apply(err, 'فشل إضافة المستخدم');
      }
    });
  }

  private updateUser(userId: string, v: any): void {
    // ✅ حماية إضافية
    if (!this.canEditUser(this.selectedUser!)) {
      this.isSaving = false;
      this.modalErrorMessage = 'لا تملك صلاحية تعديل هذا المستخدم';
      return;
    }

    const payload: any = { role: v.role };

    if (v.username?.trim())    payload.username    = v.username.trim();
    if (v.fullName?.trim())    payload.fullName    = v.fullName.trim();
    if (v.phoneNumber?.trim()) payload.phoneNumber = v.phoneNumber.trim();
    if (v.NID?.trim())         payload.NID         = v.NID.trim();
    if (v.college?.trim())     payload.college     = v.college.trim();
    if (v.department?.trim())  payload.department  = v.department.trim();

    if (v.password && v.password.trim().length >= 6) {
      payload.password = v.password;
    }

    this.authService.updateUser(userId, payload)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          this.isSaving = false;
          this.closeModal();
          this.showSuccess(res?.message || 'تم تعديل المستخدم بنجاح');
          this.refreshCurrentView();
          this.loadStats();
        },
        error: (err) => {
          this.isSaving = false;
          this.modalErrorMessage = this.serverErrors.apply(err, 'فشل تعديل المستخدم');
        }
      });
  }

  // =========================================================
  // Row actions
  // =========================================================

  viewUser(user: User): void {
    if (!this.canViewUser(user)) return;
    this.openViewModal(user);
  }

  editUser(user: User): void {
    if (!this.canEditUser(user)) return;
    this.openEditModal(user);
  }

  deleteUser(user: User): void {
    if (!this.canDeleteUser(user)) {
      this.errorMessage = 'لا تملك صلاحية حذف هذا المستخدم';
      return;
    }

    const name = user.fullName || user.username || user.email;

    this.openConfirm({
      title: 'حذف المستخدم',
      message: `هل أنت متأكد من حذف المستخدم "${name}"؟ لا يمكن التراجع عن هذا الإجراء.`,
      confirmText: 'حذف',
      type: 'danger',
      onConfirm: () => this.executeDeleteUser(user)
    });
  }

  private executeDeleteUser(user: User): void {
    if (!this.canDeleteUser(user)) {
      this.closeConfirm();
      this.errorMessage = 'لا تملك صلاحية حذف هذا المستخدم';
      return;
    }

    this.confirmState.loading = true;

    this.authService.deleteUser(user.id)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          this.closeConfirm();
          this.showSuccess(res?.message || 'تم حذف المستخدم بنجاح');
          this.refreshCurrentView();
          this.loadStats();
        },
        error: (err) => {
          this.closeConfirm();
          this.errorMessage = getComponentErrorMessage(err, 'فشل حذف المستخدم');
        }
      });
  }

  toggleUserStatus(user: User): void {
    if (!this.canToggleUser(user)) {
      this.errorMessage = 'لا تملك صلاحية تغيير حالة هذا المستخدم';
      return;
    }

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
    if (!this.canToggleUser(user)) {
      this.closeConfirm();
      this.errorMessage = 'لا تملك صلاحية تغيير حالة هذا المستخدم';
      return;
    }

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
            this.refreshCurrentView();
          }

          this.showSuccess(
            response?.message || `تم ${actionText} المستخدم بنجاح`
          );
          this.loadStats();
        },
        error: (err) => {
          this.closeConfirm();
          this.errorMessage = getComponentErrorMessage(err, `فشل ${actionText} المستخدم`);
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

  /**
   * ✅ إعادة تحميل العرض الحالي حسب التبويب النشط
   * (بعد الإضافة/التعديل/الحذف/التفعيل)
   */
  private refreshCurrentView(): void {
    if (this.activeTab === 'all') {
      this.loadAllAllowedUsers();
    } else {
      this.loadUsers();
    }
  }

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

  isFieldRequiredByRole(field: string): boolean {
    const ctrl = this.userForm.get(field);
    return ctrl?.hasError('required') ?? false;
  }

  // =========================================================
  // Field errors — رسالة واحدة لكل حقل
  // =========================================================

  /** رسايل الـclient لكل حقل، بالترتيب اللي بنفحص بيه. */
  private static readonly CLIENT_MESSAGES: Record<string, Record<string, string>> = {
    email: {
      required: 'البريد الإلكتروني مطلوب',
      email: 'بريد إلكتروني غير صحيح',
      invalidUniversityEmail: 'يجب أن ينتهي البريد بـ @svu.edu.eg أو @svnu.edu.eg',
    },
    password: {
      required: 'كلمة المرور مطلوبة',
      minlength: 'كلمة المرور 6 أحرف على الأقل',
    },
    username: { required: 'اسم المستخدم مطلوب' },
    fullName: { required: 'الاسم الكامل مطلوب' },
    phoneNumber: {
      required: 'رقم الهاتف مطلوب',
      pattern: 'رقم الهاتف يجب أن يكون 11 رقم ويبدأ بـ 010 أو 011 أو 012 أو 015',
    },
    NID: {
      required: 'الرقم القومي مطلوب',
      pattern: 'الرقم القومي يجب أن يكون 14 رقم بالضبط',
    },
    college: { required: 'الكلية مطلوبة' },
    department: { required: 'القسم مطلوب' },
    role: { required: 'الدور مطلوب' },
  };

  /**
   * الرسالة اللي بتظهر تحت الحقل: خطأ الـbackend الأول (هو الأدق)،
   * وبعده خطأ الـclient لو الـbackend مدافيش حاجة.
   *
   * كمان بنستخدمها للـred border عشان يبقى لكل حقل رسالة واحدة
   * بدل عدة عناصر `<small>` شرطية متلخبطة.
   */
  fieldError(field: string): string {
    const serverError = this.serverErrors.message(field);
    if (serverError) return serverError;

    const ctrl = this.userForm.get(field);
    if (!ctrl || !ctrl.touched) return '';

    const messages = SVUserManagementComponent.CLIENT_MESSAGES[field];
    if (!messages) return '';

    for (const key of Object.keys(messages)) {
      if (ctrl.hasError(key)) return messages[key];
    }
    return '';
  }

  /** المستخدم عدّل الحقل → الخطأ يتحمل على طول */
  onFieldInput(field: string): void {
    this.serverErrors.clear(field);
  }

  /** الحقل عنده خطأ معروض (باك اند أو client) → يستخدم للـred border */
  isFieldInvalid(field: string): boolean {
    return !!this.fieldError(field);
  }

  shouldShowCollegeAndDepartment(): boolean {
    if (!this.selectedUser) return false;
    return this.selectedUser.role !== 'admin';
  }

  private showSuccess(message: string): void {
    this.successMessage = message;
    setTimeout(() => (this.successMessage = ''), 3000);
  }

  trackByUserId(_: number, user: User): string {
    return user.id;
  }
}
