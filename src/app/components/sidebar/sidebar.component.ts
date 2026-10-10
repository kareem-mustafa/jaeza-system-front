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
import { SelectedPrizeService } from '../../core/services/selected-prize.service';
import { User, UserRole } from '../../core/models/auth';
import { Prize } from '../../core/models/prize';

interface MenuItem {
  label: string;
  icon: string;
  route?: string;
  action?: () => void;
  roles: UserRole[];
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

  isSidebarOpen = window.innerWidth > 1024;
  isMobile = window.innerWidth <= 1024;
  isCollapsed = false;

  showLogoutConfirm = false;

  // =========================================================
  // ✅ العناصر الثابتة (فوق الخط) — النظام العام
  // =========================================================
  private readonly topFixedMenuItems: MenuItem[] = [
    // ============ Admin ============
    { label: 'الصفحه الرئيسية',     icon: 'fa-solid fa-chart-pie',      route: '/admin/dashboard',       roles: ['admin'] },
    { label: 'إدارة المستخدمين',    icon: 'fa-solid fa-users-gear',     route: '/admin/users',           roles: ['admin'] },
    { label: 'التظلمات',            icon: 'fa-solid fa-scale-balanced', route: '/admin/grievances',      roles: ['admin'] },
    // ✅ "الملف الشخصي" لل admin اتنقل تحت "إدارة الفئات" في systemSettingsItems

    // ============ Supervisor ============
    { label: 'الصفحه الرئيسية',     icon: 'fa-solid fa-chart-line',     route: '/supervisor/dashboard',  roles: ['supervisor'] },
    { label: 'إدارة المستخدمين',    icon: 'fa-solid fa-users-gear',     route: '/supervisor/users',      roles: ['supervisor'] },
    { label: 'التظلمات',            icon: 'fa-solid fa-scale-balanced', route: '/supervisor/grievances', roles: ['supervisor'] },
    // ✅ "الملف الشخصي" لل supervisor اتنقل تحت "إدارة الفئات" في systemSettingsItems

    // ============ Judge ============
{ label: 'الصفحه الرئيسية',     icon: 'fa-solid fa-gavel',          route: '/judge/dashboard',       roles: ['judge'] },
// ✅ جديد: تقارير المحكّم
{ label: 'تقارير المحكّم',      icon: 'fa-solid fa-file-pdf',       route: '/judge/reports',         roles: ['judge'] },
// ✅ جديد: تقاريرى (My Reports)
{ label: 'تقاريرى',             icon: 'fa-solid fa-chart-bar',      route: '/judge/my-reports',      roles: ['judge'] },
{ label: 'إدارة المؤلفين',      icon: 'fa-solid fa-feather-pointed', route: '/judge/authors',         roles: ['judge'] },
{ label: 'التظلمات',            icon: 'fa-solid fa-scale-balanced', route: '/judge/grievances',      roles: ['judge'] },
{ label: 'الملف الشخصي',        icon: 'fa-solid fa-user-circle',    route: '/judge/profile',         roles: ['judge'] },

    // ============ Applicant ============
    { label: 'الصفحه الرئيسية',     icon: 'fa-solid fa-chart-simple',   route: '/applicant/dashboard',   roles: ['applicant'] },
    { label: 'تقاريري',             icon: 'fa-solid fa-file-pdf',       route: '/applicant/reports',     roles: ['applicant'] },
    { label: 'التظلمات',            icon: 'fa-solid fa-scale-balanced', route: '/applicant/grievances',  roles: ['applicant'] },
    { label: 'إدارة المؤلفين',      icon: 'fa-solid fa-feather-pointed', route: '/applicant/authors',    roles: ['applicant'] },
    { label: 'الملف الشخصي',        icon: 'fa-solid fa-user-circle',    route: '/applicant/profile',     roles: ['applicant'] },
  ];

  // =========================================================
  // ✅ عناصر النظام (فوق الخط) — ظاهرة مباشرة: التقارير + الملف الشخصي (admin/supervisor)
  // =========================================================
  private readonly systemSettingsItems: MenuItem[] = [
    {
      label: 'إدارة التقارير',
      icon: 'fa-solid fa-file-pdf',
      route: '/admin/reports',
      roles: ['admin', 'supervisor'],
    },
    {
      label: 'الملف الشخصي',
      icon: 'fa-solid fa-user-circle',
      route: '/admin/profile',
      roles: ['admin', 'supervisor'],
    },
  ];

  // =========================================================
  // ✅ عناصر مجمّعة تحت خانة "الإعدادات" القابلة للطي (admin/supervisor)
  // =========================================================
  private readonly settingsGroupItems: MenuItem[] = [
    {
      label: 'لوحة الإعدادات',
      icon: 'fa-solid fa-sliders',
      route: '/admin/settings',
      roles: ['admin'],
    },
    {
      label: 'إدارة أنواع الجوائز',
      icon: 'fa-solid fa-trophy',
      route: '/admin/prizes',
      roles: ['admin', 'supervisor'],
    },
    {
      label: 'إدارة الفئات',
      icon: 'fa-solid fa-folder-tree',
      route: '/admin/categories',
      roles: ['admin', 'supervisor'],
    },
    {
      label: 'الهيكل الأكاديمي',
      icon: 'fa-solid fa-sitemap',
      route: '/admin/college-department',
      roles: ['admin', 'supervisor'],
    },
  ];

  // حالة فتح/قفل خانة "الإعدادات"
  isSettingsExpanded = false;

  // =========================================================
  // ✅ العناصر تحت الخط (متغيرة حسب الجائزة)
  // =========================================================
  private readonly bottomMenuItems: MenuItem[] = [];

  // =========================================================
  // ✅ القوائم الخاصة بكل جائزة (تحت الخط)
  // =========================================================
  private readonly prizeSpecificMenus: Record<string, MenuItem[]> = {
  'جائزة مساهمة تكليف النشر العلمى': [
    // ============ Admin ============
    {
      label: 'إدارة الطلبات',
      icon: 'fa-solid fa-file-shield',
      route: '/admin/applications',
      roles: ['admin'],
    },

    // ============ Supervisor ============
    {
      label: 'إدارة الطلبات',
      icon: 'fa-solid fa-file-shield',
      route: '/supervisor/applications',
      roles: ['supervisor'],
    },

    // ============ Judge ============
    {
      label: 'الطلبات المسندة إليّ',
      icon: 'fa-solid fa-gavel',
      route: '/judge/assigned-applications',
      roles: ['judge'],
    },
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
    },

    // ============ Applicant ============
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
    },
    // ✅ تم حذف "تقاريري" من هنا — لأنها موجودة فوق الخط في topFixedMenuItems
  ],
};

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
    ])
      .pipe(takeUntil(this.destroy$))
      .subscribe(([user, prize]) => {
        this.currentUser = user;
        this.selectedPrize = prize;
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
    return this.topFixedMenuItems.filter((item) => item.roles.includes(role));
  }

  get visibleSystemSettingsItems(): MenuItem[] {
    const role = this.currentUser?.role;
    if (!role) return [];

    return this.systemSettingsItems
      .filter((item) => item.roles.includes(role))
      .map((item) => ({
        ...item,
        route: this.resolveSystemRoute(item.route, role),
      }));
  }

  // ✅ عناصر خانة "الإعدادات" (الجوائز + الفئات) بعد فلترة الدور وتحويل الـ route
  get visibleSettingsGroupItems(): MenuItem[] {
    const role = this.currentUser?.role;
    if (!role) return [];

    return this.settingsGroupItems
      .filter((item) => item.roles.includes(role))
      .map((item) => ({
        ...item,
        route: this.resolveSystemRoute(item.route, role),
      }));
  }

  // ✅ هل خانة "الإعدادات" لازم تظهر أصلاً (فيه عناصر تخص الدور الحالي)؟
  get showSettingsGroup(): boolean {
    return this.visibleSettingsGroupItems.length > 0;
  }

  // ✅ هل أي عنصر جوه "الإعدادات" هو المفعّل حاليًا (عشان نلوّن الزرار الرئيسي)
  get isSettingsGroupActive(): boolean {
    return this.visibleSettingsGroupItems.some((item) => this.isActive(item.route));
  }

  toggleSettingsGroup(): void {
    this.isSettingsExpanded = !this.isSettingsExpanded;
  }

  get visibleMenuItems(): MenuItem[] {
    const role = this.currentUser?.role;
    if (!role) return [];

    const bottomFiltered = this.bottomMenuItems.filter((item) =>
      item.roles.includes(role)
    );

    let prizeFiltered: MenuItem[] = [];
    if (this.selectedPrize) {
      const prizeItems = this.prizeSpecificMenus[this.selectedPrize.title] || [];
      prizeFiltered = prizeItems.filter((item) => item.roles.includes(role));
    }

    return [...bottomFiltered, ...prizeFiltered];
  }

  private resolveSystemRoute(
    route: string | undefined,
    role: UserRole
  ): string | undefined {
    if (!route) return route;

    if (role === 'supervisor') {
      if (route === '/admin/reports')          return '/supervisor/reports';
      if (route === '/admin/prizes')           return '/supervisor/prizes';
      if (route === '/admin/categories')       return '/supervisor/categories';
      if (route === '/admin/college-department') return '/supervisor/college-department';
      if (route === '/admin/profile')          return '/supervisor/profile';
    }
    return route;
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
      queryParams: { prizeId: this.selectedPrize._id },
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
      queryParams: { prizeId: this.selectedPrize._id },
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
      supervisor: 'مشرف',
      admin: 'مدير نظام',
    };
    return this.currentUser?.role ? map[this.currentUser.role] : '';
  }

  getUserInitial(): string {
    const name = this.currentUser?.fullName  || '?';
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

  isActive(route?: string): boolean {
    if (!route) return false;
    return this.router.url === route || this.router.url.startsWith(route + '/');
  }

  trackByRoute(index: number, item: MenuItem): string {
    return item.route || item.label || index.toString();
  }

  isActionItem(item: MenuItem): boolean {
    return !!item.action;
  }
}