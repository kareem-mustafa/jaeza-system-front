import {
  Component,
  OnInit,
  OnDestroy,
  ElementRef,
  HostListener,
} from '@angular/core';
import { Router } from '@angular/router';
import { Subject, takeUntil } from 'rxjs';

import { InAppNotificationStore } from '../../core/services/in-app-notification.store';
import { InAppNotificationService } from '../../core/services/in-app-notification.service';
import { NotificationNavigationService } from '../../core/services/notification-navigation.service';
import { Notification } from '../../core/models/notification';
import { timeAgo } from '../../core/utils/time-ago';

/**
 * ✅ Notification Bell — طوّرنا الـstub الموجود.
 * ------------------------------------------------------------
 * قبل: جرس واحد مافيش click handler ولا data.
 * دلوقتي: badge + dropdown + click behavior (بدون reload).
 *
 * ⚠️ مافيش template جديد ولا layout جديد — نفس الـselector
 *    `app-notification` والجرس `.bell-btn` موجودين في الـnavbar.
 */
@Component({
  selector: 'app-notification',
  templateUrl: './notification.component.html',
  styleUrls: ['./notification.component.css'],
})
export class NotificationComponent implements OnInit, OnDestroy {
  /** Dropdown مفتوح؟ */
  isOpen = false;

  /** أول تحميل (spinner) */
  loading = false;

  /**
   * ✅ الـdropdown بيعرض آخر 5 إشعارات بس (الأحدث أولاً).
   * ⚠️ الـlist دي local للمكوّن نفسه عن قصد:
   *   الـstore list بتاعة صفحة /notifications paginated (50 صفحة) —
   *   لو الـdropdown كان بيكتب فيها كان هيكسر "تحميل المزيد".
   */
  readonly dropdownLimit = 5;

  notifications: Notification[] = [];

  /**
   * ✅ الـbadge = العدد الحقيقي من `GET /notifications/unread-count`.
   * ⚠️ مش عدد الإشعارات الظاهرة في الـdropdown ولا عدد غير المقروءة
   *    منها — لازم يبقى总数.
   */
  unreadCount = 0;

  private readonly destroy$ = new Subject<void>();

  constructor(
    private service: InAppNotificationService,
    private store: InAppNotificationStore,
    private router: Router,
    private navigation: NotificationNavigationService,
    private host: ElementRef<HTMLElement>
  ) {}

  ngOnInit(): void {
    // ✅ الـbadge من الـstore (مصدر واحد صحيح)
    this.store.unreadCount$
      .pipe(takeUntil(this.destroy$))
      .subscribe((count) => (this.unreadCount = count));

    /**
     * ✅ الـdropdown مفتوح + وصل إشعار جديد → القائمة تتحدث فورًا
     * من غير ما المستخدم يقفل ويفتح تاني.
     *
     * ⚠️ الـdropdown list محلية (آخر 5) ومش هي الـstore paginated
     *    list، فبنستمع للحدث ونعمل reload للقائمة المحلية بس
     *    **لما تكون معروضة**.
     *    لو مقفول → الـbadge بس اللي بيتحدث، والـ`toggle()`
     *    بيعمل reload عند الفتح.
     */
    this.store.refreshCompleted$
      .pipe(takeUntil(this.destroy$))
      .subscribe(() => {
        if (!this.isOpen) return;
        this.loadDropdown();
      });

    // ✅ أول تحميل: آخر 5 للـdropdown + العدد الحقيقي للـbadge
    this.loadDropdown();
    this.store.refreshUnreadCount();

    // ✅ تشغيل التحديث التلقائي (Firebase + رجوع الـtab).
    //    الـstore بيتكفّل بالباقي ومابيدمجش مع المكوّن — فبيفضل
    //    شغّال طول ما الـnavbar موجودة.
    this.store.enableLiveUpdates();
  }

  /**
   * ✅ جلب آخر 5 بس — `GET /notifications?limit=5` (الباك داعم pagination).
   * الترتيب الأحدث أولاً بييجي من الباك، وبنرتّب تاني احتياطاً.
   */
  private loadDropdown(): void {
    this.loading = this.notifications.length === 0;

    this.service
      .getNotifications({ page: 1, limit: this.dropdownLimit })
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          this.notifications = InAppNotificationService.sortNewestFirst(
            res?.data ?? []
          ).slice(0, this.dropdownLimit);
          this.loading = false;
        },
        error: () => {
          // صامت — مافيش toast (GlobalErrorInterceptor متكفّل)
          this.loading = false;
        },
      });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  /* ------------------------------ Toggle ------------------------------ */

  toggle(): void {
    this.isOpen = !this.isOpen;

    // ✅ كل مرة بنفتح → آخر 5 + العدد الحقيقي للـbadge
    if (this.isOpen) {
      this.loadDropdown();
      this.store.refreshUnreadCount();
    }
  }

  close(): void {
    this.isOpen = false;
  }

  /** ✅ إغلاق عند الضغط بره */
  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    if (!this.isOpen) return;
    if (this.host.nativeElement.contains(event.target as Node)) return;
    this.close();
  }

  /** ✅ Escape يقفل */
  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.close();
  }

  /* ------------------------------- Click ------------------------------ */

  /**
   * ✅ Click behavior:
   *  1) لو seen=false → markAsSeen(id)
   *  2) اقفل الـdropdown
   *  3) لو فيه link → تنقّل بالـRouter
   *
   * ⚠️ الترتيب مهم: بنقفل الأول وبعدين نتنقّل، عشان المستخدم
   *    ميقدرش يضغط تاني على نفس الإشعار.
   */
  onNotificationClick(n: Notification): void {
    // ✅ 1) تعليم كمقروء — الـstore بيتكفّل بالـbadge
    if (!n.seen) {
      this.store.markAsSeen(n._id);

      // تحديث العنصر المعروض محلياً فوراً (الـdropdown list local)
      this.notifications = this.notifications.map((item) =>
        item._id === n._id ? { ...item, seen: true } : item
      );
    }

    // ✅ 2) اقفل الـdropdown
    this.close();

    // ✅ 3) التنقّل — `notification.link` هو المصدر الوحيد.
    //    مافيش hard-code لـroutes ولا mapping لـnotificationType،
    //    والـguard والـpermissions بيشتغلوا زي ما هم.
    //    مافيش `window.location` — SPA navigation من غير reload.
    this.navigation.open(n.link);
  }

  /** ✅ Mark all as read — تحديث محلي بدون reload */
  markAllAsSeen(event?: Event): void {
    event?.stopPropagation();
    this.store.markAllAsSeen();

    // ✅ الـdropdown list local — نحدّثها فوراً كمان
    this.notifications = this.notifications.map((item) => ({
      ...item,
      seen: true,
    }));
  }

  /** ✅ الذهاب لصفحة كل الإشعارات */
  goToAll(): void {
    this.close();
    this.router.navigateByUrl('/notifications');
  }

  /* ------------------------------ Helpers ----------------------------- */

  timeAgo(value: string | undefined): string {
    return timeAgo(value);
  }

  isUnread(n: Notification): boolean {
    return n.seen === false;
  }

  trackById(_: number, n: Notification): string {
    return n._id;
  }
}
