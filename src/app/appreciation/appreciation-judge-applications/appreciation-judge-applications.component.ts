import {
  Component,
  OnInit,
  OnDestroy,
  inject,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
} from '@angular/core';
import { Router } from '@angular/router';
import { FormControl } from '@angular/forms';
import {
  Subject,
  takeUntil,
  finalize,
  debounceTime,
  distinctUntilChanged,
  of,
  forkJoin,
} from 'rxjs';
import { catchError } from 'rxjs/operators';

import { AppreciationService } from '../services/appreciation.service';
import { NotificationService } from '../../core/services/notification.service';
import { CategoryService } from '../../core/services/category.service';
import { AwardService } from '../../core/services/award.service';
import { PrizeService } from '../../core/services/prize.service';
import {
  AppreciationApplication,
  AppreciationApplicant,
  AppreciationStatus,
  APPRECIATION_STATUS_LABELS,
} from '../models/appreciation.models';
import { Category } from '../../core/models/category';
import { Award } from '../../core/models/award';
import { Prize } from '../../core/models/prize';
import { getComponentErrorMessage } from '../../core/utils/error-presentation';
import { awardTypeIdOf } from '../../core/utils/award-scope';
import {
  appreciationDetailsRoute,
  appreciationEvaluationRoute,
} from '../utils/appreciation-routes';

/** جائزة الجامعة التقديرية — قطاع العلوم والبحث العلمي التطبيقي */
const PRIZE_TITLE_KEYWORD = 'تقديرية';

@Component({
  selector: 'app-appreciation-judge-applications',
  templateUrl: './appreciation-judge-applications.component.html',
  styleUrls: ['./appreciation-judge-applications.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppreciationJudgeApplicationsComponent
  implements OnInit, OnDestroy
{
  private readonly router = inject(Router);
  private readonly service = inject(AppreciationService);
  private readonly categoryService = inject(CategoryService);
  private readonly awardService = inject(AwardService);
  private readonly prizeService = inject(PrizeService);
  private readonly notificationService = inject(NotificationService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly destroy$ = new Subject<void>();

  readonly getStatusLabel = (status: AppreciationStatus): string =>
    APPRECIATION_STATUS_LABELS[status];

  applications: AppreciationApplication[] = [];
  filteredApplications: AppreciationApplication[] = [];
  paginatedApplications: AppreciationApplication[] = [];
  loading = false;
  error: string | null = null;
  updatingStatusId: string | null = null;

  // Filters
  searchControl = new FormControl('');
  selectedStatus: AppreciationStatus | 'all' = 'all';

  selectedPrize = 'all';
  availablePrizes: Array<{ _id: string; title: string }> = [];

  selectedCategory = 'all';
  availableCategories: Category[] = [];

  private allCategories: Category[] = [];
  private allAwards: Award[] = [];
  fixedPrize: Prize | null = null;

  readonly statusOptions: Array<{
    value: AppreciationStatus | 'all';
    label: string;
  }> = [
    { value: 'all', label: 'جميع الحالات' },
    { value: 'draft', label: APPRECIATION_STATUS_LABELS.draft },
    { value: 'pending', label: APPRECIATION_STATUS_LABELS.pending },
    { value: 'under_review', label: APPRECIATION_STATUS_LABELS.under_review },
    { value: 'evaluated', label: APPRECIATION_STATUS_LABELS.evaluated },
  ];

  // Pagination
  currentPage = 1;
  readonly pageSize = 10;
  totalPages = 0;

  ngOnInit(): void {
    this.setupSearchListener();
    this.loadApplications();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  loadApplications(): void {
    this.loading = true;
    this.error = null;
    this.cdr.markForCheck();

    forkJoin({
      apps: this.service.getApplicationsByJudge().pipe(
        catchError((err) => {
          this.error = getComponentErrorMessage(
            err,
            'فشل تحميل الطلبات المسندة إليك',
          );
          this.notificationService.showError(this.error, this.error);
          return of([] as AppreciationApplication[]);
        }),
      ),
      categories: this.categoryService.getCategories().pipe(
        catchError(() => of({ success: false, data: [] as Category[] })),
      ),
      awards: this.awardService.getAwards().pipe(
        catchError(() => of({ success: false, data: [] as Award[] })),
      ),
      prizes: this.prizeService.getPrizes().pipe(
        catchError(() => of({ success: false, data: [] as Prize[] })),
      ),
    })
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.loading = false;
          this.cdr.markForCheck();
        }),
      )
      .subscribe(({ apps, categories, awards, prizes }) => {
        this.applications = apps || [];
        this.allCategories = categories?.data || [];
        this.allAwards = awards?.data || [];
        this.fixedPrize = this.findPrize(prizes?.data || []);
        this.availableCategories = this.buildAvailableCategories();
        this.availablePrizes = this.buildAllAwardsOptions();
        this.refreshAvailablePrizesForCategory();
        this.applyFilters();
      });
  }

  refresh(): void {
    this.loadApplications();
  }

  retry(): void {
    this.loadApplications();
  }

  private setupSearchListener(): void {
    this.searchControl.valueChanges
      .pipe(debounceTime(300), distinctUntilChanged(), takeUntil(this.destroy$))
      .subscribe(() => this.applyFilters());
  }

  private buildAvailableCategories(): Category[] {
    let list: Category[];

    if (this.fixedPrize) {
      const prizeId = this.fixedPrize._id;
      list = this.allCategories.filter(
        (cat) => this.resolveCategoryPrizeId(cat) === prizeId,
      );
      if (list.length === 0) list = this.allCategories;
    } else {
      list = this.allCategories;
    }

    return this.dedupeCategories(list);
  }

  private dedupeCategories(categories: Category[]): Category[] {
    const byTitle = new Map<string, Category>();
    for (const cat of categories) {
      const key = this.normalizeArabic(cat.title || '');
      if (key && !byTitle.has(key)) {
        byTitle.set(key, cat);
      }
    }
    return Array.from(byTitle.values()).sort((a, b) =>
      (a.title || '').localeCompare(b.title || '', 'ar'),
    );
  }

  private normalizeArabic(str: string): string {
    return (str || '')
      .replace(/[\u064B-\u065F\u0670]/g, '')
      .replace(/[إأآا]/g, 'ا')
      .replace(/ى/g, 'ي')
      .replace(/ؤ/g, 'و')
      .replace(/ئ/g, 'ي')
      .replace(/ة/g, 'ه')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
  }

  private resolveCategoryPrizeId(cat: Category): string | null {
    const raw = (cat as any).type || (cat as any).prize;
    if (!raw) return null;
    return typeof raw === 'object' ? raw._id || raw.id : raw;
  }

  private findPrize(prizes: Prize[]): Prize | null {
    return (
      prizes.find((p) => (p.title || '').includes(PRIZE_TITLE_KEYWORD)) || null
    );
  }

  private buildAllAwardsOptions(): Array<{ _id: string; title: string }> {
    if (!this.allAwards || this.allAwards.length === 0) {
      const seen = new Map<string, string>();
      for (const app of this.applications) {
        const award: any = app.awardId;
        if (!award || typeof award === 'string') continue;
        if (award._id && award.title && !seen.has(award._id)) {
          seen.set(award._id, award.title);
        }
      }
      return Array.from(seen, ([_id, title]) => ({ _id, title }));
    }

    let list = this.allAwards.slice();

    if (this.fixedPrize) {
      const prizeId = this.fixedPrize._id;
      const filtered = list.filter((a) => awardTypeIdOf(a) === prizeId);
      if (filtered.length > 0) list = filtered;
    }

    const byId = new Map<string, string>();
    for (const a of list) {
      if (a._id && a.title && !byId.has(a._id)) {
        byId.set(a._id, a.title);
      }
    }

    return Array.from(byId, ([_id, title]) => ({ _id, title })).sort((a, b) =>
      a.title.localeCompare(b.title, 'ar'),
    );
  }

  private refreshAvailablePrizesForCategory(): void {
    const allPrizes = this.buildAllAwardsOptions();

    if (this.selectedCategory === 'all') {
      this.availablePrizes = allPrizes;
      this.resetInvalidPrizeSelection();
      return;
    }

    const awardCategoryMap = new Map<string, string>();
    for (const a of this.allAwards) {
      const catId = this.resolveAwardCategoryId(a);
      if (catId) awardCategoryMap.set(a._id, catId);
    }

    let filtered: Array<{ _id: string; title: string }> = [];

    if (awardCategoryMap.size > 0) {
      filtered = allPrizes.filter(
        (p) => awardCategoryMap.get(p._id) === this.selectedCategory,
      );
    }

    if (filtered.length === 0) {
      const awardIdsInCategory = new Set<string>();
      for (const app of this.applications) {
        if (this.resolveCategoryId(app) === this.selectedCategory) {
          const awardId = this.getAwardId(app);
          if (awardId) awardIdsInCategory.add(awardId);
        }
      }
      filtered = allPrizes.filter((p) => awardIdsInCategory.has(p._id));
    }

    this.availablePrizes = filtered.length > 0 ? filtered : allPrizes;

    this.resetInvalidPrizeSelection();
  }

  private resetInvalidPrizeSelection(): void {
    if (
      this.selectedPrize !== 'all' &&
      !this.availablePrizes.some((p) => p._id === this.selectedPrize)
    ) {
      this.selectedPrize = 'all';
    }
  }

  private resolveAwardCategoryId(award: Award): string | null {
    const raw = (award as any).category || (award as any).categoryId;
    if (!raw) return null;
    return typeof raw === 'object' ? raw._id || raw.id : raw;
  }

  private resolveCategoryId(app: AppreciationApplication): string | null {
    const raw = (app as any).categoryId || (app as any).category;
    if (raw) {
      return typeof raw === 'object' ? raw._id || raw.id : raw;
    }

    const award = (app as any).awardId;
    if (award && typeof award === 'object') {
      const awardCat = award.category || award.categoryId;
      if (awardCat) {
        return typeof awardCat === 'object'
          ? awardCat._id || awardCat.id
          : awardCat;
      }
    }

    const applicant = (app as any).applicantId;
    if (applicant && typeof applicant === 'object') {
      const userCat = applicant.category || applicant.categoryId;
      if (userCat) {
        return typeof userCat === 'object'
          ? userCat._id || userCat.id
          : userCat;
      }
    }

    return null;
  }

  private getAwardId(app: AppreciationApplication): string | null {
    const award: any = app.awardId;
    if (!award) return null;
    if (typeof award === 'string') return award;
    return award._id || null;
  }

  applyFilters(): void {
    const term = (this.searchControl.value || '').trim().toLowerCase();

    this.filteredApplications = this.applications.filter((app) => {
      if (this.selectedStatus !== 'all' && app.status !== this.selectedStatus) {
        return false;
      }
      if (
        this.selectedPrize !== 'all' &&
        this.getAwardId(app) !== this.selectedPrize
      ) {
        return false;
      }
      if (
        this.selectedCategory !== 'all' &&
        this.resolveCategoryId(app) !== this.selectedCategory
      ) {
        return false;
      }
      return !term || this.buildSearchText(app).includes(term);
    });

    this.currentPage = 1;
    this.updatePagination();
    this.cdr.markForCheck();
  }

  private buildSearchText(app: AppreciationApplication): string {
    const applicant = this.getApplicantObj(app);
    return [
      app.referenceCode,
      this.getAwardTitle(app),
      applicant?.fullName,
      applicant?.email,
      applicant?.NID,
      applicant?.phoneNumber,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
  }

  onStatusChange(): void {
    this.applyFilters();
  }

  onPrizeChange(): void {
    this.applyFilters();
  }

  onCategoryChange(): void {
    this.refreshAvailablePrizesForCategory();
    this.applyFilters();
  }

  clearFilters(): void {
    this.searchControl.setValue('', { emitEvent: false });
    this.selectedStatus = 'all';
    this.selectedPrize = 'all';
    this.selectedCategory = 'all';
    this.availablePrizes = this.buildAllAwardsOptions();
    this.applyFilters();
  }

  get hasActiveFilters(): boolean {
    return (
      !!this.searchControl.value?.trim() ||
      this.selectedStatus !== 'all' ||
      this.selectedPrize !== 'all' ||
      this.selectedCategory !== 'all'
    );
  }

  updatePagination(): void {
    this.totalPages = Math.ceil(this.filteredApplications.length / this.pageSize);
    this.currentPage = Math.min(this.currentPage, Math.max(1, this.totalPages));

    const start = (this.currentPage - 1) * this.pageSize;
    this.paginatedApplications = this.filteredApplications.slice(
      start,
      start + this.pageSize,
    );
  }

  goToPage(page: number): void {
    if (page < 1 || page > this.totalPages || page === this.currentPage) return;
    this.currentPage = page;
    this.updatePagination();
    this.cdr.markForCheck();
  }

  get stats(): {
    total: number;
    draft: number;
    pending: number;
    underReview: number;
    evaluated: number;
  } {
    const count = (status: AppreciationStatus) =>
      this.applications.filter((a) => a.status === status).length;

    return {
      total: this.applications.length,
      draft: count('draft'),
      pending: count('pending'),
      underReview: count('under_review'),
      evaluated: count('evaluated'),
    };
  }

  private getApplicantObj(
    app: AppreciationApplication,
  ): AppreciationApplicant | null {
    const applicantId = app.applicantId;
    if (applicantId && typeof applicantId === 'object') return applicantId;
    if (typeof applicantId === 'string' && applicantId) {
      return { _id: applicantId };
    }
    return null;
  }

  getApplicantName(app: AppreciationApplication): string {
    const applicant = this.getApplicantObj(app);
    return applicant?.fullName || applicant?.email || 'غير معروف';
  }

  getApplicantEmail(app: AppreciationApplication): string {
    return this.getApplicantObj(app)?.email || '—';
  }

  getApplicantInitial(app: AppreciationApplication): string {
    const name = this.getApplicantName(app);
    if (name === 'غير معروف') return '?';
    const clean = name.replace(/^\s*(?:أ\.?\s*د|د|أ|م)\s*[\/.]\s*/, '');
    return (clean || name).charAt(0).toUpperCase();
  }

  getAwardTitle(app: AppreciationApplication): string {
    const award = app.awardId;
    if (!award || typeof award === 'string') return '—';
    return award.title || '—';
  }

  getAppStatusLabel(app: AppreciationApplication): string {
    return APPRECIATION_STATUS_LABELS[app.status] ?? app.status;
  }

  getPublishedWorksCount(app: AppreciationApplication): number {
    return app.scientificActivity?.publishedWorks?.length || 0;
  }

  formatDate(value: string | null, fallback = '—'): string {
    if (!value) return fallback;
    const d = new Date(value);
    if (isNaN(d.getTime())) return fallback;
    return d.toLocaleDateString('ar-EG', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  }

  trackByAppId(_: number, app: AppreciationApplication): string {
    return app._id || String(_);
  }

  trackByPrizeId(_: number, prize: { _id: string }): string {
    return prize._id;
  }

  trackByCategoryId(_: number, category: Category): string {
    return category._id;
  }

  viewDetails(app: AppreciationApplication): void {
    if (!app._id) return;
    this.router.navigateByUrl(appreciationDetailsRoute('judge', app._id));
  }

  judgeApplication(app: AppreciationApplication): void {
    if (!app._id || this.updatingStatusId === app._id) return;

    const goToEvaluate = () =>
      this.router.navigateByUrl(appreciationEvaluationRoute('judge', app._id));

    if (app.status !== 'pending') {
      goToEvaluate();
      return;
    }

    this.updatingStatusId = app._id;
    this.cdr.markForCheck();

    this.service
      .updateApplicationStatus({
        applicationId: app._id,
        status: 'under_review',
      })
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.updatingStatusId = null;
          this.cdr.markForCheck();
        }),
      )
      .subscribe({
        next: (updated) => {
          const idx = this.applications.findIndex((a) => a._id === app._id);
          if (idx !== -1) {
            this.applications[idx] = {
              ...this.applications[idx],
              status: updated?.status ?? 'under_review',
            };
            this.applyFilters();
          }
          goToEvaluate();
        },
        error: () => goToEvaluate(),
      });
  }
}
