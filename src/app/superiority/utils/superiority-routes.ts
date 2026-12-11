/**
 * ✅ Superiority routes — مصدر واحد للروابط
 * ==================================================================
 * الـroutes الحقيقية (من app-routing.module.ts):
 *   /admin/superiority-applications/:id
 *   /supervisor/superiority-applications/:id
 *   /judge/superiority-applications/:id
 *   /applicant/superiority-applications/:id/edit
 */

export type SuperiorityRoleArea = 'admin' | 'supervisor' | 'judge' | 'applicant';

const LIST_ROOT: Record<SuperiorityRoleArea, string> = {
  admin: '/admin/superiority-applications',
  supervisor: '/supervisor/superiority-applications',
  judge: '/judge/superiority-applications',
  applicant: '/applicant/superiority-applications',
};

export const superiorityListRoute = (
  role: SuperiorityRoleArea | null | undefined
): string => LIST_ROOT[(role ?? 'applicant') as SuperiorityRoleArea] ?? LIST_ROOT.applicant;

export const superiorityDetailsRoute = (
  role: SuperiorityRoleArea | null | undefined,
  applicationId: string
): string => {
  const area = (role ?? 'applicant') as SuperiorityRoleArea;
  const root = LIST_ROOT[area] ?? LIST_ROOT.applicant;
  // صفحة التفاصيل للجميع (بما فيهم المتقدم) هي `/:id` — وليست `/edit`.
  return `${root}/${applicationId}`;
};

/**
 * رابط تعديل الطلب.
 * المتقدم بيروح لصفحة التعديل بتاعته، والرئيسي/المشرف بيفتحوا نفس صفحة
 * التعديل (بوضع إدارة: تعديل المحتوى من غير تغيير حالة الطلب).
 */
export const superiorityEditRoute = (
  role: SuperiorityRoleArea | null | undefined,
  applicationId: string
): string => {
  const area = (role ?? 'applicant') as SuperiorityRoleArea;
  const root = LIST_ROOT[area] ?? LIST_ROOT.applicant;
  return `${root}/${applicationId}/edit`;
};

/** رابط إنشاء طلب تفوق جديد (القطاع التطبيقي). */
export const superiorityNewRoute = (
  role: SuperiorityRoleArea | null | undefined
): string => {
  const area = (role ?? 'applicant') as SuperiorityRoleArea;
  return `/${area}/superiority/new`;
};

export const superiorityEvaluationRoute = (
  role: SuperiorityRoleArea | null | undefined,
  applicationId: string
): string => {
  const area = (role ?? 'applicant') as SuperiorityRoleArea;
  if (area !== 'judge') return superiorityDetailsRoute(area, applicationId);
  return `/judge/superiority-applications/${applicationId}/evaluate`;
};