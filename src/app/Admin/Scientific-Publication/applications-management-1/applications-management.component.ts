// applications-management.component.ts
import {
  Component,
  OnInit,
  OnDestroy,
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
} from 'rxjs';

import {
  Application,
  ApplicationStatus,
  APPLICATION_STATUS,
  APPLICATION_STATUS_LABELS,
  getStatusLabel,
} from '../../../core/models/scientificPublishingFiles';
import { ScientificPublishingService } from '../../../core/services/scientific-publishing.service';

/**
 * ✅ ID النوع الخاص بجائزة "مساهمة تكليف النشر العلمى"
 * كل جوائز النوع ده ليها نفس الـ type في الـ DB
 */
const TARGET_AWARD_TYPE_ID = '6aa204e7e33a70ce12fe093e';

/**
 * ✅ عنوان الجائزة (للعرض في الهيدر بس، مش للفلترة)
 */
const TARGET_AWARD_TITLE = 'جائزة مساهمة تكليف النشر العلمى';

@Component({
  selector: 'app-applications-management',
  templateUrl: './applications-management.component.html',
  styleUrls: ['./applications-management.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ApplicationsManagementComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();

  /** عنوان الجائزة للعرض */
  readonly targetAwardTitle = TARGET_AWARD_TITLE;

  // ============ Data ============
  /** الطلبات الخاصة بالجائزة دي بس */
  applications: Application[] = [];

  filteredApplications: Application[] = [];
  paginatedApplications: Application[] = [];

  // ============ UI State ============
  loading = false;
  error: string | null = null;

  // ============ Filters ============
  searchControl = new FormControl('');
  selectedStatus: ApplicationStatus | 'all' = 'all';

  // ============ Pagination (ثابت 10) ============
  currentPage = 1;
  readonly pageSize = 10;
  totalPages = 0;

  // ============ Status Options ============
  readonly statusOptions: Array<{ value: ApplicationStatus | 'all'; label: string }> = [
    { value: 'all', label: 'جميع الحالات' },
    { value: APPLICATION_STATUS.DRAFT, label: APPLICATION_STATUS_LABELS.draft },
    { value: APPLICATION_STATUS.PENDING, label: APPLICATION_STATUS_LABELS.pending },
    { value: APPLICATION_STATUS.UNDER_REVIEW, label: APPLICATION_STATUS_LABELS.under_review },
    { value: APPLICATION_STATUS.EVALUATED, label: APPLICATION_STATUS_LABELS.evaluated },
    { value: APPLICATION_STATUS.REJECTED, label: APPLICATION_STATUS_LABELS.rejected },
    { value: APPLICATION_STATUS.ACCEPTED, label: APPLICATION_STATUS_LABELS.accepted },
  ];

  constructor(
    private service: ScientificPublishingService,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.setupSearchListener();
    this.loadApplications();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  /* ============================================================
     Setup
  ============================================================ */
  private setupSearchListener(): void {
    this.searchControl.valueChanges
      .pipe(debounceTime(300), distinctUntilChanged(), takeUntil(this.destroy$))
      .subscribe(() => {
        this.currentPage = 1;
        this.applyFilters();
      });
  }

  /* ============================================================
     Load
  ============================================================ */
  loadApplications(): void {
    this.loading = true;
    this.error = null;

    this.service
      .getAllApplications()
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.loading = false;
          this.cdr.markForCheck();
        })
      )
      .subscribe({
        next: (apps) => {
          // ✅ فلترة على award.type (الأدق)
          this.applications = apps.filter((app) => this.matchesTargetAward(app));
          this.applyFilters();
        },
        error: (err) => {
          this.error = err?.error?.message || 'فشل تحميل الطلبات';
          this.applications = [];
          this.filteredApplications = [];
          this.paginatedApplications = [];
          this.cdr.markForCheck();
        },
      });
  }

  refresh(): void {
    this.loadApplications();
  }

  /**
   * ✅ هل الطلب بتاع الجائزة المطلوبة؟
   * - أولوية للفلترة بـ type (أدق)
   * - fallback على title (للأمان)
   */
  private matchesTargetAward(app: Application): boolean {
    const award = app.award;
    if (!award) return false;

    // الفلترة الأساسية بـ type
    const typeId = typeof award.type === 'object' ? award.type?._id : award.type;
    if (typeId === TARGET_AWARD_TYPE_ID) return true;

    // fallback: لو مفيش type، فلتر بالعنوان (مع trim)
    const title = (award.title || '').trim();
    return title === TARGET_AWARD_TITLE;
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

      if (term) {
        const haystack = [
          app.referenceCode,
          app.personalData?.fullName,
          app.personalData?.email,
          app.personalData?.nationalId,
          app.personalData?.college,
          ...(app.internationalResearchEvaluation?.journals || []).map(
            (j) => j.researchTitle
          ),
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();

        if (!haystack.includes(term)) return false;
      }

      return true;
    });

    this.currentPage = 1;
    this.updatePagination();
    this.cdr.markForCheck();
  }

  onStatusChange(): void {
    this.currentPage = 1;
    this.applyFilters();
  }

  clearFilters(): void {
    this.searchControl.setValue('', { emitEvent: false });
    this.selectedStatus = 'all';
    this.applyFilters();
  }

  get hasActiveFilters(): boolean {
    return !!this.searchControl.value || this.selectedStatus !== 'all';
  }

  /* ============================================================
     Pagination — ثابت 10
  ============================================================ */
  updatePagination(): void {
    this.totalPages = Math.ceil(this.filteredApplications.length / this.pageSize);
    if (this.currentPage > this.totalPages) {
      this.currentPage = Math.max(1, this.totalPages);
    }

    const start = (this.currentPage - 1) * this.pageSize;
    const end = start + this.pageSize;
    this.paginatedApplications = this.filteredApplications.slice(start, end);
  }

  goToPage(page: number): void {
    if (page < 1 || page > this.totalPages || page === this.currentPage) return;
    this.currentPage = page;
    this.updatePagination();
    this.cdr.markForCheck();
  }

  nextPage(): void {
    this.goToPage(this.currentPage + 1);
  }

  prevPage(): void {
    this.goToPage(this.currentPage - 1);
  }

  get visiblePages(): number[] {
    const total = this.totalPages;
    const current = this.currentPage;
    const delta = 2;
    const range: number[] = [];

    for (let i = Math.max(1, current - delta); i <= Math.min(total, current + delta); i++) {
      range.push(i);
    }
    return range;
  }

  get paginationInfo(): string {
    if (this.filteredApplications.length === 0) return 'لا توجد نتائج';
    const start = (this.currentPage - 1) * this.pageSize + 1;
    const end = Math.min(this.currentPage * this.pageSize, this.filteredApplications.length);
    return `عرض ${start} - ${end} من ${this.filteredApplications.length}`;
  }

  /* ============================================================
     Stats
  ============================================================ */
  get stats() {
    return {
      total: this.applications.length,
      draft: this.countByStatus(APPLICATION_STATUS.DRAFT),
      pending: this.countByStatus(APPLICATION_STATUS.PENDING),
      underReview: this.countByStatus(APPLICATION_STATUS.UNDER_REVIEW),
      evaluated: this.countByStatus(APPLICATION_STATUS.EVALUATED),
      accepted: this.countByStatus(APPLICATION_STATUS.ACCEPTED),
      rejected: this.countByStatus(APPLICATION_STATUS.REJECTED),
    };
  }

  private countByStatus(status: ApplicationStatus): number {
    return this.applications.filter((a) => a.status === status).length;
  }

  /* ============================================================
     Helpers
  ============================================================ */
  readonly getStatusLabel = getStatusLabel;

  getApplicantName(app: Application): string {
    return (
      app.personalData?.fullName ||
      app.applicant?.fullName ||
      app.applicant?.email ||
      'غير معروف'
    );
  }

  getApplicantEmail(app: Application): string {
    return app.personalData?.email || app.applicant?.email || '—';
  }

  getApplicantInitial(app: Application): string {
    return this.getApplicantName(app).charAt(0).toUpperCase();
  }

  getAwardTitle(app: Application): string {
    return app.award?.title || '—';
  }

  getJournalsCount(app: Application): number {
    const evalData: any = app.internationalResearchEvaluation;

    // ✅ يدعم الحالتين: array أو { journals: [...] }
    if (Array.isArray(evalData)) return evalData.length;
    return evalData?.journals?.length || 0;
  }

  getJudgesCount(app: Application): number {
    return app.judgmentIds?.length || 0;
  }

  formatDate(date?: string | null): string {
    if (!date) return '—';
    try {
      return new Intl.DateTimeFormat('ar-EG', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      }).format(new Date(date));
    } catch {
      return '—';
    }
  }

  trackByAppId(_: number, app: Application): string {
    return app._id || '';
  }

  /* ============================================================
     Actions — عرض التفاصيل فقط
  ============================================================ */
  viewDetails(app: Application): void {
    if (app._id) {
      this.router.navigate(['/admin/applications', app._id], {
        queryParams: { mode: 'view' },
      });
    }
  }
}
