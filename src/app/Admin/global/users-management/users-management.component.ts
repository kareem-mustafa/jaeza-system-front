import { Component, OnInit, OnDestroy, inject } from '@angular/core';
import { FormBuilder, FormGroup, Validators, AbstractControl } from '@angular/forms';
import { Subject, takeUntil } from 'rxjs';
import { AuthService } from '../../../core/services/auth.service';
import { NotificationService } from '../../../core/services/notification.service';
import { CollegeDepartmentService } from '../../../core/services/college-department.service';
import { User, UserRole, UserStats, SCIENTIFIC_DEGREES } from '../../../core/models/auth';
import {
  CollegeWithDepartments,
  Department,
  University,
  academicId,
  academicTitle,
} from '../../../core/models/college-department';
import { getComponentErrorMessage } from '../../../core/utils/error-presentation';
import { ServerFieldErrorState } from '../../../core/utils/server-field-error-state';

type ModalMode = 'create' | 'edit' | 'view' | null;

/** التبويب النشط: إما دور أو حالة */
type TabValue = UserRole | 'all' | 'active' | 'inactive';

interface ConfirmState {
  visible: boolean;
  title: string;
  message: string;
  /** إيميل المستخدم المعني بالإجراء (بيظهر كبطاقة في نافذة التأكيد) */
  subtitle: string;
  /** اسم المستخدم المعني بالإجراء (اختياري، جنب الإيميل) */
  targetName?: string;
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
  private _errorMessage = '';

  get errorMessage(): string {
    return this._errorMessage;
  }

  set errorMessage(value: string) {
    this._errorMessage = value;
    if (value) {
      this.notificationService.showError(value, value);
    }
  }

  // Filters
  filterForm!: FormGroup;

  // ============ Tabs Navigation ============
  activeTab: TabValue = 'all';

  roleTabs: TabItem[] = [
    { value: 'all',        label: 'الكل',         icon: 'fa-users',              count: 0, category: 'role' },
    { value: 'admin',      label: 'مديرو النظام', icon: 'fa-user-shield',        count: 0, category: 'role' },
    { value: 'applicant',  label: 'المتقدمون',    icon: 'fa-user-graduate',      count: 0, category: 'role' },
    { value: 'judge',      label: 'المحكّمون',    icon: 'fa-gavel',              count: 0, category: 'role' },
    { value: 'supervisor', label: 'المشرفون',     icon: 'fa-chalkboard-teacher', count: 0, category: 'role' }
  ];

  statusTabs: TabItem[] = [
    { value: 'active',   label: 'نشط',      icon: 'fa-user-check', count: 0, category: 'status' },
    { value: 'inactive', label: 'غير نشط',  icon: 'fa-user-slash', count: 0, category: 'status' }
  ];

  // ============ Modal ============
  modalMode: ModalMode = null;
  modalTitle = '';
  selectedUser: User | null = null;
  userForm!: FormGroup;
  private _modalErrorMessage = '';

  get modalErrorMessage(): string {
    return this._modalErrorMessage;
  }

  set modalErrorMessage(value: string) {
    this._modalErrorMessage = value;
    if (value) {
      this.notificationService.showError(value, value);
    }
  }
  /** أخطاء الـbackend على الحقول — بتظهر inline تحت كل حقل */
  readonly serverErrors = new ServerFieldErrorState();

  // ============ College / Department (dropdowns) ============
  /** شجرة الكليات وأقسامها — `GET /colleges/with-departments` */
  colleges: CollegeWithDepartments[] = [];
  /** قائمة الجامعات — `universities` في نفس الـresponse */
  universities: University[] = [];
  /** الدرجات العلمية المعتمدة — نفس قائمة الباك اند */
  readonly scientificDegrees = SCIENTIFIC_DEGREES;
  /** استخراج الاسم من أي شكل (populate أو خام) — للعرض في وضع view */
  readonly academicTitle = academicTitle;

  // ============ Role Selection ============
  selectedRole: UserRole = 'applicant';
  roleSelected = false;

  // ============ Password Visibility ============
  showPassword = false;

  // ============ Confirm Modal ============
  confirmState: ConfirmState = {
    visible: false,
    title: '',
    message: '',
    subtitle: '',
    confirmText: 'تأكيد',
    type: 'danger',
    loading: false,
    onConfirm: null
  };

  // الأدوار المتاحة للإضافة
  createRoles: { value: UserRole; label: string; icon: string; desc: string }[] = [
    { value: 'applicant',  label: 'متقدم',     icon: 'fa-user-graduate',      desc: 'جميع البيانات مطلوبة' },
    { value: 'judge',      label: 'محكّم',     icon: 'fa-gavel',              desc: 'جميع البيانات مطلوبة' },
    { value: 'supervisor', label: 'مشرف',      icon: 'fa-chalkboard-teacher', desc: 'البريد وكلمة المرور فقط' },
    { value: 'admin',      label: 'مدير نظام', icon: 'fa-user-shield',        desc: 'البريد وكلمة المرور فقط' }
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
    private fb: FormBuilder,
    private notificationService: NotificationService,
    private cdService: CollegeDepartmentService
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
    this.loadColleges();

    this.loadStats();
    this.loadUsers();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  // =========================================================
  // Tabs Navigation
  // =========================================================

  switchTab(value: TabValue): void {
    if (this.activeTab === value) return;

    this.activeTab = value;

    const isRoleTab   = ['all', 'admin', 'applicant', 'judge', 'supervisor'].includes(value);
    const isStatusTab = ['active', 'inactive'].includes(value);

    if (isRoleTab) {
      this.filterForm.patchValue(
        { role: value === 'all' ? '' : value, status: '' },
        { emitEvent: false }
      );
      this.page = 1;
      this.loadUsers();
    } else if (isStatusTab) {
      this.filterForm.patchValue({ status: value }, { emitEvent: false });
      this.applyClientFilters();
    }
  }

  private updateTabCounts(): void {
    if (!this.stats) return;

    this.roleTabs = this.roleTabs.map((tab) => {
      let count = 0;
      switch (tab.value) {
        case 'all':        count = this.stats!.totalUsers;              break;
        case 'admin':      count = this.stats!.usersByRole.admins;      break;
        case 'applicant':  count = this.stats!.usersByRole.applicants;  break;
        case 'judge':      count = this.stats!.usersByRole.judges;      break;
        case 'supervisor': count = this.stats!.usersByRole.supervisors; break;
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
  // User Form (modal)
  // =========================================================

  private initUserForm(): void {
    this.userForm = this.fb.group({
      email:           [''],
      fullName:        [''],
      password:        [''],
      phoneNumber:     [''],
      NID:             [''],
      university:      [''],
      scientificDegree: [''],
      college:         [''],
      department:      [''],
      role:            ['applicant' as UserRole, Validators.required]
    });

    this.applyRoleValidators('applicant');
    this.setupInputSanitizers();

    // تغيير الجامعة بيمسح الكلية والقسم (الكليات بتختلف من جامعة للتانية)
    // ملاحظة: الأكاديمي معرّف قبل الكلية/القسم في الفورم — عشان كده أثناء
    // reset() بتاعت فتح المودال، الـhandler ده يشغّل الأول وبعدين reset يعيد
    // تعيين قيم المستخدم الحقيقية.
    this.userForm.get('university')!.valueChanges
      .pipe(takeUntil(this.destroy$))
      .subscribe(() => {
        this.userForm.get('college')?.setValue('', { emitEvent: false });
        this.userForm.get('department')?.setValue('', { emitEvent: false });
        this.serverErrors.clear('college');
        this.serverErrors.clear('department');
      });

    // اختيار كلية جديدة بيمسح القسم المختار (الأقسام بتختلف من كلية للتانية)
    this.userForm.get('college')!.valueChanges
      .pipe(takeUntil(this.destroy$))
      .subscribe(() => {
        this.userForm.get('department')?.setValue('', { emitEvent: false });
        this.serverErrors.clear('department');
      });
  }

  // =========================================================
  // College / Department dropdowns
  // =========================================================

  private loadColleges(): void {
    this.cdService
      .getCollegeDepartmentTree()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          this.colleges = res.data || [];
          this.universities = res.universities || [];
        },
        // فشل التحميل بيسيب الـdropdown فاضي — الخطأ بيظهر عند الحفظ
        error: () => {
          this.colleges = [];
          this.universities = [];
        },
      });
  }

  /** كليات الجامعة المختارة حاليًا في الفورم (القديمة بلا جامعة بتظهر كمان). */
  get availableColleges(): CollegeWithDepartments[] {
    const universityId = this.userForm.get('university')?.value;
    if (!universityId) return this.colleges;
    return this.colleges.filter((c) => c.university === universityId || !c.university);
  }

  /** أقسام الكلية المختارة حاليًا في الفورم. */
  get availableDepartments(): Department[] {
    const collegeId = this.userForm.get('college')?.value;
    if (!collegeId) return [];
    const college = this.colleges.find((c) => c._id === collegeId);
    return (college?.departments || []) as Department[];
  }

  selectRole(role: UserRole): void {
    this.selectedRole = role;
    this.roleSelected = true;
    // تبديل الدور بيمسح الـform، فأي خطأ باقٍ من الدور القديم مالوش معنى
    this.serverErrors.clearAll();

    this.userForm.reset({
      email: '',fullName: '', password: '',
      phoneNumber: '', NID: '', university: '', scientificDegree: '',
      college: '', department: '',
      role: role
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
      email: '', fullName: '', password: '',
      phoneNumber: '', NID: '', university: '', scientificDegree: '',
      college: '', department: '',
      role: 'applicant'
    });
    this.applyRoleValidators('applicant');
  }

  togglePasswordVisibility(): void {
    this.showPassword = !this.showPassword;
  }

  /**
   * تطبيق الـ validators حسب الدور:
   * - متقدم: جميع البيانات مطلوبة
   * - محكّم: جميع البيانات مطلوبة
   * - مشرف: الإيميل وكلمة المرور إجباري، والباقي اختياري
   * - مدير نظام: الإيميل وكلمة المرور إجباري، والباقي اختياري
   */
  private applyRoleValidators(role: UserRole): void {
    const emailCtrl      = this.userForm.get('email');
    const fullNameCtrl   = this.userForm.get('fullName');
    const passwordCtrl   = this.userForm.get('password');
    const phoneCtrl      = this.userForm.get('phoneNumber');
    const nidCtrl        = this.userForm.get('NID');
    const universityCtrl = this.userForm.get('university');
    const degreeCtrl     = this.userForm.get('scientificDegree');
    const collegeCtrl    = this.userForm.get('college');
    const departmentCtrl = this.userForm.get('department');

    emailCtrl?.clearValidators();
    fullNameCtrl?.clearValidators();
    passwordCtrl?.clearValidators();
    phoneCtrl?.clearValidators();
    nidCtrl?.clearValidators();
    universityCtrl?.clearValidators();
    degreeCtrl?.clearValidators();
    collegeCtrl?.clearValidators();
    departmentCtrl?.clearValidators();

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
      case 'admin':
      case 'supervisor':
        // الاسم الكامل إجباري للأدمن/المشرف (الباك بيرفض التسجيل بلاه)
        fullNameCtrl?.setValidators([Validators.required]);
        phoneCtrl?.setValidators([
          Validators.pattern(/^(01)(0|1|2|5)[0-9]{8}$/)
        ]);
        nidCtrl?.setValidators([
          Validators.pattern(/^\d{14}$/)
        ]);
        break;

      case 'judge':
        fullNameCtrl?.setValidators([Validators.required]);
        phoneCtrl?.setValidators([
          Validators.required,
          Validators.pattern(/^(01)(0|1|2|5)[0-9]{8}$/)
        ]);
        nidCtrl?.setValidators([
          Validators.required,
          Validators.pattern(/^\d{14}$/)
        ]);
        universityCtrl?.setValidators([Validators.required]);
        collegeCtrl?.setValidators([Validators.required]);
        departmentCtrl?.setValidators([Validators.required]);
        break;

      case 'applicant':
      default:
        fullNameCtrl?.setValidators([Validators.required]);
        phoneCtrl?.setValidators([
          Validators.required,
          Validators.pattern(/^(01)(0|1|2|5)[0-9]{8}$/)
        ]);
        nidCtrl?.setValidators([
          Validators.required,
          Validators.pattern(/^\d{14}$/)
        ]);
        universityCtrl?.setValidators([Validators.required]);
        collegeCtrl?.setValidators([Validators.required]);
        departmentCtrl?.setValidators([Validators.required]);
        break;
    }

    Object.keys(this.userForm.controls).forEach((key) => {
      this.userForm.get(key)?.updateValueAndValidity({ emitEvent: false });
    });
  }

  private universityEmailValidator() {
    return (control: AbstractControl): { [key: string]: any } | null => {
      if (!control.value) return null;
      const email = control.value.toLowerCase();
      const isValidDomain = email.endsWith('svu.edu.eg') || email.endsWith('svnu.edu.eg');
      return isValidDomain ? null : { invalidUniversityEmail: true };
    };
  }

  private setupInputSanitizers(): void {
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
  // Client-side filters
  // =========================================================

  private applyClientFilters(): void {
    const { search, status } = this.filterForm.value;

    this.filteredUsers = this.allUsers.filter((user) => {
      if (status === 'active' && !user.isActive) return false;
      if (status === 'inactive' && user.isActive) return false;

      if (search && search.trim()) {
        const term = search.trim().toLowerCase();
        const haystack = [user.fullName, user.email]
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
    this.activeTab = role === '' ? 'all' : (role as UserRole);
    this.page = 1;
    this.loadUsers();
  }

  onStatusChange(status: string): void {
    this.filterForm.patchValue({ status });

    if (status === 'active' || status === 'inactive') {
      this.activeTab = status as TabValue;
    } else {
      if (['active', 'inactive'].includes(this.activeTab)) {
        this.activeTab = 'all';
      }
    }
  }

  onSearchInput(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.filterForm.patchValue({ search: value });
  }

  resetFilters(): void {
    this.activeTab = 'all';
    this.filterForm.reset({ search: '', role: '', status: '' });
    this.page = 1;
    this.loadUsers();
  }

  filterByRole(role: UserRole): void {
    this.activeTab = role;
    this.filterForm.patchValue({ role, status: '' }, { emitEvent: false });
    this.page = 1;
    this.loadUsers();
  }

  filterByStatus(status: 'active' | 'inactive'): void {
    this.activeTab = status;
    this.filterForm.patchValue({ status }, { emitEvent: false });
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

  // =========================================================
  // Modal: open / close
  // =========================================================

  get modalIcon(): string {
    if (this.modalMode === 'create') return 'fa-user-plus';
    if (this.modalMode === 'edit') return 'fa-user-edit';
    return 'fa-user-circle';
  }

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
      email: '', fullName: '', password: '',
      phoneNumber: '', NID: '', university: '', scientificDegree: '',
      college: '', department: '',
      role: 'applicant'
    });

    this.applyRoleValidators('applicant');
  }

  openEditModal(user: User): void {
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
      fullName:    user.fullName || '',
      password:    '',
      phoneNumber: user.phoneNumber || '',
      NID:         user.NID || '',
      university:      this.universityIdForUser(user),
      scientificDegree: user.scientificDegree || '',
      college:     academicId(user.college),
      department:  academicId(user.department),
      role:        user.role
    });

    this.applyRoleValidators(user.role);

    this.userForm.get('password')?.setValidators([Validators.minLength(6)]);
    this.userForm.get('password')?.updateValueAndValidity({ emitEvent: false });
  }

  openViewModal(user: User): void {
    this.modalMode = 'view';
    this.modalTitle = 'عرض بيانات المستخدم';
    this.selectedUser = user;
    this.modalErrorMessage = '';
    this.serverErrors.clearAll();
    this.showPassword = false;

    this.userForm.reset({
      email:       user.email || '',
      fullName:    user.fullName || '',
      password:    '',
      phoneNumber: user.phoneNumber || '',
      NID:         user.NID || '',
      university:      this.universityIdForUser(user),
      scientificDegree: user.scientificDegree || '',
      college:     academicId(user.college),
      department:  academicId(user.department),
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
  // Modal: save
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
      email:    v.email.trim(),
      password: v.password
    };

    if (v.fullName?.trim())    base.fullName    = v.fullName.trim();
    if (v.phoneNumber?.trim()) base.phoneNumber = v.phoneNumber.trim();
    if (v.NID?.trim())         base.NID         = v.NID.trim();
    if (v.university?.trim())  base.university  = v.university.trim();
    if (v.scientificDegree?.trim()) base.scientificDegree = v.scientificDegree.trim();
    if (v.college?.trim())     base.college     = v.college.trim();
    if (v.department?.trim())  base.department  = v.department.trim();

    let request$;

    switch (v.role) {
      case 'admin':
        request$ = this.authService.createAdmin(base);
        break;
      case 'supervisor':
        request$ = this.authService.createSupervisor(base);
        break;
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
        this.loadUsers();
        this.loadStats();
      },
      error: (err) => {
        this.isSaving = false;
        this.modalErrorMessage = this.serverErrors.apply(err, 'فشل إضافة المستخدم');
      }
    });
  }

  private updateUser(userId: string, v: any): void {
    const payload: any = { role: v.role };

    if (v.fullName?.trim())    payload.fullName    = v.fullName.trim();
    if (v.phoneNumber?.trim()) payload.phoneNumber = v.phoneNumber.trim();
    if (v.NID?.trim())         payload.NID         = v.NID.trim();
    if (v.university?.trim())  payload.university  = v.university.trim();
    if (v.scientificDegree?.trim()) payload.scientificDegree = v.scientificDegree.trim();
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
          this.loadUsers();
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
    this.openViewModal(user);
  }

  editUser(user: User): void {
    this.openEditModal(user);
  }

  // ✅ دالة حذف المستخدم
  deleteUser(user: User): void {
    const name = user.fullName || user.email;

    this.openConfirm({
      title: 'حذف المستخدم',
      targetName: user.fullName || user.email,
      subtitle: user.email,
      message: `سيتم حذف حساب "${name}" نهائيًا مع كل بياناته داخل النظام.`,
      confirmText: 'حذف نهائي',
      type: 'danger',
      onConfirm: () => this.executeDeleteUser(user)
    });
  }

  private executeDeleteUser(user: User): void {
    this.confirmState.loading = true;

    this.authService.deleteUser(user.id)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          this.closeConfirm();
          this.showSuccess(res?.message || 'تم حذف المستخدم بنجاح');
          this.loadUsers();
          this.loadStats();
        },
        error: (err) => {
          this.closeConfirm();
          this.errorMessage = getComponentErrorMessage(err, 'فشل حذف المستخدم');
        }
      });
  }

  toggleUserStatus(user: User): void {
    const newStatus = !user.isActive;
    const actionText = newStatus ? 'تفعيل' : 'تعطيل';

    this.openConfirm({
      title: `${actionText} المستخدم`,
      targetName: user.fullName || user.email,
      subtitle: user.email,
      message: `هل أنت متأكد من ${actionText} هذا الحساب؟`,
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
      subtitle: '',
      targetName: undefined,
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
    this.confirmState.subtitle = '';
    this.confirmState.targetName = undefined;
  }

  private closeConfirm(): void {
    this.confirmState.visible = false;
    this.confirmState.loading = false;
    this.confirmState.onConfirm = null;
    this.confirmState.subtitle = '';
    this.confirmState.targetName = undefined;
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

  isFieldRequiredByRole(field: string): boolean {
    const ctrl = this.userForm.get(field);
    return ctrl?.hasError('required') ?? false;
  }

  // =========================================================
  // Field errors — رسالة واحدة لكل حقل
  // =========================================================

  /** أسماء الحقول اللي بيقبلها الـ`fieldError` — بيحمي الـtemplate من typos. */
  private static readonly FIELD_NAMES = [
    'email',
    'fullName',
    'password',
    'phoneNumber',
    'NID',
    'university',
    'scientificDegree',
    'college',
    'department',
    'role',
  ] as const;

  private static readonly CLIENT_MESSAGES: Record<string, Partial<Record<string, string>>> = {
    email: {
      required: 'البريد الإلكتروني مطلوب',
      email: 'بريد إلكتروني غير صحيح',
      invalidUniversityEmail: 'يجب أن ينتهي البريد بـ svu.edu.eg أو svnu.edu.eg',
    },
    password: {
      required: 'كلمة المرور مطلوبة',
      minlength: 'كلمة المرور 6 أحرف على الأقل',
    },
    fullName: { required: 'الاسم الكامل مطلوب' },
    phoneNumber: {
      required: 'رقم الهاتف مطلوب',
      pattern: 'رقم الهاتف يجب أن يكون 11 رقم ويبدأ بـ 010 أو 011 أو 012 أو 015',
    },
    NID: {
      required: 'الرقم القومي مطلوب',
      pattern: 'الرقم القومي يجب أن يكون 14 رقم بالضبط',
    },
    university: { required: 'الجامعة مطلوبة' },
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

    const messages = UsersManagementComponent.CLIENT_MESSAGES[field];
    if (!messages) return '';

    // ترتيب الثبات: required الأول، بعدين أي error تاني معروف
    const keys = Object.keys(messages);
    for (const key of keys) {
      if (ctrl.hasError(key)) return messages[key]!;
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

  /** ✅ إظهار الكلية والقسم في وضع العرض فقط لغير الإدمن */
  /** ✅ إظهار الكلية والقسم فقط للمتقدم والمحكّم (وليس المشرف أو الإدمن) */
shouldShowCollegeAndDepartment(): boolean {
  if (!this.selectedUser) return false;
  return this.selectedUser.role === 'applicant' || this.selectedUser.role === 'judge';
}

  /** هل الجامعة والدرجة العلمية إجباريين في الفورم الحالي؟ (متقدم / محكّم فقط) */
  get isAcademicRequired(): boolean {
    return this.selectedRole === 'applicant' || this.selectedRole === 'judge';
  }

  /**
   * معرف الجامعة بتاع المستخدم: من حقل `university` مباشرة،
   * وإلا مستخرج من كليته (للمستخدمين اللي اتسجلوا قبل إضافة خاصية الجامعة).
   */
  private universityIdForUser(user: User): string {
    const direct = academicId(user.university);
    if (direct) return direct;
    const collegeId = academicId(user.college);
    if (!collegeId) return '';
    return this.colleges.find((c) => c._id === collegeId)?.university || '';
  }
  /**
   * ✅ رسالة النجاح بتطلع كـtoast حديث (نفس استايل الـtoast في المشروع كله)
   *    بدل الشريط البسيط اللي كان بيظهر تحت الـheader.
   *    بيغطي: إضافة / تعديل / حذف / تغيير حالة.
   */
  private showSuccess(message: string): void {
    this.notificationService.showSuccess(message, 'تم بنجاح');
  }

  trackByUserId(_: number, user: User): string {
    return user.id;
  }

  trackByUniversityId(_: number, university: University): string {
    return university._id;
  }

  trackByCollegeId(_: number, college: CollegeWithDepartments): string {
    return college._id;
  }

  trackByDepartmentId(_: number, department: Department): string {
    return department._id;
  }
}
