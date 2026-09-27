import { Injectable } from '@angular/core';
import { BehaviorSubject, Observable, Subject, timer } from 'rxjs';
import { map, switchMap, takeUntil } from 'rxjs/operators';

import { InAppNotificationService } from './in-app-notification.service';
import { Notification } from '../models/notification';

/**
 * ✅ In-App Notification State Store
 * ------------------------------------------------------------
 * المصدر الأساسي هو الـMongoDB Notification الموجودة أصلاً —
 * إحنا بنقراها بس، ومش بنعمل أي Notification جديدة.
 *
 * بيخدم الـbell والصفحة من نفس الـstate عشان محدش يعمل
 * request مكرر والـbadge يبقى متزامن في كل مكان.
 *
 * ⚠️ الـpolling:
 *  - يبدأ صفر (غير مفعّل) لحد ما الـbell/page يطلبوا البيانات
 *  - 60 ثانية بين كل طلب
 *  - بيتوقف بالكامل في `stopPolling()` (اتنين بياخدوا destroy$)
 */
@Injectable({ providedIn: 'root' })
export class InAppNotificationStore {
  /** ⚠️ مهم: Observable في الـpublic + Subject في الـprivate */
  private readonly notificationsSubject = new BehaviorSubject<Notification[]>(
    []
  );
  private readonly unreadCountSubject = new BehaviorSubject<number>(0);
  private readonly destroy$ = new Subject<void>();

  private pollingStarted = false;

  /* ✅ Pagination state — بتستخدمها صفحة /notifications */
  total = 0;
  page = 1;
  pages = 1;

  /** ✅ فيه إشعارات لسه متجيبتش؟ (للـ"تحميل المزيد") */
  get hasMore(): boolean {
    return this.page < this.pages;
  }

  readonly notifications$ = this.notificationsSubject
    .asObservable()
    .pipe(map((list) => InAppNotificationService.sortNewestFirst(list)));

  readonly unreadCount$ = this.unreadCountSubject.asObservable();

  constructor(private service: InAppNotificationService) {}

  /* ------------------------------- Read ------------------------------- */

  get notifications(): Notification[] {
    return InAppNotificationService.sortNewestFirst(
      this.notificationsSubject.value
    );
  }

  get unreadCount(): number {
    return this.unreadCountSubject.value;
  }

  /**
   * ✅ جلب الإشعارات (الصفحة الأولى).
   *
   * ⚠️ مهم جدًا: الـbadge **مش** بيتحسب من الـlist اللي هنا، لأن
   * الـlist paginated. لو 27 إشعار و9 غير مقروءة وجبنا limit=5،
   * فالـbadge هيبقى غلط. مصدر الـbadge الحقيقي هو
   * `refreshUnreadCount()` → `GET /notifications/unread-count`.
   */
  load(params?: { page?: number; limit?: number }): void {
    this.service
      .getNotifications(params)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          const list = res?.data ?? [];
          this.notificationsSubject.next(list);
          this.total = res?.total ?? list.length;
          this.page = res?.page ?? params?.page ?? 1;
          this.pages = res?.pages ?? 1;
        },
        error: () => {
          /* ✅ مفيش toast — GlobalErrorInterceptor بيتكفّل.
             بنسيب الـstate زي ما هو بدل ما نمسح البيانات. */
        },
      });
  }

  /**
   * ✅ "تحميل المزيد" — بيزوّد الـlist بدل ما يستبدله.
   * نفس الـAPI، بس append بدل replace.
   */
  loadMore(params?: { page?: number; limit?: number }): void {
    const nextPage = (params?.page ?? this.page) + 1;

    this.service
      .getNotifications({ page: nextPage, ...params })
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          const incoming = res?.data ?? [];
          this.notificationsSubject.next([
            ...this.notificationsSubject.value,
            ...incoming,
          ]);
          this.total = res?.total ?? this.total;
          this.page = res?.page ?? nextPage;
          this.pages = res?.pages ?? this.pages;
        },
        error: () => {
          /* صامت — زي الـload */
        },
      });
  }

  /**
   * ✅ جلب عدد غير المقروءة — **المصدر الوحيد للـbadge**.
   */
  refreshUnreadCount(): void {
    this.service
      .getUnreadCount()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          const count = typeof res?.count === 'number' ? res.count : 0;
          this.unreadCountSubject.next(count);
        },
        error: () => {
          /* نفس السلوك — صامت */
        },
      });
  }

  /* --------------------------- Mark as seen --------------------------- */

  /**
   * ✅ تعليم إشعار واحد كمقروء.
   * optimistic update: نحدّث الـUI فوراً (badge يقل فوراً) ونرجع
   *    الطلب لو الـPATCH فشل — عشان المستخدم ميحسش بتأخير.
   *
   * ⚠️ الـstore هو **مالك الـbadge**، والـlist مش شرط تكون فيه.
   * الـdropdown عنده list محلية (آخر 5) والصفحة عندها list
   * paginated، فالـid اللي جاي منهم ممكن يكونش موجود في
   * `notificationsSubject` — فممنفعش نرجع على أساس وجوده.
   */
  markAsSeen(id: string): void {
    const previousList = this.notificationsSubject.value;
    const previousUnread = this.unreadCountSubject.value;
    const target = previousList.find((n) => n._id === id);

    // ✅ بس لو الإشعار موجود في الـlist وعليه seen=true من نرجع
    if (target && target.seen) return;

    // 1) الـbadge يقل فوراً
    this.unreadCountSubject.next(Math.max(0, previousUnread - 1));

    // 2) لو الإشعار في الـlist نحدّثه (best-effort — ممكن يكونش موجود)
    if (target) {
      this.notificationsSubject.next(
        previousList.map((n) => (n._id === id ? { ...n, seen: true } : n))
      );
    }

    this.service
      .markAsSeen(id)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: () => {
          /* ✅ خلاص — الـUI متحدّث */
        },
        error: () => {
          /* ⚠️ رجّع الحالة القديمة لو الـPATCH فشل */
          this.unreadCountSubject.next(previousUnread);
          this.notificationsSubject.next(previousList);
        },
      });
  }

  /**
   * ✅ تعليم الكل كمقروء — تحديث محلي كامل بدون reload.
   *
   * ⚠️ نفس الملاحظة: مافيش early-return على الـlist، لأن
   * الـdropdown list محلية والـstore list ممكن تكون فاضية.
   */
  markAllAsSeen(): void {
    const previousList = this.notificationsSubject.value;
    const previousUnread = this.unreadCountSubject.value;

    if (previousUnread <= 0) return;

    this.notificationsSubject.next(
      previousList.map((n) => ({ ...n, seen: true }))
    );
    this.unreadCountSubject.next(0);

    this.service
      .markAllAsSeen()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: () => {
          /* ✅ تمام */
        },
        error: () => {
          this.notificationsSubject.next(previousList);
          this.unreadCountSubject.next(previousUnread);
        },
      });
  }

  /* ------------------------------ Polling ----------------------------- */

  /**
   * ✅ Polling بسيط كل 60 ثانية.
   * - `timer(60_000, 60_000)` بيبدأ بعد دقيقة (مش فورًا)
   * - `switchMap` بيمنع تداخل الطلبات
   * - بيقف بالكامل في `stopPolling()`
   * - بيقف لو الـdocument مخفي (مفيش requests في tab مخفي)
   */
  startPolling(intervalMs = 60_000): void {
    if (this.pollingStarted) return;
    this.pollingStarted = true;

    timer(intervalMs, intervalMs)
      .pipe(
        switchMap(() => {
          // ✅ متسألمش لو الـtab مخفي — مفيش طلبات ل pointless
          if (typeof document !== 'undefined' && document.hidden) {
            return [];
          }
          return this.service.getUnreadCount();
        }),
        takeUntil(this.destroy$)
      )
      .subscribe({
        next: (res) => {
          const count = res?.count;
          if (typeof count === 'number') {
            this.unreadCountSubject.next(count);
          }
        },
        error: () => {
          /* صامت — polling لازم مايعملش spam */
        },
      });
  }

  /** ✅ بيوقف الـpolling — بياخدها أي component في `ngOnDestroy` */
  stopPolling(): void {
    this.pollingStarted = false;
  }

  /**
   * ✅ إيقاف نهائي (service بيموت مع الـapp).
   * بيقفل الـsubjects عشان مافيش leak.
   */
  destroy(): void {
    this.stopPolling();
    this.destroy$.next();
    this.destroy$.complete();
    this.notificationsSubject.complete();
    this.unreadCountSubject.complete();
  }
}
