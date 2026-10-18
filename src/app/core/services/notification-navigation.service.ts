import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';

import { NotificationService } from './notification.service';
import { AuthService } from './auth.service';
import { PrizeKindResolver } from './prize-kind-resolver.service';
import {
  normalizeNotificationLink,
  toPathOnly,
} from '../utils/notification-link';
import {
  RoutableNotification,
  resolveApplicationNotificationRoute,
} from '../utils/application-notification-route';
import { PrizeKind } from '../utils/prize-kind';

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
 * ⚠️ **إعادة توجيه إشعارات الطلبات**:
 * الباك بيبعت `link` واحد لكل مساري التطبيق، وكود الـSuperiority
 * فيه منسوخ من كود النشر العلمي (مثلاً المحكّم بياخد
 * `admin/applications/<id>` → 403 عند الضغط).
 * فقبل ما ننتقل بنصحّح المسار حسب (نوع الجائزة + دور المستخدم)
 * في `resolveApplicationNotificationRoute`.
 * الإشعارات التانية (إilih جائزة، شكوى…) بتفضل زي ما هي.
 */
@Injectable({ providedIn: 'root' })
export class NotificationNavigationService {
  private readonly auth = inject(AuthService);
  private readonly prizeKinds = inject(PrizeKindResolver);

  constructor(
    private router: Router,
    private toast: NotificationService
  ) {}

  /**
   * ✅ ينقّل لـ`notification.link`.
   *
   * @param link القيمة الخام من الـNotification.
   * @param notification الإشعار كامل (اختياري) — لو موجود بنصلّح
   *        مسار إشعارات الطلبات حسب نوع الجائزة والدور.
   * @returns `true` لو اتعمل تنقّل (أو المستخدم واصل هناك أصلاً).
   */
  open(link: unknown, notification?: RoutableNotification | null): boolean {
    const normalized = normalizeNotificationLink(link);

    // ✅ مافيش link / فاضي / خارجي → مافيش تنقّل، ومن غير error
    if (!normalized) return false;

    // ⚠️ إشعارات الطلبات محتاجة correction قبل التنقّل (شوف الـdoc فوق)
    this.navigateApplicationNotification(normalized, notification);
    return true;
  }

  /**
   * ✅ لو الإشعار متعلق بطلب، نحلّ نوع الجائزة ونبني المسار الصح.
   *
   * ⚠️ لو مش إشعار طلب، أو الـresolver فشل (network)، بنستخدم
   *    الـlink الأصلي زي ما هو — مافيش تغيير في السلوك القديم.
   */
  private navigateApplicationNotification(
    fallback: string,
    notification?: RoutableNotification | null,
  ): void {
    const awardId = notification?.awardId;

    // مافيش `awardId` → مش هينفع نعرف نوع الجائزة → الـlink الأصلي
    if (!awardId) {
      this.navigate(fallback);
      return;
    }

    this.prizeKinds
      .isSuperiorityAward$(awardId)
      .subscribe((isSuperiority) => {
        // ⚠️ `null` = مش متأكد (error/مفيش award) → نفضل بالـlink الأصلي
        const prizeKind: PrizeKind | null =
          isSuperiority === null ? null : isSuperiority ? 'superiority' : 'scientific-publishing';

        const route = resolveApplicationNotificationRoute(
          notification,
          prizeKind,
          this.auth.getCurrentUser()?.role ?? null,
          fallback,
        );

        this.navigate(route ?? fallback);
      });
  }

  /** ✅ التنقّل الفعلي + إبلاغ المستخدم لو فشل. */
  private navigate(target: string): void {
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
