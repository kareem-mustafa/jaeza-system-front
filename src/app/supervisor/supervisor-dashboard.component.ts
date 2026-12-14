// supervisor-dashboard.component.ts
import {
  Component, OnInit, OnDestroy, ChangeDetectionStrategy,
  ChangeDetectorRef, inject,
} from '@angular/core';
import { Router } from '@angular/router';
import { Subject, takeUntil, forkJoin, of, catchError, combineLatest, Observable, distinctUntilChanged } from 'rxjs';

import {
  Application, ApplicationStatus,
  APPLICATION_STATUS, APPLICATION_STATUS_LABELS,
  getStatusLabel, getStatusColor,
} from '../core/models/scientificPublishingFiles';
import { ScientificPublishingService } from '../core/services/scientific-publishing.service';
import { SuperiorityService } from '../superiority/services/superiority.service';
import { AppreciationService } from '../appreciation/services/appreciation.service';
import { EncouragingService } from '../encouraging/services/encouraging.service';
import { HumanAppreciationService } from '../appreciation-human/services/appreciation-human.service';
import { HumanEncouragingService } from '../encouraging-human/services/encouraging-human.service';
import { prizeKindOfTitle } from '../core/utils/prize-kind';
import { AuthService } from '../core/services/auth.service';
import { User, UserRole, UserStats } from '../core/models/auth';
import { getComponentErrorMessage } from '../core/utils/error-presentation';
import { NotificationService } from '../core/services/notification.service';
import { SelectedPrizeService, SelectedSector } from '../core/services/selected-prize.service';
import { Prize, isScientificPublishingPrize } from '../core/models/prize';
import { AwardService } from '../core/services/award.service';
import { applicationAwardOf, matchesAwardScope, refId } from '../core/utils/award-scope';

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

  currentUser: User | null = null;
  selectedPrize: Prize | null = null;
  selectedSector: SelectedSector | null = null;

  applications: Application[] = [];
  allApplications: Application[] = [];
  recentUsers: User[] = [];
  userStats: UserStats | null = null;

  isLoading = false;
  private _errorMessage: string | null = null;
  private readonly notificationService = inject(NotificationService);

  get errorMessage(): string | null { return this._errorMessage; }
  set errorMessage(value: string | null) {
    this._errorMessage = value;
    if (value) this.notificationService.showError(value, value);
  }

  cards: DashboardCard[] = [];
  applicationsByStatus: StatusRow[] = [];

  private destroy$ = new Subject<void>();

  constructor(
    private service: ScientificPublishingService,
    private superiorityService: SuperiorityService,
    private appreciationService: AppreciationService,
    private encouragingService: EncouragingService,
    private humanAppreciationService: HumanAppreciationService,
    private humanEncouragingService: HumanEncouragingService,
    private authService: AuthService,
    private awardService: AwardService,
    private selectedPrizeService: SelectedPrizeService,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    combineLatest([
      this.authService.currentUser$,
      this.selectedPrizeService.selectedPrize$,
      this.selectedPrizeService.selectedSector$,
    ])
      .pipe(
        distinctUntilChanged(
          ([prevUser, prevPrize, prevSector], [user, prize, sector]) =>
            String(prevUser?.id ?? '') === String(user?.id ?? '') &&
            String(prevPrize?._id ?? '') === String(prize?._id ?? '') &&
            String(prevSector?._id ?? '') === String(sector?._id ?? ''),
        ),
        takeUntil(this.destroy$),
      )
      .subscribe(([user, prize, sector]) => {
        this.currentUser = user;
        this.selectedPrize = prize;
        this.selectedSector = sector;
        this.loadDashboard();
      });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  /* ============================================================
     Route helpers
  ============================================================ */
  getAwardsRoute(): string {
    if (!this.selectedPrize?._id) return '/supervisor/awards/scientific-publishing';
    const title = (this.selectedPrize.title || '').trim();
    if (title.includes('تقديرية')) return '/supervisor/awards/appreciation';
    if (title.includes('تشجيعية')) return '/supervisor/awards/encouraging';
    if (title.includes('تفوق')) return '/supervisor/awards/superiority';
    if (isScientificPublishingPrize(this.selectedPrize)) return '/supervisor/awards/scientific-publishing';
    return '/supervisor/awards/scientific-publishing';
  }

  private isSuperiorityPrize(): boolean {
    return (this.selectedPrize?.title || '').trim().includes('تفوق');
  }

  private get prizeKind(): string | null {
    return prizeKindOfTitle(this.selectedPrize?.title);
  }

  /** ✅ هل القطاع المختار هو العلوم الإنسانية والتربوية والتجارية؟ */
  private get isHumanitiesSector(): boolean {
    const title = String(this.selectedSector?.title || '');
    return /إنساني|تربوي|تجاري/.test(title.trim());
  }

  /** ✅ نوع القسم الفعلي (إنساني → appreciation-human / encouraging-human). */
  private get effectiveKind(): string | null {
    const kind = this.prizeKind;
    if (!this.isHumanitiesSector) return kind;
    if (kind === 'appreciation') return 'appreciation-human';
    if (kind === 'encouraging') return 'encouraging-human';
    return kind;
  }

  getApplicationsRoute(): string {
    switch (this.effectiveKind) {
      case 'appreciation':
        return '/supervisor/appreciation-applications';
      case 'appreciation-human':
        return '/supervisor/appreciation-human-applications';
      case 'encouraging':
        return '/supervisor/encouraging-applications';
      case 'encouraging-human':
        return '/supervisor/encouraging-human-applications';
      case 'superiority':
      case 'superiority-human':
        return '/supervisor/superiority-applications';
      default:
        return '/supervisor/applications';
    }
  }

  getApplicationDetailsRoute(id: string | undefined): string {
    if (!id) return this.getApplicationsRoute();
    return `${this.getApplicationsRoute()}/${id}`;
  }

  /** ✅ جلب كل الطلبات حسب نظام الجائزة المختارة. */
  private supervisorAppsRequest(): Observable<any[]> {
    switch (this.effectiveKind) {
      case 'appreciation':
        return this.appreciationService.getAllApplications();
      case 'appreciation-human':
        return this.humanAppreciationService.getAllApplications();
      case 'encouraging':
        return this.encouragingService.getAllApplications();
      case 'encouraging-human':
        return this.humanEncouragingService.getAllApplications();
      case 'superiority':
      case 'superiority-human':
        return this.superiorityService.getAllApplications();
      default:
        return this.service.getAllApplications();
    }
  }

  navigateTo(route: string, queryParams?: Record<string, string>): void {
    if (!route) return;
    this.router.navigate([route], { queryParams: queryParams || {} });
  }

  /* ============================================================
     Load Dashboard — مع جلب الـ Awards الخاصة بالـ Prize
  ============================================================ */
  loadDashboard(): void {
    this.isLoading = true;
    this.errorMessage = null;
    this.cdr.markForCheck();

    const applications$: Observable<any[]> = this.supervisorAppsRequest();

    forkJoin({
      users:      this.authService.getUserStats().pipe(catchError(e => { console.error('[users]', e); return of(null); })),
      applicants: this.authService.getAllUsers(1, 5, 'applicant' as UserRole).pipe(catchError(e => { console.error('[applicants]', e); return of(null); })),
      judges:     this.authService.getAllUsers(1, 5, 'judge' as UserRole).pipe(catchError(e => { console.error('[judges]', e); return of(null); })),
      apps:       applications$.pipe(catchError(e => { console.error('[apps]', e); return of(null); })),
      // ✅ Awards للفلترة لما يكون الطلب راجع بـ awardId كـ ObjectId فقط
      awards:     this.awardService.getAwards().pipe(catchError(e => { console.error('[awards]', e); return of(null); })),
    })
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          /* ============ USER STATS ============ */
          if (res.users) this.userStats = res.users.data;

          /* ============ RECENT USERS ============ */
          const applicants = res.applicants?.users || [];
          const judges = res.judges?.users || [];
          this.recentUsers = [...applicants, ...judges]
            .sort((a, b) => new Date((b as any).createdAt || 0).getTime() - new Date((a as any).createdAt || 0).getTime())
            .slice(0, 5);

          /* ============ APPLICATIONS ============ */
          const appsRaw: any = res.apps;
          const rawList: any[] = Array.isArray(appsRaw) ? appsRaw : (appsRaw?.data ?? []);
          const needsMapping = !!this.prizeKind && this.prizeKind !== 'scientific-publishing';
          const raw = rawList
            .filter(app => !!app?._id)
            .map(app => (needsMapping ? this.toDashboardApplication(app) : app));
          this.allApplications = raw;

          /* ============ AWARDS TREE ============ */
          const awardsRaw: any = res.awards;
          const awardsList: any[] = Array.isArray(awardsRaw) ? awardsRaw : (awardsRaw?.data ?? []);

          // في حال عدم نجاح الفلترة، أو لتعرض الكل إذا تركتها الفلترة فارغة
          let filtered = this.filterApplicationsByScope(raw, awardsList);
          if (filtered.length === 0 && raw.length > 0) {
            filtered = raw;
          }
          this.applications = filtered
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
          console.error('[DASHBOARD] forkJoin error =', err);
          this.errorMessage = getComponentErrorMessage(err, 'فشل تحميل بيانات الداشبورد');
          this.isLoading = false;
          this.cdr.markForCheck();
        },
      });
  }

  retry(): void { this.loadDashboard(); }

  /* ============================================================
     فلترة الطلبات على نطاق الجائزة (Prize) والقطاع (Category):
     - في حال وصول الطلب والجائزة معبّأة → نطابق `award.type` مباشرة.
     - في حال كون `awardId` مجرد معرّف → نبحث عنه في قائمة الجوائز.
     - في حال عدم اختيار جائزة → نعيد جميع الطلبات.
  ============================================================ */
  private filterApplicationsByScope(apps: Application[], awards: any[]): Application[] {
    const prizeId = this.selectedPrize?._id || null;
    const categoryId = this.selectedSector?._id || null;

    if (!prizeId) return apps;

    const awardById = new Map<string, any>();
    awards.forEach((award: any) => {
      if (award?._id) awardById.set(String(award._id), award);
    });

    return apps.filter((app) => {
      const award = applicationAwardOf(app);

      if (award && typeof award === 'object') {
        return matchesAwardScope(award, { prizeId, categoryId });
      }

      const resolved = awardById.get(refId(award));
      return !!resolved && matchesAwardScope(resolved, { prizeId, categoryId });
    });
  }

  /** توحيد شكل طلب التفوق مع شكل طلبات النشر العلمي المستخدم في القالب. */
  private toDashboardApplication(app: any): Application {
    const award = typeof app?.awardId === 'object' ? app.awardId : null;
    const applicant = typeof app?.applicantId === 'object' ? app.applicantId : null;

    return {
      _id: app._id,
      awardId: refId(app.awardId) || null,
      award,
      applicantId: refId(app.applicantId) || null,
      applicant,
      judgmentIds: [],
      referenceCode: app.referenceCode ?? null,
      status: (app.effectiveStatus || app.status) as ApplicationStatus,
      statusReason: app.statusReason ?? null,
      internationalResearchEvaluation: app.internationalResearchEvaluation || [],
      createdAt: app.createdAt,
      updatedAt: app.updatedAt,
    };
  }

  /* ============================================================
     normalizeStatus
  ============================================================ */
  private normalizeStatus(s: any): ApplicationStatus | null {
    if (!s) return null;
    const key = String(s).trim().toLowerCase().replace(/\s+/g, '_');
    const map: Record<string, ApplicationStatus> = {
      draft: APPLICATION_STATUS.DRAFT,
      pending: APPLICATION_STATUS.PENDING,
      pending_review: APPLICATION_STATUS.PENDING,
      under_review: APPLICATION_STATUS.UNDER_REVIEW,
      in_review: APPLICATION_STATUS.UNDER_REVIEW,
      reviewed: APPLICATION_STATUS.UNDER_REVIEW,
      evaluated: APPLICATION_STATUS.EVALUATED,
      grievance: APPLICATION_STATUS.GRIEVANCE,
      grievance_editing: APPLICATION_STATUS.GRIEVANCE_EDITING,
      finished: APPLICATION_STATUS.FINISHED,
      completed: APPLICATION_STATUS.FINISHED,
    };
    return map[key] ?? null;
  }

  get totalApplications(): number { return this.applications.length; }

  private computeStatusCounts(): void {
    const counts: Record<ApplicationStatus, number> = {
      draft: 0, pending: 0, under_review: 0, evaluated: 0,
      grievance: 0, grievance_editing: 0, finished: 0,
    };
    this.applications.forEach(a => {
      const st = this.normalizeStatus(a.status);
      if (st && counts[st] !== undefined) counts[st]++;
    });

    const baseRoute = this.getApplicationsRoute();
    const mk = (status: ApplicationStatus, label: string): StatusRow => ({
      status, label, count: counts[status],
      color: getStatusColor(status), route: baseRoute,
      queryParams: { status },
    });

    this.applicationsByStatus = [
      mk(APPLICATION_STATUS.DRAFT, APPLICATION_STATUS_LABELS.draft),
      mk(APPLICATION_STATUS.PENDING, APPLICATION_STATUS_LABELS.pending),
      mk(APPLICATION_STATUS.UNDER_REVIEW, APPLICATION_STATUS_LABELS.under_review),
      mk(APPLICATION_STATUS.EVALUATED, APPLICATION_STATUS_LABELS.evaluated),
      mk(APPLICATION_STATUS.GRIEVANCE, APPLICATION_STATUS_LABELS.grievance),
      mk(APPLICATION_STATUS.GRIEVANCE_EDITING, APPLICATION_STATUS_LABELS.grievance_editing),
      mk(APPLICATION_STATUS.FINISHED, APPLICATION_STATUS_LABELS.finished),
    ];
  }

  get maxStatusCount(): number {
    return Math.max(1, ...this.applicationsByStatus.map(s => s.count));
  }

  getStatusBarWidth(count: number): string {
    return `${(count / this.maxStatusCount) * 100}%`;
  }

  private buildCards(): void {
    const s = this.userStats;
    const total = this.applications.length;
    const count = (st: ApplicationStatus) =>
      this.applications.filter(a => this.normalizeStatus(a.status) === st).length;
    const appsRoute = this.getApplicationsRoute();

    this.cards = [
      { title: 'إجمالي المتقدمين', value: s?.usersByRole?.applicants ?? 0, icon: 'fas fa-user-graduate', color: 'blue', route: '/supervisor/users', queryParams: { role: 'applicant' } },
      { title: 'إجمالي المحكّمين', value: s?.usersByRole?.judges ?? 0, icon: 'fas fa-gavel', color: 'green', route: '/supervisor/users', queryParams: { role: 'judge' } },
      { title: this.selectedPrize ? `طلبات ${this.selectedPrize.title}` : 'إجمالي الطلبات', value: total, icon: 'fas fa-folder-open', color: 'purple', route: appsRoute },
      { title: APPLICATION_STATUS_LABELS.pending, value: count(APPLICATION_STATUS.PENDING), icon: 'fas fa-clock', color: 'orange', route: appsRoute, queryParams: { status: APPLICATION_STATUS.PENDING } },
      { title: APPLICATION_STATUS_LABELS.under_review, value: count(APPLICATION_STATUS.UNDER_REVIEW), icon: 'fas fa-hourglass-half', color: 'cyan', route: appsRoute, queryParams: { status: APPLICATION_STATUS.UNDER_REVIEW } },
      { title: APPLICATION_STATUS_LABELS.evaluated, value: count(APPLICATION_STATUS.EVALUATED), icon: 'fas fa-star-half-alt', color: 'yellow', route: appsRoute, queryParams: { status: APPLICATION_STATUS.EVALUATED } },
      { title: APPLICATION_STATUS_LABELS.grievance, value: count(APPLICATION_STATUS.GRIEVANCE), icon: 'fas fa-gavel', color: 'orange', route: appsRoute, queryParams: { status: APPLICATION_STATUS.GRIEVANCE } },
      { title: APPLICATION_STATUS_LABELS.finished, value: count(APPLICATION_STATUS.FINISHED), icon: 'fas fa-circle-check', color: 'green', route: appsRoute, queryParams: { status: APPLICATION_STATUS.FINISHED } },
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
    const map: Record<string, string> = { applicant: 'متقدم', judge: 'محكّم', supervisor: 'رئيس لجنة', admin: 'مدير نظام' };
    return map[role] || role;
  }
  getApplicantName(app: Application): string {
    return app.applicant?.fullName || app.applicant?.email || 'غير معروف';
  }
  getApplicantInitial(app: Application): string {
    const name = this.getApplicantName(app);
    if (!name || name === 'غير معروف') return '?';
    return name.trim().charAt(0).toUpperCase();
  }
  getApplicantEmail(app: Application): string { return app.applicant?.email || '—'; }
  getAwardTitle(app: Application): string { return app.award?.title || '—'; }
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
  trackByCard(_: number, card: DashboardCard): string { return card.title; }
  trackByAppId(_: number, app: Application): string { return app._id || ''; }
  trackByUserId(_: number, user: User): string { return user.id; }
  trackByStatus(_: number, item: StatusRow): string { return item.status; }
}
