// judge-dashboard.component.ts
import {
  Component,
  OnInit,
  OnDestroy,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
} from '@angular/core';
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
  canEdit,
  canDeleteApplication,
} from '../../../core/models/scientificPublishingFiles';
import { ScientificPublishingService } from '../../../core/services/scientific-publishing.service';
import { SelectedPrizeService } from '../../../core/services/selected-prize.service';
import { Prize } from '../../../core/models/prize';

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

  /* ============ Report Loading ============ */
  reportLoading: Record<string, boolean> = {};

  /* ============ Delete ============ */
  deleteTarget: Application | null = null;
  deleting = false;
  deletingJournal: Record<string, boolean> = {};

  /* ============ Details Modal ============ */
  detailsModalOpen = false;
  detailsApp: Application | null = null;

  readonly statusOptions: Array<{ value: ApplicationStatus; label: string }> = [
    { value: 'pending',      label: APPLICATION_STATUS_LABELS.pending },
    { value: 'under_review', label: APPLICATION_STATUS_LABELS.under_review },
    { value: 'evaluated',    label: APPLICATION_STATUS_LABELS.evaluated },
    { value: 'rejected',     label: APPLICATION_STATUS_LABELS.rejected },
    { value: 'accepted',     label: APPLICATION_STATUS_LABELS.accepted },
  ];

  private destroy$ = new Subject<void>();

  constructor(
    private service: ScientificPublishingService,
    private selectedPrizeService: SelectedPrizeService,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.selectedPrizeService.selectedPrize$
      .pipe(takeUntil(this.destroy$))
      .subscribe((prize) => {
        this.selectedPrize = prize;

        if (!prize) {
          this.router.navigate(['/judge/select-prize']);
          return;
        }

        this.loadApplications();
      });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  /* ============================================================
     Load Applications
  ============================================================ */
  loadApplications(): void {
    if (!this.selectedPrize?._id) {
      this.applications = [];
      return;
    }

    this.loading = true;
    this.error = null;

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
     Actions — Create / Edit / Details
  ============================================================ */
  createNewApplication(): void {
    this.router.navigate(['/judge/scientific-publishing/new']);
  }

  editApplication(app: Application): void {
    if (!app._id) return;
    this.router.navigate(['/judge/scientific-publishing', app._id, 'edit']);
  }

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

  canEdit(app: Application): boolean {
    return canEdit(app);
  }

  canDelete(app: Application): boolean {
    return canDeleteApplication(app);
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
     Delete Journal
  ============================================================ */
  deleteJournal(app: Application, j: JournalEntry): void {
    if (!app._id || !j._id) return;

    if (!confirm(`هل أنت متأكد من حذف البحث "${j.researchTitle || 'بدون عنوان'}"؟`)) {
      return;
    }

    const key = `${app._id}__${j._id}`;
    this.deletingJournal[key] = true;
    this.cdr.markForCheck();

    this.service
      .deleteJournalEntry({ applicationId: app._id, journalId: j._id })
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.deletingJournal[key] = false;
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
          this.error = err?.error?.message || 'فشل حذف البحث';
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
     Delete Application
  ============================================================ */
  openDeleteConfirm(app: Application): void {
    this.deleteTarget = app;
    this.cdr.markForCheck();
  }

  cancelDelete(): void {
    this.deleteTarget = null;
    this.deleting = false;
    this.cdr.markForCheck();
  }

  executeDelete(): void {
    if (!this.deleteTarget?._id) return;

    this.deleting = true;

    this.service
      .deleteApplication(this.deleteTarget._id)
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.deleting = false;
          this.cdr.markForCheck();
        })
      )
      .subscribe({
        next: () => {
          this.applications = this.applications.filter(
            (a) => a._id !== this.deleteTarget?._id
          );
          this.deleteTarget = null;
          this.expandedId = null;
          this.cdr.markForCheck();
        },
        error: (err) => {
          this.error = err?.error?.message || 'فشل حذف الطلب';
          this.deleteTarget = null;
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

  getApplicantInitial(app: Application): string {
    return this.getApplicantName(app).charAt(0).toUpperCase();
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
