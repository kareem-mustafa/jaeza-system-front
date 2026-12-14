/* ============================================================
   In-App Notification Model
   ------------------------------------------------------------
   مطابق 1:1 للـ MongoDB Model الموجود بالفعل في الباك:
     backend → models/global/Notification.js
   ⚠️ الحقول `seen` / `link` / `notificationType` ممنوع تتغيّر —
      النظام الحالي (MongoDB + Firebase) معتمد عليها.
   ============================================================ */

/**
 * ✅ أنواع الإشعارات.
 * الـ backend يُرسل `notificationType` كنص حر من `sendNotificationToUser`.
 * نستخدم union مرن + fallback لكي لا يكسر أي نوع جديد الـ UI.
 */
export type NotificationType =
  | 'NEW_APPLICATION'
  | 'APPLICATION_ENTRY_ADDED'
  | 'APPLICATION_GRIEVANCE_SUBMITTED'
  | 'APPLICATION_STATUS_CHANGED'
  | 'AWARD_OPEN'
  | 'JOURNAL_ENTRY_STATUS_CHANGED'
  | 'JUDGES_ASSIGNED'
  | 'JUDGING_STARTED'
  | 'JUDGING_FINISHED'
  | 'SYSTEM';

export interface Notification {
  _id: string;

  /** المستخدم صاحب الإشعار — الباك يُرجِعه من الـtoken */
  userId?: string | null;

  awardId?: string | null;
  category?: string | null;
  type?: string | null;

  title?: string | null;
  message?: string | null;

  /** type hint — إذا كانت القيمة غير معروفة نستخدم SYSTEM */
  notificationType?: string | null;

  /** ⚠️ اسم الحقل الأصلي: `seen` وليس `read` */
  seen: boolean;

  /** ⚠️ اسم الحقل الأصلي: رابط داخلي للـRouter */
  link?: string | null;

  createdAt?: string;
  updatedAt?: string;
}

/* ============================================================
   Responses — نفس شكل الـ API في باقي خدمات المشروع
   ({ success, data?, message? } من global-error.interceptor)
   ============================================================ */

/** ✅ GET /api/notifications */
export interface NotificationsResponse {
  success: boolean;
  message?: string;
  data: Notification[];
  total: number;
  page: number;
  pages: number;
}

/** ✅ GET /api/notifications/unread-count */
export interface UnreadCountResponse {
  success: boolean;
  count: number;
}

/** ✅ PATCH /api/notifications/:id/seen */
export interface NotificationSeenResponse {
  success: boolean;
  message?: string;
  data: Notification;
}

/** ✅ PATCH /api/notifications/mark-all-seen */
export interface MarkAllSeenResponse {
  success: boolean;
  message?: string;
  modifiedCount: number;
}

/* ============================================================
   UI helpers
   ============================================================ */

/** ✅ أيقونة + لون لكل نوع إشعار (لون من tokens الموجود�� في styles.css) */
export interface NotificationTypeMeta {
  icon: string;
  color: string;
  bg: string;
  label: string;
}

export const NOTIFICATION_TYPE_META: Record<
  string,
  NotificationTypeMeta
> = {
  NEW_APPLICATION: {
    icon: 'fa-solid fa-file-circle-check',
    color: 'var(--brand-700)',
    bg: 'var(--brand-100)',
    label: 'طلب جديد',
  },
  APPLICATION_ENTRY_ADDED: {
    icon: 'fa-solid fa-file-circle-plus',
    color: 'var(--brand-700)',
    bg: 'var(--brand-100)',
    label: 'إضافة جديدة على الطلب',
  },
  APPLICATION_GRIEVANCE_SUBMITTED: {
    icon: 'fa-solid fa-scale-balanced',
    color: 'var(--warning-text)',
    bg: 'var(--warning-bg)',
    label: 'تظلّم جديد',
  },
  APPLICATION_STATUS_CHANGED: {
    icon: 'fa-solid fa-arrows-rotate',
    color: 'var(--brand-700)',
    bg: 'var(--brand-100)',
    label: 'تحديث حالة الطلب',
  },
  AWARD_OPEN: {
    icon: 'fa-solid fa-trophy',
    color: 'var(--warning-text)',
    bg: 'var(--warning-bg)',
    label: 'فتح باب التقديم',
  },
  JOURNAL_ENTRY_STATUS_CHANGED: {
    icon: 'fa-solid fa-book-open',
    color: 'var(--purple)',
    bg: 'var(--purple-light)',
    label: 'تحديث حالة البحث',
  },
  JUDGES_ASSIGNED: {
    icon: 'fa-solid fa-gavel',
    color: 'var(--purple)',
    bg: 'var(--purple-light)',
    label: 'تعيين المحكّمين',
  },
  JUDGING_STARTED: {
    icon: 'fa-solid fa-play',
    color: 'var(--brand-700)',
    bg: 'var(--brand-100)',
    label: 'بدء التحكيم',
  },
  JUDGING_FINISHED: {
    icon: 'fa-solid fa-flag-checkered',
    color: 'var(--success-text, var(--brand-700))',
    bg: 'var(--brand-100)',
    label: 'انتهاء التحكيم',
  },
  application_note: {
    icon: 'fa-solid fa-note-sticky',
    color: 'var(--warning-text)',
    bg: 'var(--warning-bg)',
    label: 'ملاحظة على طلب',
  },
  judge_note: {
    icon: 'fa-solid fa-gavel',
    color: 'var(--purple)',
    bg: 'var(--purple-light)',
    label: 'ملاحظة تحكيم',
  },
  SYSTEM: {
    icon: 'fa-solid fa-bell',
    color: 'var(--text-muted)',
    bg: 'var(--bg-soft)',
    label: 'تنبيه عام',
  },
};

export const DEFAULT_NOTIFICATION_META = NOTIFICATION_TYPE_META['SYSTEM'];

/** ✅ type hint آمن — أي قيمة غير معروفة تُرجَع SYSTEM */
export function resolveNotificationMeta(
  type: string | null | undefined
): NotificationTypeMeta {
  if (!type) return DEFAULT_NOTIFICATION_META;
  return NOTIFICATION_TYPE_META[type] || DEFAULT_NOTIFICATION_META;
}
