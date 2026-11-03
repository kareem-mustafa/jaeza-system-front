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
} from 'rxjs';
import { catchError } from 'rxjs/operators';

import { HumanAppreciationService } from '../services/appreciation-human.service';
import { NotificationService } from '../../core/services/notification.service';
import {
  HumanAppreciationApplication,
  HumanApplicant,
  HumanAppreciationStatus,
  HUMAN_STATUS_LABELS,
} from '../models/appreciation-human.models';
import { getComponentErrorMessage } from '../../core/utils/error-presentation';
import {
  humanDetailsRoute,
  humanEvaluationRoute,
} from '../utils/appreciation-human-routes';

@Component({
  selector: 'app-appreciation-human-judge-applications',
  templateUrl: './appreciation-human-judge-applications.component.html',
  styleUrls: ['./appreciation-human-judge-applications.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HumanAppreciationJudgeApplicationsComponent implements OnInit, OnDestroy {
  private readonly router = inject(Router);
  private readonly service = inject(HumanAppreciationService);
  private readonly notificationService = inject(NotificationService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly destroy$ = new Subject<void>();

  readonly getStatusLabel = (status: HumanAppreciationStatus): string =>
    HUMAN_STATUS_LABELS[status];

  // List
  applications: HumanAppreciationApplication[] = [];
  filteredApplications: HumanAppreciationApplication[] = [];
  paginatedApplications: HumanAppreciationApplication[] = [];
  loading = false;
  error: string | null = null;
  updatingStatusId: string | null = null;

  // Filters
  searchControl = new FormControl('');
  selectedStatus: HumanAppreciationStatus | 'all' = 'all';
  /** 🏆 فلتر الجائزة: 'all' أو _id الجائزة */
  selectedPrize = 'all';
  /** الجوائز الموجودة فعلاً في الطلبات المسندة (بدون تكرار) */
  availablePrizes: Array<{ _id: string; title: string }> = [];

  readonly statusOptions: Array<{
    value: HumanAppreciationStatus | 'all';
    label: string;
  }> = [
    { value: 'all', label: 'جميع الحالات' },
    { value: 'draft', label: HUMAN_STATUS_LABELS.draft },
    { value: 'pending', label: HUMAN_STATUS_LABELS.pending },
    { value: 'under_review', label: HUMAN_STATUS_LABELS.under_review },
    { value: 'evaluated', label: HUMAN_STATUS_LABELS.evaluated },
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

    this.service
      .getApplicationsByJudge()
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.loading = false;
          this.cdr.markForCheck();
        }),
        catchError((err) => {
          this.error = getComponentErrorMessage(
            err,
            'فشل تحميل الطلبات المسندة إليك',
          );
          this.notificationService.showError(this.error, this.error);
          this.applications = [];
          this.filteredApplications = [];
          this.paginatedApplications = [];
          this.availablePrizes = [];
          return of([] as HumanAppreciationApplication[]);
        }),
      )
      .subscribe((apps) => {
        this.applications = apps || [];
        this.buildPrizeOptions();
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

  /** يستخرج قائمة الجوائز من الطلبات نفسها (يجب أن تكون الجائزة populated ولها عنوان). */
  private buildPrizeOptions(): void {
    const seen = new Map<string, string>();

    for (const app of this.applications) {
      const award: any = app.awardId;
      if (!award || typeof award === 'string') continue;
      if (award._id && award.title && !seen.has(award._id)) {
        seen.set(award._id, award.title);
      }
    }

    this.availablePrizes = Array.from(seen, ([_id, title]) => ({ _id, title }));

    // لو الجائزة المختارة مبقتش موجودة بعد التحديث، نرجع لـ "الكل"
    if (
      this.selectedPrize !== 'all' &&
      !seen.has(this.selectedPrize)
    ) {
      this.selectedPrize = 'all';
    }
  }

  private getAwardId(app: HumanAppreciationApplication): string | null {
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
      if (this.selectedPrize !== 'all' && this.getAwardId(app) !== this.selectedPrize) {
        return false;
      }
      return !term || this.buildSearchText(app).includes(term);
    });

    this.currentPage = 1;
    this.updatePagination();
    this.cdr.markForCheck();
  }

  private buildSearchText(app: HumanAppreciationApplication): string {
    const applicant = this.getApplicantObj(app);
    const researches = this.getResearches(app);

    return [
      app.referenceCode,
      this.getAwardTitle(app),
      applicant?.fullName,
      applicant?.email,
      applicant?.NID,
      applicant?.phoneNumber,
      ...researches.map((r: any) => r?.researchTitle),
      ...researches.map((r: any) => r?.journalTitle),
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

  clearFilters(): void {
    this.searchControl.setValue('', { emitEvent: false });
    this.selectedStatus = 'all';
    this.selectedPrize = 'all';
    this.applyFilters();
  }

  get hasActiveFilters(): boolean {
    return (
      !!this.searchControl.value?.trim() ||
      this.selectedStatus !== 'all' ||
      this.selectedPrize !== 'all'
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
    const count = (status: HumanAppreciationStatus) =>
      this.applications.filter((a) => a.status === status).length;

    return {
      total: this.applications.length,
      draft: count('draft'),
      pending: count('pending'),
      underReview: count('under_review'),
      evaluated: count('evaluated'),
    };
  }

  private getApplicantObj(app: HumanAppreciationApplication): HumanApplicant | null {
    const applicantId = app.applicantId;
    if (applicantId && typeof applicantId === 'object') return applicantId;
    if (typeof applicantId === 'string' && applicantId) {
      return { _id: applicantId };
    }
    return null;
  }

  getApplicantName(app: HumanAppreciationApplication): string {
    const applicant = this.getApplicantObj(app);
    return applicant?.fullName || applicant?.email || 'غير معروف';
  }

  getApplicantEmail(app: HumanAppreciationApplication): string {
    return this.getApplicantObj(app)?.email || '—';
  }

  getApplicantInitial(app: HumanAppreciationApplication): string {
    const name = this.getApplicantName(app);
    if (name === 'غير معروف') return '?';
    const clean = name.replace(/^\s*(?:أ\.?\s*د|د|أ|م)\s*[\/.]\s*/, '');
    return (clean || name).charAt(0).toUpperCase();
  }

  getAwardTitle(app: HumanAppreciationApplication): string {
    const award = app.awardId;
    if (!award || typeof award === 'string') return '—';
    return award.title || '—';
  }

  private getResearches(app: HumanAppreciationApplication): any[] {
    return Array.isArray(app.internationalResearchEvaluation)
      ? app.internationalResearchEvaluation
      : [];
  }

  getResearchesCount(app: HumanAppreciationApplication): number {
    return this.getResearches(app).length;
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

  trackByAppId(_: number, app: HumanAppreciationApplication): string {
    return app._id || String(_);
  }

  trackByPrizeId(_: number, prize: { _id: string }): string {
    return prize._id;
  }

  viewDetails(app: HumanAppreciationApplication): void {
    if (!app._id) return;
    this.router.navigateByUrl(humanDetailsRoute('judge', app._id));
  }

  judgeApplication(app: HumanAppreciationApplication): void {
    if (!app._id || this.updatingStatusId === app._id) return;

    const goToEvaluate = () =>
      this.router.navigateByUrl(humanEvaluationRoute('judge', app._id));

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