// supervisor-dashboard.component.ts
import {
  Component,
  OnInit,
  OnDestroy,
  ChangeDetectionStrategy,
  ChangeDetectorRef
} from '@angular/core';
import { Subject, takeUntil, forkJoin, of, catchError } from 'rxjs';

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
import { User, UserRole, UserStats } from '../../../core/models/auth';

interface DashboardCard {
  title: string;
  value: number | string;
  icon: string;
  color: string;
  route: string;
  subtitle?: string;
}

interface StatusRow {
  status: ApplicationStatus;
  label: string;
  count: number;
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
  recentUsers: User[] = [];
  userStats: UserStats | null = null;

  /* ============ UI State ============ */
  isLoading = false;
  errorMessage: string | null = null;

  /* ============ Cards ============ */
  cards: DashboardCard[] = [];

  /* ============ Status List ============ */
  applicationsByStatus: StatusRow[] = [];

  /* ============ Status Colors ============ */
  private statusColors: Record<ApplicationStatus, string> = {
    draft:        'gray',
    pending:      'gray',
    under_review: 'blue',
    evaluated:    'orange',
    accepted:     'green',
    rejected:     'red',
  };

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

    this.loadDashboard();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  /* ============================================================
     Load Dashboard — بيانات المتقدمين والمحكمين فقط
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
          /* ---- User Stats ---- */
          if (res.users) {
            this.userStats = res.users.data;
          }

          /* ---- Recent Users: متقدمين + محكمين فقط ---- */
          const applicants = res.applicants?.users || [];
          const judges = res.judges?.users || [];

          this.recentUsers = [...applicants, ...judges]
            .sort((a, b) => {
              const da = new Date((a as any).createdAt || 0).getTime();
              const db = new Date((b as any).createdAt || 0).getTime();
              return db - da;
            })
            .slice(0, 5);

          /* ---- Applications ---- */
          this.applications = (res.apps || [])
            .filter((app) => !!app._id)   // نتأكد إنها valid
            .sort((a, b) =>
              new Date(b.updatedAt || b.createdAt || '').getTime() -
              new Date(a.updatedAt || a.createdAt || '').getTime()
            );

          this.computeStatusCounts();
          this.buildCards();
          this.isLoading = false;
          this.cdr.markForCheck();
        },
        error: () => {
          this.errorMessage = 'فشل تحميل بيانات الداشبورد';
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
      draft:        0,
      pending:      0,
      under_review: 0,
      evaluated:    0,
      accepted:     0,
      rejected:     0,
    };

    this.applications.forEach((a) => {
      if (counts[a.status] !== undefined) counts[a.status]++;
    });

    this.applicationsByStatus = [
      { status: 'draft',        label: APPLICATION_STATUS_LABELS.draft,        count: counts.draft,        color: 'gray'   },
      { status: 'pending',      label: APPLICATION_STATUS_LABELS.pending,      count: counts.pending,      color: 'gray'   },
      { status: 'under_review', label: APPLICATION_STATUS_LABELS.under_review, count: counts.under_review, color: 'blue'   },
      { status: 'evaluated',    label: APPLICATION_STATUS_LABELS.evaluated,    count: counts.evaluated,    color: 'orange' },
      { status: 'rejected',     label: APPLICATION_STATUS_LABELS.rejected,     count: counts.rejected,     color: 'red'    },
      { status: 'accepted',     label: APPLICATION_STATUS_LABELS.accepted,     count: counts.accepted,     color: 'green'  },
    ];
  }

  get maxStatusCount(): number {
    return Math.max(1, ...this.applicationsByStatus.map((s) => s.count));
  }

  getStatusBarWidth(count: number): string {
    return `${(count / this.maxStatusCount) * 100}%`;
  }

  /* ============================================================
     Cards — كلها عن المتقدمين والمحكمين والطلبات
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
        route: '/supervisor/users?role=applicant'
      },
      {
        title: 'إجمالي المحكّمين',
        value: s?.usersByRole?.judges ?? 0,
        icon: 'fas fa-gavel',
        color: 'green',
        route: '/supervisor/users?role=judge'
      },

      // ===== الطلبات =====
      {
        title: 'إجمالي الطلبات',
        value: total,
        icon: 'fas fa-folder-open',
        color: 'purple',
        route: '/supervisor/applications'
      },
      {
        title: 'معلّقة',
        value: count(APPLICATION_STATUS.PENDING),
        icon: 'fas fa-clock',
        color: 'orange',
        route: '/supervisor/applications?status=pending'
      },
      {
        title: 'قيد المراجعة',
        value: count(APPLICATION_STATUS.UNDER_REVIEW),
        icon: 'fas fa-hourglass-half',
        color: 'cyan',
        route: '/supervisor/applications?status=under_review'
      },
      {
        title: 'تم التقييم',
        value: count(APPLICATION_STATUS.EVALUATED),
        icon: 'fas fa-star-half-alt',
        color: 'yellow',
        route: '/supervisor/applications?status=evaluated'
      },
      {
        title: 'مقبولة',
        value: count(APPLICATION_STATUS.ACCEPTED),
        icon: 'fas fa-circle-check',
        color: 'pink',
        route: '/supervisor/applications?status=accepted'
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
    if (user.username && user.username.trim()) return user.username.trim();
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
      supervisor: 'مشرف',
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
