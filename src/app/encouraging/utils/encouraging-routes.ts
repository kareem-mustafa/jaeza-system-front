/**
 * ✅ Encouraging routes — مصدر واحد للروابط
 * ==================================================================
 * الـroutes الحقيقية (من app-routing.module.ts):
 *   /admin/encouraging-applications/:id
 *   /supervisor/encouraging-applications/:id
 *   /judge/encouraging-applications/:id
 *   /applicant/encouraging-applications/:id/edit
 */

export type EncouragingRoleArea = 'admin' | 'supervisor' | 'judge' | 'applicant';

const LIST_ROOT: Record<EncouragingRoleArea, string> = {
  admin: '/admin/encouraging-applications',
  supervisor: '/supervisor/encouraging-applications',
  judge: '/judge/encouraging-applications',
  applicant: '/applicant/encouraging-applications',
};

export const encouragingListRoute = (
  role: EncouragingRoleArea | null | undefined
): string => LIST_ROOT[(role ?? 'applicant') as EncouragingRoleArea] ?? LIST_ROOT.applicant;

export const encouragingDetailsRoute = (
  role: EncouragingRoleArea | null | undefined,
  applicationId: string
): string => {
  const area = (role ?? 'applicant') as EncouragingRoleArea;
  const root = LIST_ROOT[area] ?? LIST_ROOT.applicant;
  // صفحة التفاصيل للجميع (بما فيهم المتقدم) هي `/:id` — وليست `/edit`.
  return `${root}/${applicationId}`;
};

export const encouragingEditRoute = (
  role: EncouragingRoleArea | null | undefined,
  applicationId: string
): string => {
  const area = (role ?? 'applicant') as EncouragingRoleArea;
  const root = LIST_ROOT[area] ?? LIST_ROOT.applicant;
  return `${root}/${applicationId}/edit`;
};

export const encouragingEvaluationRoute = (
  role: EncouragingRoleArea | null | undefined,
  applicationId: string
): string => {
  const area = (role ?? 'applicant') as EncouragingRoleArea;
  if (area !== 'judge') return encouragingDetailsRoute(area, applicationId);
  return `/judge/encouraging-applications/${applicationId}/evaluate`;
};

/** رابط إنشاء طلب جديد. */
export const encouragingNewRoute = (
  role: EncouragingRoleArea | null | undefined
): string => {
  const area = (role ?? 'applicant') as EncouragingRoleArea;
  return `/${area}/encouraging/new`;
};
