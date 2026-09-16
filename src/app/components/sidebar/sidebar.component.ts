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
  route?: string;       // ← بقى اختياري
  action?: () => void;  // ← جديد: للعناصر اللي بتعمل navigation مخصص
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

    { label: 'لوحة المشرف',         icon: 'fa-solid fa-chart-line',     route: '/supervisor/dashboard',  roles: ['supervisor'] },
    { label: 'الملف الشخصي',        icon: 'fa-solid fa-user-circle',    route: '/supervisor/profile',    roles: ['supervisor'] },

    { label: 'لوحة المحكّم',         icon: 'fa-solid fa-gavel',          route: '/judge/dashboard',       roles: ['judge'] },
    { label: 'الملف الشخصي',        icon: 'fa-solid fa-user-circle',    route: '/judge/profile',         roles: ['judge'] },

    { label: 'الصفحه الرئيسية',     icon: 'fa-solid fa-chart-simple',   route: '/applicant/dashboard',   roles: ['applicant'] },
    { label: 'الملف الشخصي',        icon: 'fa-solid fa-user-circle',    route: '/applicant/profile',     roles: ['applicant'] },
  ];

  // =========================================================
  // ✅ الإعدادات — Droapdown (فوق الخط)
  // =========================================================
  private readonly settingsGroup: MenuGroup = {
    label: 'الإعدادات',
    icon: 'fa-solid fa-sliders',
    roles: ['admin'],
    children: [
      {
        label: 'إدارة أنواع الجوائز',
        icon: 'fa-solid fa-trophy',
        route: '/admin/prizes',
        roles: ['admin'],
      },
      {
        label: 'إدارة الفئات',
        icon: 'fa-solid fa-folder-tree',
        route: '/admin/categories',
        roles: ['admin'],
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
      {
        label: 'إدارة الطلبات',
        icon: 'fa-solid fa-file-shield',
        route: '/admin/applications',
        roles: ['admin'],
      },
      {
        label: 'إنشاء طلب جديد',
        icon: 'fa-solid fa-file-circle-plus',
        roles: ['applicant'],
        action: () => this.goToSelectAward(), // ✅ بيفتح صفحة اختيار الجوائز الفرعية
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

  /** العناصر الثابتة (فوق الخط) */
  get visibleTopMenuItems(): MenuItem[] {
    const role = this.currentUser?.role;
    if (!role) return [];
    return this.topFixedMenuItems.filter((item) => item.roles.includes(role));
  }

  /** العناصر تحت الخط */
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

  /** الإعدادات — للأدمن بس */
  get visibleSettingsGroup(): MenuGroup | null {
    const role = this.currentUser?.role;
    if (!role) return null;
    if (!this.settingsGroup.roles.includes(role)) return null;

    const children = this.settingsGroup.children.filter((item) =>
      item.roles.includes(role)
    );

    if (!children.length) return null;
    return { ...this.settingsGroup, children };
  }

  get visibleSettingsChildren(): MenuItem[] {
    return this.visibleSettingsGroup?.children || [];
  }

  /** هل فيه عنصر فرعي نشط؟ */
  get isSettingsActive(): boolean {
    return this.visibleSettingsChildren.some((c) => this.isActive(c.route));
  }

  /** تبديل حالة الدروب داون */
  toggleSettings(event?: Event): void {
    if (event) event.preventDefault();
    this.isSettingsOpen = !this.isSettingsOpen;
  }

  // =========================================================
  // ✅ 🎯 إنشاء طلب جديد → select-award
  // =========================================================

  /**
   * يفتح صفحة اختيار الجوائز الفرعية (select-award)
   * مع تمرير prizeId الجائزة المختارة حاليًا
   */
  goToSelectAward(): void {
    if (!this.selectedPrize?._id) {
      // لو مفيش جائزة مختارة (حالة نادرة) → رجّعه يختار
      this.router.navigate(['/select-prize']);
      return;
    }

    this.router.navigate(['/applicant/select-award'], {
      queryParams: { prizeId: this.selectedPrize._id },
    });

    this.closeSidebarOnMobile();
  }

  // =========================================================
  // ✅ 🔒 Route إدارة الجوائز حسب نوع الجائزة المختارة
  // =========================================================

  getAwardsRoute(): string {
    if (!this.selectedPrize) {
      return '/admin/awards/scientific-publishing';
    }

    const title = (this.selectedPrize.title || '').trim();

    if (title.includes('تقديرية')) {
      return '/admin/awards/appreciation';
    }
    if (title.includes('تشجيعية')) {
      return '/admin/awards/encouraging';
    }
    if (title.includes('تفوق')) {
      return '/admin/awards/superiority';
    }
    if (title.includes('النشر العلم') || title.includes('النشر العلمى')) {
      return '/admin/awards/scientific-publishing';
    }

    return '/admin/awards/scientific-publishing';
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

  // =========================================================
  // Toggle
  // =========================================================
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

  // =========================================================
  // Logout
  // =========================================================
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

  /** ✅ trackBy يشتغل مع route أو action */
  trackByRoute(index: number, item: MenuItem): string {
    return item.route || item.label || index.toString();
  }

  /** ✅ helper للـ template: هل العنصر ده action؟ */
  isActionItem(item: MenuItem): boolean {
    return !!item.action;
  }
}
