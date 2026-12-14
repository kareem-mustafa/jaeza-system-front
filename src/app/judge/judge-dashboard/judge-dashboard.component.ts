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
import { Subject, takeUntil, finalize, forkJoin, of, combineLatest, Observable } from 'rxjs';
import { catchError, distinctUntilChanged } from 'rxjs/operators';

import { AuthService } from '../../core/services/auth.service';
import { ScientificPublishingService } from '../../core/services/scientific-publishing.service';
import { SuperiorityService } from '../../superiority/services/superiority.service';
import { AppreciationService } from '../../appreciation/services/appreciation.service';
import { EncouragingService } from '../../encouraging/services/encouraging.service';
import { HumanAppreciationService } from '../../appreciation-human/services/appreciation-human.service';
import { HumanEncouragingService } from '../../encouraging-human/services/encouraging-human.service';
import { isScientificPublishingTitle, prizeKindOfTitle } from '../../core/utils/prize-kind';
import { SelectedPrizeService } from '../../core/services/selected-prize.service';
import { AwardService } from '../../core/services/award.service';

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
import { applicationAwardOf, matchesAwardScope, refId } from '../../core/utils/award-scope';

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
  selectedPrize: any = null;
  selectedSector: any = null;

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
    private superiorityService: SuperiorityService,
    private appreciationService: AppreciationService,
    private encouragingService: EncouragingService,
    private humanAppreciationService: HumanAppreciationService,
    private humanEncouragingService: HumanEncouragingService,
    private selectedPrizeService: SelectedPrizeService,
    private awardService: AwardService,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) {}

  // ============================================================
  // Lifecycle
  // ============================================================
  ngOnInit(): void {
    this.currentUser = this.authService.getCurrentUser();

    combineLatest([
      this.authService.currentUser$,
      this.selectedPrizeService.selectedPrize$,
      this.selectedPrizeService.selectedSector$,
    ])
      .pipe(
        distinctUntilChanged(
          ([prevUser, prevPrize, prevSector], [user, prize, sector]: [User | null, any, any]) =>
            String(prevUser?.id ?? '') === String(user?.id ?? '') &&
            String(prevPrize?._id ?? '') === String(prize?._id ?? '') &&
            String(prevSector?._id ?? '') === String(sector?._id ?? ''),
        ),
        takeUntil(this.destroy$),
      )
      .subscribe(([user, prize, sector]: [User | null, any, any]) => {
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

  private isSuperiorityPrize(): boolean {
    return (this.selectedPrize?.title || '').trim().includes('تفوق');
  }

  private get prizeKind(): string | null {
    return prizeKindOfTitle(this.selectedPrize?.title);
  }

  /** إجراء «التظلمات المسندة إليّ» متاح في جائزة النشر العلمي فقط */
  get showGrievancesAction(): boolean {
    return (
      this.prizeKind === 'scientific-publishing' ||
      isScientificPublishingTitle(this.selectedPrize?.title)
    );
  }

  /** ✅ هل القطاع المختار هو العلوم الإنسانية والتربوية والتجارية؟ */
  get isHumanitiesSector(): boolean {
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


getBaseRoute(): string {
  switch (this.effectiveKind) {

    case 'appreciation':
      return '/judge/appreciation-judge-applications';

    case 'appreciation-human':
      return '/judge/appreciation-human-judge-applications';

    case 'encouraging':
      return '/judge/encouraging-judge-applications';

    case 'encouraging-human':
      return '/judge/encouraging-human-judge-applications';

    case 'superiority-human':
      return '/judge/superiority-human-judge-applications';

    case 'superiority':
      return '/judge/superiority-judge-applications';

    default:
      return '/judge/scientific-judge-applications';
  }
}


getMyApplicationsRoute(): string {
  switch (this.effectiveKind) {

    case 'appreciation':
      return '/judge/appreciation-applications';

    case 'appreciation-human':
      return '/judge/appreciation-human-applications';

    case 'encouraging':
      return '/judge/encouraging-applications';

    case 'encouraging-human':
      return '/judge/encouraging-human-applications';

    case 'superiority-human':
      return '/judge/superiority-human-applications';

    case 'superiority':
      return '/judge/superiority-applications';

    default:
      return '/judge/my-applications';
  }
}


  /** ✅ جلب الطلبات المسندة للمحكّم حسب نظام الجائزة المختارة. */
  private judgeAppsRequest(): Observable<any[]> {
    switch (this.effectiveKind) {
      case 'appreciation':
        return this.appreciationService.getApplicationsByJudge();
      case 'appreciation-human':
        return this.humanAppreciationService.getApplicationsByJudge();
      case 'encouraging':
        return this.encouragingService.getApplicationsByJudge();
      case 'encouraging-human':
        return this.humanEncouragingService.getApplicationsByJudge();
      case 'superiority':
      case 'superiority-human':
        return this.superiorityService.getApplicationsByJudge();
      default:
        return this.scientificService.getJudgeApplications();
    }
  }

  // ============================================================
  // Load Dashboard
  // ============================================================
  private loadDashboard(): void {
    this.isLoading = true;
    this.errorMessage = '';

    const apps$: Observable<any[]> = this.judgeAppsRequest();

    forkJoin({
      applications: apps$.pipe(catchError(() => of([] as any[]))),
      awards: this.awardService.getAwards().pipe(catchError(() => of([] as any[]))),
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
          const appsArr = Array.isArray(res.applications) ? res.applications : (res.applications as any)?.data || [];
          const needsMapping =
            this.prizeKind !== null && this.prizeKind !== 'scientific-publishing';
          let raw = appsArr
            .filter((app: any) => !!app?._id)
            .map((app: any) => (needsMapping ? this.toDashboardApplication(app) : app));

          const awardsRaw: any = res.awards;
          const awardsList: any[] = Array.isArray(awardsRaw) ? awardsRaw : (awardsRaw?.data ?? []);
          let filtered = this.filterApplicationsByScope(raw, awardsList);
          if (filtered.length === 0 && raw.length > 0) filtered = raw;
          this.applications = filtered;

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

    // ✅ ترتيب الحالات الثابت (مطابق لمكوّن المشرف)
    // «مسودة» مستبعدة: الطلب لا يُسند لمحكّم إلا بعد تسليمه، فلا تظهر أصلًا.
    const orderedStatuses: ApplicationStatus[] = [
      APPLICATION_STATUS.PENDING,
      APPLICATION_STATUS.UNDER_REVIEW,
      APPLICATION_STATUS.EVALUATED,
      ...(this.showGrievancesAction ? [APPLICATION_STATUS.GRIEVANCE] : []),
      APPLICATION_STATUS.FINISHED,
    ];

    // ✅ بِنِ الـbreakdown من الثابت وليس من المفاتيح
    this.statusBreakdown = orderedStatuses.map((status) => ({
      status,
      label: sharedStatusLabel(status),
      count: counts[status] || 0,
      color: sharedStatusColor(status),
    }));
  }

  private filterApplicationsByScope(apps: Application[], awards: any[]): Application[] {
    const prizeId = this.selectedPrize?._id || null;
    const categoryId = this.selectedSector?._id || null;
    if (!prizeId) return apps;

    const awardById = new Map<string, any>();
    awards.forEach((award: any) => { if (award?._id) awardById.set(String(award._id), award); });

    return apps.filter((app) => {
      const award = applicationAwardOf(app);
      if (award && typeof award === 'object') {
        return matchesAwardScope(award, { prizeId, categoryId });
      }
      const resolved = awardById.get(refId(award));
      return !!resolved && matchesAwardScope(resolved, { prizeId, categoryId });
    });
  }

  private toDashboardApplication(app: any): Application {
    const award = typeof app?.awardId === 'object' ? app.awardId : null;
    const applicant = typeof app?.applicantId === 'object' ? app.applicantId : null;
    return {
      _id: app._id,
      awardId: refId(app.awardId) || null,
      award,
      applicantId: refId(app.applicantId) || null,
      applicant,
      judgmentIds: app.judgmentIds || [],
      referenceCode: app.referenceCode ?? null,
      status: (app.effectiveStatus || app.status) as ApplicationStatus,
      statusReason: app.statusReason ?? null,
      internationalResearchEvaluation: app.internationalResearchEvaluation || [],
      createdAt: app.createdAt,
      updatedAt: app.updatedAt,
    };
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
    const base = this.getBaseRoute();
    const count = (status: string) =>
      this.applications.filter(
        (a) => this.getApplicationStatus(a) === status
      ).length;

    this.cards = [
      {
        title: ' الطلبات المسنده إلي',
        value: this.totalAssigned,
        icon: 'fas fa-file-alt',
        color: 'blue',
        route: base,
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
      ...(this.showGrievancesAction
        ? [
            {
              title: APPLICATION_STATUS_LABELS.grievance,
              value: count(APPLICATION_STATUS.GRIEVANCE),
              icon: 'fas fa-gavel',
              color: 'orange',
              route: base,
              queryParams: { status: APPLICATION_STATUS.GRIEVANCE },
            },
          ]
        : []),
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
    if (!id) return;
    switch (this.effectiveKind) {
      case 'appreciation':
        this.router.navigate([`/judge/appreciation-applications/${id}`]);
        return;
      case 'appreciation-human':
        this.router.navigate([`/judge/appreciation-human-applications/${id}`]);
        return;
      case 'encouraging':
        this.router.navigate([`/judge/encouraging-applications/${id}`]);
        return;
      case 'encouraging-human':
        this.router.navigate([`/judge/encouraging-human-applications/${id}`]);
        return;
      case 'superiority':
      case 'superiority-human':
        this.router.navigate([`/judge/superiority-applications/${id}`]);
        return;
      default:
        this.router.navigate(['/judge/scientific-judge-applications'], {
          queryParams: { id },
        });
    }
  }

  downloadReport(app: Application, event: Event): void {
    event.stopPropagation();
    const id = (app as any)._id || (app as any).id;
    if (!id) return;

    let request$: Observable<Blob>;
    switch (this.effectiveKind) {
      case 'appreciation':
        request$ = this.appreciationService.getJudgeEvaluationPdf(id);
        break;
      case 'appreciation-human':
        request$ = this.humanAppreciationService.getJudgeEvaluationPdf(id);
        break;
      case 'encouraging':
        request$ = this.encouragingService.getJudgeEvaluationPdf(id);
        break;
      case 'encouraging-human':
        request$ = this.humanEncouragingService.getJudgeEvaluationPdf(id);
        break;
      default:
        request$ = this.scientificService.generateApplicationReportPDF(id);
        break;
    }

    request$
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

  /** بيانات المتقدم: قد تأتي كـapplicant (كائن) أو applicantId مُعبّأ من الباك */
  private extractApplicant(app: Application): any {
    const raw: any = app;
    if (raw?.applicant && typeof raw.applicant === 'object') return raw.applicant;
    if (raw?.applicantId && typeof raw.applicantId === 'object') return raw.applicantId;
    if (raw?.userId && typeof raw.userId === 'object') return raw.userId;
    return null;
  }

  /** رقم الطلب المرجعي كما يراه المستخدم، مثال: AHA-0003 */
  getApplicationReference(app: Application): string {
    const raw: any = app;
    const code = raw?.referenceCode ?? raw?.applicationCode ?? null;
    return code ? String(code) : '';
  }

  /** اسم المتقدم صاحب الطلب */
  getApplicantName(app: Application): string {
    const applicant = this.extractApplicant(app);
    const name =
      applicant?.fullName ||
      applicant?.name ||
      applicant?.fullNameAr ||
      applicant?.email;
    return name ? String(name).trim() : '—';
  }

  getApplicantInitial(app: Application): string {
    const name = this.getApplicantName(app);
    if (!name || name === '—') return '?';
    return name.trim().charAt(0).toUpperCase();
  }

  /** عنوان البحث/الطلب إن وُجد (النشر العلمي) */
  getApplicationResearchTitle(app: Application): string {
    const raw: any = app;
    return String(raw?.researchTitle || raw?.title || '').trim();
  }

  /** اسم العرض: اسم المتقدم، وإن غاب نرجع لعنوان الطلب أو رقمه المرجعي */
  getApplicationDisplayName(app: Application): string {
    const name = this.getApplicantName(app);
    return name !== '—' ? name : this.getApplicationTitle(app);
  }

  getApplicationTitle(app: Application): string {
    const raw: any = app;
    return (
      raw?.title ||
      raw?.researchTitle ||
      this.getApplicationReference(app) ||
      `طلب #${String(raw?._id || '').slice(-6)}`
    );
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
