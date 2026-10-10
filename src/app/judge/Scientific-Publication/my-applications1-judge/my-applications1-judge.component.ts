// my-applications1-judge.component.ts
import { Component, OnInit, OnDestroy } from '@angular/core';
import { Router } from '@angular/router';
import { Subject, of } from 'rxjs';
import { switchMap, catchError, filter, take, takeUntil,finalize } from 'rxjs/operators';

import { AuthService } from '../../../core/services/auth.service';
import { ScientificPublishingService } from '../../../core/services/scientific-publishing.service';
import {
  Application,
  APPLICATION_STATUS,
  APPLICATION_STATUS_LABELS,
  getStatusLabel,
  getStatusColor,
} from '../../../core/models/scientificPublishingFiles';
import { getComponentErrorMessage,isErrorPresentedGlobally } from '../../../core/utils/error-presentation';
import { ConfirmationService } from 'src/app/core/services/confirmation.service';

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
  selector: 'app-my-applications1-judge',
  templateUrl: './my-applications1-judge.component.html',
  styleUrls: ['./my-applications1-judge.component.css'],
})
export class MyApplications1JudgeComponent implements OnInit, OnDestroy {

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
     ✅ استخراج ID من قيمة قد تكون string أو object
  ============================================================ */
  private extractId(value: any): string {
    if (!value) return '';
    if (typeof value === 'string') return value;
    return String(value._id || value.id || '');
  }

  /* ============================================================
     Load — جلب طلبات المحكم الحالي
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

          // ✅ جلب كل طلبات المحكم (بدون فلترة على جائزة معينة)
          return this.spService.getApplicationsByUserId(this.userId);
        }),
        catchError((err) => {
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

        // ✅ عرض كل الطلبات التي قدّمها المحكم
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
      const award: any = app.award || app.awardId;

      if (award) {
        const id = this.extractId(app.awardId) || this.extractId(award);
        const title = award.title || award.name || 'جائزة';
        if (id && !awardsMap.has(id)) awardsMap.set(id, title);
      }

      const category = award?.category;
      if (category) {
        const catId = this.extractId(category);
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
      // فلتر الحالة
      if (
        this.selectedStatus !== 'all' &&
        app.status !== this.selectedStatus
      ) {
        return false;
      }

      // ✅ فلتر الجائزة — مع مقارنة ID سواء كان string أو object
      if (this.selectedAward !== 'all') {
        const appAwardId = this.extractId(app.awardId);
        if (appAwardId !== this.selectedAward) return false;
      }

      // فلتر القطاع
      if (this.selectedCategory !== 'all') {
        const award: any = app.award || app.awardId;
        const catId = this.extractId(award?.category);
        if (catId !== this.selectedCategory) return false;
      }

      // فلتر البحث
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
     ✅ Actions — Judge Routes
  ============================================================ */
  createNewApplication(): void {
    // ✅ فتح صفحة اختيار الجائزة مباشرة
    this.router.navigate(['/judge/select-award']);
  }

  openApplication(app: Application): void {
    if (!app._id) return;
    this.router.navigate([
      '/judge/scientific-publishing',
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
    const award: any = app.award || app.awardId;
    if (!award) return 'جائزة بدون اسم';
    return award.title || award.name || 'جائزة بدون اسم';
  }

  trackById(_: number, app: Application): string {
    return app._id || String(_);
  }

  /**
   * ✅ الباك بيرجع internationalResearchEvaluation كـ array مباشر
   */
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
}
