import { AwardKind } from './award-kind';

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
  'JUDGING_STARTED',
  'JUDGING_FINISHED',
  'NEW_APPLICATION',
  'APPLICATION_ENTRY_ADDED',
  'APPLICATION_STATUS_CHANGED',
  'JOURNAL_ENTRY_STATUS_CHANGED',
  'AWARD_OPEN',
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
  category?: string | null;
  type?: string | null;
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
  AwardKind,
  Record<'judge' | 'admin' | 'supervisor' | 'applicant', { list: string; detail: string }>
> = {
  'superiority-science': {
    judge: {
      list: '/judge/superiority-applications',
      detail: '/judge/superiority-applications/:id',
    },
    admin: {
      list: '/admin/superiority-applications',
      detail: '/admin/superiority-applications/:id',
    },
    supervisor: {
      list: '/supervisor/superiority-applications',
      detail: '/supervisor/superiority-applications/:id',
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
    supervisor: {
      list: '/supervisor/superiority-human-applications',
      detail: '/supervisor/superiority-human-applications/:id',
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
    supervisor: {
      list: '/supervisor/applications',
      detail: '/supervisor/applications/:id',
    },
    applicant: {
      list: '/applicant/my-applications',
      detail: '/applicant/scientific-publishing/:id/edit',
    },
  },

  // ✅ جائزة الجامعة التقديرية — قطاع العلوم
  'appreciation-science': {
    judge: {
      list: '/judge/appreciation-applications',
      detail: '/judge/appreciation-applications/:id',
    },
    admin: {
      list: '/admin/appreciation-applications',
      detail: '/admin/appreciation-applications/:id',
    },
    supervisor: {
      list: '/supervisor/appreciation-applications',
      detail: '/supervisor/appreciation-applications/:id',
    },
    applicant: {
      list: '/applicant/appreciation-applications',
      detail: '/applicant/appreciation-applications/:id/edit',
    },
  },

  'appreciation-human': {
    judge: {
      list: '/judge/appreciation-human-applications',
      detail: '/judge/appreciation-human-applications/:id',
    },
    admin: {
      list: '/admin/appreciation-human-applications',
      detail: '/admin/appreciation-human-applications/:id',
    },
    supervisor: {
      list: '/supervisor/appreciation-human-applications',
      detail: '/supervisor/appreciation-human-applications/:id',
    },
    applicant: {
      list: '/applicant/appreciation-human-applications',
      detail: '/applicant/appreciation-human-applications/:id/edit',
    },
  },

  // ✅ جائزة الجامعة التشجيعية — قطاع العلوم
  'encouraging-science': {
    judge: {
      list: '/judge/encouraging-applications',
      detail: '/judge/encouraging-applications/:id',
    },
    admin: {
      list: '/admin/encouraging-applications',
      detail: '/admin/encouraging-applications/:id',
    },
    supervisor: {
      list: '/supervisor/encouraging-applications',
      detail: '/supervisor/encouraging-applications/:id',
    },
    applicant: {
      list: '/applicant/encouraging-applications',
      detail: '/applicant/encouraging-applications/:id/edit',
    },
  },

  'encouraging-human': {
    judge: {
      list: '/judge/encouraging-human-applications',
      detail: '/judge/encouraging-human-applications/:id',
    },
    admin: {
      list: '/admin/encouraging-human-applications',
      detail: '/admin/encouraging-human-applications/:id',
    },
    supervisor: {
      list: '/supervisor/encouraging-human-applications',
      detail: '/supervisor/encouraging-human-applications/:id',
    },
    applicant: {
      list: '/applicant/encouraging-human-applications',
      detail: '/applicant/encouraging-human-applications/:id/edit',
    },
  },
};

/** ✅ الأدوار التي لديها مسار طلبات في المشروع. */
type AppRole = 'judge' | 'admin' | 'supervisor' | 'applicant';

/**
 * ✅ مسار إشعار فتح جائزة جديدة حسب دور المستخدم.
 *
 * عند اختيار الإشعار ينتقل المستخدم لصفحة تفاصيل الجائزة المفتوحة
 * (`/<role>/award-details?awardId=<id>`) — للمتقدم والمحكّم (يقدّران
 * منها على التقديم)، وللإدارة (admin/supervisor) بصلاحية قراءة.
 * بدونه كان الرابط الواحد تحت `/applicant/...` يصطدم بـ`RoleGuard`
 * لكل دور غير المتقدم ويصل لـ403.
 */
export function resolveAwardOpenRoute(
  awardKind: AwardKind,
  role: string | null | undefined,
  awardId?: string | null,
): string | null {
  void awardKind;
  if (!awardId) return null;
  if (
    role === 'applicant' ||
    role === 'judge' ||
    role === 'admin' ||
    role === 'supervisor'
  ) {
    return `/${role}/award-details?awardId=${awardId}`;
  }
  return null;
}

/** ✅ `awardId` من الإشعار، أو من باراميتر الرابط الاحتياطي كاحتياطي ثانٍ. */
export function awardIdOfNotification(
  notification?: RoutableNotification | null,
  fallback?: string | null,
): string | null {
  if (notification?.awardId) return String(notification.awardId);
  const match = (fallback ?? '').match(/[?&]awardId=([^&#]+)/);
  return match ? decodeURIComponent(match[1]) : null;
}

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
  awardKind: AwardKind | null,
  role: string | null | undefined,
  fallback: string
): string | null {
  if (!isApplicationNotification(notification)) return null;

  /**
   * ⚠️ `null` = نوع الجائزة غير معروف (network / Unknown award).
   *    هنا يلزم إرجاع `null` ليستخدم الـcaller الـ`fallback` الأصلي —
   *    **يُمنع** التخمين "نشر علمي"، لأن ذلك يوصّل المستخدم لصفحة خطأ.
   */
  if (!awardKind) return null;

  if (String(notification!.notificationType) === 'AWARD_OPEN') {
    return resolveAwardOpenRoute(
      awardKind,
      role,
      awardIdOfNotification(notification, fallback),
    );
  }

  const area = ROUTES[awardKind];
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
