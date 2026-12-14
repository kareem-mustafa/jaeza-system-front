import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';

// import { FirebaseMessagingService } from './firebase-messaging.service'; // Firebase مُعطّل

/**
 * مصدر واحد لحالة تفعيل/إيقاف الإشعارات — مشترك بين
 * زر الـnavbar وزر صفحة الملف الشخصي فالاتنان يعكسان نفس الحالة.
 *
 * ⚠️ لا نعتمد على `Notification.permission` وحده لأن المتصفح يبقيه
 *    `granted` حتى بعد حذف الـtoken (لا يمكن سحبه برمجيًا)، لذا
 *    نحفظ الحالة الصريحة في localStorage ونصحّحها بإذن المتصفح.
 */
@Injectable({
  providedIn: 'root',
})
export class NotificationToggleService {
  private static readonly STORAGE_KEY = 'notificationsEnabled';

  private readonly enabledSubject = new BehaviorSubject<boolean>(this.readState());
  private readonly togglingSubject = new BehaviorSubject<boolean>(false);

  /** الحالة الحالية للإشعارات (مفعّلة؟) */
  readonly notificationsEnabled$ = this.enabledSubject.asObservable();

  /** هل توجد عملية تفعيل/إيقاف جارية؟ */
  readonly isToggling$ = this.togglingSubject.asObservable();

  // Firebase مُعطّل: لا injection لخدمة Firebase
  constructor() {}

  get notificationsSupported(): boolean {
    return typeof Notification !== 'undefined';
  }

  get notificationsEnabled(): boolean {
    return this.enabledSubject.value;
  }

  get isToggling(): boolean {
    return this.togglingSubject.value;
  }

  /** إعادة المزامنة مع الحالة المحفوظة (تُستدعى عند فتح صفحة فيها زر إشعارات) */
  refresh(): void {
    this.enabledSubject.next(this.readState());
  }

  /**
   * تفعيل/إيقاف الإشعارات — ينفّذ العملية ويحدّث الحالة المشتركة،
   * ويعيد `true` عند النجاح.
   */
  async toggle(): Promise<boolean> {
    if (this.togglingSubject.value) return false;

    this.togglingSubject.next(true);

    let success: boolean;

    try {
      if (this.enabledSubject.value) {
        // ===== إيقاف =====
        // success = await this.firebaseMessaging.disableNotifications(); // Firebase مُعطّل
        success = false;
        if (success) this.saveState(false);
      } else {
        // ===== تفعيل =====
        // success = await this.firebaseMessaging.requestPermission(); // Firebase مُعطّل
        success = false;
        if (success) this.saveState(true);
      }
    } finally {
      this.enabledSubject.next(this.readState());
      this.togglingSubject.next(false);
    }

    return success;
  }

  /**
   * الحالة المحفوظة تصحّح بإذن المتصفح:
   * - محفوظ "مفعّلة" لكن المتصفح سحب الإذن ⇒ تعتبر موقفة.
   * - لا يوجد شيء محفوظ ⇒ نبدأ من إذن المتصفح (سلوك قديم متوافق).
   */
  private readState(): boolean {
    if (!this.notificationsSupported) return false;

    try {
      const saved = localStorage.getItem(NotificationToggleService.STORAGE_KEY);

      if (saved === '1') return Notification.permission === 'granted';
      if (saved === '0') return false;
    } catch {
      // localStorage قد يكون محجوبًا (وضع التصفح الخاص) — نتجاهل ونقرأ من المتصفح
    }

    return Notification.permission === 'granted';
  }

  private saveState(enabled: boolean): void {
    try {
      localStorage.setItem(
        NotificationToggleService.STORAGE_KEY,
        enabled ? '1' : '0'
      );
    } catch {
      // لا يكسر العملية الأصلية
    }
  }
}
