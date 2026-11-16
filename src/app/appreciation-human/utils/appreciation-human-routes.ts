/**
 * ✅ where-award routes — مصدر واحد للروابط (جائزة الجامعة التقديرية — القطاع الإنساني)
 * ==================================================================
 * الـroutes الحقيقية (من app-routing.module.ts):
 *   /admin/appreciation-human-applications/:id
 *   /supervisor/appreciation-human-applications/:id
 *   /judge/appreciation-human-applications/:id
 *   /applicant/appreciation-human-applications/:id/edit
 */

export type HumanRoleArea = 'admin' | 'supervisor' | 'judge' | 'applicant';

const LIST_ROOT: Record<HumanRoleArea, string> = {
  admin: '/admin/appreciation-human-applications',
  supervisor: '/supervisor/appreciation-human-applications',
  judge: '/judge/appreciation-human-applications',
  applicant: '/applicant/appreciation-human-applications',
};

export const humanListRoute = (role: HumanRoleArea | null | undefined): string =>
  LIST_ROOT[(role ?? 'applicant') as HumanRoleArea] ?? LIST_ROOT.applicant;

export const humanDetailsRoute = (
  role: HumanRoleArea | null | undefined,
  applicationId: string
): string => {
  const area = (role ?? 'applicant') as HumanRoleArea;
  const root = LIST_ROOT[area] ?? LIST_ROOT.applicant;
  // صفحة التفاصيل للجميع (بما فيهم المتقدم) هي `/:id` — وليست `/edit`.
  return `${root}/${applicationId}`;
};

/**
 * رابط تعديل الطلب — المتقدم بيروح لصفحة التعديل بتاعته،
 * والإدارة بتفتح نفس الصفحة بوضع إدارة.
 */
export const humanEditRoute = (
  role: HumanRoleArea | null | undefined,
  applicationId: string
): string => {
  const area = (role ?? 'applicant') as HumanRoleArea;
  const root = LIST_ROOT[area] ?? LIST_ROOT.applicant;
  return `${root}/${applicationId}/edit`;
};

export const humanEvaluationRoute = (
  role: HumanRoleArea | null | undefined,
  applicationId: string
): string => {
  const area = (role ?? 'applicant') as HumanRoleArea;
  if (area !== 'judge') return humanDetailsRoute(area, applicationId);
  return `/judge/appreciation-human-applications/${applicationId}/evaluate`;
};

/** رابط إنشاء طلب جديد في القطاع الإنساني. */
export const humanNewRoute = (role: HumanRoleArea | null | undefined): string => {
  const area = (role ?? 'applicant') as HumanRoleArea;
  return `/${area}/appreciation-human/new`;
};
