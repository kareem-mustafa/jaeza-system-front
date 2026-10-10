import { Component, OnInit, OnDestroy } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { Subject, takeUntil, of } from 'rxjs';
import { catchError, switchMap } from 'rxjs/operators';

import { AuthService } from '../../../core/services/auth.service';
import { ScientificPublishingService } from '../../../core/services/scientific-publishing.service';
import { SelectedPrizeService } from '../../../core/services/selected-prize.service';
import { CategoryService } from '../../../core/services/category.service';
import {
  Application,
  APPLICATION_STATUS,
  APPLICATION_STATUS_LABELS,
  getStatusLabel,
  getStatusColor,
} from '../../../core/models/scientificPublishingFiles';
import { getComponentErrorMessage } from '../../../core/utils/error-presentation';

interface StatCard {
  key: string;
  label: string;
  value: number;
  icon: string;
  color: 'gray' | 'green' | 'blue' | 'red' | 'gold' | 'orange' | 'yellow' | 'purple';
}

interface QuickAction {
  label: string;
  description: string;
  icon: string;
  route: string;
  color: 'primary' | 'gold' | 'blue' | 'green';
  /** لو true، نمرّر prizeId مع الـ route */
  withPrizeId?: boolean;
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

  /* -------------------- Selected Prize -------------------- */
  selectedPrizeId: string | null = null;
  prizeTitle = '';

  /* -------------------- State -------------------- */
  applications: Application[] = [];
  filteredApplications: Application[] = [];
  recentApplications: RecentApplication[] = [];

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
    private route: ActivatedRoute,
    private authService: AuthService,
    private spService: ScientificPublishingService,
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
     Init User + Load Applications
  ============================================================ */
  private initUserAndLoad(): void {
    this.isLoading = true;
    this.error = '';

    this.route.queryParamMap
      .pipe(takeUntil(this.destroy$))
      .subscribe((params) => {
        const prizeIdFromQuery = params.get('prizeId');
        const prizeFromService = this.selectedPrizeService.getSelectedPrize();

        this.selectedPrizeId =
          prizeIdFromQuery || prizeFromService?._id || null;

        this.prizeTitle = prizeFromService?.title || '';

        if (
          prizeFromService &&
          String(prizeFromService._id) === String(this.selectedPrizeId)
        ) {
          this.prizeTitle = prizeFromService.title || '';
        }

        this.loadApplications();
      });
  }

  /* ============================================================
     Load Applications
  ============================================================ */
  private loadApplications(): void {
    this.isLoading = true;
    this.error = '';

    this.authService.currentUser$
      .pipe(
        takeUntil(this.destroy$),
        switchMap((user) => {
          if (!user) return of([]);

          this.fullName = user.fullName || 'المتقدم';
          this.userInitial = (this.fullName.charAt(0) || '؟').toUpperCase();
          this.userId = String((user as any)._id || (user as any).id || '');

          if (!this.userId) return of([]);

          return this.spService.getApplicationsByUserId(this.userId).pipe(
            catchError((err) => {
              this.error = getComponentErrorMessage(
                err,
                'حدث خطأ أثناء تحميل البيانات'
              );
              return of([]);
            })
          );
        }),
        takeUntil(this.destroy$)
      )
      .subscribe((apps: Application[]) => {
        this.isLoading = false;
        this.applications = apps || [];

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
      (a: any) =>
        String(a?.awardId?.type) === String(this.selectedPrizeId)
    ) as any;

    if (match?.awardId?.title) {
      this.prizeTitle = match.awardId.title;
    }
  }

  /* ============================================================
     Filter by Prize
  ============================================================ */
  private applyPrizeFilter(): void {
    if (!this.selectedPrizeId) {
      this.filteredApplications = this.applications;
      return;
    }

    this.filteredApplications = this.applications.filter((app: any) => {
      const appPrizeId =
        app?.awardId?.type ||
        app?.award?.type ||
        app?.prizeId ||
        app?.typeId ||
        '';

      return String(appPrizeId) === String(this.selectedPrizeId);
    });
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
        entriesCount: Array.isArray(app?.internationalResearchEvaluation)
          ? app.internationalResearchEvaluation.length
          : 0,
      }));
  }

  /* ============================================================
     Quick Actions  →  مضبوطة على مسارات الـ routing
  ============================================================ */
  private buildQuickActions(): void {
    const startNewRoute = this.buildStartNewRoute();

    this.quickActions = [
      {
        label: 'الجوائز المتاحة',
        description: this.prizeTitle
          ? `تابع اختيار القطاع أو الجائزة الفرعية على ${this.prizeTitle}`
          : 'استعرض جميع الجوائز المتاحة واختر قطاعك',
        icon: 'fa-solid fa-trophy',
        route: '/applicant/select-prize',
        color: 'gold',
      },
      {
        label: 'طلباتي',
        description: this.prizeTitle
          ? `تابع طلباتك على ${this.prizeTitle}`
          : 'تابع جميع طلبات التقديم الخاصة بك',
        icon: 'fa-solid fa-clipboard-list',
        route: '/applicant/my-applications',
        color: 'primary',
      },
      {
        label: 'بدء طلب جديد',
        description: this.prizeTitle
          ? `ابدأ طلب جديد على ${this.prizeTitle}`
          : 'اختر جائزة وابدأ التقديم',
        icon: 'fa-solid fa-plus',
        route: startNewRoute.route,
        color: 'green',
        withPrizeId: startNewRoute.withPrizeId,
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

  /**
   * لو فيه جائزة مختارة → نبدأ مباشرة على scientific-publishing/new مع تمرير prizeId
   * لو مفيش → نروح لصفحة اختيار الجائزة أولاً
   */
  /**
 * ✅ لو فيه جائزة مختارة → نبدأ على صفحة اختيار الجائزة الفرعية (select-award)
 * ✅ لو مفيش → نروح لصفحة اختيار الجائزة الأساسية أولاً
 */
private buildStartNewRoute(): { route: string; withPrizeId: boolean } {
  if (this.selectedPrizeId) {
    return {
      route: '/applicant/select-award',   // ✅ بدل scientific-publishing/new
      withPrizeId: true,
    };
  }
  return {
    route: '/applicant/select-prize',
    withPrizeId: false,
  };
}
/**
 * ✅ التنقل بين الإجراءات السريعة
 * - "الجوائز المتاحة" → openAvailablePrizes() (بتقرر قطاع ولا جائزة فرعية)
 * - "بدء طلب جديد" → select-award مع تمرير prizeId
 * - باقي الصفحات → تمرير prizeId لو محتاجة
 */
navigateTo(route: string): void {
  // ✅ زر "الجوائز المتاحة" → يحدد الوجهة حسب وجود قطاعات
  if (route === '/applicant/select-prize') {
    this.openAvailablePrizes();
    return;
  }

  // ✅ زر "بدء طلب جديد" → يفتح select-award مع prizeId
  if (route === '/applicant/select-award') {
    if (!this.selectedPrizeId) {
      this.router.navigate(['/applicant/select-prize']);
      return;
    }

    this.router.navigate(['/applicant/select-award'], {
      queryParams: { prizeId: this.selectedPrizeId },
    });
    return;
  }

  // ✅ باقي الصفحات (زي my-applications / profile)
  //    نمرّر prizeId لو المسار يحتاجه
  const needsPrizeId =
    this.selectedPrizeId &&
    (route.includes('select-') ||
      route.includes('scientific-publishing'));

  if (needsPrizeId) {
    this.router.navigate([route], {
      queryParams: { prizeId: this.selectedPrizeId },
    });
    return;
  }

  this.router.navigate([route]);
}

  /**
   * زر "الجوائز المتاحة":
   *   - لو مفيش جائزة مختارة → /applicant/select-prize
   *   - لو الجائزة بها قطاعات → /applicant/select-sector?prizeId=...
   *   - لو الجائزة بدون قطاعات → /applicant/select-award?prizeId=...
   */
  openAvailablePrizes(): void {
    if (!this.selectedPrizeId) {
      this.router.navigate(['/applicant/select-prize']);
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
            this.router.navigate(['/applicant/select-sector'], {
              queryParams: { prizeId: this.selectedPrizeId },
            });
          } else {
            this.router.navigate(['/applicant/select-award'], {
              queryParams: { prizeId: this.selectedPrizeId },
            });
          }
        },
        error: () => {
          this.checkingAvailablePrizes = false;
          // في حالة الخطأ نرجع لصفحة اختيار الجائزة كـ fallback
          this.router.navigate(['/applicant/select-prize']);
        },
      });
  }

  openApplication(app: RecentApplication): void {
    if (!app._id) return;
    this.router.navigate([
      '/applicant/scientific-publishing',
      app._id,
      'edit',
    ]);
  }

  retry(): void {
    this.initUserAndLoad();
  }

  /* ============================================================
     Helpers
  ============================================================ */
  formatDate(
    value: string | Date | null | undefined,
    fallback = '—'
  ): string {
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

  get hasApplications(): boolean {
    return this.filteredApplications.length > 0;
  }

  get isEmpty(): boolean {
    return (
      !this.isLoading && !this.error && this.filteredApplications.length === 0
    );
  }
}
