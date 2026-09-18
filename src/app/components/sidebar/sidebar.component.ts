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

interface MenuGroup {
  label: string;
  icon: string;
  roles: UserRole[];
  children: MenuItem[];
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

  /** حالة الدروب داون */
  isSettingsOpen = false;

  // =========================================================
  // ✅ العناصر الثابتة (فوق الخط)
  // =========================================================
  private readonly topFixedMenuItems: MenuItem[] = [
    { label: 'الصفحه الرئيسية',     icon: 'fa-solid fa-chart-pie',      route: '/admin/dashboard',       roles: ['admin'] },
    { label: 'إدارة المستخدمين',    icon: 'fa-solid fa-users-gear',     route: '/admin/users',           roles: ['admin'] },
    { label: 'الملف الشخصي',        icon: 'fa-solid fa-user-circle',    route: '/admin/profile',         roles: ['admin'] },

    { label: 'الصفحه الرئيسية',     icon: 'fa-solid fa-chart-line',     route: '/supervisor/dashboard',  roles: ['supervisor'] },
    { label: 'الملف الشخصي',        icon: 'fa-solid fa-user-circle',    route: '/supervisor/profile',    roles: ['supervisor'] },

    { label: 'الصفحه الرئيسية',     icon: 'fa-solid fa-gavel',          route: '/judge/dashboard',       roles: ['judge'] },
    { label: 'الملف الشخصي',        icon: 'fa-solid fa-user-circle',    route: '/judge/profile',         roles: ['judge'] },

    { label: 'الصفحه الرئيسية',     icon: 'fa-solid fa-chart-simple',   route: '/applicant/dashboard',   roles: ['applicant'] },
    { label: 'الملف الشخصي',        icon: 'fa-solid fa-user-circle',    route: '/applicant/profile',     roles: ['applicant'] },
  ];

  // =========================================================
  // ✅ الإعدادات — Dropdown (فوق الخط)
  // =========================================================
  private readonly settingsGroup: MenuGroup = {
    label: 'الإعدادات',
    icon: 'fa-solid fa-sliders',
    roles: ['admin', 'supervisor'],
    children: [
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
    ],
  };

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

  get visibleSettingsGroup(): MenuGroup | null {
    const role = this.currentUser?.role;
    if (!role) return null;
    if (!this.settingsGroup.roles.includes(role)) return null;

    const children = this.settingsGroup.children
      .filter((item) => item.roles.includes(role))
      .map((item) => ({
        ...item,
        route: this.resolveSettingsRoute(item.route, role),
      }));

    if (!children.length) return null;
    return { ...this.settingsGroup, children };
  }

  get visibleSettingsChildren(): MenuItem[] {
    return this.visibleSettingsGroup?.children || [];
  }

  private resolveSettingsRoute(route: string | undefined, role: UserRole): string | undefined {
    if (!route) return route;

    if (role === 'supervisor') {
      if (route === '/admin/prizes')     return '/supervisor/prizes';
      if (route === '/admin/categories') return '/supervisor/categories';
    }
    return route;
  }

  get isSettingsActive(): boolean {
    return this.visibleSettingsChildren.some((c) => this.isActive(c.route));
  }

  toggleSettings(event?: Event): void {
    if (event) event.preventDefault();
    this.isSettingsOpen = !this.isSettingsOpen;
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
  // ✅ 🔒 Route إدارة الجوائز (admin فقط دلوقتي، بيتحسب ديناميكي)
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
    const name = this.currentUser?.fullName || this.currentUser?.username || '?';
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
