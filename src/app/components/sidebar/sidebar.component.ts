import {
  Component,
  OnInit,
  OnDestroy,
  HostListener,
  Output,
  EventEmitter
} from '@angular/core';
import { Router } from '@angular/router';
import { Subject, takeUntil } from 'rxjs';
import { AuthService } from '../../core/services/auth.service';
import { User, UserRole } from '../../core/models/auth';

interface MenuItem {
  label: string;
  icon: string;
  route: string;
  roles: UserRole[];
}

@Component({
  selector: 'app-sidebar',
  templateUrl: './sidebar.component.html',
  styleUrls: ['./sidebar.component.css']
})
export class SidebarComponent implements OnInit, OnDestroy {

  /** 🔔 يبعت حالة التصغير للـ AppComponent */
  @Output() collapsedChange = new EventEmitter<boolean>();

  currentUser: User | null = null;

  isSidebarOpen = window.innerWidth > 1024;
  isMobile = window.innerWidth <= 1024;
  isCollapsed = false;

  /** 🔔 نافذة تأكيد تسجيل الخروج */
  showLogoutConfirm = false;

menuItems: MenuItem[] = [
  // ==================== Admin ====================
  { label: 'الصفحه الرئيسية',         icon: 'fa-solid fa-chart-pie',       route: '/admin/dashboard',       roles: ['admin'] },
  { label: 'إدارة المستخدمين',         icon: 'fa-solid fa-users-gear',      route: '/admin/users',           roles: ['admin'] },
  { label: 'إدارة أنواع الجوائز',      icon: 'fa-solid fa-trophy',          route: '/admin/prizes',          roles: ['admin'] },
  { label: 'إدارة الفئات',             icon: 'fa-solid fa-folder-tree',     route: '/admin/categories',      roles: ['admin'] },
  { label: 'إدارة الجوائز',            icon: 'fa-solid fa-medal',           route: '/admin/awards',          roles: ['admin'] },

  // ✅ جديد — إدارة طلبات النشر العلمي
  { label: 'طلبات النشر العلمي',       icon: 'fa-solid fa-file-shield',     route: '/admin/applications',    roles: ['admin'] },

  { label: 'الملف الشخصي',             icon: 'fa-solid fa-user-circle',     route: '/admin/profile',         roles: ['admin'] },

  // ==================== Supervisor ====================
  { label: 'لوحة المشرف',              icon: 'fa-solid fa-chart-line',      route: '/supervisor/dashboard',  roles: ['supervisor'] },
  { label: 'الملف الشخصي',             icon: 'fa-solid fa-user-circle',     route: '/supervisor/profile',    roles: ['supervisor'] },

  // ==================== Judge ====================
  { label: 'لوحة المحكّم',             icon: 'fa-solid fa-gavel',           route: '/judge/dashboard',       roles: ['judge'] },
  { label: 'الملف الشخصي',             icon: 'fa-solid fa-user-circle',     route: '/judge/profile',         roles: ['judge'] },

  // ==================== Applicant ====================
  { label: 'الصفحه الرئيسية',          icon: 'fa-solid fa-chart-simple',    route: '/applicant/dashboard',         roles: ['applicant'] },

  // ✅ جديد
  { label: 'طلباتي',                   icon: 'fa-solid fa-clipboard-list',  route: '/applicant/my-applications',   roles: ['applicant'] },
  { label: 'الجوائز المتاحة',          icon: 'fa-solid fa-trophy',          route: '/applicant/select-prize',      roles: ['applicant'] },

  // التدفق الحالي
  // { label: 'اختيار الجائزة',        icon: 'fa-solid fa-award',           route: '/applicant/select-prize',      roles: ['applicant'] },
  // { label: 'اختيار الفئة',          icon: 'fa-solid fa-folder-open',     route: '/applicant/select-sector',     roles: ['applicant'] },
  // { label: 'اختيار القطاع',         icon: 'fa-solid fa-bullseye',        route: '/applicant/select-award',      roles: ['applicant'] },

  { label: 'الملف الشخصي',             icon: 'fa-solid fa-user-circle',     route: '/applicant/profile',           roles: ['applicant'] },
];

  private destroy$ = new Subject<void>();

  constructor(
    private authService: AuthService,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.authService.currentUser$
      .pipe(takeUntil(this.destroy$))
      .subscribe((user) => {
        this.currentUser = user;
      });

    // ابعتي القيمة الأولية
    this.collapsedChange.emit(this.isCollapsed);
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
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
  get visibleMenuItems(): MenuItem[] {
    const role = this.currentUser?.role;
    if (!role) return [];
    return this.menuItems.filter((item) => item.roles.includes(role));
  }

  getRoleLabel(): string {
    const map: Record<UserRole, string> = {
      applicant: 'متقدم',
      judge: 'محكّم',
      supervisor: 'مشرف',
      admin: 'مدير نظام'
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
    this.authService.logout().subscribe({ next: () => {}, error: () => {} });
  }

  isActive(route: string): boolean {
    return this.router.url === route || this.router.url.startsWith(route + '/');
  }

  trackByRoute(_: number, item: MenuItem): string {
    return item.route;
  }
}
