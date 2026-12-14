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
 * الـroute يفتح لكل الأدوار، وتقرأ الصفحة الـuser من الـJWT
 * (الباك يفلتر بـ`req.user._id`) — فلا أي userId في الـfrontend.
 *
 * ⚠️ لا يوجد `window.location` — الـnavigation كله عن طريق Angular Router.
 */
export type NotificationFilter = 'all' | 'unread' | 'read';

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

  /** ✅ فلتر العرض — client-side على الإشعارات المحمّلة */
  filter: NotificationFilter = 'all';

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

        // ✅ pagination ترد مع نفس الـresponse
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

    // ✅ تجلب الصفحة الكل بالـpagination — وليس آخر 5 مثل الـdropdown
    this.store.load({ page: 1, limit: this.pageSize });
    this.store.refreshUnreadCount();

    // ⚠️ ملاحظة: تترك `refresh()` هذه الصفحة تتحدث تلقائيًا — إنها
    //    متظمة على `store.notifications$`، والـstore يجلب الـlist
    //    من جديد مع الحفاظ على الـpagination (تستخدم
    //    `currentLoadedLimit`). فلا يوجد أي subscribe إضافي هنا.
  }

  ngOnDestroy(): void {
    // ✅ نمشي بدون `stopPolling()` عن قصد:
    //    أصبح الـpolling ملكًا للـstore (root) ويعمل مع `enableLiveUpdates()`.
    //    لو أوقفناه هنا، كان سيجد المستخدم العائد من صفحة الإشعارات
    //    الـbadge قد توقف عن التحديث حتى عمل reload.
    this.destroy$.next();
    this.destroy$.complete();
  }

  /* ---------------------------- Pagination ---------------------------- */

  /** ✅ هل توجد إشعارات إضافية؟ (للـ"تحميل المزيد") */
  get hasMore(): boolean {
    return this.page < this.pages;
  }

  /**
   * ✅ تحميل المزيد — تزيد الـlist (append) ولا تستبدلها.
   * يُصفّر `loadingMore` في الـsubscription أعلاه عند وصول الـresponse.
   */
  loadMore(): void {
    if (!this.hasMore || this.loadingMore) return;
    this.loadingMore = true;
    this.cdr.markForCheck();

    this.store.loadMore({ limit: this.pageSize });
    this.store.refreshUnreadCount();
  }

  /* ------------------------------ Filter ------------------------------ */

  setFilter(filter: NotificationFilter): void {
    if (this.filter === filter) return;
    this.filter = filter;
    this.cdr.markForCheck();
  }

  /** عدد غير المقروءة ضمن المحمّلة حاليًا */
  get unreadInList(): number {
    return this.notifications.filter((n) => n.seen === false).length;
  }

  get readInList(): number {
    return this.notifications.length - this.unreadInList;
  }

  /** ✅ القائمة بعد تطبيق الفلتر المختار */
  get filteredNotifications(): Notification[] {
    if (this.filter === 'unread') {
      return this.notifications.filter((n) => n.seen === false);
    }
    if (this.filter === 'read') {
      return this.notifications.filter((n) => n.seen !== false);
    }
    return this.notifications;
  }

  /* ------------------------------ Actions ----------------------------- */

  /**
   * ✅ نفس سلوك الـdropdown بالظبط — عن طريق نفس الـservice،
   *    فلا duplicate logic ولا اختلاف بين الصفحتين.
   */
  onNotificationClick(n: Notification): void {
    if (!n.seen) {
      this.store.markAsSeen(n._id);
    }

    // `notification.link` هو المصدر الوحيد — لا يوجد hard-code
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
