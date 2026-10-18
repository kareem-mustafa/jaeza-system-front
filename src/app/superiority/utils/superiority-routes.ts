/**
 * ✅ Superiority routes — مصدر واحد للروابط
 * ==================================================================
 * ⚠️ ليه دي موجودة؟
 * كان فيه 4 مكوّنات بتنادي `router.navigate(['/superiority/applications', id])`
 * و**مافيش route بالشكل ده** في `app-routing.module.ts` → الـAngular
 * كان بيوصل للـwildcard ويطلع **404**.
 *
 * الـroutes الحقيقية (من app-routing.module.ts):
 *   /admin/superiority-applications/:id
 *   /supervisor/superiority-applications/:id
 *   /judge/superiority-applications/:id
 *   /applicant/superiority-applications/:id/edit   ← applicant's only view
 *
 * ⚠️ applicant مالوش route `:id` — التفاصيل عنده بتاعة الـform
 *    (`/new` و `/:id/edit`) فبنتعامل معاه كـ`:id/edit`.
 */

export type SuperiorityRoleArea = 'admin' | 'supervisor' | 'judge' | 'applicant';

/** ✅ الدور → المسار الجذر للصفحة */
const LIST_ROOT: Record<SuperiorityRoleArea, string> = {
  admin: '/admin/superiority-applications',
  supervisor: '/supervisor/superiority-applications',
  judge: '/judge/superiority-applications',
  applicant: '/applicant/superiority-applications',
};

/** ✅ رابط قائمة طلبات التفوق لدور معيّن */
export const superiorityListRoute = (
  role: SuperiorityRoleArea | null | undefined
): string => LIST_ROOT[(role ?? 'applicant') as SuperiorityRoleArea] ?? LIST_ROOT.applicant;

/**
 * ✅ رابط **تفاصيل** طلب تفوق.
 * - admin / supervisor / judge → صفحة التفاصيل المخصّصة
 * - applicant → الـform (`:id/edit`) لأن مافيش له صفحة تفاصيل
 */
export const superiorityDetailsRoute = (
  role: SuperiorityRoleArea | null | undefined,
  applicationId: string
): string => {
  const area = (role ?? 'applicant') as SuperiorityRoleArea;
  const root = LIST_ROOT[area] ?? LIST_ROOT.applicant;
  return area === 'applicant'
    ? `${root}/${applicationId}/edit`
    : `${root}/${applicationId}`;
};

/**
 * ✅ رابط **تقييم** طلب تفوق.
 *
 * ⚠️ Judge فقط — لأن كل مسارات التقييم في الباك
 *    (`GET|POST|PUT /:id/evaluations…`) عليها
 *    `allowRoles("judge")` في `routes/superiority/general/application.js`.
 *    وأدوار التانية مافيش ليها صفحة تقييم خالص.
 */
export const superiorityEvaluationRoute = (
  role: SuperiorityRoleArea | null | undefined,
  applicationId: string
): string => {
  const area = (role ?? 'applicant') as SuperiorityRoleArea;
  if (area !== 'judge') return superiorityDetailsRoute(area, applicationId);
  return `/judge/superiority-applications/${applicationId}/evaluate`;
};