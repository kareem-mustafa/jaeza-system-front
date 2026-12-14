import {
  Component,
  OnInit,
  OnDestroy,
  HostListener,
  Output,
  EventEmitter,
} from '@angular/core';
import { Router } from '@angular/router';
import { Subject, takeUntil, combineLatest } from 'rxjs';
import { AuthService } from '../../core/services/auth.service';
import {
  SelectedPrizeService,
  SelectedSector,
} from '../../core/services/selected-prize.service';
import { User, UserRole } from '../../core/models/auth';
import { Prize, isScientificPublishingPrize } from '../../core/models/prize';
import { prizeKindOfTitle } from '../../core/utils/prize-kind';

/**
 * ✅ Helper: هل الجائزة الحالية هي جائزة التفوق؟
 * (معرّفة خارج الكلاس كي تعمل كـ utility function)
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
  /** مسار مختلف حسب الدور (مثلاً admin/supervisor) عند مشاركة نفس العنصر. */
  routeByRole?: Partial<Record<UserRole, string>>;
  action?: () => void;
  roles: UserRole[];
  /** متاح فقط عندما تكون الجائزة المختارة نظام النشر العلمي */
  spOnly?: boolean;
  /** ✅ متاح فقط عندما تكون الجائزة المختارة نظام التفوق */
  superiorityOnly?: boolean;
  /** ✅ متاح فقط عندما تكون الجائزة المختارة جائزة الجامعة التقديرية */
  appreciationOnly?: boolean;
  /** ✅ متاح فقط عندما تكون الجائزة المختارة جائزة الجامعة التشجيعية */
  encouragingOnly?: boolean;
  /** ✅ حصر العنصر بقطاع محدد (تطبيقي / إنساني) */
  sectorOnly?: 'applied' | 'human';
  /** ✅ إضافة اسم القطاع إلى عنوان العنصر */
  sectorLabel?: boolean;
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
    { label: 'الصفحة الرئيسية',  icon: 'fa-solid fa-gauge-high',        route: '/admin/dashboard', roles: ['admin'] },
    { label: 'إدارة المستخدمين', icon: 'fa-solid fa-users-gear',        route: '/admin/users',     roles: ['admin'] },
    { label: 'الهيكل الأكاديمي', icon: 'fa-solid fa-sitemap',           route: '/admin/college-department', roles: ['admin'] },
    { label: 'تعديلات استثنائية', icon: 'fa-solid fa-pen-to-square',    route: '/admin/exceptions', roles: ['admin'] },
    { label: 'الملف الشخصي',     icon: 'fa-solid fa-user-circle',       route: '/admin/profile',   roles: ['admin'] },

    // ============ Supervisor ============
    { label: 'الصفحة الرئيسية',  icon: 'fa-solid fa-gauge-high',        route: '/supervisor/dashboard', roles: ['supervisor'] },
    { label: 'إدارة المستخدمين', icon: 'fa-solid fa-users-gear',        route: '/supervisor/users',     roles: ['supervisor'] },
    { label: 'الهيكل الأكاديمي', icon: 'fa-solid fa-sitemap',           route: '/supervisor/college-department', roles: ['supervisor'] },
    { label: 'تعديلات استثنائية', icon: 'fa-solid fa-pen-to-square',    route: '/supervisor/exceptions', roles: ['supervisor'] },
    { label: 'الملف الشخصي',     icon: 'fa-solid fa-user-circle',       route: '/supervisor/profile',   roles: ['supervisor'] },

    // ============ Judge ============
    { label: 'الصفحة الرئيسية',  icon: 'fa-solid fa-gauge-high',        route: '/judge/dashboard', roles: ['judge'] },
    { label: 'الملف الشخصي',     icon: 'fa-solid fa-user-circle',       route: '/judge/profile',   roles: ['judge'] },

    // ============ Applicant ============
    { label: 'الصفحة الرئيسية',  icon: 'fa-solid fa-gauge-high',        route: '/applicant/dashboard', roles: ['applicant'] },
    { label: 'الملف الشخصي',     icon: 'fa-solid fa-user-circle',       route: '/applicant/profile',   roles: ['applicant'] },
  ];

  // =========================================================
  // ✅ عناصر تحت الخط الثابتة — التقارير + التظلمات فقط
  // =========================================================
  private readonly bottomStaticItems: MenuItem[] = [
    {
      label: 'إدارة التقارير',
      icon: 'fa-solid fa-file-lines',
      route: '/admin/reports',
      routeByRole: {
        admin: '/admin/reports',
        supervisor: '/supervisor/reports',
      },
      roles: ['admin', 'supervisor'],
    },
    {
      label: 'التظلمات',
      icon: 'fa-solid fa-scale-balanced',
      route: '/admin/grievances',
      routeByRole: {
        admin: '/admin/grievances',
        supervisor: '/supervisor/grievances',
      },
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
          spOnly: true, // ✅ تظهر فقط في النشر العلمي
        },
        {
          label: 'طلبات التفوق',
          icon: 'fa-solid fa-crown',
          route: '/admin/superiority-applications',
          roles: ['admin'],
          superiorityOnly: true, // ✅ تظهر فقط في التفوق
        },
        {
          label: 'طلبات التقديرية',
          icon: 'fa-solid fa-trophy',
          route: '/admin/appreciation-applications',
          roles: ['admin'],
          appreciationOnly: true,
        },
        {
          label: 'طلبات التشجيعية',
          icon: 'fa-solid fa-medal',
          route: '/admin/encouraging-applications',
          roles: ['admin'],
          encouragingOnly: true,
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
          spOnly: true, // ✅ تظهر فقط في النشر العلمي
        },
        {
          label: 'طلبات التفوق',
          icon: 'fa-solid fa-crown',
          route: '/supervisor/superiority-applications',
          roles: ['supervisor'],
          superiorityOnly: true, // ✅ تظهر فقط في التفوق
        },
        {
          label: 'طلبات التقديرية',
          icon: 'fa-solid fa-trophy',
          route: '/supervisor/appreciation-applications',
          roles: ['supervisor'],
          appreciationOnly: true,
        },
        {
          label: 'طلبات التشجيعية',
          icon: 'fa-solid fa-medal',
          route: '/supervisor/encouraging-applications',
          roles: ['supervisor'],
          encouragingOnly: true,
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
          label: 'الطلبات المسندة إليّ في النشر العلمي',
          icon: 'fa-solid fa-list-check',
          route: '/judge/scientific-judge-applications',
          roles: ['judge'],
          spOnly: true, // ✅ تظهر فقط في النشر العلمي
        },
        {
          label: 'الطلبات المسندة إليّ في التفوق',
          icon: 'fa-solid fa-crown',
          route: '/judge/superiority-judge-applications',
          roles: ['judge'],
          superiorityOnly: true, // ✅ تظهر فقط في التفوق
        },
        {
          label: 'الطلبات المسندة إليّ في التقديرية',
          icon: 'fa-solid fa-trophy',
          route: '/judge/appreciation-judge-applications',
          roles: ['judge'],
          appreciationOnly: true,
        },
        {
          label: 'الطلبات المسندة إليّ في التشجيعية',
          icon: 'fa-solid fa-medal',
          route: '/judge/encouraging-judge-applications',
          roles: ['judge'],
          encouragingOnly: true,
        },
        {
          label: 'تظلمات مسندة إليّ',
          icon: 'fa-solid fa-inbox',
          route: '/judge/grievances',
          roles: ['judge'],
          spOnly: true, // ✅ تظهر فقط في النشر العلمي
        },
        {
          label: 'تقارير المحكّم',
          icon: 'fa-solid fa-clipboard-check',
          route: '/judge/reports',
          roles: ['judge'],
        },
      ],
    },
    {
      label: 'طلباتي',
      icon: 'fa-solid fa-folder-open',
      items: [
        {
          label: 'طلب جديد',
          icon: 'fa-solid fa-file-circle-plus',
          roles: ['judge'],
          action: () => this.goToSelectAwardForJudge(),
        },
        {
          label: 'طلباتي في النشر العلمي',
          icon: 'fa-solid fa-file-shield',
          route: '/judge/my-applications',
          roles: ['judge'],
          spOnly: true, // ✅ تظهر فقط في النشر العلمي
        },
        {
          label: 'طلباتي في التفوق',
          icon: 'fa-solid fa-crown',
          route: '/judge/superiority-applications',
          roles: ['judge'],
          superiorityOnly: true, // ✅ تظهر فقط في التفوق
        },
        {
          label: 'طلباتي في التقديرية',
          icon: 'fa-solid fa-trophy',
          route: '/judge/appreciation-applications',
          roles: ['judge'],
          appreciationOnly: true,
        },
        {
          label: 'طلباتي في التشجيعية',
          icon: 'fa-solid fa-medal',
          route: '/judge/encouraging-applications',
          roles: ['judge'],
          encouragingOnly: true,
        },
        {
          label: 'التقارير الخاصة بي',
          icon: 'fa-solid fa-file-arrow-down',
          route: '/judge/my-reports',
          roles: ['judge'],
        },
        {
          label: 'التظلمات الخاصة بي',
          icon: 'fa-solid fa-file-circle-exclamation',
          route: '/judge/my-grievances',
          roles: ['judge'],
          spOnly: true, // ✅ تظهر فقط في النشر العلمي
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
          label: 'طلب جديد',
          icon: 'fa-solid fa-file-circle-plus',
          roles: ['applicant'],
          action: () => this.goToSelectAward(),
        },
        {
          label: 'طلباتي في النشر العلمي',
          icon: 'fa-solid fa-file-shield',
          route: '/applicant/my-applications',
          roles: ['applicant'],
          spOnly: true, // ✅ تظهر فقط في النشر العلمي
        },
        {
          label: 'طلباتي في التفوق',
          icon: 'fa-solid fa-crown',
          route: '/applicant/superiority-applications',
          roles: ['applicant'],
          superiorityOnly: true, // ✅ تظهر فقط في التفوق
          sectorLabel: true,
        },
        {
          label: 'طلباتي في التقديرية',
          icon: 'fa-solid fa-trophy',
          route: '/applicant/appreciation-applications',
          roles: ['applicant'],
          appreciationOnly: true,
          sectorLabel: true,
        },
        {
          label: 'طلباتي في التشجيعية',
          icon: 'fa-solid fa-medal',
          route: '/applicant/encouraging-applications',
          roles: ['applicant'],
          encouragingOnly: true,
          sectorLabel: true,
        },
        {
          label: 'التقارير الخاصة بي',
          icon: 'fa-solid fa-file-arrow-down',
          route: '/applicant/reports',
          roles: ['applicant'],
        },
        {
          label: 'التظلمات',
          icon: 'fa-solid fa-scale-balanced',
          route: '/applicant/grievances',
          roles: ['applicant'],
          spOnly: true, // ✅ تظهر فقط في النشر العلمي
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
    try {
      this.isCollapsed = localStorage.getItem('sidebar_collapsed') === '1';
    } catch {
      this.isCollapsed = false;
    }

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
    document.body.style.overflow = '';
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

    // المحكّم والمتقدم لهما مجموعات خاصة داخل الجائزة
    if (role === 'judge' || role === 'applicant') return [];

    return this.withScope(this.bottomStaticItems, role);
  }

  // ✅ عناصر التظلمات متاحة لنظام النشر العلمي فقط
  get isScientificPublishingSelected(): boolean {
    return isScientificPublishingPrize(this.selectedPrize);
  }

  // ✅ هل الجائزة الحالية هي جائزة التفوق؟
  get isSuperioritySelected(): boolean {
    return isSuperiorityPrize(this.selectedPrize);
  }

  // ✅ نوع الجائزة المختارة (من الـtitle — بلا ObjectIds ثابتة)
  get selectedPrizeKind(): string | null {
    return prizeKindOfTitle(this.selectedPrize?.title);
  }

  get isAppreciationSelected(): boolean {
    return this.selectedPrizeKind === 'appreciation';
  }

  get isEncouragingSelected(): boolean {
    return this.selectedPrizeKind === 'encouraging';
  }

  /**
   * ✅ تصفية العنصر حسب نوع الجائزة الحالية:
   *  - `spOnly` → يظهر فقط في النشر العلمي
   *  - `superiorityOnly` → يظهر فقط في التفوق
   *  - `appreciationOnly` → يظهر فقط في جائزة الجامعة التقديرية
   *  - `encouragingOnly` → يظهر فقط في جائزة الجامعة التشجيعية
   *  - غير ذلك → يظهر دائمًا
   */
  private isVisibleForPrize(item: MenuItem): boolean {
    if (item.spOnly && !this.isScientificPublishingSelected) return false;
    if (item.superiorityOnly && !this.isSuperioritySelected) return false;
    if (item.appreciationOnly && !this.isAppreciationSelected) return false;
    if (item.encouragingOnly && !this.isEncouragingSelected) return false;
    if (item.sectorOnly === 'human' && !this.isHumanitiesSectorSelected) {
      return false;
    }
    if (item.sectorOnly === 'applied' && this.isHumanitiesSectorSelected) {
      return false;
    }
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

  // ✅ "إدارة الجوائز الفرعية" (admin / supervisor فقط)
  get visibleAwardsItems(): MenuItem[] {
    const role = this.currentUser?.role;
    if (role !== 'admin' && role !== 'supervisor') return [];

    return [
      {
        label: 'إدارة الجوائز الفرعية',
        icon: 'fa-solid fa-award',
        route: this.getAwardsRoute(),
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
    }
    return route;
  }

  /** تصفية الأهلية + إعادة توجيه مسارات الدور. */
  private withScope(items: MenuItem[], role: UserRole): MenuItem[] {
    return items
      .filter((item) => item.roles.includes(role) && this.isVisibleForPrize(item))
      .map((item) => ({
        ...item,
        label: item.sectorLabel
          ? `${item.label} — ${this.selectedSectorName}`
          : item.label,
        route: this.resolveHumanSectorRoute(
          this.resolveSystemRoute(item.routeByRole?.[role] ?? item.route, role),
        ),
      }));
  }

  /** اسم القطاع المختار لعرضه في عنوان عناصر «طلباتي». */
  get selectedSectorName(): string {
    return this.isHumanitiesSectorSelected
      ? 'العلوم الإنسانية والتربوية والتجارية'
      : 'العلوم التطبيقية';
  }

  /* =========================================================
     ✅ القطاع الإنساني: مسارات التقديرية/التشجيعية تتحول
     إلى وحداتها الخاصة (appreciation-human / encouraging-human)
     ========================================================= */
  get isHumanitiesSectorSelected(): boolean {
    const title = this.selectedSector?.title || '';
    return /إنساني|تربوي|تجاري/.test(title.trim());
  }

  private resolveHumanSectorRoute(
    route: string | undefined,
  ): string | undefined {
    if (!route || !this.isHumanitiesSectorSelected) return route;
    return route
      .replace('/appreciation-applications', '/appreciation-human-applications')
      .replace(
        '/appreciation-judge-applications',
        '/appreciation-human-judge-applications',
      )
      .replace('/encouraging-applications', '/encouraging-human-applications')
      .replace(
        '/encouraging-judge-applications',
        '/encouraging-human-judge-applications',
      )
      .replace(
        '/superiority-applications',
        '/superiority-human-applications',
      )
      .replace(
        '/superiority-judge-applications',
        '/superiority-human-judge-applications',
      );
  }

  // =========================================================
  // ✅ 🎯 إنشاء طلب جديد → select-award (Applicant)
  // =========================================================
  goToSelectAward(): void {
    if (!this.selectedPrize?._id) {
      this.router.navigate(['/select-prize']);
      return;
    }

    this.router.navigate(['/applicant/select-award']);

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

    this.router.navigate(['/judge/select-award']);

    this.closeSidebarOnMobile();
  }

  // =========================================================
  // ✅ 🔒 Route إدارة الجوائز الفرعية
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
    if (isScientificPublishingPrize(this.selectedPrize))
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
      if (wasMobile) {
        this.collapsedChange.emit(this.isCollapsed);
      }
    } else if (!wasMobile && this.isMobile) {
      this.isSidebarOpen = false;
    }

    this.syncMobileBodyOverflow();
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.isMobile && this.isSidebarOpen) {
      this.closeSidebarOnMobile();
    }
  }

  private syncMobileBodyOverflow(): void {
    document.body.style.overflow =
      this.isMobile && this.isSidebarOpen ? 'hidden' : '';
  }

  toggleSidebar(): void {
    if (this.isMobile) {
      this.isSidebarOpen = !this.isSidebarOpen;
      this.syncMobileBodyOverflow();
    } else {
      this.isCollapsed = !this.isCollapsed;
      try {
        localStorage.setItem('sidebar_collapsed', this.isCollapsed ? '1' : '0');
      } catch {
        // التخزين غير متاح — الطي يظل يعمل في الجلسة الحالية
      }
      this.collapsedChange.emit(this.isCollapsed);
    }
  }

  closeSidebarOnMobile(): void {
    if (this.isMobile) {
      this.isSidebarOpen = false;
      this.syncMobileBodyOverflow();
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
   * تُجرى المطابقة على المسار فقط — لا يُحتسب الـ`queryParams`.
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