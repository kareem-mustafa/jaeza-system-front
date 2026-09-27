import { Injectable, NgZone, OnDestroy } from '@angular/core';
import { BehaviorSubject, Observable } from 'rxjs';

/**
 * الحد الأدنى من واجهة `beforeinstallprompt` اللي بنستخدمه.
 * مافيش تعريف رسمي في `lib.dom`، فبنعرّفه هنا.
 * ملاحظة: مافيش أي cast لـ`any` — الـevent بيشيل الـprompt
 * الافتراضي من المتصفح، والdecision النهائي بيتبقى للمستخدم.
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
 * الهدف: زر "تثبيت التطبيق" بيستدعي **نفس** الـnative prompt
 * بتاع المتصفح (Chrome install prompt) — من غير modal مخصص،
 * ومن غير ما نفتح Chrome menu.
 *
 * ⚠️ ليه logic في Service مش في الـcomponent؟
 *   - الـcomponent بيتولّد ويموت مع التنقّل، والـ`beforeinstallprompt`
 *     ممكن يت firing في أي وقت (حتّى وهو في صفحة تانية).
 *     لو سمعنا عليه في الـcomponent كان ممكن نضيع الـevent.
 *   - الـService root بيفضل شغّال طول عمر التطبيق فبيشوف الـevent
 *     أول ما يطلع.
 *
 * ⚠️ مافيش أي تعديل على:
 *   الـService Worker، Firebase Messaging، الـNotifications،
 *   الـRouting، الـAuthentication، أو الـmanifest.
 *   إحنا بنستخدم اللي موجود وبنتكلم معاه بس.
 */
@Injectable({ providedIn: 'root' })
export class PwaInstallService implements OnDestroy {
  /** الـevent المحفوظ لحد ما المستخدم يضغط الزر */
  private deferredPrompt: BeforeInstallPromptEvent | null = null;

  /**
   * ✅ هل نقدر نعرض الزر؟
   * `true` بس لو المتصفح فعلاً بعت `beforeinstallprompt`
   * والتطبيق مش مثبّت بالفعل.
   */
  private readonly availableSubject = new BehaviorSubject<boolean>(false);
  readonly available$: Observable<boolean> = this.availableSubject
    .asObservable();

  constructor(private zone: NgZone) {
    // ⚠️ الـevent بيت firing برّه Angular zone، فالـ`zone.run()`
    //    ضروري عشان change detection تشتغل ويظهر الزر.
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
    // root service عمره ما يتم destroy فعليًا، بس التنضيف صح على أي حال
    this.deferredPrompt = null;
  }

  /* --------------------------- Browser events -------------------------- */

  private onBeforeInstallPrompt = (event: Event): void => {
    // ✅ منع الـprompt الافتراضي بتاع المتصفح، عشان يتدى للزر بس
    event.preventDefault();
    this.deferredPrompt = event as BeforeInstallPromptEvent;

    this.zone.run(() => this.refreshAvailability());
  };

  private onAppInstalled = (): void => {
    // ✅ اتثبّت → نضّينا ونخبّي الزر
    this.deferredPrompt = null;
    this.zone.run(() => this.refreshAvailability());
  };

  /* ------------------------------- Install ------------------------------ */

  /**
   * ✅ بيستدعي الـnative install prompt بتاع المتصفح.
   *
   * @returns `accepted` / `dismissed` / `unavailable`
   */
  async install(): Promise<InstallOutcome> {
    const deferred = this.deferredPrompt;

    // ✅ مافيش prompt متاح → مافيش تنقّل، ومن غير error
    if (!deferred) return 'unavailable';

    // ⚠️ بنمسح **قبل** الـprompt عن قصد:
    //    الـevent بيت consume مرة واحدة بس، ومينفعش نعرضه
    //    تاني لنفس الـprompt (مهم لو المستخدم ضغط مرتين بسرعة).
    this.deferredPrompt = null;
    this.zone.run(() => this.refreshAvailability());

    try {
      await deferred.prompt();
      const choice = await deferred.userChoice;
      return choice.outcome === 'accepted' ? 'accepted' : 'dismissed';
    } catch {
      // المتصفح رفض (أو Promise ات rejecting) — من غير crash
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

  /** ✅ ن recalc: الزر يظهر بس لو في prompt والتطبيق مش مثبّت */
  private refreshAvailability(): void {
    const canShow = this.deferredPrompt !== null && !this.isStandalone();
    if (this.availableSubject.value !== canShow) {
      this.availableSubject.next(canShow);
    }
  }
}
