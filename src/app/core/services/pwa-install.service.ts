import { Injectable, NgZone, OnDestroy } from '@angular/core';
import { BehaviorSubject, Observable } from 'rxjs';

/**
 * الحد الأدنى من واجهة `beforeinstallprompt` التي نستخدمها.
 * لا يوجد تعريف رسمي في `lib.dom`، لذا نعرّفه هنا.
 * ملاحظة: لا يوجد أي cast لـ`any` — يزيل الـevent الـprompt
 * الافتراضي من المتصفح، والقرار النهائي يبقى للمستخدم.
 */
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  readonly userChoice: Promise<{
    outcome: 'accepted' | 'dismissed';
    platform: string;
  }>;
}

export type InstallOutcome = 'accepted' | 'dismissed' | 'unavailable';

/**
 * ✅ PWA Install
 * ===================================================================
 * الهدف: يكشف زر "تثبيت التطبيق" وتستدعي **نفس** الـnative prompt
 * الخاص بالمتصفح (Chrome install prompt) — من غير modal مخصص،
 * ودون فتح Chrome menu.
 *
 * ⚠️ لماذا logic في Service وليس في الـcomponent؟
 *   - يتولّد الـcomponent ويموت مع التنقّل، والـ`beforeinstallprompt`
 *     قد يُطلق في أي وقت (حتى وهو في صفحة أخرى).
 *     إن سمعنا عليه في الـcomponent كان ممكن أن نضيع الـevent.
 *   - الـService root يبقى شغّال طوال عمر التطبيق فيرى الـevent
 *     أول ما يطلع.
 *
 * ⚠️ لا يوجد أي تعديل على:
 *   الـService Worker، Firebase Messaging، الـNotifications،
 *   الـRouting، الـAuthentication، أو الـmanifest.
 *   نحن تستخدم الموجود وتتحدث معه فقط.
 */
@Injectable({ providedIn: 'root' })
export class PwaInstallService implements OnDestroy {
  /** الـevent المحفوظ حتى أن يضغط المستخدم الزر */
  private deferredPrompt: BeforeInstallPromptEvent | null = null;

  /**
   * ✅ هل نقدّم الزرُ؟
   * `true` فقط إذا أرسل المتصفح فعلًا `beforeinstallprompt`
   * والتطبيقغير مثبّت بالفعل.
   */
  private readonly availableSubject = new BehaviorSubject<boolean>(false);
  readonly available$: Observable<boolean> = this.availableSubject
    .asObservable();

  constructor(private zone: NgZone) {
    // ⚠️ يُطلق الـevent خارج Angular zone، فالـ`zone.run()`
    //    ضروري لكي تعمل change detection ويظهر الزر.
    window.addEventListener(
      'beforeinstallprompt',
      this.onBeforeInstallPrompt as EventListener
    );
    window.addEventListener('appinstalled', this.onAppInstalled);

    this.refreshAvailability();
  }

  ngOnDestroy(): void {
    window.removeEventListener(
      'beforeinstallprompt',
      this.onBeforeInstallPrompt as EventListener
    );
    window.removeEventListener('appinstalled', this.onAppInstalled);
    // root service لا يتم destroy فعليًا أبدًا، لكن التنضيف صحيح على أي حال
    this.deferredPrompt = null;
  }

  /* --------------------------- Browser events -------------------------- */

  private onBeforeInstallPrompt = (event: Event): void => {
    // ✅ منع الـprompt الافتراضي الخاص بالمتصفح، لكي يُعطى للزر فقط
    event.preventDefault();
    this.deferredPrompt = event as BeforeInstallPromptEvent;

    this.zone.run(() => this.refreshAvailability());
  };

  private onAppInstalled = (): void => {
    // ✅ تم التثبيت → نظيف الحالة ونُخفي الزر
    this.deferredPrompt = null;
    this.zone.run(() => this.refreshAvailability());
  };

  /* ------------------------------- Install ------------------------------ */

  /**
   * ✅ يستدعي الـnative install prompt الخاصة بالمتصفح.
   *
   * @returns `accepted` / `dismissed` / `unavailable`
   */
  async install(): Promise<InstallOutcome> {
    const deferred = this.deferredPrompt;

    // ✅ لا prompt متاح → لا تنقّل، ومن غير error
    if (!deferred) return 'unavailable';

    // ⚠️ نمسح **قبل** الـprompt عن قصد:
    //    يُست consume الـevent مرة واحدة فقط، ولا يمكننا عرضه
    //    ثانية لنفس الـprompt (مهما إذا ضغط المستخدم مرتين سريعًا).
    this.deferredPrompt = null;
    this.zone.run(() => this.refreshAvailability());

    try {
      await deferred.prompt();
      const choice = await deferred.userChoice;
      return choice.outcome === 'accepted' ? 'accepted' : 'dismissed';
    } catch {
      // المتصفح رفض (أو Promise اتتصف rejecting) — من غير crash
      return 'unavailable';
    }
  }

  /* ------------------------------- Helpers ------------------------------ */

  /** ✅ التطبيق شغال بالفعل كـPWA مثبّت؟ (Android/desktop + iOS) */
  private isStandalone(): boolean {
    const iosStandalone =
      (window.navigator as Navigator & { standalone?: boolean }).standalone ===
      true;
    const displayModeStandalone =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(display-mode: standalone)').matches;

    return iosStandalone || displayModeStandalone;
  }

  /** ✅ recalc: يظهر الزر فقط إذا وُجد prompt والتطبيق غير مثبّت */
  private refreshAvailability(): void {
    const canShow = this.deferredPrompt !== null && !this.isStandalone();
    if (this.availableSubject.value !== canShow) {
      this.availableSubject.next(canShow);
    }
  }
}
