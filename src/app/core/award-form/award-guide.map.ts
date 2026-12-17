import { AwardKindKey } from './award-kinds.config';
import { AWARD_SCORING } from './award-scoring.config';

/**
 * مسار كل بند في دليل الدرجات داخل كائن تقييم المحكّم.
 * المصدر الوحيد للربط بين مفتاح البند في award-scoring.config
 * ومسار القيمة في scoreAverages القادمة من السيرفر.
 * لا تخمين ولا اشتقاق للأسماء، وأي بند بلا مسار يظهر بلا متوسط.
 */
const SCIENCE_BASE: Record<string, string> = {
  hindexScore: 'scipScore.hindexScore',
  citationsScore: 'scipScore.citationsScore',
  quartileScore: 'internationalResearchEvaluationScore.quartileScore',
  researchRoleScore: 'internationalResearchEvaluationScore.researchRoleScore',
};

const SCIENCE_ACTIVITY_KEYS = [
  'awardsGrantsPatents',
  'scientificBodyMembership',
  'conferenceParticipation',
  'academicActivities',
  'thesisSupervision',
  'publishedWorks',
  'reviewActivities',
  'fundedResearch',
  'communityActivities',
];

const activityPaths = (prefix: string): Record<string, string> =>
  SCIENCE_ACTIVITY_KEYS.reduce<Record<string, string>>((acc, key) => {
    acc[key] = `${prefix}.${key}`;
    return acc;
  }, {});

export const GUIDE_ITEM_PATHS: Record<AwardKindKey, Record<string, string>> = {
  encouraging: {
    ...SCIENCE_BASE,
    ...activityPaths('scientificActivity'),
  },
  superiority: {
    ...SCIENCE_BASE,
    ...activityPaths('scientificActivity'),
  },
  appreciation: {
    ...SCIENCE_BASE,
    ...activityPaths('scientificActivity'),
    communityActivitySub: 'communityActivity.communityActivitySub',
    administrativePositions: 'communityActivity.administrativePositions',
  },
  encouragingHuman: {
    councilApprovedResearch: 'councilApprovedResearchScore',
    internationalResearchEvaluation: 'internationalResearchScore',
    ...activityPaths('scientificActivity'),
  },
  superiorityHuman: {
    councilApprovedResearch: 'councilApprovedResearchScore',
    internationalResearchEvaluation: 'internationalResearchScore',
    awardsGrantsPatents: 'scientificActivity.awardsGrantsPatents',
    scientificBodyMembership: 'scientificActivity.scientificBodyMembership',
    conferenceParticipation: 'scientificActivity.conferenceParticipation',
    thesisSupervision: 'scientificActivity.thesisSupervision',
    combinedGroupScore: 'scientificActivity.publishedWorks_reviewActivities_fundedResearch_bookTranslation',
    block6: 'scientificActivity.communityActivities',
  },
  appreciationHuman: {
    scientificPublishing: 'internationalResearchScore',
    awardsGrantsPatents: 'scientificActivity.awardsGrantsPatents',
    scientificBodyMembership: 'scientificActivity.scientificBodyMembership',
    conferenceParticipation: 'scientificActivity.conferenceParticipation',
    thesisSupervision: 'scientificActivity.thesisSupervision',
    combinedGroupScore: 'scientificActivity.publishedWorks_reviewActivities_fundedResearch_bookTranslation',
    communityActivities: 'communityActivities.communityActivitiesSub',
    administrativePositions: 'communityActivities.administrativePositions',
  },
  scientificPublishing: {},
};

const readPath = (source: unknown, path: string): unknown => {
  if (!source || typeof source !== 'object' || !path) return undefined;
  let current: any = source;
  for (const part of path.split('.')) {
    if (current === null || current === undefined || typeof current !== 'object') {
      return undefined;
    }
    current = current[part];
  }
  return current;
};

/**
 * متوسط البند كما يرسله السيرفر في summary.scoreAverages.
 * الدالة تقرأ فقط، ولا تجمع ولا تحسب أي درجة.
 */
export const guideAverageOf = (
  kind: AwardKindKey,
  itemKey: string,
  scoreAverages: unknown,
): number | null => {
  const path = GUIDE_ITEM_PATHS[kind]?.[itemKey];
  if (!path) return null;
  const value = readPath(scoreAverages, path);
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
};

/** كل مفاتيح بنود الجائزة من المصدر المشترك — للاستخدام في العرض فقط. */
export const guideItemKeysOf = (kind: AwardKindKey): string[] =>
  (AWARD_SCORING[kind]?.sections || []).flatMap((section) =>
    section.items.map((item) => item.key),
  );
