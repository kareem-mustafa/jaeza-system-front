import { Component, OnInit, OnDestroy, HostListener } from '@angular/core';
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

  currentUser: User | null = null;

  isSidebarOpen = window.innerWidth > 1024;
  isMobile = window.innerWidth <= 1024;
  isCollapsed = false;

  menuItems: MenuItem[] = [
    // ==================== Admin ====================
    { label: 'لوحة التحكم',        icon: '📊', route: '/admin/dashboard',   roles: ['admin'] },
    { label: 'إدارة المستخدمين',  icon: '👥', route: '/admin/users',       roles: ['admin'] },
    { label: 'إدارة انواع الجوائز',      icon: '🏆', route: '/admin/prizes',      roles: ['admin'] },
    { label: 'إدارة الفئات',       icon: '📁', route: '/admin/categories',  roles: ['admin'] },
    { label: 'إدارة الجوائز',   icon: '🎖️', route: '/admin/awards',      roles: ['admin'] },
    { label: 'الملف الشخصي',       icon: '👤', route: '/admin/profile',     roles: ['admin'] },

    // ==================== Supervisor ====================
    { label: 'لوحة المشرف',        icon: '📊', route: '/supervisor/dashboard', roles: ['supervisor'] },
    { label: 'الملف الشخصي',       icon: '👤', route: '/supervisor/profile',   roles: ['supervisor'] },

    // ==================== Judge ====================
    { label: 'لوحة المحكّم',       icon: '📊', route: '/judge/dashboard',      roles: ['judge'] },
    { label: 'الملف الشخصي',       icon: '👤', route: '/judge/profile',        roles: ['judge'] },

    // ==================== Applicant ====================
    { label: 'لوحة المتقدم',        icon: '📊', route: '/applicant/dashboard',      roles: ['applicant'] },
    { label: 'اختيار الجائزة',      icon: '🏆', route: '/applicant/select-prize',   roles: ['applicant'] },
    { label: 'اختيار الفئة',        icon: '📁', route: '/applicant/select-sector',  roles: ['applicant'] },
    { label: 'اختيار القطاع',       icon: '🎯', route: '/applicant/select-award',   roles: ['applicant'] },
    { label: 'الملف الشخصي',       icon: '👤', route: '/applicant/profile',        roles: ['applicant'] }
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

  /**
   * مسار البروفايل حسب دور المستخدم
   */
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

  logout(): void {
    if (!confirm('هل تريد تسجيل الخروج؟')) return;

    this.authService.logout().subscribe({
      next: () => {},
      error: () => {}
    });
  }

  isActive(route: string): boolean {
    return this.router.url === route || this.router.url.startsWith(route + '/');
  }

  trackByRoute(_: number, item: MenuItem): string {
    return item.route;
  }
}
