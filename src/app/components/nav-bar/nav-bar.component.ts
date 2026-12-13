import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  HostListener,
  Input,
  OnDestroy,
  OnInit,
} from '@angular/core';
import { Subject, takeUntil } from 'rxjs';
import { AuthService } from '../../core/services/auth.service';
import { NotificationToggleService } from '../../core/services/notification-toggle.service';
import { NotificationService } from '../../core/services/notification.service';
import { User } from '../../core/models/auth';

@Component({
  selector: 'app-nav-bar',
  templateUrl: './nav-bar.component.html',
  styleUrls: ['./nav-bar.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NavBarComponent implements OnInit, OnDestroy {
  /** يظهر براند «نظام الجوائز» فقط عندما يكون الشريط الجانبي مخفيًا (صفحتا اختيار الجائزة/القطاع). */
  @Input() showBrand = false;
  currentUser: User | null = null;
  showLogoutConfirm = false;

  // ===== تفعيل/إيقاف الإشعارات — الحالة من الـservice المشترك (متزامنة مع الملف الشخصي) =====
  notificationsSupported = true;
  notificationsEnabled = false;
  isTogglingNotifications = false;

  private destroy$ = new Subject<void>();

  constructor(
    private authService: AuthService,
    private notificationToggle: NotificationToggleService,
    private notificationService: NotificationService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.authService.currentUser$
      .pipe(takeUntil(this.destroy$))
      .subscribe((user) => {
        this.currentUser = user;
        this.cdr.markForCheck();
      });

    this.notificationsSupported = this.notificationToggle.notificationsSupported;

    // ✅ نفس المصدر الذي يقرأه زر الملف الشخصي — أي تغيير من أي جهة يظهر هنا فورًا
    this.notificationToggle.notificationsEnabled$
      .pipe(takeUntil(this.destroy$))
      .subscribe((enabled) => {
        this.notificationsEnabled = enabled;
        this.cdr.markForCheck();
      });

    this.notificationToggle.isToggling$
      .pipe(takeUntil(this.destroy$))
      .subscribe((toggling) => {
        this.isTogglingNotifications = toggling;
        this.cdr.markForCheck();
      });

    this.notificationToggle.refresh();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.showLogoutConfirm) this.cancelLogout();
  }

  openLogoutConfirm(): void {
    this.setConfirm(true);
  }

  cancelLogout(): void {
    this.setConfirm(false);
  }

  confirmLogout(): void {
    this.setConfirm(false);
    // الـAuthService ينفّذ الـredirect، وإذا فشل الـrequest نخرّج المستخدم محليًا
    this.authService.logout().subscribe({
      error: (err) => console.error('Logout error:', err),
    });
  }

  getfullName(): string {
    return this.currentUser?.fullName ?? '';
  }

  // =========================================================
  // تفعيل/إيقاف الإشعارات — عبر الـservice المشترك مع الملف الشخصي
  // =========================================================

  async toggleNotifications(): Promise<void> {
    const success = await this.notificationToggle.toggle();

    if (success) {
      this.notificationService.showSuccess(
        this.notificationsEnabled ? 'تم تفعيل الإشعارات بنجاح' : 'تم إيقاف الإشعارات'
      );
    } else {
      this.notificationService.showError(
        'لم يتم منح إذن الإشعارات. تأكد من إعدادات المتصفح.',
        'لم يتم منح إذن الإشعارات. تأكد من إعدادات المتصفح.'
      );
    }
    this.cdr.markForCheck();
  }

  private setConfirm(value: boolean): void {
    this.showLogoutConfirm = value;
    this.cdr.markForCheck();
  }
}