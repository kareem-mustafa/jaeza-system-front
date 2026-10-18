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

import { SuperiorityService } from '../services/superiority.service';
import { NotificationService } from '../../core/services/notification.service';
import {
  SuperiorityApplication,
  SuperiorityApplicant,
  SuperiorityStatus,
  SUPERIORITY_STATUS_LABELS,
} from '../models/superiority.models';
import { getComponentErrorMessage } from '../../core/utils/error-presentation';
import {
  superiorityDetailsRoute,
  superiorityEvaluationRoute,
} from '../utils/superiority-routes';

/**
 * ✅ صفحة "طلبات التفوق المسندة إليّ" (المحكّم)
 * ==================================================================
 * نفس تصميم صفحة "الطلبات المسندة إليّ" في جائزة النشر العلمي
 * (`management/applications-management` — نسخة المحكّم):
 *   هيدر + كروت إحصائيات + فلتر + جدول (صورة/إيميل المتقدم + الأبحاث + الحالة)
 *   + أزرار "بدء التحكيم" و"عرض التفاصيل" و"رفع التقرير الموقّع".
 *
 * ⚠️ الصفحة دي بتظهر للمحكّم عبر `/judge/assigned-applications`
 *    (الـdispatcher بيختارها لما الجائزة المختارة = تفوق).
 */
@Component({
  selector: 'app-superiority-judge-applications',
  templateUrl: './superiority-judge-applications.component.html',
  styleUrls: ['./superiority-judge-applications.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SuperiorityJudgeApplicationsComponent implements OnInit, OnDestroy {
  private readonly router = inject(Router);
  private readonly service = inject(SuperiorityService);
  private readonly notificationService = inject(NotificationService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly destroy$ = new Subject<void>();

  readonly getStatusLabel = (status: SuperiorityStatus): string =>
    SUPERIORITY_STATUS_LABELS[status];

  // List
  applications: SuperiorityApplication[] = [];
  filteredApplications: SuperiorityApplication[] = [];
  paginatedApplications: SuperiorityApplication[] = [];
  loading = false;
  error: string | null = null;
  updatingStatusId: string | null = null;

  // Filters
  searchControl = new FormControl('');
  selectedStatus: SuperiorityStatus | 'all' = 'all';
  readonly statusOptions: Array<{
    value: SuperiorityStatus | 'all';
    label: string;
  }> = [
    { value: 'all', label: 'جميع الحالات' },
    { value: 'draft', label: SUPERIORITY_STATUS_LABELS.draft },
    { value: 'pending', label: SUPERIORITY_STATUS_LABELS.pending },
    { value: 'under_review', label: SUPERIORITY_STATUS_LABELS.under_review },
    { value: 'evaluated', label: SUPERIORITY_STATUS_LABELS.evaluated },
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

  /* ============================================================
     Load Applications (assigned to current judge)
     ============================================================ */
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
          return of([] as SuperiorityApplication[]);
        }),
      )
      .subscribe((apps) => {
        this.applications = apps || [];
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

  /* ============================================================
     Filters
     ============================================================ */
  applyFilters(): void {
    const term = (this.searchControl.value || '').trim().toLowerCase();

    this.filteredApplications = this.applications.filter((app) => {
      if (this.selectedStatus !== 'all' && app.status !== this.selectedStatus) {
        return false;
      }
      return !term || this.buildSearchText(app).includes(term);
    });

    this.currentPage = 1;
    this.updatePagination();
    this.cdr.markForCheck();
  }

  private buildSearchText(app: SuperiorityApplication): string {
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

  clearFilters(): void {
    this.searchControl.setValue('', { emitEvent: false });
    this.selectedStatus = 'all';
    this.applyFilters();
  }

  get hasActiveFilters(): boolean {
    return (
      !!this.searchControl.value?.trim() || this.selectedStatus !== 'all'
    );
  }

  /* ============================================================
     Pagination
     ============================================================ */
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

  /* ============================================================
     Stats
     ============================================================ */
  get stats(): {
    total: number;
    draft: number;
    pending: number;
    underReview: number;
    evaluated: number;
  } {
    const count = (status: SuperiorityStatus) =>
      this.applications.filter((a) => a.status === status).length;

    return {
      total: this.applications.length,
      draft: count('draft'),
      pending: count('pending'),
      underReview: count('under_review'),
      evaluated: count('evaluated'),
    };
  }

  /* ============================================================
     Row helpers
     ============================================================ */
  private getApplicantObj(app: SuperiorityApplication): SuperiorityApplicant | null {
    const applicantId = app.applicantId;
    if (applicantId && typeof applicantId === 'object') return applicantId;
    if (typeof applicantId === 'string' && applicantId) {
      return { _id: applicantId };
    }
    return null;
  }

  getApplicantName(app: SuperiorityApplication): string {
    const applicant = this.getApplicantObj(app);
    return applicant?.fullName || applicant?.email || 'غير معروف';
  }

  getApplicantEmail(app: SuperiorityApplication): string {
    return this.getApplicantObj(app)?.email || '—';
  }

  getApplicantInitial(app: SuperiorityApplication): string {
    const name = this.getApplicantName(app);
    if (name === 'غير معروف') return '?';
    const clean = name.replace(/^\s*(?:أ\.?\s*د|د|أ|م)\s*[\/.]\s*/, '');
    return (clean || name).charAt(0).toUpperCase();
  }

  getAwardTitle(app: SuperiorityApplication): string {
    const award = app.awardId;
    if (!award || typeof award === 'string') return '—';
    return award.title || '—';
  }

  private getResearches(app: SuperiorityApplication): any[] {
    return Array.isArray(app.internationalResearchEvaluation)
      ? app.internationalResearchEvaluation
      : [];
  }

  getResearchesCount(app: SuperiorityApplication): number {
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

  trackByAppId(_: number, app: SuperiorityApplication): string {
    return app._id || String(_);
  }

  /* ============================================================
     Actions
     ============================================================ */
  viewDetails(app: SuperiorityApplication): void {
    if (!app._id) return;
    this.router.navigateByUrl(superiorityDetailsRoute('judge', app._id));
  }

  /** Pending → under_review، وبعدها صفحة تقييم التفوق. */
  judgeApplication(app: SuperiorityApplication): void {
    if (!app._id || this.updatingStatusId === app._id) return;

    const goToEvaluate = () =>
      this.router.navigateByUrl(superiorityEvaluationRoute('judge', app._id));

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
