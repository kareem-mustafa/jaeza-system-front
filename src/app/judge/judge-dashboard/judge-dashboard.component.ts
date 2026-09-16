// judge-dashboard.component.ts
import { Component, OnInit, OnDestroy, ChangeDetectionStrategy, ChangeDetectorRef } from '@angular/core';
import { Router } from '@angular/router';
import { Subject, takeUntil, finalize } from 'rxjs';

import {
  Application,
  ApplicationStatus,
  JournalEntry,
  APPLICATION_STATUS,
  APPLICATION_STATUS_LABELS,
  getStatusLabel,
  getStatusColor,
} from '../../core/models/scientificPublishingFiles';
import { ScientificPublishingService } from '../../core/services/scientific-publishing.service';
import { SelectedPrizeService } from '../../core/services/selected-prize.service';
import { Prize } from '../../core/models/prize';

interface JournalDraft {
  status: ApplicationStatus;
  reason: string;
  saving: boolean;
}

interface ApplicationDraft {
  status: ApplicationStatus;
  reason: string;
  saving: boolean;
}

@Component({
  selector: 'app-judge-dashboard',
  templateUrl: './judge-dashboard.component.html',
  styleUrls: ['./judge-dashboard.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class JudgeDashboardComponent implements OnInit, OnDestroy {
  /* ============ Data ============ */
  applications: Application[] = [];
  selectedPrize: Prize | null = null;

  /* ============ UI State ============ */
  loading = false;
  error: string | null = null;
  expandedId: string | null = null;

  /* ============ Editing State ============ */
  journalDrafts: Record<string, JournalDraft> = {};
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
    private selectedPrizeService: SelectedPrizeService,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    // ✅ تحميل الجائزة المختارة أولاً
    this.selectedPrizeService.selectedPrize$
      .pipe(takeUntil(this.destroy$))
      .subscribe((prize) => {
        this.selectedPrize = prize;

        // لو مفيش جائزة مختارة، نرجع المستخدم لصفحة اختيار الجائزة
        if (!prize) {
          this.router.navigate(['/judge/select-prize']);
          return;
        }

        // ✅ تحميل الطلبات الخاصة بالجائزة المختارة
        this.loadApplications();
      });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  loadApplications(): void {
    if (!this.selectedPrize?._id) {
      this.applications = [];
      return;
    }

    this.loading = true;
    this.error = null;

    // ✅ تمرير prizeId للخدمة لتحميل الطلبات الخاصة بالجائزة فقط
    this.service
      .getJudgeApplications(this.selectedPrize._id)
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
          this.cdr.markForCheck();
        },
        error: (err) => {
          this.error = err?.error?.message || 'فشل تحميل الطلبات الموكلة إليك';
          this.applications = [];
          this.cdr.markForCheck();
        },
      });
  }

  retry(): void {
    this.loadApplications();
  }

  /* ============================================================
     Expand / Collapse
  ============================================================ */
  toggleDetails(app: Application): void {
    this.expandedId = this.expandedId === app._id ? null : app._id ?? null;
    this.cdr.markForCheck();
  }

  isExpanded(app: Application): boolean {
    return this.expandedId === app._id;
  }

  /* ============================================================
     Journal Draft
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
          if (idx !== -1) this.applications[idx] = updated;
          this.cdr.markForCheck();
        },
        error: (err) => {
          this.error = err?.error?.message || 'فشل تحديث حالة البحث';
          this.cdr.markForCheck();
        },
      });
  }

  /* ============================================================
     Application Draft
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

  get maxStat(): number {
    return Math.max(1, this.stats.total);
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

  getJournals(app: Application): JournalEntry[] {
    return app.internationalResearchEvaluation?.journals || [];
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

  trackByAppId(_: number, app: Application): string {
    return app._id || '';
  }

  trackByJournalId(_: number, j: JournalEntry): string {
    return j._id || j.journalId || String(_);
  }
}
