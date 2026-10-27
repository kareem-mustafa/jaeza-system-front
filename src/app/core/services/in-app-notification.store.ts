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
 * تمَّت قراءتها فقط، ولا ننشئ أي Notification جديدة.
 *
 * يخدم الـbell والصفحة من نفس الـstate حتى لا يمتلك أحد
 * request المكرر، ويبقى الـbadge متزامنًا في كل مكان.
 *
 * ⚠️ الـpolling:
 *  - يبدأ صفرًا (غير مفعّل) حتى تطلب الـbell/page البيانات
 *  - 60 ثانية بين كل طلب
 *  - يتوقف بالكامل في `stopPolling()` (كلاهما يأخذ destroy$)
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
   * ✅ "تمّ تحديث البيانات" — المكوّنات التي لديها list محلي
   * (الـdropdown) تستمع عليه حتى تتحدث إن كانت معروضة.
   *
   * ⚠️ صفحة `/notifications` لا تحتاج أن تسمع — إنها مشتركة متزامنة على
   *    `notifications$` فيحدّثها الـstore من تلقاء نفسها.
   */
  private readonly refreshCompletedSubject = new Subject<void>();
  readonly refreshCompleted$ = this.refreshCompletedSubject.asObservable();

  /** ✅ هل تم تحميل الـlist قبل ذلك؟ (كي لا يمسح `refresh()` الـpagination) */
  private listLoaded = false;

  /** ✅ كم عنصرًا تم تحميله فعليًا — يُحفظ فيعيد `refresh()` نفس العدد */
  private loadedLimit = 0;

  /** ✅ منع تداخل الطلبات + تجميع الإشارات التي وردت خلالها */
  private refreshInFlight = false;
  private refreshQueued = false;

  /** ✅ وقت آخر عملية refresh (throttle بسيط ضد التكرار focus+visibility) */
  private lastRefreshAt = 0;

  /** ✅ هل الربط الحي مفعّل؟ (يبدأ من أول component يحتاج notifications) */
  private liveUpdatesEnabled = false;

  /**
   * ✅ اشتراك واحدة فقط للـpolling — لا يوجد timer متروك.
   *
   * ⚠️ كان Bug موجود سابقًا: `stopPolling()` كان يصفّر boolean
   *    من غير أن يلغي الـtimer. النتيجة: كل ما المستخدم يدخل صفحة
   *    الإشعارات ويعود، فإن polling جديد يضاف → أكثر من interval
   *    يعمل في نفس الوقت + requests مكررة.
   */
  private pollingSub: Subscription | null = null;

  /* ✅ Pagination state — تستخدمها صفحة /notifications */
  total = 0;
  page = 1;
  pages = 1;

  /** ✅ توجد إشعارات لم تُجلب بعد؟ (للـ"تحميل المزيد") */
  get hasMore(): boolean {
    return this.page < this.pages;
  }

  /** ✅ كم عنصرًا معروضًا حاليًا (الـpagination محفوظة) */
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
   * ⚠️ مهم جدًا: يُحسب الـbadge **ليس** من الـlist الموجودة هنا، لأن
   * الـlist paginated. إذا وجدنا في 27 إشعارًا 9 غير مقروءة وحدّدنا limit=5،
   * فالـbadge سيكون خاطئًا. مصدر الـbadge الحقيقي هو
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
          /* ✅ لا يوجد toast — يتولى GlobalErrorInterceptor المهمة.
             نترك الـstate كما هو بدلًا من مسح البيانات. */
        },
      });
  }

  /**
   * ✅ "تحميل المزيد" — يمتد الـlist بدلًا من استبداله.
   * نفس الـAPI، ولكن append بدلًا من replace.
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
          /* صامت — مثل الـload */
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
   * optimistic update: نحدّث الـUI فورًا (إنقاص الـbadge فورًا) ونتراجع
   *    عن الطلب إذا فشل الـPATCH — حتى لا يحس المستخدم بأي تأخير.
   *
   * ⚠️ الـstore هو **مالك الـbadge**، والـlist ليست شرطًا أن تكون فيه.
   * الـdropdown لديه list محلي (آخر 5) والصفحة لديها list
   * paginated، فالـid القادم منهما قد لا يكون موجودًا في
   * `notificationsSubject` — لذا لا يمكن الرجوع على أساس وجوده.
   */
  markAsSeen(id: string): void {
    const previousList = this.notificationsSubject.value;
    const previousUnread = this.unreadCountSubject.value;
    const target = previousList.find((n) => n._id === id);

    // ✅ الرجوع فقط إذا كان الإشعار موجودًا في الـlist وعليه seen=true
    if (target && target.seen) return;

    // 1) الـbadge يقل فوراً
    this.unreadCountSubject.next(Math.max(0, previousUnread - 1));

    // 2) إذا كان الإشعار في الـlist نحدّثه (best-effort — قد لا يكون موجودًا)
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
          /* ✅ تم — الـUI قد حُدّث */
        },
        error: () => {
          /* ⚠️ أعد الحالة القديمة إذا فشل الـPATCH */
          this.unreadCountSubject.next(previousUnread);
          this.notificationsSubject.next(previousList);
        },
      });
  }

  /**
   * ✅ تعليم الكل كمقروء — تحديث محلي كامل بدون reload.
   *
   * ⚠️ نفس الملاحظة: لا يوجد early-return على الـlist، لأن
   * الـdropdown list محلي و قد يكون الـstore list فارغًا.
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
   * ⚠️ لماذا `EMPTY` وليس `[]`؟ الـRxJS المستخدم 7 يحتاج Observable فعلي
   *    في `switchMap` — كان `[]` يطلّع error.
   *
   * السلوك:
   *  - الـunread-count **دائمًا** يُجلب (هو مصدر الـbadge الوحيد).
   *  - الـlist يُجلب **فقط إذا** كان قد تم تحميله قبل ذلك — لكي لا
   *    نمسح الـpagination الخاصة بصفحة `/notifications`.
   *  - إذا وردت إشارة والأخرى لا تزال تعمل، فنعمل **refresh واحد** بعدها
   *    (تجميع) بدلًا من إطلاق requests متلاصقة.
   */
  refresh(): void {
    /**
     * ⚠️⚠️ يجب أن يبقى الـrefresh **داخل Angular zone** دائمًا.
     *
     * المصدر الحقيقي للإشارات خارج الـzone:
     *   - Firebase `onMessage` (callback الخاص بالـSDK)
     *   - `document.addEventListener('visibilitychange' | 'focus')`
     *   - `window.addEventListener('focus')`
     *
     * عندما ينتهي الكود خارج الـzone، يُحدَّث الـstate (الـbadge/الـlist)
     * بصورة صحيحة، ولكن **لا يحدث change detection** → يبقى الـDOM كما هو.
     * هذا بالضبط عرض "الإشعار وصل والـUI لم يتحدث".
     * (تأكدنا بالاختبار: قيمة `topAfter` في الـcomponent كانت صحيحة
     *  والـDOM لا يزال على القيمة القديمة + الـbadge 6 بدل 7.)
     */
    // ⚠️ في Angular 16 `isInAngularZone` static وليست instance method
    if (NgZone.isInAngularZone()) {
      this.runRefresh();
      return;
    }

    this.zone.run(() => this.runRefresh());
  }

  /** ✅ التنفيذ الفعلي للـrefresh (ودائمًا داخل الـAngular zone) */
  private runRefresh(): void {
    if (this.refreshInFlight) {
      this.refreshQueued = true;
      return;
    }

    this.refreshInFlight = true;
    this.lastRefreshAt = Date.now();

    /**
     * ⚠️⚠️ لماذا `of(null)` وليس `EMPTY` هنا؟
     *
     * `EMPTY` يـ**complete من دون أي قيمة**، فيُغلق `forkJoin`
     * **فورًا** عندما يغلق أي source فارغًا:
     *   - `refreshCompleted$` لم يكن يبعث أبدًا → الـdropdown المفتوح
     *     لم يكن يتحدّث إطلاقًا (واعتمدت الوظيفة على الـpolling بالصدفة).
     *   - والأخطر: كان يبقى `refreshInFlight` `true` **للأبد**
     *     (لأن أخذ الـsubscribe لـ`complete` وليس `error`)، فأي خطأ
     *     واحد في الشبكة كان يقتل التحديث التلقائي للأبد.
     *
     * `of(null)` يبعث قيمة ثم يُغلق → `forkJoin` يبعث مرة واحدة دائمًا.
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
         * ✅ `finalize` لكي نضمن أن يعود `refreshInFlight` إلى `false`
         *    في **كل** الحالات (نجاح / خطأ / فشل شبكة / destroy).
         *    ونتعامل مع الـqueue داخله لإلا حدث سباق:
         *    إذا نادينا `refresh()` داخل `next` قبل أن يعمل `finalize`،
         *    كان `finalize` سيصفّر الـflag وأنت داخل refresh جديد.
         */
        finalize(() => {
          this.refreshInFlight = false;

          // ✅ إشارات وردت وقتما لم يكن التحديث يعمل → refresh واحد بعدها فقط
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
          /* القيم حُدّثت داخل الـtap — لا عمل هنا */
        },
        error: () => {
          /* صامت — `finalize` فوق هي resetting بكل الأحوال */
        },
      });
  }

  /**
   * ✅ Firebase `onMessage` بيندهى هنا.
   *
   * ⚠️ ترتيب الباك: يكتمل `Notification.create()` **قبل** أن يبعث
   *    الـpush، فلا يوجد race condition. لكن نضيف 300ms زيادة كـmargin
   *    (الـread replica إن وجد) — أرخص من أن يسبق الـrefresh الحفظ.
   *
   * ⚠️ نعمل refresh فقط —و**لا** ننشئ Notification في الفرونت.
   *    MongoDB هي التي تقوم بها، ونجيب البيانات من جديد.
   */
  notifyPushReceived(): void {
    timer(300).pipe(takeUntil(this.destroy$)).subscribe(() => this.refresh());
  }

  /**
   * ✅ تشغيل التحديث التلقائي — مرة واحدة فقط على مدى عمر الـapp.
   *
   * تُستدعى من أول component يحتاج notifications (الجرس في الـnavbar)،
   * فلا يعمل أحد أي requests بينما أزال لي على صفحة الـsign-in.
   *
   * الإشارات ثلاثًا تتسبب في refresh:
   *  1) فتح الموقع / Login
   *  2) Firebase onMessage
   *  3) عودة المستخدم إلى الـtab (visibilitychange / focus)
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

    // ✅ fallback اختياري كـsafety net إذا لم يصل الـpush
    //    (مثلًا المستخدم لم يفعّل Firebase أصلًا)
    this.startPolling();
  }

  /**
   * نعمل throttle بسيط لأن `visibilitychange` و`focus` يُطلقان
   * معًا في نفس اللحظة — بدونهما سيكون لدينا requestان.
   */
  private onVisibilityChange = (): void => {
    if (typeof document !== 'undefined' && document.visibilityState !== 'visible') {
      return;
    }
    this.refreshOnReturn();
  };

  private onWindowFocus = (): void => this.refreshOnReturn();

  private refreshOnReturn(): void {
    // ✅ نتجاهل أي refresh حصل في آخر ثانية — البيانات حديثة أصلًا
    if (Date.now() - this.lastRefreshAt < 1_000) return;
    this.refresh();
  }

  /* ------------------------------ Polling ----------------------------- */

  /**
   * ✅ Polling بسيط كل 60 ثانية (fallback اختياري).
   * - يبدأ `timer(60_000, 60_000)` بعد دقيقة (ليس فورًا)
   * - يمنع `switchMap` من تداخل الطلبات
   * - **اشتراك واحدة فقط** (تُحفظ في `pollingSub`)
   * - يتجاهل إذا كان الـdocument مخفيًا (لا requests بلا معنى pointless)
   * - يتوقف بالكامل في `stopPolling()` بـunsubscribe حقيقي
   */
  startPolling(intervalMs = 60_000): void {
    if (this.pollingSub) return;

    this.pollingSub = timer(intervalMs, intervalMs)
      .pipe(
        switchMap(() => {
          // ✅ لا تسأل في حالة الـtab مخفيًا — لا طلبات بلا معنى pointless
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
          /* صامت — يجب ألا يثير polling نشرًا متكررًا spam */
        },
      });
  }

  /** ✅ يوقف الـpolling — عن طريق unsubscribe **حقيقي** (ليس boolean) */
  stopPolling(): void {
    this.pollingSub?.unsubscribe();
    this.pollingSub = null;
  }

  /**
   * ✅ إيقاف نهائي (الموت مع الخدمة).
   * يُغلق الـsubjects لكي لا يحدث leak.
   */
  destroy(): void {
    this.stopPolling();

    // ✅ تنظيف الـDOM listeners (لا memory leak)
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
