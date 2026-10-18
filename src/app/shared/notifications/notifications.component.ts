import { Component, OnInit, OnDestroy, ChangeDetectionStrategy, ChangeDetectorRef } from '@angular/core';
import { Router } from '@angular/router';
import { Subject, takeUntil } from 'rxjs';

import { InAppNotificationStore } from '../../core/services/in-app-notification.store';
import { NotificationNavigationService } from '../../core/services/notification-navigation.service';
import { AuthService } from '../../core/services/auth.service';
import {
  Notification,
  resolveNotificationMeta,
  NotificationTypeMeta,
} from '../../core/models/notification';
import { timeAgo, formatNotificationDate } from '../../core/utils/time-ago';

/**
 * ✅ صفحة الإشعارات — واحدة مشتركة لكل الأدوار الـ4.
 * ------------------------------------------------------------
 * الـroute بيفتح لكل الأدوار، والصفحة بتقرأ الـuser من الـJWT
 * (الباك بيفلتر بـ`req.user._id`) — فمافيش أي userId في الـfrontend.
 *
 * ⚠️ مافيش `window.location` — الـnavigation كله Angular Router.
 */
@Component({
  selector: 'app-notifications',
  templateUrl: './notifications.component.html',
  styleUrls: ['./notifications.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NotificationsComponent implements OnInit, OnDestroy {
  notifications: Notification[] = [];
  unreadCount = 0;
  loading = true;
  loadingMore = false;

  /** ✅ Pagination state (من الـstore) */
  total = 0;
  page = 1;
  pages = 1;
  readonly pageSize = 20;

  private readonly destroy$ = new Subject<void>();

  constructor(
    private store: InAppNotificationStore,
    private navigation: NotificationNavigationService,
    private authService: AuthService,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.store.notifications$
      .pipe(takeUntil(this.destroy$))
      .subscribe((list) => {
        this.notifications = list;
        this.loading = false;
        this.loadingMore = false;

        // ✅ pagination بتتجيب مع نفس الـresponse
        this.total = this.store.total;
        this.page = this.store.page;
        this.pages = this.store.pages;

        this.cdr.markForCheck();
      });

    this.store.unreadCount$
      .pipe(takeUntil(this.destroy$))
      .subscribe((count) => {
        this.unreadCount = count;
        this.cdr.markForCheck();
      });

    // ✅ الصفحة تجيب الكل بالـpagination — مش آخر 5 زي الـdropdown
    this.store.load({ page: 1, limit: this.pageSize });
    this.store.refreshUnreadCount();

    // ⚠️ ملاحظة: `refresh()` بتخلي الصفحة دي تتحدث لوحدها — هي
    //    متظمة على `store.notifications$`، والـstore بيجيب الـlist
    //    من جديد مع الحفاظ على الـpagination (بيستخدم
    //    `currentLoadedLimit`). فمافيش أي subscribe إضافي هنا.
  }

  ngOnDestroy(): void {
    // ✅ بنمشي بدون `stopPolling()` عن قصد:
    //    الـpolling بقى ملك الـstore (root) وبيشتغل مع `enableLiveUpdates()`.
    //    لو وقفناه هنا، المستخدم كان هيرجع من صفحة الإشعارات يلاقي
    //    الـbadge مابيتحدّثش تاني لحد ما يعمل reload.
    this.destroy$.next();
    this.destroy$.complete();
  }

  /* ---------------------------- Pagination ---------------------------- */

  /** ✅ فيه إشعارات لسه؟ (للـ"تحميل المزيد") */
  get hasMore(): boolean {
    return this.page < this.pages;
  }

  /**
   * ✅ تحميل المزيد — بيزوّد الـlist (append) مش بيستبدلها.
   * الـ`loadingMore` بيتصفّر في الـsubscription فوق لما الـresponse يوصل.
   */
  loadMore(): void {
    if (!this.hasMore || this.loadingMore) return;
    this.loadingMore = true;
    this.cdr.markForCheck();

    this.store.loadMore({ limit: this.pageSize });
    this.store.refreshUnreadCount();
  }

  /* ------------------------------ Actions ----------------------------- */

  /**
   * ✅ نفس سلوك الـdropdown بالظبط — عن طريق نفس الـservice،
   *    فمافيش duplicate logic ومافيش اختلاف بين الصفحتين.
   */
  onNotificationClick(n: Notification): void {
    if (!n.seen) {
      this.store.markAsSeen(n._id);
    }

    // `notification.link` هو المصدر الوحيد — مافيش hard-code
    this.navigation.open(n.link, n);
  }

  markAllAsSeen(): void {
    this.store.markAllAsSeen();
  }

  goBack(): void {
    // ✅ نفس pattern الـ RoleGuard.getHomeByRole — رجوع لصفحة الدور
    const role = this.authService.getCurrentUser()?.role;
    const home: Record<string, string> = {
      admin: '/admin/dashboard',
      supervisor: '/supervisor/dashboard',
      judge: '/judge/dashboard',
      applicant: '/applicant/dashboard',
    };
    this.router.navigate([home[role || ''] || '/sign-in']);
  }

  /* ------------------------------ Helpers ----------------------------- */

  meta(n: Notification): NotificationTypeMeta {
    return resolveNotificationMeta(n.notificationType);
  }

  timeAgo(value: string | undefined): string {
    return timeAgo(value);
  }

  fullDate(value: string | undefined): string {
    return formatNotificationDate(value);
  }

  isUnread(n: Notification): boolean {
    return n.seen === false;
  }

  trackById(_: number, n: Notification): string {
    return n._id;
  }
}
