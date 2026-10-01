import { Injectable, NgZone } from '@angular/core';
import {
  BehaviorSubject,
  EMPTY,
  Observable,
  Subject,
  Subscription,
  forkJoin,
  of,
  timer,
} from 'rxjs';
import {
  catchError,
  finalize,
  map,
  switchMap,
  takeUntil,
  tap,
} from 'rxjs/operators';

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

  /**
   * ✅ "البيانات اتحدّثت" — المكوّنات اللي عندها list محلية
   * (الـdropdown) بتستمع عليه عشان تتحدث لو هي معروضة.
   *
   * ⚠️ صفحة `/notifications` مش محتاجة تسمع — هي متظمة على
   *    `notifications$` فالـstore بيحدّثها لوحدها.
   */
  private readonly refreshCompletedSubject = new Subject<void>();
  readonly refreshCompleted$ = this.refreshCompletedSubject.asObservable();

  /** ✅ هل الـlist اتحمّلت قبل كده؟ (عشان `refresh()` مايمسحش الـpagination) */
  private listLoaded = false;

  /** ✅ كام عنصر اتحمّل فعليًا — بيتحفظ عشان `refresh()` يجيب نفس العدد */
  private loadedLimit = 0;

  /** ✅ منع تداخل الطلبات + تجميع الإشارات اللي جت أثناءه */
  private refreshInFlight = false;
  private refreshQueued = false;

  /** ✅ آخر وقت عملنا فيه refresh (throttle بسيط ضد تكرار focus+visibility) */
  private lastRefreshAt = 0;

  /** ✅ هل الربط الحي مفعّل؟ (بيبدأ من أول component محتاج notifications) */
  private liveUpdatesEnabled = false;

  /**
   * ✅ subscription واحدة بس للـpolling — مافيش timer متسابه.
   *
   * ⚠️ Bug كان موجود قبل كده: `stopPolling()` كان بيصفّر boolean
   *    من غير ما يلغي الـtimer. النتيجة: كل ما المستخدم يدخل صفحة
   *    الإشعارات ويرجع، polling تاني بيتضاف → أكتر من interval
   *    شغال في نفس الوقت + requests مكررة.
   */
  private pollingSub: Subscription | null = null;

  /* ✅ Pagination state — بتستخدمها صفحة /notifications */
  total = 0;
  page = 1;
  pages = 1;

  /** ✅ فيه إشعارات لسه متجيبتش؟ (للـ"تحميل المزيد") */
  get hasMore(): boolean {
    return this.page < this.pages;
  }

  /** ✅ كام عنصر معروض حالياً (الـpagination محفوظة) */
  get currentLoadedLimit(): number {
    return this.loadedLimit;
  }

  readonly notifications$ = this.notificationsSubject
    .asObservable()
    .pipe(map((list) => InAppNotificationService.sortNewestFirst(list)));

  readonly unreadCount$ = this.unreadCountSubject.asObservable();

  constructor(
    private service: InAppNotificationService,
    private zone: NgZone
  ) {}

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
    this.listLoaded = true;
    this.loadedLimit =
      (params?.page ?? 1) * (params?.limit ?? this.loadedLimit ?? 20);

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
    const perPage = params?.limit ?? 20;
    this.listLoaded = true;
    this.loadedLimit = nextPage * perPage;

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

  /* ================= Live Updates (شبه Real-Time) ================= */

  /**
   * ✅ نقطة الدخول الوحيدة لتحديث الـstate بعد أي إشارة جديدة.
   *
   * ⚠️ ليه `EMPTY` مش `[]`؟ الـRxJS بتاعنا 7 بيحتاج Observable فعلي
   *    في `switchMap` — `[]` كان بيطلّع error.
   *
   * السلوك:
   *  - الـunread-count **دايمًا** بيتجلب (هو مصدر الـbadge الوحيد).
   *  - الـlist بتتجلب **بس لو** كانت متحمّلة قبل كده — عشان ما
   *    نمسحش الـpagination بتاعة صفحة `/notifications`.
   *  - لو جت إشارة والتانية لسه شغالة، بنعمل **refresh واحد** بعدها
   *    (تجميع) بدل ما نطلق requests متلاصقة.
   */
  refresh(): void {
    /**
     * ⚠️⚠️ لازم الـrefresh يبقى **جوّه Angular zone** دايماً.
     *
     * المصدر الحقيقي للإشارات بره الـzone:
     *   - Firebase `onMessage` (callback بتاع الـSDK)
     *   - `document.addEventListener('visibilitychange' | 'focus')`
     *   - `window.addEventListener('focus')`
     *
     * لما الكود يخلص بره الـzone، الـstate (الـbadge/الـlist) بيتحدث
     * صح، بس **مش بيحصل change detection** → الـDOM بيفضل زي ما هو.
     * ده بالظبط عرض "الإشعار وصل بس الـUI مش بيتحدث".
     * (اتأكدت بالاختبار: قيمة `topAfter` في الـcomponent كانت صح
     *  والـDOM لسه على القيمة القديمة + الـbadge 6 بدل 7.)
     */
    // ⚠️ في Angular 16 `isInAngularZone` static مش instance method
    if (NgZone.isInAngularZone()) {
      this.runRefresh();
      return;
    }

    this.zone.run(() => this.runRefresh());
  }

  /** ✅ التنفيذ الفعلي للـrefresh (دايماً جوّه الـAngular zone) */
  private runRefresh(): void {
    if (this.refreshInFlight) {
      this.refreshQueued = true;
      return;
    }

    this.refreshInFlight = true;
    this.lastRefreshAt = Date.now();

    /**
     * ⚠️⚠️ ليش `of(null)` مش `EMPTY` في كل حتة؟
     *
     * `EMPTY` بيـ**complete من غير ما يبعت أي قيمة**، و`forkJoin`
     * بيقفل **فوراً** لما أي source يقفل فاضي:
     *   - `refreshCompleted$` عمره ما كانت بتبعت → الـdropdown المفتوح
     *     ماكانش بيتحدّث خالص (كان شغال是靠 الـpolling بالصدفة).
     *   - والأخطر: `refreshInFlight` كان بيفضل `true` **للأبد**
     *     (لأن الـsubscribe بياخد `complete` مش `error`)، فأي خطأ
     *     واحد في الشبكة كان بيقتل التحديث التلقائي للأبد.
     *
     * `of(null)` بيبعت قيمة وبيقفل → `forkJoin` بيبعت مرة واحدة دايماً.
     */
    const unread$ = this.service
      .getUnreadCount()
      .pipe(
        tap((res) => {
          const count = typeof res?.count === 'number' ? res.count : 0;
          this.unreadCountSubject.next(count);
        }),
        catchError(() => of(null))
      );

    const list$ = this.listLoaded
      ? this.service
          .getNotifications({ page: 1, limit: this.loadedLimit || 20 })
          .pipe(
            tap((res) => {
              const list = res?.data ?? [];
              this.notificationsSubject.next(list);
              this.total = res?.total ?? list.length;
              this.page = res?.page ?? 1;
              this.pages = res?.pages ?? 1;
            }),
            catchError(() => of(null))
          )
      : of(null);

    forkJoin([unread$, list$])
      .pipe(
        takeUntil(this.destroy$),
        /**
         * ✅ `finalize` عشان نضمن إن `refreshInFlight` يرجع `false`
         *    في **كل** الحالات (نجاح / خطأ / فشل شبكة / destroy).
         *    ونتعامل مع الـqueue جوّهها عشان مافيش سباق:
         *    لو عملنا `refresh()` جوه `next` قبل ما `finalize` يشتغل،
         *    `finalize` كان هيصفّر الـflag وانت داخل refresh جديد.
         */
        finalize(() => {
          this.refreshInFlight = false;

          // ✅ إشارات جت وقت ما كان شغال → refresh واحد بس بعدها
          if (this.refreshQueued) {
            this.refreshQueued = false;
            this.refresh();
            return;
          }

          this.refreshCompletedSubject.next();
        })
      )
      .subscribe({
        next: () => {
          /* القيم اتحدّثت جوه الـtap — مافيش شغل هنا */
        },
        error: () => {
          /* صامت — `finalize` فوق هي resetting بكل الأحوال */
        },
      });
  }

  /**
   * ✅ Firebase `onMessage` بيندهى هنا.
   *
   * ⚠️ ترتيب الباك: `Notification.create()` بيخلص **قبل** ما يبعت
   *    الـpush، فمافيش race condition. بس بنمهل 300ms زيادة كـmargin
   *    (الـread replica لو موجود) — أرخص من إن الـrefresh يسبق الحفظ.
   *
   * ⚠️ بنعمل refresh وبس — **مش** بنعمل Notification في الفرونت.
   *    MongoDB هي اللي بتعملها، وإحنا بنجيب البيانات تاني.
   */
  notifyPushReceived(): void {
    timer(300).pipe(takeUntil(this.destroy$)).subscribe(() => this.refresh());
  }

  /**
   * ✅ تشغيل التحديث التلقائي — مرة واحدة بس لكل عمر الـapp.
   *
   * بتتنادى من أول component محتاج notifications (الجرس في الـnavbar)،
   * فمحدش يعمل requests وأنا لسه على صفحة الـsign-in.
   *
   * 3 إشارات بتسبب refresh:
   *  1) فتح الموقع / Login
   *  2) Firebase onMessage
   *  3) رجوع المستخدم للـtab (visibilitychange / focus)
   */
  enableLiveUpdates(): void {
    if (this.liveUpdatesEnabled) return;
    this.liveUpdatesEnabled = true;

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.onVisibilityChange);
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('focus', this.onWindowFocus);
    }

    // ✅ fallback اختياري كـsafety net لو الـpush ماوصلش
    //    (مثلاً المستخدم مش مفعّل Firebase أصلاً)
    this.startPolling();
  }

  /**
   * ✅ رجوع المستخدم للـtab.
   * بنعمل throttle بسيط لأن `visibilitychange` و`focus` بيطلعوا
   * مع بعض في نفس اللحظة — من غيره هيبقى عندنا requestين.
   */
  private onVisibilityChange = (): void => {
    if (typeof document !== 'undefined' && document.visibilityState !== 'visible') {
      return;
    }
    this.refreshOnReturn();
  };

  private onWindowFocus = (): void => this.refreshOnReturn();

  private refreshOnReturn(): void {
    // ✅ نسيب أي refresh حصل في آخر ثانية — البيانات حديثة أصلاً
    if (Date.now() - this.lastRefreshAt < 1_000) return;
    this.refresh();
  }

  /* ------------------------------ Polling ----------------------------- */

  /**
   * ✅ Polling بسيط كل 60 ثانية (fallback اختياري).
   * - `timer(60_000, 60_000)` بيبدأ بعد دقيقة (مش فورًا)
   * - `switchMap` بيمنع تداخل الطلبات
   * - **subscription واحدة بس** (بتتحفظ في `pollingSub`)
   * - بيتخطّى لو الـdocument مخفي (مفيش requests ل pointless)
   * - بيقف بالكامل في `stopPolling()` بـunsubscribe حقيقي
   */
  startPolling(intervalMs = 60_000): void {
    if (this.pollingSub) return;

    this.pollingSub = timer(intervalMs, intervalMs)
      .pipe(
        switchMap(() => {
          // ✅ متسألمش لو الـtab مخفي — مفيش طلبات ل pointless
          if (typeof document !== 'undefined' && document.hidden) {
            return EMPTY;
          }
          return this.service.getUnreadCount().pipe(catchError(() => EMPTY));
        }),
        takeUntil(this.destroy$)
      )
      .subscribe({
        next: (res) => {
          const count = (res as { count?: number })?.count;
          if (typeof count === 'number') {
            this.unreadCountSubject.next(count);
          }
        },
        error: () => {
          /* صامت — polling لازم مايعملش spam */
        },
      });
  }

  /** ✅ بيوقف الـpolling — بـunsubscribe **حقيقي** (مش boolean) */
  stopPolling(): void {
    this.pollingSub?.unsubscribe();
    this.pollingSub = null;
  }

  /**
   * ✅ إيقاف نهائي (service بيموت مع الـapp).
   * بيقفل الـsubjects عشان مافيش leak.
   */
  destroy(): void {
    this.stopPolling();

    // ✅ تنظيف الـDOM listeners (مافيش memory leak)
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.onVisibilityChange);
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('focus', this.onWindowFocus);
    }
    this.liveUpdatesEnabled = false;

    this.destroy$.next();
    this.destroy$.complete();
    this.notificationsSubject.complete();
    this.unreadCountSubject.complete();
    this.refreshCompletedSubject.complete();
  }
}
