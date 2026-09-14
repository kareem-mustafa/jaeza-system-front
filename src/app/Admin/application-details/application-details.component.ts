import {
  Component,
  OnInit,
  OnDestroy,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { Subject, takeUntil, finalize } from 'rxjs';

import {
  Application,
  ApplicationStatus,
  JournalEntry,
  getStatusLabel,
  APPLICATION_STATUS_LABELS,
} from '../../core/models/scientificPublishingFiles';
import { ScientificPublishingService } from '../../core/services/scientific-publishing.service';

@Component({
  selector: 'app-application-details',
  templateUrl: './application-details.component.html',
  styleUrls: ['./application-details.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ApplicationDetailsComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();

  // ============ Data ============
  application: Application | null = null;
  applicationId: string | null = null;

  // ============ UI State ============
  loading = false;
  error: string | null = null;
  activeTab: 'overview' | 'personal' | 'activities' | 'journals' | 'attachments' = 'overview';

  // ============ Modal States ============
  showJudgeModal = false;
  selectedJudgeIds: string[] = [];
  savingJudges = false;

  showStatusModal = false;
  newStatus: ApplicationStatus = 'pending';
  statusReason = '';
  savingStatus = false;

  showDeleteConfirm = false;
  deleting = false;

  // ============ Options ============
  readonly statusOptions: Array<{ value: ApplicationStatus; label: string }> = [
    { value: 'draft', label: APPLICATION_STATUS_LABELS.draft },
    { value: 'pending', label: APPLICATION_STATUS_LABELS.pending },
    { value: 'under_review', label: APPLICATION_STATUS_LABELS.under_review },
    { value: 'evaluated', label: APPLICATION_STATUS_LABELS.evaluated },
    { value: 'rejected', label: APPLICATION_STATUS_LABELS.rejected },
    { value: 'accepted', label: APPLICATION_STATUS_LABELS.accepted },
  ];

  readonly tabs = [
    { key: 'overview', label: 'نظرة عامة', icon: 'fa-solid fa-chart-pie' },
    { key: 'personal', label: 'البيانات الشخصية', icon: 'fa-solid fa-user' },
    { key: 'activities', label: 'النشاط العلمي', icon: 'fa-solid fa-flask' },
    { key: 'journals', label: 'الأبحاث والمجلات', icon: 'fa-solid fa-book-open' },
    { key: 'attachments', label: 'المرفقات', icon: 'fa-solid fa-paperclip' },
  ] as const;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private service: ScientificPublishingService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.applicationId = this.route.snapshot.paramMap.get('id');
    if (this.applicationId) {
      this.loadApplication();
    } else {
      this.error = 'معرّف الطلب غير موجود';
    }
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  /* ============================================================
     Load
  ============================================================ */
  loadApplication(): void {
    if (!this.applicationId) return;

    this.loading = true;
    this.error = null;

    this.service
      .getApplication(this.applicationId)
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.loading = false;
          this.cdr.markForCheck();
        })
      )
      .subscribe({
        next: (app) => {
          this.application = app;
        },
        error: (err) => {
          this.error = err?.error?.message || 'فشل تحميل تفاصيل الطلب';
        },
      });
  }

  refresh(): void {
    this.loadApplication();
  }

  /* ============================================================
     Tabs
  ============================================================ */
  setTab(tab: typeof this.activeTab): void {
    this.activeTab = tab;
    this.cdr.markForCheck();
  }

  /* ============================================================
     Helpers
  ============================================================ */
  readonly getStatusLabel = getStatusLabel;

  getApplicantName(): string {
    if (!this.application) return '—';
    return (
      this.application.personalData?.fullName ||
      this.application.applicant?.fullName ||
      this.application.applicant?.email ||
      'غير معروف'
    );
  }

  getApplicantEmail(): string {
    if (!this.application) return '—';
    return (
      this.application.personalData?.email ||
      this.application.applicant?.email ||
      '—'
    );
  }

  getApplicantInitial(): string {
    return this.getApplicantName().charAt(0).toUpperCase();
  }

  getAwardTitle(): string {
    return this.application?.award?.title || '—';
  }

  getAwardDescription(): string {
    return this.application?.award?.description || '';
  }

  getJournalsCount(): number {
    return this.application?.internationalResearchEvaluation?.journals?.length || 0;
  }

  getJudgesCount(): number {
    return this.application?.judgmentIds?.length || 0;
  }

  getEnabledActivities() {
    if (!this.application?.scientificActivities) return [];
    return this.application.scientificActivities.filter((a) => a.enabled);
  }

  formatDate(date?: string | null): string {
    if (!date) return '—';
    try {
      return new Intl.DateTimeFormat('ar-EG', {
        year: 'numeric',
        month: 'long',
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

  formatCurrency(value: number | null | undefined, currency?: string | null): string {
  if (value == null) return '—';
  return `${value.toLocaleString('ar-EG')} ${currency || ''}`;
}
  getFileIcon(mimeType: string): string {
    if (mimeType?.includes('pdf')) return 'fa-solid fa-file-pdf';
    if (mimeType?.includes('image')) return 'fa-solid fa-file-image';
    if (mimeType?.includes('word')) return 'fa-solid fa-file-word';
    return 'fa-solid fa-file';
  }

  formatFileSize(bytes: number): string {
    if (!bytes) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${(bytes / Math.pow(k, i)).toFixed(1)} ${sizes[i]}`;
  }

  /* ============================================================
     Actions
  ============================================================ */
  goBack(): void {
    this.router.navigate(['/admin/applications']);
  }

  editApplication(): void {
    if (this.applicationId) {
      this.router.navigate(['/admin/applications', this.applicationId, 'edit']);
    }
  }

  /* ============================================================
     Judges Modal
  ============================================================ */
  openJudgeModal(): void {
    this.selectedJudgeIds = [...(this.application?.judgmentIds || [])];
    this.showJudgeModal = true;
    this.cdr.markForCheck();
  }

  closeJudgeModal(): void {
    this.showJudgeModal = false;
    this.savingJudges = false;
  }

  /**
   * ✅ معالجة إدخال المحكّمين — بديل عن arrow functions في الـ template
   */
  onJudgesInputChange(event: Event): void {
    const input = event.target as HTMLInputElement;
    const value = input?.value || '';
    this.selectedJudgeIds = value
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
    this.cdr.markForCheck();
  }

  removeJudge(id: string): void {
    this.selectedJudgeIds = this.selectedJudgeIds.filter((j) => j !== id);
    this.cdr.markForCheck();
  }

  saveJudges(): void {
    if (!this.applicationId) return;

    this.savingJudges = true;

    this.service
      .assignJudgers({
        applicationId: this.applicationId,
        judgeIds: this.selectedJudgeIds,
      })
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.savingJudges = false;
          this.cdr.markForCheck();
        })
      )
      .subscribe({
        next: (app) => {
          this.application = app;
          this.showJudgeModal = false;
        },
        error: (err) => {
          this.error = err?.error?.message || 'فشل تعيين المحكّمين';
        },
      });
  }

  /* ============================================================
     Status Modal
  ============================================================ */
  openStatusModal(): void {
    this.newStatus = this.application?.status || 'pending';
    this.statusReason = this.application?.statusReason || '';
    this.showStatusModal = true;
    this.cdr.markForCheck();
  }

  closeStatusModal(): void {
    this.showStatusModal = false;
    this.savingStatus = false;
  }

  saveStatus(): void {
    if (!this.applicationId) return;

    this.savingStatus = true;

    this.service
      .updateApplicationStatus({
        applicationId: this.applicationId,
        status: this.newStatus,
        reason: this.statusReason || undefined,
      })
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.savingStatus = false;
          this.cdr.markForCheck();
        })
      )
      .subscribe({
        next: (app) => {
          this.application = app;
          this.showStatusModal = false;
        },
        error: (err) => {
          this.error = err?.error?.message || 'فشل تحديث الحالة';
        },
      });
  }

  /* ============================================================
     Delete
  ============================================================ */
  openDeleteConfirm(): void {
    this.showDeleteConfirm = true;
    this.cdr.markForCheck();
  }

  cancelDelete(): void {
    this.showDeleteConfirm = false;
    this.deleting = false;
  }

  executeDelete(): void {
    if (!this.applicationId) return;

    this.deleting = true;

    this.service
      .deleteApplication(this.applicationId)
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.deleting = false;
          this.cdr.markForCheck();
        })
      )
      .subscribe({
        next: () => {
          this.router.navigate(['/admin/applications']);
        },
        error: (err) => {
          this.error = err?.error?.message || 'فشل حذف الطلب';
          this.showDeleteConfirm = false;
        },
      });
  }

  /* ============================================================
     Track By
  ============================================================ */
  trackByIndex(index: number): number {
    return index;
  }

  trackByJournalId(_: number, j: JournalEntry): string {
    return j._id || j.journalId || String(_);
  }

  trackByFileId(_: number, f: any): string {
    return f._id || String(_);
  }
}
