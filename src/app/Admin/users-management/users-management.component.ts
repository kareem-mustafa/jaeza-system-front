import { Component, OnInit, OnDestroy } from '@angular/core';
import { FormBuilder, FormGroup } from '@angular/forms';
import { Subject, takeUntil } from 'rxjs';
import { AuthService } from '../../core/services/auth.service';
import { User, UserRole, UserStats } from '../../core/models/auth';

@Component({
  selector: 'app-users-management',
  templateUrl: './users-management.component.html',
  styleUrls: ['./users-management.component.css']
})
export class UsersManagementComponent implements OnInit, OnDestroy {

  // Data from server
  allUsers: User[] = [];      // المستخدمين اللي راجعين من الباك
  filteredUsers: User[] = []; // بعد الفلترة والبحث client-side

  stats: UserStats | null = null;

  // Pagination (server-side لأن الباك بيدعمها)
  page = 1;
  limit = 10;
  total = 0;
  pages = 1;

  // State
  isLoading = false;
  errorMessage = '';
  successMessage = '';

  // Filters
  filterForm!: FormGroup;

  roles: { value: UserRole | ''; label: string }[] = [
    { value: '', label: 'جميع الأدوار' },
    { value: 'applicant', label: 'متقدم' },
    { value: 'judge', label: 'محكّم' },
    { value: 'supervisor', label: 'مشرف' },
    { value: 'admin', label: 'مدير نظام' }
  ];

  statuses = [
    { value: '', label: 'جميع الحالات' },
    { value: 'active', label: 'نشط' },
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

    // أي تغيير في الفلاتر → نعيد التطبيق
    this.filterForm.valueChanges
      .pipe(takeUntil(this.destroy$))
      .subscribe(() => {
        // لو الدور اتغير، محتاجين نروح للسيرفر
        // لكن البحث والحالة client-side
        this.applyClientFilters();
      });

    this.loadStats();
    this.loadUsers();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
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
  // Client-side filters (search + status)
  // =========================================================

  private applyClientFilters(): void {
    const { search, status } = this.filterForm.value;

    this.filteredUsers = this.allUsers.filter((user) => {
      // فلترة الحالة
      if (status === 'active' && !user.isActive) return false;
      if (status === 'inactive' && user.isActive) return false;

      // البحث
      if (search && search.trim()) {
        const term = search.trim().toLowerCase();
        const haystack = [
          user.fullName,
          user.username,
          user.email
        ]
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
    // لما الدور يتغير، محتاجين reload من السيرفر
    this.page = 1;
    this.loadUsers();
  }

  onStatusChange(status: string): void {
    this.filterForm.patchValue({ status });
    // client-side فقط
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
  // Row actions
  // =========================================================

  viewUser(user: User): void {
    console.log('View user:', user);
    // TODO: افتح modal للعرض
  }

  editUser(user: User): void {
    console.log('Edit user:', user);
    // TODO: افتح modal للتعديل
  }

  toggleUserStatus(user: User): void {
    if (!user.isActive) {
      alert('لا يمكن تفعيل الحساب من الواجهة حالياً، تواصل مع الدعم');
      return;
    }

    const name = user.fullName || user.username || user.email;
    if (!confirm(`هل أنت متأكد من تعطيل المستخدم "${name}"؟`)) return;

    this.authService.deleteUser(user.id)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: () => {
          this.showSuccess('تم تعطيل المستخدم بنجاح');
          this.loadUsers();
          this.loadStats();
        },
        error: (err) => {
          this.errorMessage = err.message || 'فشل تعطيل المستخدم';
        }
      });
  }

  // =========================================================
  // Helpers
  // =========================================================

  getRoleLabel(role: UserRole): string {
    const map: Record<UserRole, string> = {
      applicant: 'متقدم',
      judge: 'محكّم',
      supervisor: 'مشرف',
      admin: 'مدير نظام'
    };
    return map[role] || role;
  }

  getRoleClass(role: UserRole): string {
    return `role-${role}`;
  }

  private showSuccess(message: string): void {
    this.successMessage = message;
    setTimeout(() => (this.successMessage = ''), 3000);
  }

  trackByUserId(_: number, user: User): string {
    return user.id;
  }
}
