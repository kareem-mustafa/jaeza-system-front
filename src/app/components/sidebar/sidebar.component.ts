import {
  Component,
  OnInit,
  OnDestroy,
  HostListener,
  Output,
  EventEmitter,
} from '@angular/core';
import { Params, Router } from '@angular/router';
import { Subject, takeUntil, combineLatest } from 'rxjs';
import { AuthService } from '../../core/services/auth.service';
import {
  SelectedPrizeService,
  SelectedSector,
} from '../../core/services/selected-prize.service';
import { User, UserRole } from '../../core/models/auth';
import { Prize, isScientificPublishingPrize } from '../../core/models/prize';

/**
 * ✅ Helper: هل الجائزة الحالية هي جائزة التفوق؟
 * (معرّفة بره الكلاس عشان تشتغل كـ utility function)
 */
function isSuperiorityPrize(prize: Prize | null | undefined): boolean {
  if (!prize) return false;
  const title = (prize.title || '').trim();
  return title.includes('تفوق');
}

interface MenuItem {
  label: string;
  icon: string;
  route?: string;
  queryParams?: Params;
  action?: () => void;
  roles: UserRole[];
  /** متاح بس لما الجائزة المختارة تكون نظام النشر العلمي */
  spOnly?: boolean;
  /** ✅ متاح بس لما الجائزة المختارة تكون نظام التفوق */
  superiorityOnly?: boolean;
}

interface MenuGroup {
  label: string;
  icon: string;
  items: MenuItem[];
}

@Component({
  selector: 'app-sidebar',
  templateUrl: './sidebar.component.html',
  styleUrls: ['./sidebar.component.css'],
})
export class SidebarComponent implements OnInit, OnDestroy {

  @Output() collapsedChange = new EventEmitter<boolean>();

  currentUser: User | null = null;
  selectedPrize: Prize | null = null;
  selectedSector: SelectedSector | null = null;

  isSidebarOpen = window.innerWidth > 1024;
  isMobile = window.innerWidth <= 1024;
  isCollapsed = false;

  showLogoutConfirm = false;

  // =========================================================
  // ✅ العناصر الثابتة (فوق الخط)
  // =========================================================
  private readonly topFixedMenuItems: MenuItem[] = [
    // ============ Admin ============
    { label: 'الصفحة الرئيسية',  icon: 'fa-solid fa-chart-pie',         route: '/admin/dashboard', roles: ['admin'] },
    { label: 'إدارة المستخدمين', icon: 'fa-solid fa-users-gear',        route: '/admin/users',     roles: ['admin'] },
    { label: 'الملف الشخصي',     icon: 'fa-solid fa-user-circle',       route: '/admin/profile',   roles: ['admin'] },
    { label: 'الهيكل الأكاديمي', icon: 'fa-solid fa-sitemap',           route: '/admin/college-department', roles: ['admin'] },

    // ============ Supervisor ============
    { label: 'الصفحة الرئيسية',  icon: 'fa-solid fa-chart-line',        route: '/supervisor/dashboard', roles: ['supervisor'] },
    { label: 'إدارة المستخدمين', icon: 'fa-solid fa-users-gear',        route: '/supervisor/users',     roles: ['supervisor'] },
    { label: 'الملف الشخصي',     icon: 'fa-solid fa-user-circle',       route: '/supervisor/profile',   roles: ['supervisor'] },
    { label: 'الهيكل الأكاديمي', icon: 'fa-solid fa-sitemap',           route: '/admin/college-department', roles: ['supervisor'] },

    // ============ Judge ============
    { label: 'الصفحة الرئيسية',  icon: 'fa-solid fa-gavel',             route: '/judge/dashboard', roles: ['judge'] },
    { label: 'إدارة المؤلفين',   icon: 'fa-solid fa-feather-pointed',   route: '/judge/authors',   roles: ['judge'] },
    { label: 'الملف الشخصي',     icon: 'fa-solid fa-user-circle',       route: '/judge/profile',   roles: ['judge'] },

    // ============ Applicant ============
    { label: 'الصفحة الرئيسية',  icon: 'fa-solid fa-chart-simple',      route: '/applicant/dashboard', roles: ['applicant'] },
    { label: 'إدارة المؤلفين',   icon: 'fa-solid fa-feather-pointed',   route: '/applicant/authors',   roles: ['applicant'] },
    { label: 'الملف الشخصي',     icon: 'fa-solid fa-user-circle',       route: '/applicant/profile',   roles: ['applicant'] },
  ];

  // =========================================================
  // ✅ عناصر تحت الخط الثابتة — التقارير + التظلمات فقط
  // =========================================================
  private readonly bottomStaticItems: MenuItem[] = [
    {
      label: 'إدارة التقارير',
      icon: 'fa-solid fa-file-pdf',
      route: '/admin/reports',
      roles: ['admin', 'supervisor'],
    },
    {
      label: 'التظلمات',
      icon: 'fa-solid fa-scale-balanced',
      route: '/admin/grievances',
      roles: ['admin', 'supervisor'],
      spOnly: true,
    },
  ];

  // =========================================================
  // ✅ مجموعات الطلبات لكل جائزة
  // =========================================================

  // --- Admin ---
  private readonly adminPrizeGroups: MenuGroup[] = [
    {
      label: '',
      icon: '',
      items: [
        {
          label: 'إدارة الطلبات',
          icon: 'fa-solid fa-file-shield',
          route: '/admin/applications',
          roles: ['admin'],
          spOnly: true, // ✅ تظهر بس في النشر العلمي
        },
        {
          label: 'إدارة الطلبات',
          icon: 'fa-solid fa-award',
          route: '/admin/superiority-applications',
          roles: ['admin'],
          superiorityOnly: true, // ✅ تظهر بس في التفوق
        },
      ],
    },
  ];

  // --- Supervisor ---
  private readonly supervisorPrizeGroups: MenuGroup[] = [
    {
      label: '',
      icon: '',
      items: [
        {
          label: 'إدارة الطلبات',
          icon: 'fa-solid fa-file-shield',
          route: '/supervisor/applications',
          roles: ['supervisor'],
          spOnly: true, // ✅ تظهر بس في النشر العلمي
        },
        {
          label: 'طلبات التفوق',
          icon: 'fa-solid fa-award',
          route: '/supervisor/superiority-applications',
          roles: ['supervisor'],
          superiorityOnly: true, // ✅ تظهر بس في التفوق
        },
      ],
    },
  ];

  // --- Judge ---
  private readonly judgePrizeGroups: MenuGroup[] = [
    {
      label: 'مهام التحكيم',
      icon: 'fa-solid fa-gavel',
      items: [
        {
          label: 'الطلبات المسندة إليّ',
          icon: 'fa-solid fa-gavel',
          route: '/judge/assigned-applications',
          roles: ['judge'],
        },
        {
          label: 'تظلمات مسندة إليّ',
          icon: 'fa-solid fa-scale-balanced',
          route: '/judge/grievances',
          roles: ['judge'],
          spOnly: true,
        },
        {
          label: 'تقارير المحكّم',
          icon: 'fa-solid fa-file-pdf',
          route: '/judge/reports',
          roles: ['judge'],
        },
      ],
    },
    {
      label: 'طلباتي',
      icon: 'fa-solid fa-user',
      items: [
        {
          label: 'إنشاء طلب جديد',
          icon: 'fa-solid fa-file-circle-plus',
          roles: ['judge'],
          action: () => this.goToSelectAwardForJudge(),
        },
        {
          label: 'طلباتي في النشر العلمي',
          icon: 'fa-solid fa-clipboard-list',
          route: '/judge/my-applications',
          roles: ['judge'],
          spOnly: true, // ✅ تظهر بس في النشر العلمي
        },
        {
          label: 'طلباتي في التفوق',
          icon: 'fa-solid fa-award',
          route: '/judge/superiority-applications',
          roles: ['judge'],
          superiorityOnly: true, // ✅ تظهر بس في التفوق
        },
        {
          label: 'التقارير الخاصة بي',
          icon: 'fa-solid fa-file-pdf',
          route: '/judge/my-reports',
          roles: ['judge'],
        },
        {
          label: 'التظلمات الخاصة بي',
          icon: 'fa-solid fa-scale-balanced',
          route: '/judge/my-grievances',
          roles: ['judge'],
          spOnly: true,
        },
      ],
    },
  ];

  // --- Applicant ---
  private readonly applicantPrizeGroups: MenuGroup[] = [
    {
      label: '',
      icon: '',
      items: [
        {
          label: 'إنشاء طلب جديد',
          icon: 'fa-solid fa-file-circle-plus',
          roles: ['applicant'],
          action: () => this.goToSelectAward(),
        },
        {
          label: 'طلباتي في النشر العلمي',
          icon: 'fa-solid fa-clipboard-list',
          route: '/applicant/my-applications',
          roles: ['applicant'],
          spOnly: true, // ✅ تظهر بس في النشر العلمي
        },
        {
          label: 'طلباتي في التفوق',
          icon: 'fa-solid fa-award',
          route: '/applicant/superiority-applications',
          roles: ['applicant'],
          superiorityOnly: true, // ✅ تظهر بس في التفوق
        },
        {
          label: 'التقارير الخاصة بي',
          icon: 'fa-solid fa-file-pdf',
          route: '/applicant/reports',
          roles: ['applicant'],
        },
        {
          label: 'التظلمات',
          icon: 'fa-solid fa-scale-balanced',
          route: '/applicant/grievances',
          roles: ['applicant'],
          spOnly: true,
        },
      ],
    },
  ];

  private destroy$ = new Subject<void>();

  constructor(
    private authService: AuthService,
    private selectedPrizeService: SelectedPrizeService,
    private router: Router
  ) {}

  ngOnInit(): void {
    combineLatest([
      this.authService.currentUser$,
      this.selectedPrizeService.selectedPrize$,
      this.selectedPrizeService.selectedSector$,
    ])
      .pipe(takeUntil(this.destroy$))
      .subscribe(([user, prize, sector]) => {
        this.currentUser = user;
        this.selectedPrize = prize;
        this.selectedSector = sector;
      });

    this.collapsedChange.emit(this.isCollapsed);
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  // =========================================================
  // ✅ getters
  // =========================================================

  get visibleTopMenuItems(): MenuItem[] {
    const role = this.currentUser?.role;
    if (!role) return [];
    return this.withScope(this.topFixedMenuItems, role);
  }

  get visibleBottomStaticItems(): MenuItem[] {
    const role = this.currentUser?.role;
    if (!role) return [];

    // المحكّم والمتقدم عندهم مجموعات خاصة جوه الجائزة
    if (role === 'judge' || role === 'applicant') return [];

    return this.withScope(this.bottomStaticItems, role);
  }

  // ✅ عناصر التظلمات متاحة لنظام النشر العلمي بس
  get isScientificPublishingSelected(): boolean {
    return isScientificPublishingPrize(this.selectedPrize);
  }

  // ✅ هل الجائزة الحالية هي جائزة التفوق؟
  get isSuperioritySelected(): boolean {
    return isSuperiorityPrize(this.selectedPrize);
  }

  /**
   * ✅ تصفية العنصر حسب نوع الجائزة الحالية:
   *  - `spOnly` → يظهر بس في النشر العلمي
   *  - `superiorityOnly` → يظهر بس في التفوق
   *  - غير كده → يظهر دايمًا
   */
  private isVisibleForPrize(item: MenuItem): boolean {
    if (item.spOnly && !this.isScientificPublishingSelected) return false;
    if (item.superiorityOnly && !this.isSuperioritySelected) return false;
    return true;
  }

  // ✅ مجموعات الجائزة حسب الدور
  get visiblePrizeGroups(): MenuGroup[] {
    const role = this.currentUser?.role;
    if (!role) return [];

    let groups: MenuGroup[] = [];

    switch (role) {
      case 'admin':
        groups = this.adminPrizeGroups;
        break;
      case 'supervisor':
        groups = this.supervisorPrizeGroups;
        break;
      case 'judge':
        groups = this.judgePrizeGroups;
        break;
      case 'applicant':
        groups = this.applicantPrizeGroups;
        break;
    }

    return groups
      .map((group) => ({
        ...group,
        items: this.withScope(group.items, role),
      }))
      .filter((group) => group.items.length > 0);
  }

  // ✅ هل نعرض عناوين المجموعات؟ (للمحكّم فقط)
  get showGroupLabels(): boolean {
    return this.currentUser?.role === 'judge';
  }

  // ✅ "إدارة الجوائز" (admin / supervisor فقط)
  get visibleAwardsItems(): MenuItem[] {
    const role = this.currentUser?.role;
    if (role !== 'admin' && role !== 'supervisor') return [];

    return [
      {
        label: 'إدارة الجوائز',
        icon: 'fa-solid fa-award',
        route: this.getAwardsRoute(),
        queryParams: this.scopeParams(),
        roles: ['admin', 'supervisor'],
      },
    ];
  }

  // ✅ الترتيب النهائي للقائمة تحت الخط
  get visibleMainItems(): MenuItem[] {
    return [
      ...this.visibleAwardsItems,
      ...this.visibleBottomStaticItems,
    ];
  }

  private resolveSystemRoute(
    route: string | undefined,
    role: UserRole
  ): string | undefined {
    if (!route) return route;

    if (role === 'supervisor') {
      if (route === '/admin/reports')            return '/supervisor/reports';
      if (route === '/admin/grievances')         return '/supervisor/grievances';
      if (route === '/admin/prizes')             return '/supervisor/prizes';
      if (route === '/admin/categories')         return '/supervisor/categories';
      if (route === '/admin/college-department') return '/supervisor/college-department';
      if (route === '/admin/profile')            return '/supervisor/profile';
      if (route === '/admin/authors')            return '/supervisor/authors';
    }
    return route;
  }

  /**
   * نطاق العرض الحالي: الجائزة + القطاع اللي المستخدم اختارهم.
   */
  private scopeParams(): Params {
    const params: Params = {};

    const prizeId = this.selectedPrize?._id;
    const sectorId = this.selectedSector?._id;

    if (prizeId) params['prizeId'] = String(prizeId);
    if (sectorId) params['categoryId'] = String(sectorId);

    return params;
  }

  /** تصفية الأهلية + إعادة توجيه مسارات الدور + حقن نطاق العرض. */
  private withScope(items: MenuItem[], role: UserRole): MenuItem[] {
    const queryParams = this.scopeParams();

    return items
      .filter((item) => item.roles.includes(role) && this.isVisibleForPrize(item))
      .map((item) => ({
        ...item,
        route: this.resolveSystemRoute(item.route, role),
        queryParams,
      }));
  }

  // =========================================================
  // ✅ 🎯 إنشاء طلب جديد → select-award (Applicant)
  // =========================================================
  goToSelectAward(): void {
    if (!this.selectedPrize?._id) {
      this.router.navigate(['/select-prize']);
      return;
    }

    this.router.navigate(['/applicant/select-award'], {
      queryParams: this.scopeParams(),
    });

    this.closeSidebarOnMobile();
  }

  // =========================================================
  // ✅ 🎯 إنشاء طلب جديد → select-award (Judge)
  // =========================================================
  goToSelectAwardForJudge(): void {
    if (!this.selectedPrize?._id) {
      this.router.navigate(['/judge/select-prize']);
      return;
    }

    this.router.navigate(['/judge/select-award'], {
      queryParams: this.scopeParams(),
    });

    this.closeSidebarOnMobile();
  }

  // =========================================================
  // ✅ 🔒 Route إدارة الجوائز
  // =========================================================
  getAwardsRoute(): string {
    const role = this.currentUser?.role || 'admin';
    const prefix = role === 'supervisor' ? '/supervisor' : '/admin';

    if (!this.selectedPrize) {
      return `${prefix}/awards/scientific-publishing`;
    }

    const title = (this.selectedPrize.title || '').trim();

    if (title.includes('تقديرية')) return `${prefix}/awards/appreciation`;
    if (title.includes('تشجيعية')) return `${prefix}/awards/encouraging`;
    if (title.includes('تفوق'))    return `${prefix}/awards/superiority`;
    if (title.includes('النشر العلم') || title.includes('النشر العلمى'))
      return `${prefix}/awards/scientific-publishing`;

    return `${prefix}/awards/scientific-publishing`;
  }

  // =========================================================
  // Responsive
  // =========================================================
  @HostListener('window:resize', ['$event'])
  onResize(event: any): void {
    const wasMobile = this.isMobile;
    const width = event.target.innerWidth;
    this.isMobile = width <= 1024;

    if (width > 1024) {
      this.isSidebarOpen = true;
      if (this.isCollapsed) {
        this.isCollapsed = false;
        this.collapsedChange.emit(false);
      }
    } else if (!wasMobile && this.isMobile) {
      this.isSidebarOpen = false;
    }
  }

  toggleSidebar(): void {
    if (this.isMobile) {
      this.isSidebarOpen = !this.isSidebarOpen;
    } else {
      this.isCollapsed = !this.isCollapsed;
      this.collapsedChange.emit(this.isCollapsed);
    }
  }

  closeSidebarOnMobile(): void {
    if (this.isMobile) {
      this.isSidebarOpen = false;
    }
  }

  // =========================================================
  // Helpers
  // =========================================================
  getRoleLabel(): string {
    const map: Record<UserRole, string> = {
      applicant: 'متقدم',
      judge: 'محكّم',
      supervisor: 'رئيس لجنة',
      admin: 'مدير نظام',
    };
    return this.currentUser?.role ? map[this.currentUser.role] : '';
  }

  getUserInitial(): string {
    const name = this.currentUser?.fullName || '?';
    return name.charAt(0).toUpperCase();
  }

  getProfileRoute(): string {
    const role = this.currentUser?.role;
    switch (role) {
      case 'admin':      return '/admin/profile';
      case 'supervisor': return '/supervisor/profile';
      case 'judge':      return '/judge/profile';
      case 'applicant':  return '/applicant/profile';
      default:           return '/';
    }
  }

  openLogoutConfirm(): void {
    this.showLogoutConfirm = true;
  }

  cancelLogout(): void {
    this.showLogoutConfirm = false;
  }

  confirmLogout(): void {
    this.showLogoutConfirm = false;
    this.selectedPrizeService.clear();
    this.authService.logout().subscribe({ next: () => {}, error: () => {} });
  }

  changePrize(): void {
    this.router.navigate(['/select-prize']);
  }

  /**
   * المطابقة بتحصل على المسار بس — الـ`queryParams` مش بتتحسب.
   */
  isActive(route?: string): boolean {
    if (!route) return false;

    const strip = (url: string): string => {
      const path = url.split(/[?#]/)[0];
      return path.length > 1 && path.endsWith('/') ? path.slice(0, -1) : path;
    };

    const current = strip(this.router.url);
    const target = strip(route);

    return current === target || current.startsWith(target + '/');
  }

  trackByRoute(index: number, item: MenuItem): string {
    return item.route || item.label || index.toString();
  }

  trackByGroup(index: number, group: MenuGroup): string {
    return group.label || index.toString();
  }

  isActionItem(item: MenuItem): boolean {
    return !!item.action;
  }
}
