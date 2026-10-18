import { PrizeKind } from './prize-kind';

/**
 * إشعارات الطلبات → المسار الصح حسب (نوع الجائزة + دور المستخدم)
 * ==================================================================
 *
 * ⚠️ ليه الملف ده ضروري؟
 * الباك بيبعت `notification.link` جاهز، بس في كود الـSuperiority
 * (`backend/controller/superiority/general/application.js`) المسارات دي
 * **منسوخة حرفيًا** من كود النشر العلمي، فمتجاوبش مع المسار الحقيقي:
 *
 *   | notificationType                | المستلم | link في الباك                        | الصح
 *   |---------------------------------|---------|--------------------------------------|------
 *   | JUDGES_ASSIGNED                 | judge   | admin/applications/<id>?mode=view   | ❌ 403
 *   | NEW_APPLICATION                 | admin   | admin/applications/<id>?mode=view   | ❌
 *   | APPLICATION_ENTRY_ADDED         | admin   | admin/applications/<id>?mode=view   | ❌
 *   | APPLICATION_STATUS_CHANGED      | applicant| applicant/my-applications           | ❌
 *   | JOURNAL_ENTRY_STATUS_CHANGED    | applicant| applicant/superiority/general/<id>/edit | ❌ 404
 *
 * `admin/applications/:id` محمي بـ`RoleGuard(['admin'])`، فلما المحكّم
 * يضغط الإشعار → **403 "ليس لديك صلاحية"**. وده بالظبط اللي شفناه.
 *
 * ✅ الحل هنا: بنستخرج الـapplicationId من الـlink، ونبني المسار
 *    الصح من (نوع الجائزة + دور المستخدم) باستخدام
 *    `superiorityDetailsRoute` / المسارات المقابلة للنشر العلمي.
 *
 * ⚠️ الإشعارات القديمة في الـDB فيها الـlink القديم، فالإصلاح لازم
 *    يكون في الـfrontend (مش backend) عشان يشتغل على الموجود فعلاً.
 */

/** ✅ الـObjectId بتاع الـMongo (24 حرف hex). */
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

/** ✅ الشكل المختصر للإشعار اللي محتاجينه هنا. */
export interface RoutableNotification {
  notificationType?: string | null;
  awardId?: string | null;
  link?: string | null;
}

/** ✅ هل الإشعار ده متعلق بطلب جوائز (مش اختيار جائزة/إشعار عام)؟ */
export const isApplicationNotification = (
  notification?: RoutableNotification | null
): boolean =>
  !!notification?.notificationType &&
  APPLICATION_NOTIFICATION_TYPES.has(String(notification.notificationType));

/**
 * ✅ المسارات المستخدمة لكل (نوع الجائزة + دور) — مصدر واحد للحقيقة.
 *
 * ملاحظة: applicant مافيش route `:id` للتفاصيل في أي من المسارين،
 * فبنحوّله على `:id/edit` (الـform هو عرض المتقدم).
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

/** ✅ الأدوار اللي عندها مسار طلبات في المشروع. */
type AppRole = 'judge' | 'admin' | 'applicant';

/**
 * ✅ المسار الصح للإشعار.
 *
 * @param notification الإشعار نفسه (نحتاج `awardId` + `notificationType`).
 * @param prizeKind نوع الجائزة (من `PrizeKindResolver`).
 * @param role دور المستخدم الحالي.
 * @param fallback المسار الأصلي من الباك لو مش هينفع نعيد التوجيه.
 * @returns المسار النهائي، أو `null` لو الإشعار ده مش متعلق بطلب.
 */
export function resolveApplicationNotificationRoute(
  notification: RoutableNotification | null | undefined,
  prizeKind: PrizeKind | null,
  role: string | null | undefined,
  fallback: string
): string | null {
  if (!isApplicationNotification(notification)) return null;

  /**
   * ⚠️ `null` = نوع الجائزة مش معروف (network / Unknown award).
   *    هنا لازم نرجّع `null` والـcaller يستخدم الـ`fallback` الأصلي —
   *    **ممنوع** نخمّن "نشر علمي"، لأن ده بيوصّل المستخدم لصفحة غلط.
   */
  if (!prizeKind) return null;

  const area = ROUTES[prizeKind];
  const key = (role ?? '') as AppRole;
  const routes = area[key];
  if (!routes) return null;

  // ⚠️ إشعارات الحالة بتوجّه للقائمة (مافيش طلب محدّد في اللينك)
  const listOnlyTypes = new Set([
    'APPLICATION_STATUS_CHANGED',
  ]);
  if (listOnlyTypes.has(String(notification!.notificationType))) {
    return routes.list;
  }

  const applicationId =
    extractApplicationId(fallback) ?? extractApplicationId(notification!.link ?? '');

  // ⚠️ مافيش ID في اللينك → نرجع للقائمة (أحسن من 404)
  if (!applicationId) return routes.list;

  return routes.detail.replace(':id', applicationId);
}