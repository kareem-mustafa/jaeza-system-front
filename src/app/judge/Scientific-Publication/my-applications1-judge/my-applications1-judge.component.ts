// my-applications1-judge.component.ts
import { Component, OnInit, OnDestroy } from '@angular/core';
import { Router } from '@angular/router';
import { Subject, takeUntil, of } from 'rxjs';
import { switchMap, catchError, filter, take } from 'rxjs/operators';

import { AuthService } from '../../../core/services/auth.service';
import { ScientificPublishingService } from '../../../core/services/scientific-publishing.service';
import { PrizeService } from '../../../core/services/prize.service';
import {
  Application,
  APPLICATION_STATUS,
  getStatusLabel,
  getStatusColor,
} from '../../../core/models/scientificPublishingFiles';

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

  // ✅ فلتر الجائزة - ثابت على "مساهمة تكليف النشر العلمي"
  private readonly TARGET_PRIZE_KEYWORDS = [
    'مساهمة تكليف النشر العلم',
    'مساهمة تكليف النشر العلمى',
    'النشر العلم',
    'النشر العلمى',
  ];

  // ✅ حفظ ID الجائزة المستهدفة
  private targetPrizeId: string | null = null;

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

  stats: StatCard[] = [];

  private destroy$ = new Subject<void>();

  readonly getStatusLabel = getStatusLabel;
  readonly getStatusColor = getStatusColor;

  constructor(
    private router: Router,
    private authService: AuthService,
    private spService: ScientificPublishingService,
    private prizeService: PrizeService
  ) {}

  ngOnInit(): void {
    this.loadTargetPrizeThenApplications();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  /* ============================================================
     ✅ الخطوة 1: جلب الجائزة المستهدفة أولاً
  ============================================================ */
  private loadTargetPrizeThenApplications(): void {
    this.isLoading = true;
    this.error = '';

    this.prizeService.getPrizes()
      .pipe(
        catchError(() => of({ data: [] as any[] })),
        takeUntil(this.destroy$)
      )
      .subscribe((res: any) => {
        const prizes = res?.data || [];

        const targetPrize = prizes.find((p: any) => {
          const title = (p.title || '').trim();
          return this.TARGET_PRIZE_KEYWORDS.some((kw) => title.includes(kw));
        });

        if (targetPrize) {
          this.targetPrizeId = targetPrize._id;
        }

        this.loadApplications();
      });
  }

  /* ============================================================
     Load — جلب طلبات المستخدم الحالي (مفلترة على الجائزة)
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

        const allApps = apps || [];

        this.applications = this.targetPrizeId
          ? allApps.filter((app) => {
              if (app.awardId === this.targetPrizeId) return true;

              const award: any = app.award;
              const title = (award?.title || award?.name || '').trim();
              return this.TARGET_PRIZE_KEYWORDS.some((kw) =>
                title.includes(kw)
              );
            })
          : allApps;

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

      if (award) {
        const id = app.awardId || award._id || '';
        const title = award.title || award.name || 'جائزة';
        if (id && !awardsMap.has(id)) awardsMap.set(id, title);
      }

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
      if (
        this.selectedStatus !== 'all' &&
        app.status !== this.selectedStatus
      ) {
        return false;
      }

      if (
        this.selectedAward !== 'all' &&
        app.awardId !== this.selectedAward
      ) {
        return false;
      }

      if (this.selectedCategory !== 'all') {
        const catId = (app.award as any)?.category?._id;
        if (catId !== this.selectedCategory) return false;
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
     ✅ Actions — Judge Routes
  ============================================================ */
  createNewApplication(): void {
    if (!this.targetPrizeId) {
      // fallback: مفيش جائزة محددة → يختار الجائزة الأساسية الأول
      this.router.navigate(['/judge/select-prize']);
      return;
    }

    // ✅ يفتح صفحة اختيار الجائزة الفرعية مع تمرير prizeId
    this.router.navigate(['/judge/select-award'], {
      queryParams: { prizeId: this.targetPrizeId },
    });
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
    this.loadTargetPrizeThenApplications();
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
    const award: any = app.award;
    if (!award) return 'جائزة بدون اسم';
    return award.title || award.name || 'جائزة بدون اسم';
  }

  trackById(_: number, app: Application): string {
    return app._id || String(_);
  }
    /**
   * ✅ الباك بيرجع internationalResearchEvaluation كـ array مباشر
   * (مش { journals: [...] })
   */
  getJournalsCount(app: Application): number {
    const evalData: any = app.internationalResearchEvaluation;

    // ✅ شكل الباك الحالي: array مباشر
    if (Array.isArray(evalData)) return evalData.length;

    // fallback للأشكال القديمة (لو موجودة)
    return evalData?.journals?.length || 0;
  }
}
