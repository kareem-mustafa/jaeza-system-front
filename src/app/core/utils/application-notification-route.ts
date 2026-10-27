import { PrizeKind } from './prize-kind';

/**
 * إشعارات الطلبات → المسار الصح حسب (نوع الجائزة + دور المستخدم)
 * ==================================================================
 * ...
 */

/** ✅ الـObjectId الخاص بالـMongo (24 حرف hex). */
const OBJECT_ID = /^[0-9a-f]{24}$/i;

/** ✅ أي notificationType متعلق بطلب جوائز. */
const APPLICATION_NOTIFICATION_TYPES = new Set([
  'JUDGES_ASSIGNED',
  'NEW_APPLICATION',
  'APPLICATION_ENTRY_ADDED',
  'APPLICATION_STATUS_CHANGED',
  'JOURNAL_ENTRY_STATUS_CHANGED',
]);

/** ✅ آخر ObjectId في الرابط = الـapplicationId. */
export const extractApplicationId = (path: string): string | null => {
  const segments = path.split('?')[0].split('#')[0].split('/').filter(Boolean);
  for (let i = segments.length - 1; i >= 0; i--) {
    if (OBJECT_ID.test(segments[i])) return segments[i];
  }
  return null;
};

/** ✅ الشكل المختصر للإشعار الذي نحتاجه هنا. */
export interface RoutableNotification {
  notificationType?: string | null;
  awardId?: string | null;
  link?: string | null;
}

/** ✅ هل هذا الإشعار متعلق بطلب جوائز (وليس اختيار جائزة/إشعار عام)؟ */
export const isApplicationNotification = (
  notification?: RoutableNotification | null
): boolean =>
  !!notification?.notificationType &&
  APPLICATION_NOTIFICATION_TYPES.has(String(notification.notificationType));

/**
 * ✅ المسارات المستخدمة لكل (نوع الجائزة + دور) — مصدر واحد للحقيقة.
 *
 * ملاحظة: لا يوجد route `:id` لتفاصيل applicant في أي من المسارين،
 * فنحوّله إلى `:id/edit` (الـform هو عرض المتقدم).
 */
const ROUTES: Record<
  PrizeKind,
  Record<'judge' | 'admin' | 'applicant', { list: string; detail: string }>
> = {
  superiority: {
    judge: {
      list: '/judge/superiority-applications',
      detail: '/judge/superiority-applications/:id',
    },
    admin: {
      list: '/admin/superiority-applications',
      detail: '/admin/superiority-applications/:id',
    },
    applicant: {
      list: '/applicant/superiority-applications',
      detail: '/applicant/superiority-applications/:id/edit',
    },
  },

  // ✅ قطاع التفوق الإنساني
  'superiority-human': {
    judge: {
      list: '/judge/superiority-human-applications',
      detail: '/judge/superiority-human-applications/:id',
    },
    admin: {
      list: '/admin/superiority-human-applications',
      detail: '/admin/superiority-human-applications/:id',
    },
    applicant: {
      list: '/applicant/superiority-human-applications',
      detail: '/applicant/superiority-human-applications/:id/edit',
    },
  },

  'scientific-publishing': {
    judge: {
      list: '/judge/my-applications',
      detail: '/judge/applications/:id',
    },
    admin: {
      list: '/admin/applications',
      detail: '/admin/applications/:id',
    },
    applicant: {
      list: '/applicant/my-applications',
      detail: '/applicant/scientific-publishing/:id/edit',
    },
  },
};

/** ✅ الأدوار التي لديها مسار طلبات في المشروع. */
type AppRole = 'judge' | 'admin' | 'applicant';

/**
 * ✅ المسار الصح للإشعار.
 *
 * @param notification الإشعار نفسه (نحتاج `awardId` + `notificationType`).
 * @param prizeKind نوع الجائزة (من `PrizeKindResolver`).
 * @param role دور المستخدم الحالي.
 * @param fallback المسار الأصلي من الباك إذا تعذّر إعادة التوجيه.
 * @returns المسار النهائي، أو `null` إذا كان الإشعار غير متعلق بطلب.
 */
export function resolveApplicationNotificationRoute(
  notification: RoutableNotification | null | undefined,
  prizeKind: PrizeKind | null,
  role: string | null | undefined,
  fallback: string
): string | null {
  if (!isApplicationNotification(notification)) return null;

  /**
   * ⚠️ `null` = نوع الجائزة غير معروف (network / Unknown award).
   *    هنا يلزم إرجاع `null` ليستخدم الـcaller الـ`fallback` الأصلي —
   *    **يُمنع** التخمين "نشر علمي"، لأن ذلك يوصّل المستخدم لصفحة خطأ.
   */
  if (!prizeKind) return null;

  const area = ROUTES[prizeKind];
  const key = (role ?? '') as AppRole;
  const routes = area[key];
  if (!routes) return null;

  // ⚠️ إشعارات الحالة توجّه للقائمة (لا طلب محدّد في الرابط)
  const listOnlyTypes = new Set([
    'APPLICATION_STATUS_CHANGED',
  ]);
  if (listOnlyTypes.has(String(notification!.notificationType))) {
    return routes.list;
  }

  const applicationId =
    extractApplicationId(fallback) ?? extractApplicationId(notification!.link ?? '');

  // ⚠️ لا ID في الرابط → نرجع للقائمة (أفضل من 404)
  if (!applicationId) return routes.list;

  return routes.detail.replace(':id', applicationId);
}
