import { awardItemMaxOf, awardSectionMaxOf, AWARD_SCORING } from '../../core/award-form/award-scoring.config';
/**
 * احتساب درجات استمارة «جائزة الجامعة التقديرية في العلوم» في الواجهة.
 *
 * هذه الدالة مرآة لقواعد الباك (`utils/appreciation/general/scoring.js`)
 * ولا تُستخدم في أي جائزة أخرى. الباك يبقى المصدر النهائي للدرجة؛
 * الغرض هنا عرض الدرجة المحتسبة للمحكّم قبل الحفظ وتهيئة الحقول بها.
 */

import { APPRECIATION_ADMIN_POSITION_POINTS } from '../models/appreciation.models';

export const APPRECIATION_SCORE_LIMITS = {
  publication: awardSectionMaxOf('appreciation', 'internationalPublication') ?? 40,
  scientificActivity: awardSectionMaxOf('appreciation', 'scientificActivity') ?? 40,
  communityActivity: awardSectionMaxOf('appreciation', 'communityActivity') ?? 20,
  final: AWARD_SCORING['appreciation'].total,
  hindexScore: awardItemMaxOf('appreciation', 'hindexScore') ?? 25,
  citationsScore: awardItemMaxOf('appreciation', 'citationsScore') ?? 15,
  awardsGrantsPatents: awardItemMaxOf('appreciation', 'awardsGrantsPatents') ?? 5,
  scientificBodyMembership: awardItemMaxOf('appreciation', 'scientificBodyMembership') ?? 5,
  conferenceParticipation: awardItemMaxOf('appreciation', 'conferenceParticipation') ?? 5,
  thesisSupervision: awardItemMaxOf('appreciation', 'thesisSupervision') ?? 5,
  publishedWorks: awardItemMaxOf('appreciation', 'publishedWorks') ?? 5,
  reviewActivities: awardItemMaxOf('appreciation', 'reviewActivities') ?? 5,
  fundedResearch: awardItemMaxOf('appreciation', 'fundedResearch') ?? 10,
  communityActivitySub: awardItemMaxOf('appreciation', 'communityActivitySub') ?? 15,
  administrativePositions: awardItemMaxOf('appreciation', 'administrativePositions') ?? 5,
} as const;

export type AppreciationEvaluationGroupKey =
  | 'scipScore'
  | 'scientificActivity'
  | 'communityActivity';

const ADMINISTRATIVE_POSITION_PARENT = 'مناصب إدارية';

type UnknownRecord = Record<string, unknown>;

const isRecord = (value: unknown): value is UnknownRecord =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

const isProvided = (value: unknown): boolean =>
  value !== null &&
  value !== undefined &&
  String(value).trim() !== '' &&
  Number.isFinite(Number(value));

const toNumber = (value: unknown): number | null => {
  if (!isProvided(value)) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
};

const clamp = (value: number, max: number): number =>
  Math.min(Math.max(value, 0), max);

const round2 = (value: number): number => Math.round(value * 100) / 100;

/** عدد وحدات عنصر `{ active, count }` — أو وحدة واحدة عند التفعيل بلا عدد. */
export const appreciationFlagCount = (flag: unknown): number => {
  if (flag === null || flag === undefined) return 0;
  if (typeof flag === 'number') {
    return isProvided(flag) ? Math.max(0, Math.floor(flag)) : 0;
  }
  if (!isRecord(flag)) return 0;
  if (flag['active'] === false) return 0;
  if (isProvided(flag['count'])) {
    const count = Number(flag['count']);
    return count > 0 ? Math.floor(count) : 0;
  }
  return flag['active'] === true ? 1 : 0;
};

const sumScope = (
  scope: unknown,
  entries: ReadonlyArray<readonly [string, string]>,
  points: Readonly<Record<string, number>>,
): number => {
  if (!isRecord(scope) || scope['active'] === false) return 0;
  let total = 0;
  for (const [key, pointKey] of entries) {
    total += appreciationFlagCount(scope[key]) * (points[pointKey] ?? 0);
  }
  return total;
};

/** درجة H-index = min(floor(H-index), 25). */
export const appreciationHIndexScore = (value: unknown): number | null => {
  const number = toNumber(value);
  if (number === null) return null;
  return clamp(Math.floor(number), APPRECIATION_SCORE_LIMITS.hindexScore);
};

/** درجة الاستشهادات = min(floor(citations / 100), 15). */
export const appreciationCitationsScore = (value: unknown): number | null => {
  const number = toNumber(value);
  if (number === null) return null;
  return clamp(
    Math.floor(number / 100),
    APPRECIATION_SCORE_LIMITS.citationsScore,
  );
};

/** درجة الإشراف = min(floor(theses / 3), 5). */
export const appreciationSupervisionScore = (value: unknown): number => {
  const wrapped = isRecord(value) ? value['isSupervised'] ?? value : value;
  const count = appreciationFlagCount(wrapped);
  return clamp(
    Math.floor(count / 3),
    APPRECIATION_SCORE_LIMITS.thesisSupervision,
  );
};

export const appreciationAwardsScore = (value: unknown): number => {
  if (!isRecord(value)) return 0;
  const points = { global: 2, regional: 1, local: 0.5 };
  const total =
    sumScope(value['isGlobal'], [
      ['award', 'global'],
      ['grants', 'global'],
      ['patents', 'global'],
    ], points) +
    sumScope(value['isRegional'], [
      ['award', 'regional'],
      ['grants', 'regional'],
    ], points) +
    sumScope(value['isLocal'], [['award', 'local']], points);
  return clamp(round2(total), APPRECIATION_SCORE_LIMITS.awardsGrantsPatents);
};

export const appreciationMembershipScore = (value: unknown): number => {
  if (!isRecord(value)) return 0;
  const points = { international: 1, special: 1, local: 0.5 };
  const total =
    appreciationFlagCount(value['isInternational']) * points.international +
    appreciationFlagCount(value['isSpecial']) * points.special +
    appreciationFlagCount(value['isLocal']) * points.local;
  return clamp(round2(total), APPRECIATION_SCORE_LIMITS.scientificBodyMembership);
};

export const appreciationConferenceScore = (value: unknown): number => {
  if (!isRecord(value)) return 0;
  const points = { international: 1, local: 0.5, organizing: 0.5 };
  const total =
    appreciationFlagCount(value['isInternationalConference']) * points.international +
    appreciationFlagCount(value['isLocalConference']) * points.local +
    appreciationFlagCount(value['isOrganizing']) * points.organizing;
  return clamp(round2(total), APPRECIATION_SCORE_LIMITS.conferenceParticipation);
};

export const appreciationReviewScore = (value: unknown): number => {
  if (!isRecord(value)) return 0;
  const total = ['isInternational', 'isThesis', 'isBook', 'isPromotionCommittee'].reduce(
    (sum, key) => sum + appreciationFlagCount(value[key]) * 0.5,
    0,
  );
  return clamp(round2(total), APPRECIATION_SCORE_LIMITS.reviewActivities);
};

export const appreciationFundedResearchScore = (value: unknown): number => {
  if (!isRecord(value)) return 0;
  const points = { main: 1.5, participant: 1, university: 0.5, centerOrLab: 2 };
  const total =
    appreciationFlagCount(value['isMain']) * points.main +
    appreciationFlagCount(value['isParticipant']) * points.participant +
    appreciationFlagCount(value['isUni']) * points.university +
    appreciationFlagCount(value['isCenterOrLab']) * points.centerOrLab;
  return clamp(round2(total), APPRECIATION_SCORE_LIMITS.fundedResearch);
};

const PUBLICATION_SCOPE_ALIASES: Readonly<Record<string, string>> = {
  'دولي': 'international',
  'محلي': 'local',
  'فصل من كتاب': 'chapter',
  'مراجعة': 'review',
};

const PUBLICATION_SCOPE_POINTS: Readonly<Record<string, number>> = {
  international: 2,
  local: 1,
  chapter: 0.5,
  review: 0.5,
};

const publicationScopeOf = (value: unknown): string => {
  const raw = String(value ?? '').trim().toLowerCase();
  return PUBLICATION_SCOPE_ALIASES[raw] || raw;
};

export const appreciationPublishedWorksScore = (value: unknown): number => {
  if (!Array.isArray(value)) return 0;
  const total = value.reduce((sum, row) => {
    const scope = isRecord(row) ? publicationScopeOf(row['scope']) : '';
    return sum + (PUBLICATION_SCOPE_POINTS[scope] ?? 0);
  }, 0);
  return clamp(round2(total), APPRECIATION_SCORE_LIMITS.publishedWorks);
};

const normalizeArabicTitle = (value: unknown): string =>
  String(value ?? '')
    .trim()
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/[ًٌٍَُِّْـ]/g, '');

const titlesOf = (row: unknown): string[] => {
  if (!isRecord(row)) return [];
  const raw = row['title'] ?? row['administrativePosition'];
  const list = Array.isArray(raw) ? raw : [raw];
  return list
    .map((title) => String(title ?? '').trim())
    .filter((title): title is string => Boolean(title));
};

/** درجة الأنشطة المجتمعية = عدد العناوين المختلفة، بحد أقصى 15. */
export const appreciationCommunityActivitiesScore = (value: unknown): number => {
  if (!Array.isArray(value)) return 0;
  const titles = new Set<string>();
  const parentKey = normalizeArabicTitle(ADMINISTRATIVE_POSITION_PARENT);
  for (const row of value) {
    for (const title of titlesOf(row)) {
      const key = normalizeArabicTitle(title);
      if (key && key !== parentKey) titles.add(key);
    }
  }
  return clamp(titles.size, APPRECIATION_SCORE_LIMITS.communityActivitySub);
};

const administrativePositionPoints = (title: string): number => {
  const direct = APPRECIATION_ADMIN_POSITION_POINTS[title];
  if (direct !== undefined) return direct;
  const key = normalizeArabicTitle(title);
  const match = Object.keys(APPRECIATION_ADMIN_POSITION_POINTS).find(
    (candidate) => normalizeArabicTitle(candidate) === key,
  );
  return match ? APPRECIATION_ADMIN_POSITION_POINTS[match] : 0;
};

/** درجة المناصب الإدارية: 5/4/3 للمنصب، بحد أقصى 5 مهما تعددت. */
export const appreciationAdministrativePositionsScore = (value: unknown): number => {
  if (!Array.isArray(value)) return 0;
  const titles = new Set<string>();
  for (const row of value) {
    for (const title of titlesOf(row)) {
      const key = normalizeArabicTitle(title);
      if (key) titles.add(key);
    }
  }
  const total = [...titles].reduce(
    (sum, title) => sum + administrativePositionPoints(title),
    0,
  );
  return clamp(round2(total), APPRECIATION_SCORE_LIMITS.administrativePositions);
};

const activitySourceOf = (application: unknown, key: string): unknown => {
  if (!isRecord(application)) return undefined;
  const activity = application['scientificActivity'];
  if (!isRecord(activity)) return undefined;
  if (activity[key] !== undefined) return activity[key];
  const academic = activity['academicActivities'];
  if (isRecord(academic) && academic[key] !== undefined) return academic[key];
  return undefined;
};

const publishingOf = (application: unknown): unknown => {
  if (!isRecord(application)) return undefined;
  return application['internationalPublishing'];
};

/** مصدر بند من قسم الأنشطة الإدارية والمجتمعية (مفاتيح الباك المختلفة عن أسماء البنود). */
const communitySourceOf = (application: unknown, path: string): unknown => {
  if (!isRecord(application)) return undefined;
  const activity = application['scientificActivity'];
  if (!isRecord(activity)) return undefined;
  if (path === 'communityActivitySub') {
    return Array.isArray(activity['communityActivities']) ? activity['communityActivities'] : undefined;
  }
  if (path === 'administrativePositions') {
    return Array.isArray(activity['administrativePositions'])
      ? activity['administrativePositions']
      : undefined;
  }
  return undefined;
};

/**
 * الدرجة المحتسبة من بيانات الطلب لبند معيّن.
 * ترجع `null` إذا لم تكن بيانات المصدر موجودة (حينها يُقبل إدخال المحكّم،
 * كما يفعل الباك عند غياب بيانات الطلب).
 */
export const appreciationCriterionScore = (
  application: unknown,
  groupKey: AppreciationEvaluationGroupKey,
  path: string,
): number | null => {
  if (groupKey === 'scipScore') {
    const publishing = publishingOf(application);
    if (!isRecord(publishing)) return null;
    if (path === 'hindexScore') return appreciationHIndexScore(publishing['hIndex']);
    if (path === 'citationsScore') return appreciationCitationsScore(publishing['citations']);
    return null;
  }

  if (groupKey === 'scientificActivity') {
    const source = activitySourceOf(application, path);
    if (source === undefined) return null;
    switch (path) {
      case 'awardsGrantsPatents':
        return appreciationAwardsScore(source);
      case 'scientificBodyMembership':
        return appreciationMembershipScore(source);
      case 'conferenceParticipation':
        return appreciationConferenceScore(source);
      case 'thesisSupervision':
        return appreciationSupervisionScore(source);
      case 'publishedWorks':
        return appreciationPublishedWorksScore(source);
      case 'reviewActivities':
        return appreciationReviewScore(source);
      case 'fundedResearch':
        return appreciationFundedResearchScore(source);
      default:
        return null;
    }
  }

  if (groupKey === 'communityActivity') {
    const source = communitySourceOf(application, path);
    if (source === undefined) return null;
    if (path === 'communityActivitySub') return appreciationCommunityActivitiesScore(source);
    if (path === 'administrativePositions') {
      return appreciationAdministrativePositionsScore(source);
    }
  }

  return null;
};

/** شرح مختصر لسبب الدرجة المحتسبة — يُعرض للمحكّم أسفل البند. */
export const appreciationCriterionReason = (
  application: unknown,
  groupKey: AppreciationEvaluationGroupKey,
  path: string,
): string => {
  if (groupKey === 'scipScore') {
    const publishing = publishingOf(application);
    if (!isRecord(publishing)) return '';
    if (path === 'hindexScore') {
      const hIndex = toNumber(publishing['hIndex']);
      const score = appreciationHIndexScore(hIndex);
      return hIndex === null || score === null ? '' : `H-index = ${hIndex} ← ${score} درجة`;
    }
    if (path === 'citationsScore') {
      const citations = toNumber(publishing['citations']);
      const score = appreciationCitationsScore(citations);
      return citations === null || score === null
        ? ''
        : `${citations} استشهاد ← ${score} درجة (كل 100 استشهاد = درجة)`;
    }
    return '';
  }

  if (groupKey === 'scientificActivity') {
    const source = activitySourceOf(application, path);
    if (source === undefined) return '';
    switch (path) {
      case 'awardsGrantsPatents':
        return `وفق نقاط الجوائز والمنح والبراءات المعلنة ← ${appreciationAwardsScore(source)} درجة`;
      case 'scientificBodyMembership':
        return `وفق نقاط العضوية والهيئات المعلنة ← ${appreciationMembershipScore(source)} درجة`;
      case 'conferenceParticipation':
        return `وفق نقاط المشاركة في المؤتمرات وورش العمل ← ${appreciationConferenceScore(source)} درجة`;
      case 'thesisSupervision': {
        const wrapped = isRecord(source) ? source['isSupervised'] ?? source : source;
        const count = appreciationFlagCount(wrapped);
        return `عدد الرسائل = ${count} ← ${appreciationSupervisionScore(source)} درجة (كل 3 رسائل = درجة)`;
      }
      case 'publishedWorks': {
        const count = Array.isArray(source) ? source.length : 0;
        return `عدد المؤلفات = ${count} ← ${appreciationPublishedWorksScore(source)} درجة`;
      }
      case 'reviewActivities': {
        const count = isRecord(source)
          ? ['isInternational', 'isThesis', 'isBook', 'isPromotionCommittee'].reduce(
              (sum, key) => sum + appreciationFlagCount(source[key]),
              0,
            )
          : 0;
        return `عدد أنشطة التحكيم = ${count} ← ${appreciationReviewScore(source)} درجة (نصف درجة لكل نشاط)`;
      }
      case 'fundedResearch':
        return `وفق نقاط المشروعات الممولة والمراكز والمعامل ← ${appreciationFundedResearchScore(source)} درجة`;
      default:
        return '';
    }
  }

  if (groupKey === 'communityActivity') {
    const source = communitySourceOf(application, path);
    if (source === undefined) return '';
    if (path === 'communityActivitySub') {
      const count = Array.isArray(source)
        ? new Set(
            source.flatMap((row) =>
              titlesOf(row)
                .map((title) => normalizeArabicTitle(title))
                .filter((title) => title && title !== normalizeArabicTitle(ADMINISTRATIVE_POSITION_PARENT)),
            ),
          ).size
        : 0;
      return `عدد الأنشطة المختلفة = ${count} ← ${appreciationCommunityActivitiesScore(source)} درجة`;
    }
    if (path === 'administrativePositions') {
      const titles = Array.isArray(source)
        ? [...new Set(source.flatMap((row) => titlesOf(row)))]
        : [];
      return titles.length
        ? `المناصب: ${titles.join('، ')} ← ${appreciationAdministrativePositionsScore(source)} درجة`
        : `لا توجد مناصب مسجلة ← ${appreciationAdministrativePositionsScore(source)} درجة`;
    }
  }

  return '';
};
