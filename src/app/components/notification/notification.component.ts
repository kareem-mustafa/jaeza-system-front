import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  ElementRef,
  HostListener,
  OnDestroy,
  OnInit,
} from '@angular/core';
import { Router } from '@angular/router';
import { Subject, takeUntil } from 'rxjs';

import { InAppNotificationStore } from '../../core/services/in-app-notification.store';
import { InAppNotificationService } from '../../core/services/in-app-notification.service';
import { NotificationNavigationService } from '../../core/services/notification-navigation.service';
import {
  Notification,
  resolveNotificationMeta,
  NotificationTypeMeta,
} from '../../core/models/notification';
import { OverlayStackService } from '../../core/services/overlay-stack.service';
import { timeAgo, formatNotificationDate } from '../../core/utils/time-ago';

@Component({
  selector: 'app-notification',
  templateUrl: './notification.component.html',
  styleUrls: ['./notification.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NotificationComponent implements OnInit, OnDestroy {
  isOpen = false;
  loading = false;

  /**
   * الـdropdown يعرض آخر 5 فقط، والقائمة local عن قصد: قائمة الـstore
   * الخاصة بصفحة /notifications paginated، وإذا كتبنا فيها فسنكسر "تحميل المزيد".
   */
  readonly dropdownLimit = 5;
  notifications: Notification[] = [];

  /** العدد الحقيقي من GET /notifications/unread-count (وليس عدد الظاهر في القائمة) */
  unreadCount = 0;

  private readonly destroy$ = new Subject<void>();
  private unregisterEscape: (() => void) | null = null;

  constructor(
    private service: InAppNotificationService,
    private store: InAppNotificationStore,
    private router: Router,
    private navigation: NotificationNavigationService,
    private host: ElementRef<HTMLElement>,
    private cdr: ChangeDetectorRef,
    private stack: OverlayStackService
  ) {}

  ngOnInit(): void {
    this.store.unreadCount$
      .pipe(takeUntil(this.destroy$))
      .subscribe((count) => {
        this.unreadCount = count;
        this.cdr.markForCheck();
      });

    // إشعار جديد وصل والـdropdown مفتوح → تحديث فوري
    this.store.refreshCompleted$
      .pipe(takeUntil(this.destroy$))
      .subscribe(() => {
        if (this.isOpen) this.loadDropdown();
      });

    this.loadDropdown();
    this.store.refreshUnreadCount();
    this.store.enableLiveUpdates();
  }

  ngOnDestroy(): void {
    this.unregisterEscape?.();
    this.destroy$.next();
    this.destroy$.complete();
  }

  toggle(): void {
    this.isOpen = !this.isOpen;
    this.syncEscapeRegistration();

    if (this.isOpen) {
      this.loadDropdown();
      this.store.refreshUnreadCount();
    }

    this.cdr.markForCheck();
  }

  close(): void {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.unregisterEscape?.();
    this.unregisterEscape = null;
    this.cdr.markForCheck();
  }

  /** تسجيل الـdropdown كأعلى طبقة عند فتحه حتى يغلقه Escape وحده دون ما تحته. */
  private syncEscapeRegistration(): void {
    this.unregisterEscape?.();
    this.unregisterEscape = null;
    if (this.isOpen) {
      this.unregisterEscape = this.stack.register(() => this.close());
    }
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    if (this.isOpen && !this.host.nativeElement.contains(event.target as Node)) {
      this.close();
    }
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.close();
  }

  /**
   * الترتيب مهم: نعلّم كمقروء، نغلق الـdropdown، ثم نتنقّل —
   * كي لا يضغط المستخدم على نفس الإشعار مرتين.
   * `n.link` هو المصدر الوحيد للتنقّل (SPA navigation من غير reload).
   */
  onNotificationClick(n: Notification): void {
    if (!n.seen) {
      this.store.markAsSeen(n._id);
      this.patchLocal((item) => (item._id === n._id ? { ...item, seen: true } : item));
    }

    this.close();
    this.navigation.open(n.link, n);
  }

  markAllAsSeen(event?: Event): void {
    event?.stopPropagation();
    this.store.markAllAsSeen();
    this.patchLocal((item) => ({ ...item, seen: true }));
  }

  goToAll(): void {
    this.close();
    this.router.navigateByUrl('/notifications');
  }

  timeAgo(value: string | undefined): string {
    return timeAgo(value);
  }

  fullDate(value: string | undefined): string {
    return formatNotificationDate(value);
  }

  meta(n: Notification): NotificationTypeMeta {
    return resolveNotificationMeta(n.notificationType);
  }

  bellAriaLabel(): string {
    if (this.unreadCount <= 0) return 'الإشعارات، لا توجد إشعارات غير مقروءة';
    return `الإشعارات، لديك ${this.unreadCount} إشعار غير مقروء`;
  }

  isUnread(n: Notification): boolean {
    return n.seen === false;
  }

  trackById(_: number, n: Notification): string {
    return n._id;
  }

  private loadDropdown(): void {
    this.loading = this.notifications.length === 0;

    this.service
      .getNotifications({ page: 1, limit: this.dropdownLimit })
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          this.notifications = InAppNotificationService
            .sortNewestFirst(res?.data ?? [])
            .slice(0, this.dropdownLimit);
          this.loading = false;
          this.cdr.markForCheck();
        },
        // صامت: الـGlobalErrorInterceptor متكفّل بالرسالة
        error: () => {
          this.loading = false;
          this.cdr.markForCheck();
        },
      });
  }

  private patchLocal(fn: (n: Notification) => Notification): void {
    this.notifications = this.notifications.map(fn);
    this.cdr.markForCheck();
  }
}