// my-applications.component.ts
import { Component, OnInit, OnDestroy } from '@angular/core';
import { Router } from '@angular/router';
import { Subject, takeUntil, of } from 'rxjs';
import {
  switchMap,
  catchError,
  filter,
  take,
  finalize,
} from 'rxjs/operators';

import { AuthService } from '../../../core/services/auth.service';
import { ScientificPublishingService } from '../../../core/services/scientific-publishing.service';
import { ConfirmationService } from '../../../core/services/confirmation.service';
import {
  Application,
  APPLICATION_STATUS,
  APPLICATION_STATUS_LABELS,
  getStatusLabel,
  getStatusColor,
} from '../../../core/models/scientificPublishingFiles';
import {
  getComponentErrorMessage,
  isErrorPresentedGlobally,
} from '../../../core/utils/error-presentation';

interface StatCard {
  key: string;
  label: string;
  value: number;
  icon: string;
  color: 'gray' | 'green' | 'blue' | 'red' | 'orange' | 'yellow' | 'purple';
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

  applications: Application[] = [];
  filteredApplications: Application[] = [];

  isLoading = false;
  error = '';

  userId = '';

  /* -------------------- Delete (draft only) -------------------- */
  /** id الطلب اللي بيتحذف دلوقتي (يمنع الضغط المزدوج) */
  deletingId: string | null = null;
  /** رسالة خطأ الحذف (منفصلة عن `error` بتاع التحميل) */
  actionError = '';

  /* -------------------- Filters -------------------- */
  searchTerm = '';
  selectedStatus = 'all';
  selectedAward = 'all';
  selectedCategory = 'all';

  statusOptions: FilterOption[] = [
    { value: 'all', label: 'جميع الحالات' },
    { value: APPLICATION_STATUS.DRAFT, label: APPLICATION_STATUS_LABELS.draft },
    { value: APPLICATION_STATUS.PENDING, label: APPLICATION_STATUS_LABELS.pending },
    { value: APPLICATION_STATUS.UNDER_REVIEW, label: APPLICATION_STATUS_LABELS.under_review },
  { value: APPLICATION_STATUS.EVALUATED, label: APPLICATION_STATUS_LABELS.evaluated },
  { value: APPLICATION_STATUS.GRIEVANCE, label: APPLICATION_STATUS_LABELS.grievance },
  { value: APPLICATION_STATUS.FINISHED, label: APPLICATION_STATUS_LABELS.finished },
];

  awardOptions: FilterOption[] = [{ value: 'all', label: 'جميع الجوائز' }];
  categoryOptions: FilterOption[] = [
    { value: 'all', label: 'جميع القطاعات' },
  ];

  stats: StatCard[] = [];

  private destroy$ = new Subject<void>();

  readonly getStatusLabel = getStatusLabel;
  readonly getStatusColor = getStatusColor;

  constructor(
    private router: Router,
    private authService: AuthService,
    private spService: ScientificPublishingService,
    private confirmationService: ConfirmationService
  ) {}

  ngOnInit(): void {
    this.loadApplications();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  /* ============================================================
     Load — جلب طلبات المستخدم الحالي (كلها، بدون فلترة جائزة)
  ============================================================ */
  loadApplications(): void {
    this.isLoading = true;
    this.error = '';

    this.authService.currentUser$
      .pipe(
        filter((user) => !!user),
        take(1),
        switchMap((user) => {
          this.userId = String(
            (user as any).id || (user as any)._id || ''
          );

          if (!this.userId) {
            this.error = 'لم يتم التعرف على المستخدم';
            return of([] as Application[]);
          }

          return this.spService.getApplicationsByUserId(this.userId);
        }),
        catchError((err) => {
          console.error('❌ Error loading applications:', err);
          this.error = getComponentErrorMessage(
            err,
            'حدث خطأ أثناء تحميل الطلبات'
          );
          return of([] as Application[]);
        }),
        takeUntil(this.destroy$)
      )
      .subscribe((apps: Application[]) => {
        this.isLoading = false;

        const allApps = apps || [];

        // ✅ فلترة بسيطة: أي طلب مرتبط بجائزة النشر العلمي
        //    (أي طلب فيه awardId.type = prize id)
        this.applications = allApps.filter((app) =>
          this.isScientificPublishingApp(app),
        );

        this.buildFilterOptions();
        this.computeStats();
        this.applyFilters();
      });
  }

  /* ============================================================
     ✅ هل الطلب تابع لجائزة النشر العلمي؟
     الفكرة: أي طلب فيه awardId.type → هو طلب نشر علمي
  ============================================================ */
  private isScientificPublishingApp(app: Application): boolean {
    const awardId: any = (app as any).awardId;

    // 1) awardId كـ object فيه type
    if (awardId && typeof awardId === 'object') {
      if (awardId.type) return true;
    }

    // 2) award عادي (populated)
    const award: any = (app as any).award;
    if (award && typeof award === 'object' && award.type) {
      return true;
    }

    // 3) فيه internationalResearchEvaluation → دليل على نشر علمي
    const evalData = (app as any).internationalResearchEvaluation;
    if (Array.isArray(evalData) && evalData.length > 0) return true;

    return false;
  }

  /* ============================================================
     Build Filter Options
  ============================================================ */
  private buildFilterOptions(): void {
    const awardsMap = new Map<string, string>();
    const categoriesMap = new Map<string, string>();

    this.applications.forEach((app) => {
      const awardIdObj: any = (app as any).awardId;
      const award: any =
        (app as any).award ||
        (awardIdObj && typeof awardIdObj === 'object' ? awardIdObj : null);

      if (award && typeof award === 'object') {
        const id =
          awardIdObj?._id ||
          awardIdObj ||
          award._id ||
          '';
        const title = award.title || award.name || 'جائزة';
        if (id && !awardsMap.has(String(id))) {
          awardsMap.set(String(id), title);
        }

        const category = award.category;
        if (category) {
          const catId =
            typeof category === 'object' ? category._id : category;
          const catTitle =
            typeof category === 'object'
              ? (category.name || category.title || 'قطاع')
              : 'قطاع';
          if (catId && !categoriesMap.has(String(catId))) {
            categoriesMap.set(String(catId), catTitle);
          }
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
        key: APPLICATION_STATUS.DRAFT,
        label: APPLICATION_STATUS_LABELS.draft,
        value: count(APPLICATION_STATUS.DRAFT),
        icon: 'fa-regular fa-file-lines',
        color: 'gray',
      },
      {
        key: APPLICATION_STATUS.PENDING,
        label: APPLICATION_STATUS_LABELS.pending,
        value: count(APPLICATION_STATUS.PENDING),
        icon: 'fa-regular fa-clock',
        color: 'yellow',
      },
      {
        key: APPLICATION_STATUS.UNDER_REVIEW,
        label: APPLICATION_STATUS_LABELS.under_review,
        value: count(APPLICATION_STATUS.UNDER_REVIEW),
        icon: 'fa-regular fa-hourglass-half',
        color: 'blue',
      },
      {
        key: APPLICATION_STATUS.EVALUATED,
        label: APPLICATION_STATUS_LABELS.evaluated,
        value: count(APPLICATION_STATUS.EVALUATED),
        icon: 'fa-solid fa-star-half-alt',
        color: 'purple',
      },
      {
        key: APPLICATION_STATUS.GRIEVANCE,
        label: APPLICATION_STATUS_LABELS.grievance,
        value: count(APPLICATION_STATUS.GRIEVANCE),
        icon: 'fa-solid fa-gavel',
        color: 'orange',
      },
      {
        key: APPLICATION_STATUS.FINISHED,
        label: APPLICATION_STATUS_LABELS.finished,
        value: count(APPLICATION_STATUS.FINISHED),
        icon: 'fa-solid fa-circle-check',
        color: 'green',
      },
    ];
  }

  /* ============================================================
     Filters
  ============================================================ */
  applyFilters(): void {
    const term = this.searchTerm.trim().toLowerCase();

    this.filteredApplications = this.applications.filter((app) => {
      if (
        this.selectedStatus !== 'all' &&
        app.status !== this.selectedStatus
      ) {
        return false;
      }

      if (this.selectedAward !== 'all') {
        const appAwardId =
          (app as any).awardId?._id || (app as any).awardId;
        if (String(appAwardId) !== this.selectedAward) return false;
      }

      if (this.selectedCategory !== 'all') {
        const award: any = (app as any).award || (app as any).awardId;
        const category = award?.category;
        const catId =
          typeof category === 'object' ? category?._id : category;
        if (String(catId) !== this.selectedCategory) return false;
      }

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
    this.router.navigate(['/applicant/select-award']);
  }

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
     ✅ حذف المسودة
     - متاح للمتقدم بس طول ما الطلب draft
     - الباك بيرفض أي حالة تانية بـ403، فده تحسين UX مش الحماية
  ============================================================ */
  canDelete(app: Application): boolean {
    return app?.status === APPLICATION_STATUS.DRAFT;
  }

  async deleteApplication(app: Application): Promise<void> {
    if (!app._id || !this.canDelete(app) || this.deletingId) return;

    const confirmed = await this.confirmationService.confirm(
      'هل أنت متأكد من حذف هذه المسودة؟ هيتمسح الطلب بكل بياناته ومرفقاته ولا يمكن التراجع.',
      {
        title: 'حذف المسودة',
        confirmText: 'نعم، احذف',
        tone: 'danger',
      }
    );
    if (!confirmed) return;

    const id = app._id;
    this.actionError = '';
    this.deletingId = id;

    this.spService
      .deleteApplication(id)
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => (this.deletingId = null))
      )
      .subscribe({
        next: () => {
          this.applications = this.applications.filter((a) => a._id !== id);
          // نعيد حساب كل حاجة معتمدة على القائمة
          this.buildFilterOptions();
          this.computeStats();
          this.applyFilters();
        },
        error: (err) => {
          if (!isErrorPresentedGlobally(err)) {
            this.actionError = getComponentErrorMessage(
              err,
              'فشل حذف المسودة، حاول مرة أخرى'
            );
          }
        },
      });
  }

  /* ============================================================
     Helpers
  ============================================================ */
  getJournalsCount(app: Application): number {
    const evalData: any = app.internationalResearchEvaluation;

    if (Array.isArray(evalData)) return evalData.length;

    return evalData?.journals?.length || 0;
  }

  /**
   * ✅ سبب الحالة (بيظهر تحت الـbadge) — الحقل في الباك اسمه `statusReason`.
   * بيرجع null لو مفيش سبب، فالبلوك مش بيظهر.
   */
  getStatusReason(app: Application): string | null {
    const reason = (app as any)?.statusReason;
    return typeof reason === 'string' ? reason.trim() || null : null;
  }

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

  getAwardTitle(app: Application): string {
    const award: any = (app as any).award || (app as any).awardId;
    if (!award || typeof award === 'string') return 'جائزة بدون اسم';
    return award.title || award.name || 'جائزة بدون اسم';
  }

  trackById(_: number, app: Application): string {
    return app._id || String(_);
  }
}