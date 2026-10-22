// judge-dashboard.component.ts
import {
  Component,
  OnInit,
  OnDestroy,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  inject,
} from '@angular/core';
import { Router } from '@angular/router';
import { Subject, takeUntil, finalize, forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';

import { AuthService } from '../../core/services/auth.service';
import { ScientificPublishingService } from '../../core/services/scientific-publishing.service';

import { User } from '../../core/models/auth';
import {
  Application,
  ApplicationStatus,
  APPLICATION_STATUS,
  APPLICATION_STATUS_LABELS,
  getStatusLabel as sharedStatusLabel,
  getStatusColor as sharedStatusColor,
} from '../../core/models/scientificPublishingFiles';
import { getComponentErrorMessage } from '../../core/utils/error-presentation';
import { NotificationService } from '../../core/services/notification.service';

interface JudgeCard {
  title: string;
  value: number | string;
  icon: string;
  color: string;
  route: string;
  queryParams?: Record<string, string>;
}

interface StatusBreakdown {
  status: string;
  label: string;
  count: number;
  color: string;
}

@Component({
  selector: 'app-judge-dashboard',
  templateUrl: './judge-dashboard.component.html',
  styleUrls: ['./judge-dashboard.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class JudgeDashboardComponent implements OnInit, OnDestroy {

  // ============================================================
  // State
  // ============================================================
  currentUser: User | null = null;

  applications: Application[] = [];
  recentApplications: Application[] = [];
  statusBreakdown: StatusBreakdown[] = [];

  totalAssigned = 0;

  isLoading = false;
  private _errorMessage = '';
  private readonly notificationService = inject(NotificationService);

  get errorMessage(): string {
    return this._errorMessage;
  }

  set errorMessage(value: string) {
    this._errorMessage = value;
    if (value) {
      this.notificationService.showError(value, value);
    }
  }

  cards: JudgeCard[] = [];

  private destroy$ = new Subject<void>();

  constructor(
    private authService: AuthService,
    private scientificService: ScientificPublishingService,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) {}

  // ============================================================
  // Lifecycle
  // ============================================================
  ngOnInit(): void {
    this.currentUser = this.authService.getCurrentUser();

    this.authService.currentUser$
      .pipe(takeUntil(this.destroy$))
      .subscribe((user) => {
        this.currentUser = user;
        this.loadDashboard();
      });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  // ============================================================
  // Load Dashboard
  // ============================================================
  private loadDashboard(): void {
    this.isLoading = true;
    this.errorMessage = '';

    forkJoin({
      applications: this.scientificService
        .getJudgeApplications()
        .pipe(catchError(() => of([] as Application[]))),
    })
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.isLoading = false;
          this.cdr.markForCheck();
        })
      )
      .subscribe({
        next: (res) => {
          this.applications = res.applications || [];

          this.computeStats();
          this.computeStatusBreakdown();
          this.pickRecentApplications();
          this.buildCards();
        },
        error: (err) => {
          this.errorMessage = getComponentErrorMessage(
            err,
            'فشل تحميل بيانات الداشبورد'
          );
          this.cdr.markForCheck();
        },
      });
  }

  // ============================================================
  // Stats
  // ============================================================
  private computeStats(): void {
    this.totalAssigned = this.applications.length;
  }

  /* ============================================================
     Status Breakdown — كل الحالات حتى لو صفر
  ============================================================ */
  private computeStatusBreakdown(): void {
    const counts: Record<string, number> = {};

    // ✅ احسب العدد لكل حالة موجودة
    this.applications.forEach((a) => {
      const status = this.getApplicationStatus(a) || APPLICATION_STATUS.PENDING;
      counts[status] = (counts[status] || 0) + 1;
    });

    // ✅ ترتيب الحالات الثابت (زي Supervisor)
    const orderedStatuses: ApplicationStatus[] = [
      APPLICATION_STATUS.DRAFT,
      APPLICATION_STATUS.PENDING,
      APPLICATION_STATUS.UNDER_REVIEW,
      APPLICATION_STATUS.EVALUATED,
      APPLICATION_STATUS.GRIEVANCE,
      APPLICATION_STATUS.FINISHED,
    ];

    // ✅ ابنِ الـ breakdown من الثابت مش من الـ keys
    this.statusBreakdown = orderedStatuses.map((status) => ({
      status,
      label: sharedStatusLabel(status),
      count: counts[status] || 0,
      color: sharedStatusColor(status),
    }));
  }

  private pickRecentApplications(): void {
    this.recentApplications = [...this.applications]
      .sort((a, b) => {
        const da = new Date(
          (a as any).updatedAt || (a as any).createdAt || 0
        ).getTime();
        const db = new Date(
          (b as any).updatedAt || (b as any).createdAt || 0
        ).getTime();
        return db - da;
      })
      .slice(0, 5);
  }

  // ============================================================
  // Cards — كل الحالات
  // ============================================================
  private buildCards(): void {
    const base = '/judge/scientific-judge-applications';
    const count = (status: string) =>
      this.applications.filter(
        (a) => this.getApplicationStatus(a) === status
      ).length;

    this.cards = [
      {
        title: 'إجمالي الطلبات المعيّنة',
        value: this.totalAssigned,
        icon: 'fas fa-file-alt',
        color: 'blue',
        route: base,
      },
      {
        title: APPLICATION_STATUS_LABELS.draft,
        value: count(APPLICATION_STATUS.DRAFT),
        icon: 'far fa-file-lines',
        color: 'gray',
        route: base,
        queryParams: { status: APPLICATION_STATUS.DRAFT },
      },
      {
        title: APPLICATION_STATUS_LABELS.pending,
        value: count(APPLICATION_STATUS.PENDING),
        icon: 'fas fa-hourglass-half',
        color: 'yellow',
        route: base,
        queryParams: { status: APPLICATION_STATUS.PENDING },
      },
      {
        title: APPLICATION_STATUS_LABELS.under_review,
        value: count(APPLICATION_STATUS.UNDER_REVIEW),
        icon: 'fas fa-spinner',
        color: 'cyan',
        route: base,
        queryParams: { status: APPLICATION_STATUS.UNDER_REVIEW },
      },
      {
        title: APPLICATION_STATUS_LABELS.evaluated,
        value: count(APPLICATION_STATUS.EVALUATED),
        icon: 'fas fa-star-half-alt',
        color: 'purple',
        route: base,
        queryParams: { status: APPLICATION_STATUS.EVALUATED },
      },
      {
        title: APPLICATION_STATUS_LABELS.grievance,
        value: count(APPLICATION_STATUS.GRIEVANCE),
        icon: 'fas fa-gavel',
        color: 'orange',
        route: base,
        queryParams: { status: APPLICATION_STATUS.GRIEVANCE },
      },
      {
        title: APPLICATION_STATUS_LABELS.finished,
        value: count(APPLICATION_STATUS.FINISHED),
        icon: 'fas fa-check-double',
        color: 'green',
        route: base,
        queryParams: { status: APPLICATION_STATUS.FINISHED },
      },
    ];
  }

  // ============================================================
  // Navigation
  // ============================================================
  goTo(route: string, queryParams?: Record<string, string>): void {
    this.router.navigate([route], { queryParams: queryParams || {} });
  }

  goToCard(card: JudgeCard): void {
    this.router.navigate([card.route], {
      queryParams: card.queryParams || {},
    });
  }

  openApplication(app: Application): void {
    const id = (app as any)._id || (app as any).id;
    if (id) {
      this.router.navigate(['/judge/scientific-judge-applications'], {
        queryParams: { id },
      });
    }
  }

  downloadReport(app: Application, event: Event): void {
    event.stopPropagation();
    const id = (app as any)._id || (app as any).id;
    if (!id) return;

    this.scientificService
      .generateApplicationReportPDF(id)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (blob) => {
          const url = window.URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `application-${id}.pdf`;
          a.click();
          window.URL.revokeObjectURL(url);
        },
        error: (err) => {
          this.errorMessage = getComponentErrorMessage(
            err,
            'فشل تحميل التقرير'
          );
          this.cdr.markForCheck();
        },
      });
  }

  // ============================================================
  // Helpers
  // ============================================================
  private getApplicationStatus(app: Application): string {
    return (app as any)?.status || APPLICATION_STATUS.PENDING;
  }

  getStatusLabel(status: string): string {
    return sharedStatusLabel(status as ApplicationStatus);
  }

  getStatusColor(status: string): string {
    return sharedStatusColor(status as ApplicationStatus);
  }

  getApplicationTitle(app: Application): string {
    return (
      (app as any)?.title ||
      (app as any)?.researchTitle ||
      `طلب #${((app as any)._id || '').slice(-6)}`
    );
  }

  getApplicationId(app: Application): string {
    const id = (app as any)?._id || (app as any)?.id || '';
    return id ? `#${id.slice(-6)}` : '';
  }

  formatDate(date?: string): string {
    if (!date) return '—';
    const d = new Date(date);
    if (isNaN(d.getTime())) return '—';
    return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`;
  }

  getUserDisplayName(user: User | null): string {
    if (!user) return 'محكّم';
    if (user.fullName?.trim()) return user.fullName.trim();
    if (user.email) return user.email.split('@')[0];
    return 'محكّم';
  }

  getUserInitial(user: User | null): string {
    const name = this.getUserDisplayName(user);
    return (name.charAt(0) || '?').toUpperCase();
  }

  get greeting(): string {
    const hour = new Date().getHours();
    if (hour < 12) return 'صباح الخير';
    return 'مساء الخير';
  }

  get maxStatusCount(): number {
    return Math.max(1, ...this.statusBreakdown.map((s) => s.count));
  }

  getStatusBarWidth(count: number): string {
    return `${(count / this.maxStatusCount) * 100}%`;
  }

  // ============================================================
  // TrackBy
  // ============================================================
  trackByCard(_: number, card: JudgeCard): string {
    return card.title;
  }

  trackByApplicationId(_: number, app: Application): string {
    return (app as any)._id || (app as any).id || '';
  }

  trackByStatus(_: number, item: StatusBreakdown): string {
    return item.status;
  }
}