import { Component, OnInit, OnDestroy } from '@angular/core';
import { Router } from '@angular/router';
import { Subject, takeUntil, of } from 'rxjs';
import { catchError, switchMap } from 'rxjs/operators';

import { AuthService } from '../core/services/auth.service';
import { ScientificPublishingService } from '../core/services/scientific-publishing.service';
import { SelectedPrizeService } from '../core/services/selected-prize.service';
import { CategoryService } from '../core/services/category.service';
import { SuperiorityService } from '../superiority/services/superiority.service';
import { SuperiorityHumanService } from '../superiority-human/services/superiority-human.service';
import { AppreciationService } from '../appreciation/services/appreciation.service';
import { HumanAppreciationService } from '../appreciation-human/services/appreciation-human.service';
import { EncouragingService } from '../encouraging/services/encouraging.service';
import { HumanEncouragingService } from '../encouraging-human/services/encouraging-human.service';
import {
  Application,
  APPLICATION_STATUS,
  APPLICATION_STATUS_LABELS,
  getStatusLabel,
  getStatusColor,
} from '../core/models/scientificPublishingFiles';
import { getComponentErrorMessage } from '../core/utils/error-presentation';
import { matchesApplicationScope } from '../core/utils/award-scope';
import { prizeKindOfTitle } from '../core/utils/prize-kind';
import { isHumanitiesSectorTitle } from '../core/utils/sector-kind';
import {
  AWARD_KIND_META,
  AwardKind,
  awardKindOfApplication,
  filterByKind,
  isApplicationAwardClosed,
  isApplicationSubmitted,
} from '../core/utils/award-kind';

interface StatCard {
  key: string;
  label: string;
  value: number;
  icon: string;
  color:
    | 'gray'
    | 'green'
    | 'blue'
    | 'red'
    | 'gold'
    | 'orange'
    | 'yellow'
    | 'purple';
}

interface QuickAction {
  label: string;
  description: string;
  icon: string;
  route: string;
  color: 'primary' | 'gold' | 'blue' | 'green';
}

interface RecentApplication {
  _id: string;
  awardTitle: string;
  referenceCode: string | null;
  status: string;
  statusLabel: string;
  statusColor: string;
  createdAt: string;
  entriesCount: number;
  /** المسار الصحيح لفتح الطلب حسب نوعه وحالته. */
  route: string;
}

@Component({
  selector: 'app-applicant-dashboard',
  templateUrl: './applicant-dashboard.component.html',
  styleUrls: ['./applicant-dashboard.component.css'],
})
export class ApplicantDashboardComponent implements OnInit, OnDestroy {
  /* -------------------- User -------------------- */
  fullName = '';
  userInitial = '؟';
  userId = '';

  /* -------------------- Selected Prize + Sector -------------------- */
  selectedPrizeId: string | null = null;
  prizeTitle = '';
  selectedCategoryId: string | null = null;
  sectorTitle = '';

  /* -------------------- State -------------------- */
  applications: Application[] = [];
  filteredApplications: Application[] = [];
  recentApplications: RecentApplication[] = [];

  /** هل الفلترة حسب القطاع مفعّلة؟ */
  sectorFilterActive = false;

  isLoading = false;
  error = '';

  /* -------------------- Available Prizes state -------------------- */
  checkingAvailablePrizes = false;

  /* -------------------- Stats -------------------- */
  stats: StatCard[] = [];

  /* -------------------- Quick Actions -------------------- */
  quickActions: QuickAction[] = [];

  private destroy$ = new Subject<void>();

  constructor(
    private router: Router,
    private authService: AuthService,
    private spService: ScientificPublishingService,
    private superiorityService: SuperiorityService,
    private superiorityHumanService: SuperiorityHumanService,
    private appreciationService: AppreciationService,
    private appreciationHumanService: HumanAppreciationService,
    private encouragingService: EncouragingService,
    private encouragingHumanService: HumanEncouragingService,
    private selectedPrizeService: SelectedPrizeService,
    private categoryService: CategoryService
  ) {}

  /* ============================================================
     Lifecycle
  ============================================================ */
  ngOnInit(): void {
    this.initUserAndLoad();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  /* ============================================================
     Getters
  ============================================================ */
  get hasApplications(): boolean {
    return this.filteredApplications.length > 0;
  }

  /** رابط صفحة «طلباتي» الخاصة بالنوع/القطاع المختار. */
  get myApplicationsRoute(): string {
    return AWARD_KIND_META[this.selectedAwardKind].applicantListRoute;
  }

  get isEmpty(): boolean {
    return (
      !this.isLoading && !this.error && this.filteredApplications.length === 0
    );
  }

  get greeting(): string {
    const hour = new Date().getHours();
    return hour < 12 ? 'صباح الخير' : 'مساء الخير';
  }

  /* ============================================================
     Init User + Load Applications
  ============================================================ */
  private initUserAndLoad(): void {
    this.isLoading = true;
    this.error = '';

    const prize = this.selectedPrizeService.getSelectedPrize();
    const sector = this.selectedPrizeService.getSelectedSector();

    this.selectedPrizeId = prize?._id || null;
    this.prizeTitle = prize?.title || '';

    // نتحقّق أنّ القطاع يخصّ الجائزة المختارة فعلاً
    const sectorBelongsToPrize =
      sector &&
      this.selectedPrizeId &&
      String(sector.typeId) === String(this.selectedPrizeId);

    if (sectorBelongsToPrize) {
      this.selectedCategoryId = sector._id;
      this.sectorTitle = sector.title || '';
      this.sectorFilterActive = true;
    } else {
      this.selectedCategoryId = null;
      this.sectorTitle = '';
      this.sectorFilterActive = false;
    }

    this.loadApplications();
  }

  /* ============================================================
     Selected prize kind (AwardKind)
  ============================================================ */
  private get selectedAwardKind(): AwardKind {
    const family = prizeKindOfTitle(
      this.selectedPrizeService.getSelectedPrize()
    );
    const human = isHumanitiesSectorTitle(this.sectorTitle);

    switch (family) {
      case 'scientific-publishing':
        return 'scientific-publishing';
      case 'superiority-human':
        return 'superiority-human';
      case 'superiority':
        return human ? 'superiority-human' : 'superiority-applied';
      case 'appreciation':
        return human ? 'appreciation-human' : 'appreciation-applied';
      case 'encouraging':
        return human ? 'encouraging-human' : 'encouraging-applied';
      default:
        return 'scientific-publishing';
    }
  }

  /** جلب طلبات المتقدم من خدمة النوع المختار فقط. */
  private loadApplicationsForKind(
    kind: AwardKind,
    userId: string
  ): ReturnType<ScientificPublishingService['getApplicationsByUserId']> {
    switch (kind) {
      case 'superiority-applied':
        return this.superiorityService.getApplicationsByUserId(userId) as any;
      case 'superiority-human':
        return this.superiorityHumanService.getApplicationsByUserId(
          userId
        ) as any;
      case 'appreciation-applied':
        return this.appreciationService.getApplicationsByUserId(userId) as any;
      case 'appreciation-human':
        return this.appreciationHumanService.getApplicationsByUserId(
          userId
        ) as any;
      case 'encouraging-applied':
        return this.encouragingService.getApplicationsByUserId(userId) as any;
      case 'encouraging-human':
        return this.encouragingHumanService.getApplicationsByUserId(
          userId
        ) as any;
      default:
        return this.spService.getApplicationsByUserId(userId);
    }
  }

  /* ============================================================
     Load Applications
  ============================================================ */
  private loadApplications(): void {
    this.isLoading = true;
    this.error = '';

    const kind = this.selectedAwardKind;

    this.authService.currentUser$
      .pipe(
        takeUntil(this.destroy$),
        switchMap((user) => {
          if (!user) return of([]);

          this.fullName = user.fullName || 'المتقدم';
          this.userInitial = (this.fullName.charAt(0) || '؟').toUpperCase();
          this.userId = String((user as any)._id || (user as any).id || '');

          if (!this.userId) return of([]);

          return this.loadApplicationsForKind(kind, this.userId).pipe(
            catchError((err) => {
              this.error = getComponentErrorMessage(
                err,
                'تعذّر تحميل بيانات الطلبات. تحقّق من اتصالك بالإنترنت وحاول مرة أخرى.'
              );
              return of([]);
            })
          );
        })
      )
      .subscribe((apps: any[]) => {
        this.isLoading = false;
        this.applications = filterByKind(apps || [], kind);

        this.resolvePrizeTitleFromApplications();
        this.applyPrizeFilter();
        this.computeStats();
        this.buildRecentApplications();
        this.buildQuickActions();
      });
  }

  /* ============================================================
     Resolve Prize Title
  ============================================================ */
  private resolvePrizeTitleFromApplications(): void {
    if (this.prizeTitle) return;
    if (!this.selectedPrizeId) return;

    const match = this.applications.find(
      (a: any) => String(a?.awardId?.type) === String(this.selectedPrizeId)
    ) as any;

    if (match?.awardId?.title) {
      this.prizeTitle = match.awardId.title;
    }
  }

  /* ============================================================
     Filter by Prize + Sector
  ============================================================ */
  private applyPrizeFilter(): void {
    // لا جائزة مختارة → عرض كل الطلبات
    if (!this.selectedPrizeId) {
      this.filteredApplications = this.applications;
      return;
    }

    const scope = {
      prizeId: this.selectedPrizeId,
      // نمرّر categoryId فقط عندما تكون الفلترة حسب القطاع مفعّلة
      categoryId:
        this.sectorFilterActive && this.selectedCategoryId
          ? this.selectedCategoryId
          : undefined,
    };

    this.filteredApplications = this.applications.filter((app: any) =>
      matchesApplicationScope(app, scope)
    );
  }

  /* ============================================================
     Re-filter when prize/sector changes (called externally if needed)
  ============================================================ */
  private refreshFilter(): void {
    this.applyPrizeFilter();
    this.computeStats();
    this.buildRecentApplications();
  }

  /* ============================================================
     Stats
  ============================================================ */
  private computeStats(): void {
    const count = (status: string) =>
      this.filteredApplications.filter((a) => a.status === status).length;

    this.stats = [
      {
        key: 'total',
        label: 'إجمالي الطلبات',
        value: this.filteredApplications.length,
        icon: 'fa-solid fa-list-check',
        color: 'gray',
      },
      {
        key: APPLICATION_STATUS.DRAFT,
        label: APPLICATION_STATUS_LABELS.draft,
        value: count(APPLICATION_STATUS.DRAFT),
        icon: 'fa-regular fa-file-lines',
        color: 'gray',
      },
      {
        key: APPLICATION_STATUS.PENDING,
        label: APPLICATION_STATUS_LABELS.pending,
        value: count(APPLICATION_STATUS.PENDING),
        icon: 'fa-regular fa-clock',
        color: 'yellow',
      },
      {
        key: APPLICATION_STATUS.UNDER_REVIEW,
        label: APPLICATION_STATUS_LABELS.under_review,
        value: count(APPLICATION_STATUS.UNDER_REVIEW),
        icon: 'fa-regular fa-hourglass-half',
        color: 'blue',
      },
      {
        key: APPLICATION_STATUS.EVALUATED,
        label: APPLICATION_STATUS_LABELS.evaluated,
        value: count(APPLICATION_STATUS.EVALUATED),
        icon: 'fa-solid fa-star-half-alt',
        color: 'purple',
      },
      {
        key: APPLICATION_STATUS.GRIEVANCE,
        label: APPLICATION_STATUS_LABELS.grievance,
        value: count(APPLICATION_STATUS.GRIEVANCE),
        icon: 'fa-solid fa-gavel',
        color: 'orange',
      },
      {
        key: APPLICATION_STATUS.FINISHED,
        label: APPLICATION_STATUS_LABELS.finished,
        value: count(APPLICATION_STATUS.FINISHED),
        icon: 'fa-solid fa-circle-check',
        color: 'green',
      },
    ];
  }

  /* ============================================================
     Recent Applications
  ============================================================ */
  private buildRecentApplications(): void {
    this.recentApplications = this.filteredApplications
      .slice()
      .sort(
        (a: any, b: any) =>
          new Date(b.updatedAt || b.createdAt || '').getTime() -
          new Date(a.updatedAt || a.createdAt || '').getTime()
      )
      .slice(0, 5)
      .map((app: any) => ({
        _id: app._id || '',
        awardTitle:
          app?.awardId?.title ||
          app?.award?.title ||
          app?.award?.name ||
          this.prizeTitle ||
          'جائزة بدون اسم',
        referenceCode: app.referenceCode || null,
        status: app.status,
        statusLabel: getStatusLabel(app.status),
        statusColor: getStatusColor(app.status),
        createdAt: app.createdAt || '',
        // القطاع العلمي يرجّع researches، والقطاع الإنساني يرجّع
        // internationalResearchEvaluation — ندعم الشكلين بدون تغيير سلوك أي جائزة.
        entriesCount: Array.isArray(app?.researches)
          ? app.researches.length
          : Array.isArray(app?.internationalResearchEvaluation)
            ? app.internationalResearchEvaluation.length
            : 0,
        route: this.applicationRoute(app),
      }));
  }

  /** المسار الصحيح لفتح الطلب حسب نوعه وحالته (تعديل/عرض فقط). */
  private applicationRoute(app: any): string {
    const id = String(app?._id || '');
    if (!id) return '/applicant/my-applications';

    const kind = awardKindOfApplication(app) ?? this.selectedAwardKind;
    const meta = AWARD_KIND_META[kind];
    const editable =
      !isApplicationAwardClosed(app) && !isApplicationSubmitted(app);

    if (kind === 'scientific-publishing') {
      return editable
        ? `/applicant/scientific-publishing/${id}/edit`
        : `/applicant/scientific-publishing/${id}/details`;
    }

    return editable
      ? `${meta.applicantListRoute}/${id}/edit`
      : `${meta.applicantListRoute}/${id}`;
  }

  /* ============================================================
     Quick Actions
  ============================================================ */
  /** الإجراء الأساسي الوحيد للهيرو (ج) — نفس عنصر «بدء طلب جديد» بشرطه الحالي، مرة واحدة فقط. */
  get primaryQuickAction(): QuickAction | undefined {
    return this.quickActions.find((action) => action.label === 'بدء طلب جديد');
  }

  private buildQuickActions(): void {
    const scopeLabel = this.sectorTitle
      ? `${this.prizeTitle} — ${this.sectorTitle}`
      : this.prizeTitle;

    this.quickActions = [
      {
        label: 'الجوائز المتاحة',
        description: scopeLabel
          ? `تابع اختيار الجائزة الفرعية على ${scopeLabel}`
          : 'استعرض جميع الجوائز المتاحة واختر قطاعك',
        icon: 'fa-solid fa-trophy',
        route: '/applicant/select-prize',
        color: 'gold',
      },
      {
        label: 'طلباتي',
        description: scopeLabel
          ? `تابع طلباتك على ${scopeLabel}`
          : 'تابع جميع طلبات التقديم الخاصة بك',
        icon: 'fa-solid fa-clipboard-list',
        route: AWARD_KIND_META[this.selectedAwardKind].applicantListRoute,
        color: 'primary',
      },
      {
        label: 'بدء طلب جديد',
        description: scopeLabel
          ? `ابدأ طلب جديد على ${scopeLabel}`
          : 'اختر جائزة وابدأ التقديم',
        icon: 'fa-solid fa-plus',
        route: this.selectedPrizeId
          ? '/applicant/select-award'
          : '/applicant/select-prize',
        color: 'green',
      },
      {
        label: 'الملف الشخصي',
        description: 'عرض وتعديل بياناتك',
        icon: 'fa-solid fa-user-circle',
        route: '/applicant/profile',
        color: 'blue',
      },
    ];
  }

  /* ============================================================
     Navigation
  ============================================================ */
  navigateTo(route: string): void {
    // الجوائز المتاحة → ندخل مباشرة على select-award
    if (route === '/applicant/select-prize') {
      if (!this.selectedPrizeId) {
        this.router.navigate(['/applicant/select-prize']);
        return;
      }
      this.router.navigate(['/applicant/select-award']);
      return;
    }

    if (route === '/applicant/select-award' && !this.selectedPrizeId) {
      this.router.navigate(['/applicant/select-prize']);
      return;
    }

    this.router.navigate([route]);
  }

  openAvailablePrizes(): void {
    if (!this.selectedPrizeId) {
      this.router.navigate(['/applicant/select-award']);
      return;
    }

    if (this.checkingAvailablePrizes) return;
    this.checkingAvailablePrizes = true;

    this.categoryService
      .getCategoriesByTypeId(this.selectedPrizeId)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          this.checkingAvailablePrizes = false;
          const hasSectors = !!res?.success && (res.data?.length || 0) > 0;

          if (hasSectors) {
            this.router.navigate(['/applicant/select-sector']);
          } else {
            this.router.navigate(['/applicant/select-award']);
          }
        },
        error: () => {
          this.checkingAvailablePrizes = false;
          this.router.navigate(['/applicant/select-prize']);
        },
      });
  }

  openApplication(app: RecentApplication): void {
    if (!app._id) return;
    this.router.navigateByUrl(app.route || '/applicant/my-applications');
  }

  /** إعادة المحاولة مع تنظيف الحالة السابقة. */
  retry(): void {
    this.error = '';
    this.applications = [];
    this.filteredApplications = [];
    this.recentApplications = [];
    this.stats = [];
    this.initUserAndLoad();
  }

  /* ============================================================
     Helpers
  ============================================================ */
  formatDate(value: string | Date | null | undefined, fallback = '—'): string {
    if (!value) return fallback;
    const d = new Date(value);
    if (isNaN(d.getTime())) return fallback;
    return d.toLocaleDateString('ar-EG', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  }

  trackByKey(_: number, item: StatCard): string {
    return item.key;
  }

  trackByAction(_: number, item: QuickAction): string {
    return item.route;
  }

  trackById(_: number, item: RecentApplication): string {
    return item._id;
  }
}