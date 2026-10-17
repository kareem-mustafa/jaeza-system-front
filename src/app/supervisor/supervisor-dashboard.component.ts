// supervisor-dashboard.component.ts
import {
  Component,
  OnInit,
  OnDestroy,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  inject
} from '@angular/core';
import { Router } from '@angular/router';
import { Subject, takeUntil, forkJoin, of, catchError } from 'rxjs';

import {
  Application,
  ApplicationStatus,
  APPLICATION_STATUS,
  APPLICATION_STATUS_LABELS,
  getStatusLabel,
  getStatusColor,
} from '../core/models/scientificPublishingFiles';
import { ScientificPublishingService } from '../core/services/scientific-publishing.service';
import { AuthService } from '../core/services/auth.service';
import { User, UserRole, UserStats } from '../core/models/auth';
import { getComponentErrorMessage } from '../core/utils/error-presentation';
import { NotificationService } from '../core/services/notification.service';

interface DashboardCard {
  title: string;
  value: number | string;
  icon: string;
  color: string;
  route: string;
  queryParams?: Record<string, string>;
  subtitle?: string;
}

interface StatusRow {
  status: ApplicationStatus;
  label: string;
  count: number;
  color: string;
  route: string;
  queryParams?: Record<string, string>;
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
  recentUsers: User[] = [];
  userStats: UserStats | null = null;

  /* ============ UI State ============ */
  isLoading = false;
  private _errorMessage: string | null = null;
  private readonly notificationService = inject(NotificationService);

  get errorMessage(): string | null {
    return this._errorMessage;
  }

  set errorMessage(value: string | null) {
    this._errorMessage = value;
    if (value) {
      this.notificationService.showError(value, value);
    }
  }

  /* ============ Cards ============ */
  cards: DashboardCard[] = [];

  /* ============ Status List ============ */
  applicationsByStatus: StatusRow[] = [];

  /* ============ Status Colors ============ */
  private statusColors: Record<ApplicationStatus, string> = {
    draft:            'gray',
    pending:          'yellow',
    under_review:     'blue',
    evaluated:        'purple',
    finished:         'green',
    grievance:        'orange',
    grievance_editing:'orange',
  };

  private destroy$ = new Subject<void>();

  constructor(
    private service: ScientificPublishingService,
    private authService: AuthService,
    private router: Router,                 // ← جديد
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.authService.currentUser$
      .pipe(takeUntil(this.destroy$))
      .subscribe((user) => {
        this.currentUser = user;
        this.cdr.markForCheck();
      });

    this.loadDashboard();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  /* ============================================================
     Navigation helpers
  ============================================================ */
  navigateTo(route: string, queryParams?: Record<string, string>): void {
    if (!route) return;
    this.router.navigate([route], { queryParams: queryParams || {} });
  }

  /* ============================================================
     Load Dashboard
  ============================================================ */
  loadDashboard(): void {
    this.isLoading = true;
    this.errorMessage = null;
    this.cdr.markForCheck();

    forkJoin({
      users:      this.authService.getUserStats()
                    .pipe(catchError(() => of(null))),
      applicants: this.authService.getAllUsers(1, 5, 'applicant' as UserRole)
                    .pipe(catchError(() => of(null))),
      judges:     this.authService.getAllUsers(1, 5, 'judge' as UserRole)
                    .pipe(catchError(() => of(null))),
      apps:       this.service.getAllApplications()
                    .pipe(catchError(() => of(null))),
    })
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          if (res.users) {
            this.userStats = res.users.data;
          }

          const applicants = res.applicants?.users || [];
          const judges = res.judges?.users || [];

          this.recentUsers = [...applicants, ...judges]
            .sort((a, b) => {
              const da = new Date((a as any).createdAt || 0).getTime();
              const db = new Date((b as any).createdAt || 0).getTime();
              return db - da;
            })
            .slice(0, 5);

          this.applications = (res.apps || [])
            .filter((app) => !!app._id)
            .sort((a, b) =>
              new Date(b.updatedAt || b.createdAt || '').getTime() -
              new Date(a.updatedAt || a.createdAt || '').getTime()
            );

          this.computeStatusCounts();
          this.buildCards();
          this.isLoading = false;
          this.cdr.markForCheck();
        },
        error: (err) => {
          this.errorMessage = getComponentErrorMessage(
            err,
            'فشل تحميل بيانات الداشبورد'
          );
          this.isLoading = false;
          this.cdr.markForCheck();
        }
      });
  }

  retry(): void {
    this.loadDashboard();
  }

  /* ============================================================
     Status Counts
  ============================================================ */
  get totalApplications(): number {
    return this.applications.length;
  }

  private computeStatusCounts(): void {
    const counts: Record<ApplicationStatus, number> = {
      draft:             0,
      pending:           0,
      under_review:      0,
      evaluated:         0,
      grievance:         0,
      grievance_editing: 0,
      finished:          0,
    };

    this.applications.forEach((a) => {
      if (counts[a.status] !== undefined) counts[a.status]++;
    });

    this.applicationsByStatus = [
      {
        status: APPLICATION_STATUS.DRAFT,
        label: APPLICATION_STATUS_LABELS.draft,
        count: counts.draft,
        color: getStatusColor(APPLICATION_STATUS.DRAFT),
        route: '/supervisor/applications',
        queryParams: { status: APPLICATION_STATUS.DRAFT },
      },
      {
        status: APPLICATION_STATUS.PENDING,
        label: APPLICATION_STATUS_LABELS.pending,
        count: counts.pending,
        color: getStatusColor(APPLICATION_STATUS.PENDING),
        route: '/supervisor/applications',
        queryParams: { status: APPLICATION_STATUS.PENDING },
      },
      {
        status: APPLICATION_STATUS.UNDER_REVIEW,
        label: APPLICATION_STATUS_LABELS.under_review,
        count: counts.under_review,
        color: getStatusColor(APPLICATION_STATUS.UNDER_REVIEW),
        route: '/supervisor/applications',
        queryParams: { status: APPLICATION_STATUS.UNDER_REVIEW },
      },
      {
        status: APPLICATION_STATUS.EVALUATED,
        label: APPLICATION_STATUS_LABELS.evaluated,
        count: counts.evaluated,
        color: getStatusColor(APPLICATION_STATUS.EVALUATED),
        route: '/supervisor/applications',
        queryParams: { status: APPLICATION_STATUS.EVALUATED },
      },
      {
        status: APPLICATION_STATUS.GRIEVANCE,
        label: APPLICATION_STATUS_LABELS.grievance,
        count: counts.grievance,
        color: getStatusColor(APPLICATION_STATUS.GRIEVANCE),
        route: '/supervisor/applications',
        queryParams: { status: APPLICATION_STATUS.GRIEVANCE },
      },
      {
        status: APPLICATION_STATUS.GRIEVANCE_EDITING,
        label: APPLICATION_STATUS_LABELS.grievance_editing,
        count: counts.grievance_editing,
        color: getStatusColor(APPLICATION_STATUS.GRIEVANCE_EDITING),
        route: '/supervisor/applications',
        queryParams: { status: APPLICATION_STATUS.GRIEVANCE_EDITING },
      },
      {
        status: APPLICATION_STATUS.FINISHED,
        label: APPLICATION_STATUS_LABELS.finished,
        count: counts.finished,
        color: getStatusColor(APPLICATION_STATUS.FINISHED),
        route: '/supervisor/applications',
        queryParams: { status: APPLICATION_STATUS.FINISHED },
      },
    ];
  }

  get maxStatusCount(): number {
    return Math.max(1, ...this.applicationsByStatus.map((s) => s.count));
  }

  getStatusBarWidth(count: number): string {
    return `${(count / this.maxStatusCount) * 100}%`;
  }

  /* ============================================================
     Cards
  ============================================================ */
  private buildCards(): void {
    const s = this.userStats;
    const total = this.applications.length;
    const count = (st: ApplicationStatus) =>
      this.applications.filter((a) => a.status === st).length;

    this.cards = [
      // ===== المستخدمين =====
      {
        title: 'إجمالي المتقدمين',
        value: s?.usersByRole?.applicants ?? 0,
        icon: 'fas fa-user-graduate',
        color: 'blue',
        route: '/supervisor/users',
        queryParams: { role: 'applicant' },
      },
      {
        title: 'إجمالي المحكّمين',
        value: s?.usersByRole?.judges ?? 0,
        icon: 'fas fa-gavel',
        color: 'green',
        route: '/supervisor/users',
        queryParams: { role: 'judge' },
      },

      // ===== الطلبات =====
      {
        title: 'إجمالي الطلبات',
        value: total,
        icon: 'fas fa-folder-open',
        color: 'purple',
        route: '/supervisor/applications',
      },
      {
        title: APPLICATION_STATUS_LABELS.pending,
        value: count(APPLICATION_STATUS.PENDING),
        icon: 'fas fa-clock',
        color: 'orange',
        route: '/supervisor/applications',
        queryParams: { status: APPLICATION_STATUS.PENDING },
      },
      {
        title: APPLICATION_STATUS_LABELS.under_review,
        value: count(APPLICATION_STATUS.UNDER_REVIEW),
        icon: 'fas fa-hourglass-half',
        color: 'cyan',
        route: '/supervisor/applications',
        queryParams: { status: APPLICATION_STATUS.UNDER_REVIEW },
      },
      {
        title: APPLICATION_STATUS_LABELS.evaluated,
        value: count(APPLICATION_STATUS.EVALUATED),
        icon: 'fas fa-star-half-alt',
        color: 'yellow',
        route: '/supervisor/applications',
        queryParams: { status: APPLICATION_STATUS.EVALUATED },
      },
      {
        title: APPLICATION_STATUS_LABELS.grievance,
        value: count(APPLICATION_STATUS.GRIEVANCE),
        icon: 'fas fa-gavel',
        color: 'orange',
        route: '/supervisor/applications',
        queryParams: { status: APPLICATION_STATUS.GRIEVANCE },
      },
      {
        title: APPLICATION_STATUS_LABELS.finished,
        value: count(APPLICATION_STATUS.FINISHED),
        icon: 'fas fa-circle-check',
        color: 'green',
        route: '/supervisor/applications',
        queryParams: { status: APPLICATION_STATUS.FINISHED },
      },
    ];
  }

  /* ============================================================
     Helpers
  ============================================================ */
  readonly getStatusLabel = getStatusLabel;
  readonly getStatusColor = getStatusColor;

  getUserDisplayName(user: User | null): string {
    if (!user) return 'مستخدم';
    if (user.fullName && user.fullName.trim()) return user.fullName.trim();
    if (user.email) return user.email.split('@')[0] || user.email;
    return 'مستخدم';
  }

  getUserInitial(user: User | null): string {
    const name = this.getUserDisplayName(user);
    return (name.charAt(0) || '?').toUpperCase();
  }

  getRoleLabel(role: string): string {
    const map: Record<string, string> = {
      applicant: 'متقدم',
      judge: 'محكّم',
      supervisor: 'رئيس لجنة',
      admin: 'مدير نظام'
    };
    return map[role] || role;
  }

  getApplicantName(app: Application): string {
    return (
      app.applicant?.fullName ||
      app.applicant?.email ||
      'غير معروف'
    );
  }

    getApplicantInitial(app: Application): string {
    const name = this.getApplicantName(app);
    if (!name || name === 'غير معروف') return '?';
    return name.trim().charAt(0).toUpperCase();
  }
  getApplicantEmail(app: Application): string {
    return app.applicant?.email || '—';
  }

  getAwardTitle(app: Application): string {
    return app.award?.title || '—';
  }

  formatDate(date?: string | null): string {
    if (!date) return '—';
    const d = new Date(date);
    if (isNaN(d.getTime())) return '—';
    return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`;
  }

  get greeting(): string {
    const hour = new Date().getHours();
    if (hour < 12) return 'صباح الخير';
    return 'مساء الخير';
  }

  trackByCard(_: number, card: DashboardCard): string {
    return card.title;
  }

  trackByAppId(_: number, app: Application): string {
    return app._id || '';
  }

  trackByUserId(_: number, user: User): string {
    return user.id;
  }

  trackByStatus(_: number, item: StatusRow): string {
    return item.status;
  }
}
