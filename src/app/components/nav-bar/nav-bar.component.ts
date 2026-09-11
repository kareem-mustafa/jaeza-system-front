import { Component, OnInit, OnDestroy, HostListener } from '@angular/core';
import { Router } from '@angular/router';
import { Subject, takeUntil } from 'rxjs';
import { AuthService } from '../../core/services/auth.service';
import { User, UserRole } from '../../core/models/auth';

interface Notification {
  id: string;
  title: string;
  message: string;
  time: string;
  read: boolean;
  icon: string;
}

@Component({
  selector: 'app-navbar',
  templateUrl: './nav-bar.component.html',
  styleUrls: ['./nav-bar.component.css']
})
export class NavBarComponent implements OnInit, OnDestroy {

  currentUser: User | null = null;

  // Dropdowns
  isUserMenuOpen = false;
  isNotificationsOpen = false;

  // Notifications (placeholder — ممكن تجيبها من service بعدين)
  notifications: Notification[] = [
    {
      id: '1',
      title: 'جائزة جديدة',
      message: 'تم إضافة جائزة "أفضل بحث علمي"',
      time: 'قبل 5 دقائق',
      read: false,
      icon: '🏆'
    },
    {
      id: '2',
      title: 'مستخدم جديد',
      message: 'تم تسجيل مستخدم جديد في النظام',
      time: 'قبل ساعة',
      read: false,
      icon: '👤'
    },
    {
      id: '3',
      title: 'تم قبول طلبك',
      message: 'تمت الموافقة على طلبك في جائزة النشر',
      time: 'أمس',
      read: true,
      icon: '✅'
    }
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
  // Dropdowns — إغلاق عند الضغط خارجهم
  // =========================================================

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    const target = event.target as HTMLElement;

    // لو مش جوّه قائمة المستخدم → اقفلها
    if (!target.closest('.user-menu-wrapper')) {
      this.isUserMenuOpen = false;
    }

    // لو مش جوّه الإشعارات → اقفلها
    if (!target.closest('.notifications-wrapper')) {
      this.isNotificationsOpen = false;
    }
  }

  toggleUserMenu(event: MouseEvent): void {
    event.stopPropagation();
    this.isUserMenuOpen = !this.isUserMenuOpen;
    this.isNotificationsOpen = false;
  }

  toggleNotifications(event: MouseEvent): void {
    event.stopPropagation();
    this.isNotificationsOpen = !this.isNotificationsOpen;
    this.isUserMenuOpen = false;
  }

  // =========================================================
  // Notifications
  // =========================================================

  get unreadCount(): number {
    return this.notifications.filter((n) => !n.read).length;
  }

  markAsRead(notification: Notification, event: MouseEvent): void {
    event.stopPropagation();
    notification.read = true;
    // TODO: نادِ API لتحديث الحالة
  }

  markAllAsRead(event: MouseEvent): void {
    event.stopPropagation();
    this.notifications.forEach((n) => (n.read = true));
  }

  // =========================================================
  // User actions
  // =========================================================

  goToProfile(): void {
    this.isUserMenuOpen = false;
    this.router.navigate([this.getProfileRoute()]);
  }

  private getProfileRoute(): string {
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
    this.isUserMenuOpen = false;
    if (!confirm('هل تريد تسجيل الخروج؟')) return;

    this.authService.logout().subscribe({
      next: () => {},
      error: () => {}
    });
  }

  // =========================================================
  // Helpers
  // =========================================================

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

  getUserName(): string {
    return this.currentUser?.fullName || this.currentUser?.username || 'مستخدم';
  }

  trackByNotifId(_: number, n: Notification): string {
    return n.id;
  }
}
