// supervisor-dashboard.component.ts
import {
  Component,
  OnInit,
  OnDestroy,
  ChangeDetectionStrategy,
  ChangeDetectorRef
} from '@angular/core';
import { FormControl, Validators } from '@angular/forms';
import { Subject, takeUntil, finalize, catchError, of } from 'rxjs';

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
import { User, UserRole } from '../../../core/models/auth';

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

  /* ============ Update Status (standalone modal) ============ */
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

    // ✅ الباك بيخزنهم في `judgmentIds`
    this.selectedJudgerIds = this.getAssignedJudgerIds(app);

    this.availableJudgers = [];
    this.cdr.markForCheck();

    // ✅ signature الصح: getAllUsers(page, limit, role as UserRole)
    this.authService
      .getAllUsers(1, 100, 'judge' as UserRole)
      .pipe(
        takeUntil(this.destroy$),
        catchError(() => of({ users: [], total: 0, page: 1, pages: 1, success: true } as any))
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

  isJudgerSelected(id: string): boolean {
    return this.selectedJudgerIds.includes(id);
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

    // ✅ Service signature: { applicationId, judgeIds }
    this.service
      .assignJudgers({
        applicationId: app._id,
        judgeIds: [...this.selectedJudgerIds],
      })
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
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          URL.revokeObjectURL(url);
        },
        error: async (err) => {
          // ✅ Blob error ممكن يكون JSON — لازم نقرأه
          if (err?.error instanceof Blob) {
            try {
              const text = await err.error.text();
              const json = JSON.parse(text);
              this.error = json.message || 'فشل توليد التقرير';
            } catch {
              this.error = 'فشل توليد التقرير';
            }
          } else {
            this.error = err?.error?.message || 'فشل توليد التقرير';
          }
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

  /**
   * ✅ الباك بيرجع populated applicantId { fullName, email, ... }
   * (مفيش personalData)
   */
  getApplicantName(app: Application): string {
    return (
      app.applicant?.fullName ||
      app.applicant?.email ||
      'غير معروف'
    );
  }

  getApplicantEmail(app: Application): string {
    return app.applicant?.email || '—';
  }

  getAwardTitle(app: Application): string {
    return app.award?.title || '—';
  }

  /**
   * ✅ الباك بيرجع internationalResearchEvaluation كـ array مباشرة
   */
  getJournalsCount(app: Application): number {
    return app.internationalResearchEvaluation?.length || 0;
  }

  /**
   * ✅ الباك بيخزن المحكمين في `judgmentIds`
   */
  getAssignedJudgerIds(app: Application): string[] {
    return (app.judgmentIds || [])
      .map((j: any) => (typeof j === 'string' ? j : j?._id))
      .filter((id: any): id is string => !!id);
  }

  /**
   * ✅ Helper لعرض اسم المحكم (لو populated) أو ID
   */
  getJudgerDisplayName(judger: User): string {
  if (judger.fullName) return judger.fullName;
  if (judger.username) return judger.username;
  return judger.email?.split('@')[0] || judger.id || 'محكم';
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

  trackByJudgerId(_: number, judger: User): string {
    return judger.id || (judger as any)._id || '';
  }
}
