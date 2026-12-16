/**
 * نوع الجائزة + القطاع معًا (AwardKind)
 * ==================================================================
 * كل صفحة «طلباتي» في المشروع مخصّصة لنوع واحد فقط:
 *
 *   • superiority-science   → /applicant/superiority-applications
 *   • superiority-human     → /applicant/superiority-human-applications
 *   • appreciation-science  → /applicant/appreciation-applications
 *   • appreciation-human    → /applicant/appreciation-human-applications
 *   • encouraging-science   → /applicant/encouraging-applications
 *   • encouraging-human     → /applicant/encouraging-human-applications
 *   • scientific-publishing → /applicant/my-applications
 *
 * الخلفية تُرجع في قوائم الطلبات `awardId` معبّأً بالكامل، لكن
 * `awardId.type` و`awardId.category` يبقيان ObjectId strings (بدون
 * nested populate). لذلك قد يتعذّر تحديد النوع/القطاع من بيانات الطلب،
 * وفي هذه الحالة نُرجع `null` ويقرّر الـcaller الـfallback (نوع الصفحة).
 */

import {
  awardCategoryTitleOf,
  awardTypeTitleOf,
  applicationAwardOf,
} from './award-scope';
import { prizeKindOfTitle } from './prize-kind';
import { isHumanitiesSectorTitle } from './sector-kind';
import { getEffectiveAwardStatus } from './award-status';

export type AwardKind =
  | 'superiority-science'
  | 'superiority-human'
  | 'appreciation-science'
  | 'appreciation-human'
  | 'encouraging-science'
  | 'encouraging-human'
  | 'scientific-publishing';

export interface AwardKindMeta {
  kind: AwardKind;
  /** اسم الجائزة فقط (بدون القطاع). */
  label: string;
  /** اسم القطاع. */
  sectorLabel: string;
  /** جذر صفحة «طلباتي» للمتقدم. */
  applicantListRoute: string;
  /** مسار إنشاء طلب جديد للمتقدم. */
  applicantNewRoute: string;
}

export const AWARD_KIND_META: Readonly<Record<AwardKind, AwardKindMeta>> = {
  'superiority-science': {
    kind: 'superiority-science',
    label: 'جائزة الجامعة للتفوق',
    sectorLabel: 'العلوم (علوم اساسية وهندسية - علوم زراعية وبيطرية - علوم طبية)',
    applicantListRoute: '/applicant/superiority-applications',
    applicantNewRoute: '/applicant/superiority/new',
  },
  'superiority-human': {
    kind: 'superiority-human',
    label: 'جائزة الجامعة للتفوق',
    sectorLabel: 'العلوم الإنسانية والتربوية والتجارية',
    applicantListRoute: '/applicant/superiority-human-applications',
    applicantNewRoute: '/applicant/superiority-human/new',
  },
  'appreciation-science': {
    kind: 'appreciation-science',
    label: 'جائزة الجامعة التقديرية',
    sectorLabel: 'العلوم (علوم اساسية وهندسية - علوم زراعية وبيطرية - علوم طبية)',
    applicantListRoute: '/applicant/appreciation-applications',
    applicantNewRoute: '/applicant/appreciation/new',
  },
  'appreciation-human': {
    kind: 'appreciation-human',
    label: 'جائزة الجامعة التقديرية',
    sectorLabel: 'العلوم الإنسانية والتربوية والتجارية',
    applicantListRoute: '/applicant/appreciation-human-applications',
    applicantNewRoute: '/applicant/appreciation-human/new',
  },
  'encouraging-science': {
    kind: 'encouraging-science',
    label: 'جائزة الجامعة التشجيعية',
    sectorLabel: 'العلوم (علوم اساسية وهندسية - علوم زراعية وبيطرية - علوم طبية)',
    applicantListRoute: '/applicant/encouraging-applications',
    applicantNewRoute: '/applicant/encouraging/new',
  },
  'encouraging-human': {
    kind: 'encouraging-human',
    label: 'جائزة الجامعة التشجيعية',
    sectorLabel: 'العلوم الإنسانية والتربوية والتجارية',
    applicantListRoute: '/applicant/encouraging-human-applications',
    applicantNewRoute: '/applicant/encouraging-human/new',
  },
  'scientific-publishing': {
    kind: 'scientific-publishing',
    label: 'جائزة مساهمة تكليف النشر العلمي',
    sectorLabel: 'النشر العلمي',
    applicantListRoute: '/applicant/my-applications',
    applicantNewRoute: '/applicant/scientific-publishing/new',
  },
};

/** قراءة `status` من الجائزة المرتبطة بالطلب (إن وُجدت). */
const awardStatusOf = (value: unknown): string => {
  if (!value || typeof value !== 'object') return '';
  const status = (value as Record<string, unknown>)['status'];
  return status ? String(status) : '';
};

/**
 * تحديد نوع الجائزة/القطاع من بيانات الطلب.
 * `null` يعني «غير معروف» — لا يعني «مختلف».
 */
export const awardKindOfApplication = (
  application: unknown,
): AwardKind | null => {
  const award = applicationAwardOf(application);
  if (!award || typeof award !== 'object') return null;

  const typeTitle = awardTypeTitleOf(award);
  const categoryTitle = awardCategoryTitleOf(award);
  const rawTitle =
    typeof (award as Record<string, unknown>)['title'] === 'string'
      ? String((award as Record<string, unknown>)['title'])
      : '';

  const family = prizeKindOfTitle(typeTitle) ?? prizeKindOfTitle(rawTitle);
  const human =
    isHumanitiesSectorTitle(categoryTitle) ||
    isHumanitiesSectorTitle(rawTitle) ||
    isHumanitiesSectorTitle(typeTitle);

  switch (family) {
    case 'scientific-publishing':
      return 'scientific-publishing';
    case 'superiority-human':
      return 'superiority-human';
    case 'superiority':
      // عنوان الـPrize العلمي صريح؛ القطاع البشري يُفحص أولًا.
      return human ? 'superiority-human' : 'superiority-science';
    case 'appreciation':
      if (human) return 'appreciation-human';
      return categoryTitle ? 'appreciation-science' : null;
    case 'encouraging':
      if (human) return 'encouraging-human';
      return categoryTitle ? 'encouraging-science' : null;
    default:
      return null;
  }
};

/**
 * فلترة قائمة طلبات حسب النوع.
 *
 * `fallbackKind` هو نوع الصفحة: أي طلب يتعذّر تحديد نوعه يُقبل (لأن
 * الـendpoint نفسه مخصّص لهذا النوع)، وأي طلب يُثبت أنه من نوع آخر
 * يُستبعد. هذا يمنع ظهور عناصر النوع الآخر في صفحة مخصّصة.
 */
export const filterByKind = <T>(
  items: ReadonlyArray<T> | null | undefined,
  kind: AwardKind,
  fallbackKind: AwardKind = kind,
): T[] => {
  if (!items || items.length === 0) return [];
  return items.filter((item) => {
    const resolved = awardKindOfApplication(item);
    if (!resolved) return kind === fallbackKind;
    return resolved === kind;
  });
};

/** الحالات التي تعني أن الطلب خرج من مرحلة التعديل. */
const SUBMITTED_STATUSES: ReadonlySet<string> = new Set([
  'pending',
  'under_review',
  'evaluated',
]);

/** هل الطلب مُقدَّم (أي لم يبقَ مسودة)؟ */
export const isApplicationSubmitted = (application: unknown): boolean => {
  const status = (application as { status?: unknown } | null | undefined)
    ?.status;
  return !!status && SUBMITTED_STATUSES.has(String(status));
};

/**
 * هل جائزة هذا الطلب مغلقة فعليًا؟
 * تعتمد على `getEffectiveAwardStatus` (نفس مصدر الحقيقة في كل الشاشات).
 * إذا لم تكن بيانات الجائزة كاملة نُرجع false (fail-open) حتى لا نمنع
 * العرض بسبب نقص حقل.
 */
export const isApplicationAwardClosed = (
  application: unknown,
  now: Date = new Date(),
): boolean => {
  const award = applicationAwardOf(application);
  if (!award || typeof award !== 'object') return false;
  if (!awardStatusOf(award)) return false;

  return (
    getEffectiveAwardStatus(
      award as Parameters<typeof getEffectiveAwardStatus>[0],
      now,
    ) !== 'open'
  );
};

/**
 * هل يجب عرض الطلب للقراءة فقط؟ (للجائزة المغلقة أو الطلب المُقدَّم)
 */
export const isApplicationReadOnly = (
  application: unknown,
  now: Date = new Date(),
): boolean =>
  isApplicationSubmitted(application) ||
  isApplicationAwardClosed(application, now);

/** عنوان لافتة العرض فقط. */
export const applicationReadOnlyBanner = (
  application: unknown,
  now: Date = new Date(),
): string =>
  isApplicationAwardClosed(application, now)
    ? 'الجائزة مغلقة — عرض فقط'
    : 'تم التقديم — عرض فقط';

/** مسار صفحة التفاصيل لنوع معيّن (للمتقدم فقط). */
export const applicantDetailsRouteForKind = (
  kind: AwardKind,
  applicationId: string,
): string => {
  const meta = AWARD_KIND_META[kind];
  return `${meta.applicantListRoute}/${applicationId}`;
};
