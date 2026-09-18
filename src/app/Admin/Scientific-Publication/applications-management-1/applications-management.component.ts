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
  JournalEntry,
  APPLICATION_STATUS,
  APPLICATION_STATUS_LABELS,
  getStatusLabel,
} from '../../../core/models/scientificPublishingFiles';
import { ScientificPublishingService } from '../../../core/services/scientific-publishing.service';

/**
 * ✅ ID النوع الخاص بجائزة "مساهمة تكليف النشر العلمى"
 */
const TARGET_AWARD_TYPE_ID = '6aa204e7e33a70ce12fe093e';

/**
 * ✅ عنوان الجائزة (للعرض في الهيدر بس)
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
  applications: Application[] = [];
  filteredApplications: Application[] = [];
  paginatedApplications: Application[] = [];

  // ============ UI State ============
  loading = false;
  error: string | null = null;

  // ============ Filters ============
  searchControl = new FormControl('');
  selectedStatus: ApplicationStatus | 'all' = 'all';

  // ============ Pagination ============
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
          // 🔍 DEBUG — شيلهم بعد ما تتأكد إن كل حاجة شغالة
          console.log('=== DEBUG ===');
          console.log('Total apps from server:', apps?.length);
          if (apps?.[0]) {
            console.log('First app:', JSON.stringify(apps[0], null, 2));
            console.log('First applicantId:', apps[0]?.['applicantId']);
            console.log('First award:', apps[0]?.['award']);
            console.log('First awardId:', apps[0]?.['awardId']);
          }
          console.log('===============');

          this.applications = (apps || []).filter((app) =>
            this.matchesTargetAward(app)
          );

          console.log('After filter:', this.applications.length);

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
   * - أولوية للفلترة بـ type (ObjectId أو populated)
   * - fallback على title
   */
  private matchesTargetAward(app: Application): boolean {
    // ✅ الباك بيرجع awardId populated — ندور عليه في المكانين
    const award: any = (app as any).award || (app as any).awardId;

    // لو مفيش award object → نستبعد
    if (!award || typeof award === 'string') {
      // ممكن نحاول نقارن بالـ ID مباشرة لو awardId string
      if (typeof award === 'string' && award === TARGET_AWARD_TYPE_ID) {
        return true;
      }
      return false;
    }

    // ✅ الفلترة الأساسية بـ type
    const typeId =
      typeof award.type === 'object' ? award.type?._id : award.type;

    if (String(typeId) === TARGET_AWARD_TYPE_ID) {
      return true;
    }

    // ✅ fallback: بالعنوان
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
        const applicant: any = this.getApplicantObj(app);

        // ✅ internationalResearchEvaluation array مباشر
        const entries: JournalEntry[] = Array.isArray(
          app.internationalResearchEvaluation
        )
          ? (app.internationalResearchEvaluation as JournalEntry[])
          : ((app.internationalResearchEvaluation as any)?.journals || []);

        const haystack = [
          app.referenceCode,
          applicant?.fullName,
          applicant?.username,
          applicant?.email,
          applicant?.NID,
          applicant?.phoneNumber,
          applicant?.college,
          applicant?.department,
          ...entries.map((j) => j.researchTitle),
          ...entries.map((j) => j.journalTitle),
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
     Pagination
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

  /**
   * ✅ استخراج بيانات المتقدم من أي شكل:
   * - applicantId كـ populated object (شكل الباك الحالي)
   * - applicantId كـ string
   * - applicant كـ object
   */
  private getApplicantObj(app: any): any {
    if (!app) return null;

    const applicantId = app.applicantId;
    const applicant = app.applicant;

    // ✅ الأولوية: applicantId لو object فيه _id
    if (
      applicantId &&
      typeof applicantId === 'object' &&
      applicantId._id
    ) {
      return applicantId;
    }

    // ✅ بعدها: applicant لو object
    if (applicant && typeof applicant === 'object') {
      return applicant;
    }

    // ✅ لو applicantId string، نرجعه كـ object
    if (typeof applicantId === 'string' && applicantId) {
      return { _id: applicantId };
    }

    return null;
  }

  getApplicantName(app: Application): string {
    const applicant = this.getApplicantObj(app);
    const name =
      applicant?.fullName ||
      applicant?.username ||
      applicant?.email;

    return name || 'غير معروف';
  }

  getApplicantEmail(app: Application): string {
    const applicant = this.getApplicantObj(app);
    return applicant?.email || '—';
  }

  getApplicantInitial(app: Application): string {
    const name = this.getApplicantName(app);
    if (!name || name === 'غير معروف') return '?';
    return name.charAt(0).toUpperCase();
  }

  /**
   * ✅ الباك بيرجع awardId (populated) أو award
   */
  getAwardTitle(app: Application): string {
    const award: any = (app as any).award || (app as any).awardId;
    if (!award || typeof award === 'string') return '—';
    return award.title || award.name || '—';
  }

  /**
   * ✅ الباك بيرجع internationalResearchEvaluation كـ array مباشر
   */
  getJournalsCount(app: Application): number {
    const evalData: any = app.internationalResearchEvaluation;
    if (Array.isArray(evalData)) return evalData.length;
    return evalData?.journals?.length || 0;
  }

  getJudgesCount(app: Application): number {
    const judgmentIds: any = app.judgmentIds;
    if (!Array.isArray(judgmentIds)) return 0;
    return judgmentIds.length;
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
     Actions
  ============================================================ */
  viewDetails(app: Application): void {
    if (app._id) {
      this.router.navigate(['/admin/applications', app._id], {
        queryParams: { mode: 'view' },
      });
    }
  }
}
