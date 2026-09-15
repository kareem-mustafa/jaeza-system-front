// supervisor-dashboard.component.ts
import { Component, OnInit, OnDestroy, ChangeDetectionStrategy, ChangeDetectorRef } from '@angular/core';
import { FormControl, Validators } from '@angular/forms';
import { Subject, takeUntil, finalize } from 'rxjs';

import {
  Application,
  ApplicationStatus,
  APPLICATION_STATUS,
  APPLICATION_STATUS_LABELS,
  getStatusLabel,
  getStatusColor,
} from '../../core/models/scientificPublishingFiles';
import { ScientificPublishingService } from '../../core/services/scientific-publishing.service';

interface ApplicationDraft {
  status: ApplicationStatus;
  reason: string;
  saving: boolean;
}

@Component({
  selector: 'app-supervisor-dashboard',
  templateUrl: './supervisor-dashboard.component.html',
  styleUrls: ['./supervisor-dashboard.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SupervisorDashboardComponent implements OnInit, OnDestroy {
  /* ============ Data ============ */
  applications: Application[] = [];

  /* ============ UI State ============ */
  loading = false;
  error: string | null = null;
  searchControl = new FormControl('', Validators.maxLength(100));
  statusFilter: ApplicationStatus | 'all' = 'all';

  appDrafts: Record<string, ApplicationDraft> = {};

  readonly statusOptions: Array<{ value: ApplicationStatus; label: string }> = [
    { value: 'pending', label: APPLICATION_STATUS_LABELS.pending },
    { value: 'under_review', label: APPLICATION_STATUS_LABELS.under_review },
    { value: 'evaluated', label: APPLICATION_STATUS_LABELS.evaluated },
    { value: 'rejected', label: APPLICATION_STATUS_LABELS.rejected },
    { value: 'accepted', label: APPLICATION_STATUS_LABELS.accepted },
  ];

  private destroy$ = new Subject<void>();

  constructor(
    private service: ScientificPublishingService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.loadApplications();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  loadApplications(): void {
    this.loading = true;
    this.error = null;

    this.service
      .getAllApplications()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (apps) => {
          this.applications = (apps || []).sort((a, b) =>
            new Date(b.updatedAt || b.createdAt || '').getTime() -
            new Date(a.updatedAt || a.createdAt || '').getTime()
          );
          this.loading = false;
          this.cdr.markForCheck();
        },
        error: (err) => {
          this.error = err?.error?.message || 'فشل تحميل جميع الطلبات';
          this.applications = [];
          this.loading = false;
          this.cdr.markForCheck();
        },
      });
  }

  retry(): void {
    this.loadApplications();
  }

  /* ============================================================
     Quick status update (standalone control)
  ============================================================ */
  selectedApp: Application | null = null;
  selectedStatus: ApplicationStatus = 'pending';
  selectedReason = '';
  savingStatus = false;

  saveStatus(): void {
    const app = this.selectedApp;
    if (!app || !app._id || this.savingStatus) return;

    this.savingStatus = true;

    this.service
      .updateApplicationStatus({
        applicationId: app._id,
        status: this.selectedStatus,
        reason: this.selectedReason?.trim() ? this.selectedReason.trim() : undefined,
      })
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.savingStatus = false;
          this.cdr.markForCheck();
        })
      )
      .subscribe({
        next: (updated) => {
          const idx = this.applications.findIndex((a) => a._id === updated._id);
          if (idx !== -1) this.applications[idx] = updated;
          this.selectedApp = null;
          this.selectedReason = '';
          this.cdr.markForCheck();
        },
        error: (err) => {
          this.error = err?.error?.message || 'فشل تحديث حالة الطلب';
          this.cdr.markForCheck();
        },
      });
  }

  /* ============================================================
     Search / Filter
  ============================================================ */
  get filteredApplications(): Application[] {
    const keyword = (this.searchControl.value || '').trim().toLowerCase();
    return this.applications.filter((app) => {
      if (this.statusFilter !== 'all' && app.status !== this.statusFilter) return false;
      if (!keyword) return true;

      const haystack = [
        app.referenceCode,
        this.getApplicantName(app),
        this.getApplicantEmail(app),
        this.getAwardTitle(app),
      ]
        .map((v) => (v || '').toLowerCase())
        .join(' ');

      return haystack.includes(keyword);
    });
  }

  /* ============================================================
     Status Update
  ============================================================ */
  getAppDraft(app: Application): ApplicationDraft {
    const key = app._id || app.referenceCode || 'unknown';
    if (!this.appDrafts[key]) {
      this.appDrafts[key] = {
        status: app.status || 'pending',
        reason: app.statusReason || '',
        saving: false,
      };
    }
    return this.appDrafts[key];
  }

  saveAppStatus(app: Application): void {
    if (!app._id) return;

    const draft = this.getAppDraft(app);
    if (draft.saving) return;

    draft.saving = true;

    this.service
      .updateApplicationStatus({
        applicationId: app._id,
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
          if (idx !== -1) this.applications[idx] = updated;
          this.cdr.markForCheck();
        },
        error: (err) => {
          this.error = err?.error?.message || 'فشل تحديث حالة الطلب';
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
      underReview: count(APPLICATION_STATUS.UNDER_REVIEW),
      evaluated: count(APPLICATION_STATUS.EVALUATED),
      accepted: count(APPLICATION_STATUS.ACCEPTED),
      rejected: count(APPLICATION_STATUS.REJECTED),
      pending: count(APPLICATION_STATUS.PENDING),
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

  getAwardTitle(app: Application): string {
    return app.award?.title || '—';
  }

  getJournalsCount(app: Application): number {
    return app.internationalResearchEvaluation?.journals?.length || 0;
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
}