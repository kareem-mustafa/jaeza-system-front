// judge-assigned-applications.component.ts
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
  getStatusColor,
} from '../../../core/models/scientificPublishingFiles';
import { ScientificPublishingService } from '../../../core/services/scientific-publishing.service';
import { AuthService } from '../../../core/services/auth.service';

interface JournalDraft {
  status: ApplicationStatus;
  reason: string;
  saving: boolean;
}

@Component({
  selector: 'app-judge-assigned-applications-component',
  templateUrl: './judge-assigned-applications-component.component.html',
  styleUrls: ['./judge-assigned-applications-component.component.css']
})
export class JudgeAssignedApplicationsComponentComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();

  // ============ Data ============
  applications: Application[] = [];
  filteredApplications: Application[] = [];

  // ============ UI State ============
  loading = false;
  error: string | null = null;

  // ============ Filters ============
  searchControl = new FormControl('');
  selectedStatus: ApplicationStatus | 'all' = 'all';

  readonly statusOptions: Array<{ value: ApplicationStatus | 'all'; label: string }> = [
    { value: 'all', label: 'جميع الحالات' },
    { value: APPLICATION_STATUS.DRAFT, label: APPLICATION_STATUS_LABELS.draft },
    { value: APPLICATION_STATUS.PENDING, label: APPLICATION_STATUS_LABELS.pending },
    { value: APPLICATION_STATUS.UNDER_REVIEW, label: APPLICATION_STATUS_LABELS.under_review },
    { value: APPLICATION_STATUS.EVALUATED, label: APPLICATION_STATUS_LABELS.evaluated },
    { value: APPLICATION_STATUS.REJECTED, label: APPLICATION_STATUS_LABELS.rejected },
    { value: APPLICATION_STATUS.ACCEPTED, label: APPLICATION_STATUS_LABELS.accepted },
  ];

  // ============ Details Modal ============
  detailsModalOpen = false;
  detailsApp: Application | null = null;

  // ============ Journal Drafts ============
  journalDrafts: Record<string, JournalDraft> = {};

  // ============ Report Loading ============
  reportLoading: Record<string, boolean> = {};

  constructor(
    private service: ScientificPublishingService,
    private authService: AuthService,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.setupSearchListener();
    this.loadAssignedApplications();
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
      .subscribe(() => this.applyFilters());
  }

  /* ============================================================
     Load
  ============================================================ */
  loadAssignedApplications(): void {
    this.loading = true;
    this.error = null;

    this.service
      .getJudgeApplications()
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.loading = false;
          this.cdr.markForCheck();
        })
      )
      .subscribe({
        next: (apps) => {
          this.applications = (apps || []).sort((a, b) =>
            new Date(b.updatedAt || b.createdAt || '').getTime() -
            new Date(a.updatedAt || a.createdAt || '').getTime()
          );
          this.applyFilters();
        },
        error: (err) => {
          this.error = err?.error?.message || 'فشل تحميل الطلبات المسندة إليك';
          this.applications = [];
          this.filteredApplications = [];
          this.cdr.markForCheck();
        },
      });
  }

  refresh(): void {
    this.loadAssignedApplications();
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
          this.getApplicantName(app),
          this.getApplicantEmail(app),
          this.getAwardTitle(app),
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

    this.cdr.markForCheck();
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
     Details Modal
  ============================================================ */
  openDetails(app: Application): void {
    this.detailsApp = app;
    this.detailsModalOpen = true;
    this.cdr.markForCheck();
  }

  closeDetails(): void {
    this.detailsModalOpen = false;
    this.detailsApp = null;
    this.cdr.markForCheck();
  }

  /* ============================================================
     Journal Draft & Save
  ============================================================ */
  getJournalDraft(app: Application, j: JournalEntry): JournalDraft {
    const appKey = app._id || app.referenceCode || 'unknown';
    const key = `${appKey}__${j._id || j.journalId || 'entry'}`;
    if (!this.journalDrafts[key]) {
      this.journalDrafts[key] = {
        status: (j.status as ApplicationStatus) || 'pending',
        reason: j.reviewReason || '',
        saving: false,
      };
    }
    return this.journalDrafts[key];
  }

  saveJournalStatus(app: Application, j: JournalEntry): void {
    if (!app._id || !j._id) return;

    const draft = this.getJournalDraft(app, j);
    if (draft.saving) return;

    draft.saving = true;
    this.cdr.markForCheck();

    this.service
      .updateJournalEntryStatus({
        applicationId: app._id,
        journalId: j._id,
        status: draft.status,
        reason: draft.reason?.trim() ? draft.reason.trim() : undefined,
      })
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          draft.saving = false;
          this.cdr.markForCheck();
        })
      )
      .subscribe({
        next: (updated) => {
          const idx = this.applications.findIndex((a) => a._id === updated._id);
          if (idx !== -1) {
            this.applications[idx] = updated;
            if (this.detailsApp?._id === updated._id) {
              this.detailsApp = updated;
            }
          }
          this.applyFilters();
          this.cdr.markForCheck();
        },
        error: (err) => {
          this.error = err?.error?.message || 'فشل تحديث حالة البحث';
          this.cdr.markForCheck();
        },
      });
  }

  /* ============================================================
     Report PDF
  ============================================================ */
  downloadReport(app: Application): void {
    if (!app._id) return;

    this.reportLoading[app._id] = true;
    this.cdr.markForCheck();

    this.service
      .generateApplicationReportPDF(app._id)
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.reportLoading[app._id!] = false;
          this.cdr.markForCheck();
        })
      )
      .subscribe({
        next: (blob: Blob) => {
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `application-${app.referenceCode || app._id}.pdf`;
          a.click();
          URL.revokeObjectURL(url);
        },
        error: () => {
          this.error = 'فشل توليد التقرير';
          this.cdr.markForCheck();
        },
      });
  }

  /* ============================================================
     Stats
  ============================================================ */
  get stats() {
    const count = (s: ApplicationStatus) =>
      this.applications.filter((a) => a.status === s).length;

    return {
      total: this.applications.length,
      pending: count(APPLICATION_STATUS.PENDING),
      underReview: count(APPLICATION_STATUS.UNDER_REVIEW),
      evaluated: count(APPLICATION_STATUS.EVALUATED),
      accepted: count(APPLICATION_STATUS.ACCEPTED),
      rejected: count(APPLICATION_STATUS.REJECTED),
    };
  }

  /* ============================================================
     Helpers
  ============================================================ */
  readonly getStatusLabel = getStatusLabel;
  readonly getStatusColor = getStatusColor;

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

  getApplicantNationalId(app: Application): string {
    return (app.personalData as any)?.nationalId || (app.personalData as any)?.NID || '—';
  }

  getApplicantPhone(app: Application): string {
    return app.personalData?.phoneNumber || '—';
  }

  getApplicantCollege(app: Application): string {
    return app.personalData?.college || '—';
  }

  getApplicantDepartment(app: Application): string {
    return app.personalData?.department || '—';
  }

  getAwardTitle(app: Application): string {
    return app.award?.title || '—';
  }

  getAwardDescription(app: Application): string {
    return app.award?.description || '';
  }

  getJournals(app: Application): JournalEntry[] {
    return app.internationalResearchEvaluation?.journals || [];
  }

  getJournalsCount(app: Application): number {
    return this.getJournals(app).length;
  }

  getJournalStatus(j: JournalEntry): ApplicationStatus {
    return (j.status as ApplicationStatus) || 'pending';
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

  formatDateTime(date?: string | null): string {
    if (!date) return '—';
    try {
      return new Intl.DateTimeFormat('ar-EG', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(date));
    } catch {
      return '—';
    }
  }

  trackByAppId(_: number, app: Application): string {
    return app._id || '';
  }

  trackByJournalId(_: number, j: JournalEntry): string {
    return j._id || j.journalId || String(_);
  }
}
