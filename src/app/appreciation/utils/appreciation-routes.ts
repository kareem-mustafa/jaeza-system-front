/**
 * ✅ Appreciation routes — مصدر واحد للروابط
 * ==================================================================
 * الـroutes الحقيقية (من app-routing.module.ts):
 *   /admin/appreciation-applications/:id
 *   /supervisor/appreciation-applications/:id
 *   /judge/appreciation-applications/:id
 *   /applicant/appreciation-applications/:id/edit
 */

export type AppreciationRoleArea = 'admin' | 'supervisor' | 'judge' | 'applicant';

const LIST_ROOT: Record<AppreciationRoleArea, string> = {
  admin: '/admin/appreciation-applications',
  supervisor: '/supervisor/appreciation-applications',
  judge: '/judge/appreciation-applications',
  applicant: '/applicant/appreciation-applications',
};

export const appreciationListRoute = (
  role: AppreciationRoleArea | null | undefined
): string => LIST_ROOT[(role ?? 'applicant') as AppreciationRoleArea] ?? LIST_ROOT.applicant;

export const appreciationDetailsRoute = (
  role: AppreciationRoleArea | null | undefined,
  applicationId: string
): string => {
  const area = (role ?? 'applicant') as AppreciationRoleArea;
  const root = LIST_ROOT[area] ?? LIST_ROOT.applicant;
  // صفحة التفاصيل للجميع (بما فيهم المتقدم) هي `/:id` — وليست `/edit`.
  return `${root}/${applicationId}`;
};

export const appreciationEditRoute = (
  role: AppreciationRoleArea | null | undefined,
  applicationId: string
): string => {
  const area = (role ?? 'applicant') as AppreciationRoleArea;
  const root = LIST_ROOT[area] ?? LIST_ROOT.applicant;
  return `${root}/${applicationId}/edit`;
};

export const appreciationEvaluationRoute = (
  role: AppreciationRoleArea | null | undefined,
  applicationId: string
): string => {
  const area = (role ?? 'applicant') as AppreciationRoleArea;
  if (area !== 'judge') return appreciationDetailsRoute(area, applicationId);
  return `/judge/appreciation-applications/${applicationId}/evaluate`;
};

/** رابط إنشاء طلب جديد. */
export const appreciationNewRoute = (
  role: AppreciationRoleArea | null | undefined
): string => {
  const area = (role ?? 'applicant') as AppreciationRoleArea;
  return `/${area}/appreciation/new`;
};
