import { Component, OnInit, OnDestroy } from '@angular/core';
import { Router } from '@angular/router';
import { Subject, takeUntil, of } from 'rxjs';
import { switchMap, catchError, filter, take } from 'rxjs/operators';

import { AuthService } from '../../core/services/auth.service';
import { ScientificPublishingService } from '../../core/services/scientific-publishing.service';
import {
  Application,
  APPLICATION_STATUS,
  getStatusLabel,
  getStatusColor,
} from '../../core/models/scientificPublishingFiles';

interface StatCard {
  key: string;
  label: string;
  value: number;
  icon: string;
  color: 'gray' | 'green' | 'blue' | 'red';
}

interface FilterOption {
  value: string;
  label: string;
}

@Component({
  selector: 'app-my-applications',
  templateUrl: './my-applications.component.html',
  styleUrls: ['./my-applications.component.css'],
})
export class MyApplicationsComponent implements OnInit, OnDestroy {
  /* -------------------- State -------------------- */
  applications: Application[] = [];
  filteredApplications: Application[] = [];

  isLoading = false;
  error = '';

  userId = '';

  /* -------------------- Filters -------------------- */
  searchTerm = '';
  selectedStatus = 'all';
  selectedAward = 'all';
  selectedCategory = 'all';

  statusOptions: FilterOption[] = [
    { value: 'all', label: 'جميع الحالات' },
    { value: APPLICATION_STATUS.DRAFT, label: 'مسودة' },
    { value: APPLICATION_STATUS.PENDING, label: 'معلّق' },
    { value: APPLICATION_STATUS.UNDER_REVIEW, label: 'تحت المراجعة' },
    { value: APPLICATION_STATUS.EVALUATED, label: 'تم التقييم' },
    { value: APPLICATION_STATUS.REJECTED, label: 'مرفوض' },
    { value: APPLICATION_STATUS.ACCEPTED, label: 'مقبول' },
  ];

  awardOptions: FilterOption[] = [{ value: 'all', label: 'جميع الجوائز' }];
  categoryOptions: FilterOption[] = [
    { value: 'all', label: 'جميع القطاعات' },
  ];

  /* -------------------- Stats -------------------- */
  stats: StatCard[] = [];

  private destroy$ = new Subject<void>();

  /* -------------------- Helpers (template) -------------------- */
  readonly getStatusLabel = getStatusLabel;
  readonly getStatusColor = getStatusColor;

  constructor(
    private router: Router,
    private authService: AuthService,
    private spService: ScientificPublishingService
  ) {}

  /* ============================================================
     Lifecycle
  ============================================================ */
  ngOnInit(): void {
    this.loadApplications();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  /* ============================================================
     Load — جلب طلبات المستخدم الحالي فقط
  ============================================================ */
  loadApplications(): void {
    this.isLoading = true;
    this.error = '';

    this.authService.currentUser$
      .pipe(
        filter((user) => !!user),
        take(1),
        switchMap((user) => {
          this.userId = String((user as any)._id || (user as any).id || '');

          if (!this.userId) {
            this.error = 'لم يتم التعرف على المستخدم';
            return of([] as Application[]);
          }

          return this.spService.getApplicationsByUserId(this.userId);
        }),
        catchError((err) => {
          this.error =
            err?.error?.message ||
            err?.message ||
            'حدث خطأ أثناء تحميل الطلبات';
          return of([] as Application[]);
        }),
        takeUntil(this.destroy$)
      )
      .subscribe((apps: Application[]) => {
        this.isLoading = false;
        this.applications = apps || [];
        this.buildFilterOptions();
        this.computeStats();
        this.applyFilters();
      });
  }

  /* ============================================================
     Build Filter Options
  ============================================================ */
  private buildFilterOptions(): void {
    const awardsMap = new Map<string, string>();
    const categoriesMap = new Map<string, string>();

    this.applications.forEach((app) => {
      const award: any = app.award;

      // الجوائز
      if (award) {
        const id = app.awardId || award._id || '';
        const title = award.title || award.name || 'جائزة';
        if (id && !awardsMap.has(id)) awardsMap.set(id, title);
      }

      // القطاعات (لو موجودة داخل الجائزة)
      const category = award?.category;
      if (category) {
        const catId = category._id || category;
        const catTitle = category.name || category.title || 'قطاع';
        if (catId && !categoriesMap.has(catId)) {
          categoriesMap.set(catId, catTitle);
        }
      }
    });

    this.awardOptions = [
      { value: 'all', label: 'جميع الجوائز' },
      ...Array.from(awardsMap, ([value, label]) => ({ value, label })),
    ];

    this.categoryOptions = [
      { value: 'all', label: 'جميع القطاعات' },
      ...Array.from(categoriesMap, ([value, label]) => ({ value, label })),
    ];
  }

  /* ============================================================
     Compute Stats
  ============================================================ */
  private computeStats(): void {
    const count = (status: string) =>
      this.applications.filter((a) => a.status === status).length;

    this.stats = [
      {
        key: 'total',
        label: 'إجمالي الطلبات',
        value: this.applications.length,
        icon: 'fa-solid fa-list-check',
        color: 'gray',
      },
      {
        key: 'draft',
        label: 'مسودات',
        value: count(APPLICATION_STATUS.DRAFT),
        icon: 'fa-regular fa-file-lines',
        color: 'gray',
      },
      {
        key: 'under_review',
        label: 'قيد المراجعة',
        value: count(APPLICATION_STATUS.UNDER_REVIEW),
        icon: 'fa-regular fa-clock',
        color: 'blue',
      },
      {
        key: 'accepted',
        label: 'مقبولة',
        value: count(APPLICATION_STATUS.ACCEPTED),
        icon: 'fa-solid fa-circle-check',
        color: 'green',
      },
      {
        key: 'rejected',
        label: 'مرفوضة',
        value: count(APPLICATION_STATUS.REJECTED),
        icon: 'fa-solid fa-chart-simple',
        color: 'red',
      },
    ];
  }

  /* ============================================================
     Filters
  ============================================================ */
  applyFilters(): void {
    const term = this.searchTerm.trim().toLowerCase();

    this.filteredApplications = this.applications.filter((app) => {
      // Status
      if (
        this.selectedStatus !== 'all' &&
        app.status !== this.selectedStatus
      ) {
        return false;
      }

      // Award
      if (
        this.selectedAward !== 'all' &&
        app.awardId !== this.selectedAward
      ) {
        return false;
      }

      // Category
      if (this.selectedCategory !== 'all') {
        const catId = (app.award as any)?.category?._id;
        if (catId !== this.selectedCategory) return false;
      }

      // Search
      if (term) {
        const code = (app.referenceCode || '').toLowerCase();
        const awardTitle = this.getAwardTitle(app).toLowerCase();
        if (!code.includes(term) && !awardTitle.includes(term)) return false;
      }

      return true;
    });
  }

  onSearchChange(): void {
    this.applyFilters();
  }

  onFilterChange(): void {
    this.applyFilters();
  }

  clearFilters(): void {
    this.searchTerm = '';
    this.selectedStatus = 'all';
    this.selectedAward = 'all';
    this.selectedCategory = 'all';
    this.applyFilters();
  }

  /* ============================================================
     Actions
  ============================================================ */
  createNewApplication(): void {
    this.router.navigate(['/applicant/select-prize']);
  }

  /**
   * ✅ وحّد المسار مع scientific-publishing.component
   * عشان يفتح في وضع التعديل
   */
  openApplication(app: Application): void {
    if (!app._id) return;
    this.router.navigate([
      '/applicant/scientific-publishing',
      app._id,
      'edit',
    ]);
  }

  retry(): void {
    this.loadApplications();
  }

  /* ============================================================
     Helpers
  ============================================================ */
  formatDate(
    value: string | Date | null | undefined,
    fallback = '—'
  ): string {
    if (!value) return fallback;
    const d = new Date(value);
    if (isNaN(d.getTime())) return fallback;
    return d.toLocaleDateString('ar-EG', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  }

  /**
   * ✅ defensive: award ممكن يكون null أو object
   */
  getAwardTitle(app: Application): string {
    const award: any = app.award;
    if (!award) return 'جائزة بدون اسم';
    return award.title || award.name || 'جائزة بدون اسم';
  }

  trackById(_: number, app: Application): string {
    return app._id || String(_);
  }
}
