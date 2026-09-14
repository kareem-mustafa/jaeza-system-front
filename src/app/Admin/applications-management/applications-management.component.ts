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
} from '../../core/models/scientificPublishingFiles';
import { ScientificPublishingService } from '../../core/services/scientific-publishing.service';

@Component({
  selector: 'app-applications-management',
  templateUrl: './applications-management.component.html',
  styleUrls: ['./applications-management.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ApplicationsManagementComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();

  // ============ Data ============
  applications: Application[] = [];
  filteredApplications: Application[] = [];
  paginatedApplications: Application[] = [];

  // ============ UI State ============
  loading = false;
  error: string | null = null;
  openMenuId: string | null = null;

  // ============ Filters ============
  searchControl = new FormControl('');
  selectedStatus: ApplicationStatus | 'all' = 'all';
  selectedAwardId = '';

  // ============ Pagination ============
  currentPage = 1;
  pageSize = 10;
  totalPages = 0;
  readonly pageSizeOptions = [10, 25, 50];

  // ============ Delete Modal ============
  deleteTarget: Application | null = null;
  deleting = false;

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
          this.applications = apps;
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

  /* ============================================================
     Filters
  ============================================================ */
  applyFilters(): void {
    const term = (this.searchControl.value || '').trim().toLowerCase();

    this.filteredApplications = this.applications.filter((app) => {
      if (this.selectedStatus !== 'all' && app.status !== this.selectedStatus) {
        return false;
      }

      if (this.selectedAwardId) {
        const awardId = app.award?._id || app.awardId;
        if (awardId !== this.selectedAwardId) return false;
      }

      if (term) {
        const haystack = [
          app.referenceCode,
          app.personalData?.fullName,
          app.personalData?.email,
          app.personalData?.nationalId,
          app.personalData?.college,
          app.award?.title,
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

  onAwardChange(): void {
    this.currentPage = 1;
    this.applyFilters();
  }

  clearFilters(): void {
    this.searchControl.setValue('', { emitEvent: false });
    this.selectedStatus = 'all';
    this.selectedAwardId = '';
    this.applyFilters();
  }

  get hasActiveFilters(): boolean {
    return (
      !!this.searchControl.value ||
      this.selectedStatus !== 'all' ||
      !!this.selectedAwardId
    );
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

  onPageSizeChange(size: number): void {
    this.pageSize = size;
    this.currentPage = 1;
    this.updatePagination();
    this.cdr.markForCheck();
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
     Awards
  ============================================================ */
  get uniqueAwards(): Array<{ id: string; title: string }> {
    const map = new Map<string, string>();
    this.applications.forEach((app) => {
      const id = app.award?._id || app.awardId;
      const title = app.award?.title || 'جائزة غير معروفة';
      if (id && !map.has(id)) map.set(id, title);
    });
    return Array.from(map.entries()).map(([id, title]) => ({ id, title }));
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
    return app.internationalResearchEvaluation?.journals?.length || 0;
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
     Menu
  ============================================================ */
  toggleMenu(appId: string, event: Event): void {
    event.stopPropagation();
    this.openMenuId = this.openMenuId === appId ? null : appId;
    this.cdr.markForCheck();
  }

  closeMenu(): void {
    this.openMenuId = null;
  }

  /* ============================================================
     Actions
  ============================================================ */
 viewDetails(app: Application): void {
  this.closeMenu();
  if (app._id) this.router.navigate(['/admin/applications', app._id]);
}
  editApplication(app: Application): void {
  this.closeMenu();
  if (app._id) this.router.navigate(['/admin/applications', app._id]);
}

  assignJudges(app: Application): void {
  this.closeMenu();
  if (app._id) this.router.navigate(['/admin/applications', app._id]);
}

changeStatus(app: Application): void {
  this.closeMenu();
  if (app._id) this.router.navigate(['/admin/applications', app._id]);
}

  /* ============================================================
     Delete
  ============================================================ */
  confirmDelete(app: Application, event: Event): void {
    event.stopPropagation();
    this.closeMenu();
    this.deleteTarget = app;
    this.cdr.markForCheck();
  }

  cancelDelete(): void {
    this.deleteTarget = null;
    this.cdr.markForCheck();
  }

  executeDelete(): void {
    if (!this.deleteTarget?._id) return;

    this.deleting = true;
    const id = this.deleteTarget._id;

    this.service
      .deleteApplication(id)
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.deleting = false;
          this.cdr.markForCheck();
        })
      )
      .subscribe({
        next: () => {
          this.applications = this.applications.filter((a) => a._id !== id);
          this.applyFilters();
          this.deleteTarget = null;
        },
        error: (err) => {
          this.error = err?.error?.message || 'فشل حذف الطلب';
        },
      });
  }
}
