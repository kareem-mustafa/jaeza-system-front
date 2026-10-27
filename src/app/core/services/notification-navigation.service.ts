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
 * الغرض: navig واحد متاح للـdropdown وللصفحة، بدلًا من أن يعمل كلٌّ منهما
 * `router.navigateByUrl(n.link)` وحده.
 *
 * ⚠️ لماذا هذا مهم؟ تعيد `navigateByUrl()` Promise:
 *    - `true`  → تم التنقّل
 *    - `false` → لا route مطابق (يوصل الـwildcard المستخدم إلى `/sign-in`)
 *                أو المستخدم أصلًا واصل على نفس الـURL
 *    - reject  → رفض guard التنقّل
 *
 *    كان الكود القديم يستدعيها ويتجاهل النتيجة، فكان أي فشل
 *    يتم بصمت: الدروب‌داون يُغلق والـuser يحسّ إن "لا شيئًا حدث".
 *
 * ⚠️ **إعادة توجيه إشعارات الطلبات**:
 * الباك يبعث `link` واحد لكل مساري التطبيق، وكود الـSuperiority
 * فيه منسوخ من كود النشر العلمي (مثلاً المحكّم يستلم
 * `admin/applications/<id>` → 403 عند الضغط).
 * فقبل أن ننتقل نصحّح المسار حسب (نوع الجائزة + دور المستخدم)
 * في `resolveApplicationNotificationRoute`.
 * الإشعارات الأخرى (تتعلق بجائزة، شكوى…) تبقى كما هي.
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
   * @param notification الإشعار كامل (اختياري) — إن كان موجودًا نصحّح
   *        مسار إشعارات الطلبات حسب نوع الجائزة والدور.
   * @returns `true` إذا تم التنقّل (أو أن المستخدم واصل هناك أصلًا).
   */
  open(link: unknown, notification?: RoutableNotification | null): boolean {
    const normalized = normalizeNotificationLink(link);

    // ✅ لا link / فارغ / خارجي → لا تنقّل، ومن غير error
    if (!normalized) return false;

    // ⚠️ إشعارات الطلبات تحتاج إلى correction قبل التنقّل (راجع الـdoc فوق)
    this.navigateApplicationNotification(normalized, notification);
    return true;
  }

  /**
   * ✅ إذا كان الإشعار متعلقًا بطلب، نحلّ نوع الجائزة ونبني المسار الصحيح.
   *
   * ⚠️ إذا لم يكن إشعار طلب، أو فشل الـresolver (network)، نستخدم
   *    الـlink الأصلي كما هو — لا تغيير في السلوك القديم.
   */
  private navigateApplicationNotification(
    fallback: string,
    notification?: RoutableNotification | null,
  ): void {
    const awardId = notification?.awardId;

    // لا `awardId` → لا يمكن معرفة نوع الجائزة → الـlink الأصلي
    if (!awardId) {
      this.navigate(fallback);
      return;
    }

    this.prizeKinds
      .isSuperiorityAward$(awardId)
      .subscribe((isSuperiority) => {
        // ⚠️ `null` = غير متأكد (error / لا award) → تبقى الـlink الأصلية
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

  /** ✅ التنقّل الفعلي + إبلاغ المستخدم إذا فشل. */
  private navigate(target: string): void {
    this.router.navigateByUrl(target).then(
      (navigated: boolean) => {
        if (navigated) return;

        // `false` هنا يمكن أن يكون لسببين:
        //  1) المستخدم واصل إلى نفس الـURL — إنها مع الأخطاء، فلا نقول شيئًا.
        //  2) لا route — الـ`path: '**'` يودّي المستخدم إلى `/sign-in`.
        if (this.isAlreadyOn(target)) return;

        this.reportUnavailable(target);
      },
      () => {
        // guard رفض (أو خطأ في الـparsing) — من غير reload ومن غير crash
        this.reportUnavailable(target);
      }
    );
  }

  /** ✅ هل وصلنا الـrouter فعليًا على نفس المسار؟ */
  private isAlreadyOn(target: string): boolean {
    return toPathOnly(this.router.url) === toPathOnly(target);
  }

  /** ✅ يجب أن يعرف المستخدم، بدلًا من أن يختفي التنقّل بصمت */
  private reportUnavailable(target: string): void {
    this.toast.showWarning(
      `الصفحة "${toPathOnly(target)}" غير متاحة حالياً.`,
      'تعذّر فتح الإشعار'
    );
  }
}
