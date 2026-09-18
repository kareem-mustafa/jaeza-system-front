// supervisor-dashboard.component.ts
import {
  Component,
  OnInit,
  OnDestroy,
  ChangeDetectionStrategy,
  ChangeDetectorRef
} from '@angular/core';
import { FormControl, Validators } from '@angular/forms';
import { Subject, takeUntil, finalize, forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';

import {
  Application,
  ApplicationStatus,
  APPLICATION_STATUS,
  APPLICATION_STATUS_LABELS,
  getStatusLabel,
  getStatusColor,
} from '../../../core/models/scientificPublishingFiles';
import { ScientificPublishingService } from '../../../core/services/scientific-publishing.service';
import { AuthService } from '../../../core/services/auth.service';
import { User } from '../../../core/models/auth';

interface ApplicationDraft {
  status: ApplicationStatus;
  reason: string;
  saving: boolean;
}

interface StatCard {
  key: string;
  label: string;
  value: number;
  icon: string;
  color: string;
}

@Component({
  selector: 'app-supervisor-dashboard',
  templateUrl: './supervisor-dashboard.component.html',
  styleUrls: ['./supervisor-dashboard.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SupervisorDashboardComponent implements OnInit, OnDestroy {

  /* ============ User ============ */
  currentUser: User | null = null;

  /* ============ Data ============ */
  applications: Application[] = [];

  /* ============ UI State ============ */
  loading = false;
  error: string | null = null;
  searchControl = new FormControl('', Validators.maxLength(100));
  statusFilter: ApplicationStatus | 'all' = 'all';

  appDrafts: Record<string, ApplicationDraft> = {};

  readonly statusOptions: Array<{ value: ApplicationStatus; label: string }> = [
    { value: 'pending',      label: APPLICATION_STATUS_LABELS.pending },
    { value: 'under_review', label: APPLICATION_STATUS_LABELS.under_review },
    { value: 'evaluated',    label: APPLICATION_STATUS_LABELS.evaluated },
    { value: 'rejected',     label: APPLICATION_STATUS_LABELS.rejected },
    { value: 'accepted',     label: APPLICATION_STATUS_LABELS.accepted },
  ];

  /* ============ Update Status (standalone) ============ */
  selectedApp: Application | null = null;
  selectedStatus: ApplicationStatus = 'pending';
  selectedReason = '';
  savingStatus = false;

  /* ============ Assign Judgers Modal ============ */
  assignModalOpen = false;
  assignTarget: Application | null = null;
  availableJudgers: User[] = [];
  selectedJudgerIds: string[] = [];
  savingJudgers = false;

  private destroy$ = new Subject<void>();

  constructor(
    private service: ScientificPublishingService,
    private authService: AuthService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.authService.currentUser$
      .pipe(takeUntil(this.destroy$))
      .subscribe((user) => {
        this.currentUser = user;
        this.cdr.markForCheck();
      });

    this.loadApplications();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  /* ============================================================
     Load Applications
  ============================================================ */
  loadApplications(): void {
    this.loading = true;
    this.error = null;
    this.cdr.markForCheck();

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
     Update Application Status
  ============================================================ */
  saveStatus(): void {
    const app = this.selectedApp;
    if (!app || !app._id || this.savingStatus) return;

    this.savingStatus = true;
    this.cdr.markForCheck();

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
     Assign Judgers
  ============================================================ */
  openAssignJudgers(app: Application): void {
    if (!app._id) return;

    this.assignTarget = app;
    this.assignModalOpen = true;
    this.selectedJudgerIds = this.getAssignedJudgerIds(app);
    this.availableJudgers = [];
    this.cdr.markForCheck();

    this.authService
      .getAllUsers(1, 100, { role: 'judge' } as any)
      .pipe(
        takeUntil(this.destroy$),
        catchError(() => of({ users: [] } as any))
      )
      .subscribe((res: any) => {
        this.availableJudgers = res?.users || [];
        this.cdr.markForCheck();
      });
  }

  closeAssignModal(): void {
    this.assignModalOpen = false;
    this.assignTarget = null;
    this.selectedJudgerIds = [];
    this.availableJudgers = [];
    this.savingJudgers = false;
    this.cdr.markForCheck();
  }

  toggleJudger(id: string): void {
    const idx = this.selectedJudgerIds.indexOf(id);
    if (idx === -1) this.selectedJudgerIds.push(id);
    else this.selectedJudgerIds.splice(idx, 1);
    this.cdr.markForCheck();
  }

  saveAssignJudgers(): void {
    const app = this.assignTarget;
    if (!app || !app._id || this.savingJudgers) return;

    if (this.selectedJudgerIds.length === 0) {
      this.error = 'لازم تختار محكم واحد على الأقل';
      this.cdr.markForCheck();
      return;
    }

    this.savingJudgers = true;
    this.cdr.markForCheck();

    this.service
      .assignJudgers({
        applicationId: app._id,
        judgeIds: this.selectedJudgerIds,
      } as any)
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.savingJudgers = false;
          this.cdr.markForCheck();
        })
      )
      .subscribe({
        next: (updated) => {
          const idx = this.applications.findIndex((a) => a._id === updated._id);
          if (idx !== -1) this.applications[idx] = updated;
          this.closeAssignModal();
        },
        error: (err) => {
          this.error = err?.error?.message || 'فشل تعيين المحكمين';
          this.cdr.markForCheck();
        },
      });
  }

  /* ============================================================
     Report PDF
  ============================================================ */
  downloadReport(app: Application): void {
    if (!app._id) return;

    this.service
      .generateApplicationReportPDF(app._id)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (blob: Blob) => {
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `application-${app.referenceCode || app._id}.pdf`;
          a.click();
          URL.revokeObjectURL(url);
        },
        error: (err) => {
          this.error = err?.error?.message || 'فشل توليد التقرير';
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
     Drafts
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

  /* ============================================================
     Stats
  ============================================================ */
  get stats() {
    const count = (s: ApplicationStatus) =>
      this.applications.filter((a) => a.status === s).length;

    return {
      total:       this.applications.length,
      underReview: count(APPLICATION_STATUS.UNDER_REVIEW),
      evaluated:   count(APPLICATION_STATUS.EVALUATED),
      accepted:    count(APPLICATION_STATUS.ACCEPTED),
      rejected:    count(APPLICATION_STATUS.REJECTED),
      pending:     count(APPLICATION_STATUS.PENDING),
    };
  }

  get statsCards(): StatCard[] {
    const s = this.stats;
    return [
      { key: 'total',       label: 'إجمالي الطلبات', value: s.total,       icon: 'fas fa-folder-open',    color: 'blue'   },
      { key: 'pending',     label: 'معلّق',          value: s.pending,     icon: 'fas fa-clock',          color: 'gray'   },
      { key: 'underReview', label: 'قيد المراجعة',   value: s.underReview, icon: 'fas fa-hourglass-half', color: 'blue'   },
      { key: 'evaluated',   label: 'تم التقييم',     value: s.evaluated,   icon: 'fas fa-star-half-alt',  color: 'purple' },
      { key: 'accepted',    label: 'مقبول',          value: s.accepted,    icon: 'fas fa-circle-check',   color: 'green'  },
      { key: 'rejected',    label: 'مرفوض',          value: s.rejected,    icon: 'fas fa-circle-xmark',   color: 'red'    },
    ];
  }

  onStatClick(card: StatCard): void {
    const map: Record<string, ApplicationStatus | 'all'> = {
      total:       'all',
      pending:     'pending',
      underReview: 'under_review',
      evaluated:   'evaluated',
      accepted:    'accepted',
      rejected:    'rejected',
    };
    this.statusFilter = map[card.key] ?? 'all';
    this.cdr.markForCheck();
  }

  /* ============================================================
     Helpers
  ============================================================ */
  readonly getStatusLabel = getStatusLabel;
  readonly getStatusColor = getStatusColor;

  getUserDisplayName(user: User | null): string {
    if (!user) return 'مشرف';
    if (user.fullName && user.fullName.trim()) return user.fullName.trim();
    if (user.username && user.username.trim()) return user.username.trim();
    if (user.email) return user.email.split('@')[0] || user.email;
    return 'مشرف';
  }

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

  getAssignedJudgerIds(app: Application): string[] {
    const judges = (app as any).judges || (app as any).assignedJudges || [];
    return judges
      .map((j: any) => (typeof j === 'string' ? j : j?._id))
      .filter((id: any): id is string => !!id);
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

  get greeting(): string {
    const hour = new Date().getHours();
    if (hour < 12) return 'صباح الخير';
    return 'مساء الخير';
  }

  trackByAppId(_: number, app: Application): string {
    return app._id || '';
  }

  trackByStatKey(_: number, card: StatCard): string {
    return card.key;
  }
}
