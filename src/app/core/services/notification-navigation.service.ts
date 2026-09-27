import { Injectable } from '@angular/core';
import { Router } from '@angular/router';

import { NotificationService } from './notification.service';
import {
  normalizeNotificationLink,
  toPathOnly,
} from '../utils/notification-link';

/**
 * ✅ Notification link navigation
 * -----------------------------------------------------------------
 * الغرض: navig واحد متاح للـdropdown وللصفحة، بدل ما كل واحد يعمل
 * `router.navigateByUrl(n.link)` لوحده.
 *
 * ⚠️ ليه ده مهم؟ `navigateByUrl()` بترجع Promise:
 *    - `true`  → اتنقّل
 *    - `false` → مافيش route مطابق (الـwildcard بيوديه `/sign-in`)
 *                OR المستخدم أصلاً واصل على نفس الـURL
 *    - reject  → guard رفض التنقّل
 *
 *    الكود القديم كان بيناديها وبيتجاهل النتيجة، فأي فشل كان
 *    بيتم بصمت: الدروب‌داون بيبقفل والـuser بيحس إن "مافيش حاجة حصلت".
 *
 * ⚠️ مافيش hard-code لأي route ولا mapping لـnotificationType —
 *    الـ`notification.link` هو المصدر الوحيد، والقرار للـRouter.
 */
@Injectable({ providedIn: 'root' })
export class NotificationNavigationService {
  constructor(
    private router: Router,
    private toast: NotificationService
  ) {}

  /**
   * ✅ ينقّل لـ`notification.link`.
   *
   * @param link القيمة الخام من الـNotification.
   * @returns `true` لو اتعمل تنقّل (أو المستخدم واصل هناك أصلاً).
   */
  open(link: unknown): boolean {
    const target = normalizeNotificationLink(link);

    // ✅ مافيش link / فاضي / خارجي → مافيش تنقّل، ومن غير error
    if (!target) return false;

    this.router.navigateByUrl(target).then(
      (navigated: boolean) => {
        if (navigated) return;

        // `false` هنا محتمل يكون سببين:
        //  1) المستخدم واصل على نفس الـURL — مش خطأ، متقولش حاجة.
        //  2) مافيش route — الـ`path: '**'` وشّه المستخدم على `/sign-in`.
        if (this.isAlreadyOn(target)) return;

        this.reportUnavailable(target);
      },
      () => {
        // guard رفض (أو خطأ في الـparsing) — من غير reload ومن غير crash
        this.reportUnavailable(target);
      }
    );

    return true;
  }

  /** ✅ هل الـrouter واصل فعلاً على نفس المسار؟ */
  private isAlreadyOn(target: string): boolean {
    return toPathOnly(this.router.url) === toPathOnly(target);
  }

  /** ✅ لازم المستخدم يعرف، بدل ما التنقّل يختفي بصمت */
  private reportUnavailable(target: string): void {
    this.toast.showWarning(
      `الصفحة "${toPathOnly(target)}" غير متاحة حالياً.`,
      'تعذّر فتح الإشعار'
    );
  }
}
