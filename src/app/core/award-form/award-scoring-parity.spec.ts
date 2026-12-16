import { AwardKindKey } from './award-kinds.config';
import { AWARD_SCORING, awardItemMaxOf, awardSectionMaxOf } from './award-scoring.config';
import { SUPERIORITY_EVALUATION_GROUPS } from '../../superiority/models/superiority.models';
import { ENCOURAGING_EVALUATION_GROUPS } from '../../encouraging/models/encouraging.models';
import { APPRECIATION_EVALUATION_GROUPS } from '../../appreciation/models/appreciation.models';
import { HUMAN_EVALUATION_GROUPS as SUPERIORITY_HUMAN_GROUPS } from '../../superiority-human/models/superiority-human.models';
import { HUMAN_EVALUATION_GROUPS as ENCOURAGING_HUMAN_GROUPS } from '../../encouraging-human/models/encouraging-human.models';
import { HUMAN_EVALUATION_GROUPS as APPRECIATION_HUMAN_GROUPS } from '../../appreciation-human/models/appreciation-human.models';
import { APPRECIATION_SCORE_LIMITS } from '../../appreciation/utils/appreciation-scoring';
import { HUMAN_SCORE_LIMITS } from '../../appreciation-human/utils/appreciation-human-scoring';

const itemMax = (kind: string, key: string): number => awardItemMaxOf(kind, key) as number;
const sectionMax = (kind: string, key: string): number => awardSectionMaxOf(kind, key) as number;

/**
 * تطابق المصدر الوحيد للدرجات: AWARD_SCORING في award-scoring.config هو
 * المصدر المركزي المطابق لسكورنج الباك، وكل الشاشات (فورم/تقييم/تفاصيل/هنتس)
 * تشتق أرقامها منه. هذا الاختبار يفشل لو انحرف أي رقم محلي عنه.
 */
interface GroupLike {
  key: string;
  maxTotal: number;
  criteria: Array<{ path: string; max: number }>;
}

const GROUPS: Record<string, readonly GroupLike[]> = {
  superiority: SUPERIORITY_EVALUATION_GROUPS,
  encouraging: ENCOURAGING_EVALUATION_GROUPS,
  appreciation: APPRECIATION_EVALUATION_GROUPS,
  superiorityHuman: SUPERIORITY_HUMAN_GROUPS,
  encouragingHuman: ENCOURAGING_HUMAN_GROUPS,
  appreciationHuman: APPRECIATION_HUMAN_GROUPS,
};

/** تحويل مسارات الموديلز المحلية إلى مفاتيح بنود المصدر المركزي. */
const resolveItemKey = (kind: string, groupKey: string, path: string): string => {
  if (path === 'total') return groupKey === 'block6' ? 'block6' : 'internationalResearchEvaluation';
  if (kind === 'appreciationHuman' && path === 'councilApprovedResearchScore') return 'scientificPublishing';
  const aliases: Record<string, string> = {
    councilApprovedResearchScore: 'councilApprovedResearch',
    internationalResearchScore: 'internationalResearchEvaluation',
    publishedWorks_reviewActivities_thesisSupervision: 'academicActivities',
    publishedWorks_reviewActivities_fundedResearch_bookTranslation: 'combinedGroupScore',
    communityActivitiesSub: 'communityActivities',
  };
  if (itemMax(kind, path) !== undefined) return path;
  if (aliases[path]) return aliases[path];
  return path.endsWith('Score') ? path.slice(0, -5) : path;
};

const resolveSectionKey = (kind: string, groupKey: string): string | null => {
  if (kind === 'superiorityHuman' && groupKey === 'councilApprovedResearchScore') return 'councilApprovedResearch';
  if (kind === 'appreciationHuman' && groupKey === 'councilApprovedResearchScore') return 'scientificPublishing';
  const sections: Record<string, string> = {
    scipScore: 'internationalPublication',
    internationalResearchEvaluationScore: 'internationalResearchEvaluation',
    scientificActivity: 'scientificActivity',
    communityActivity: 'communityActivity',
    publishing: 'scientificPublishing',
    communityActivities: 'communityActivity',
  };
  return sections[groupKey] ?? null;
};

describe('تطابق درجات المصدر المركزي (AWARD_SCORING) مع كل الشاشات', () => {
  (Object.keys(GROUPS) as AwardKindKey[]).forEach((kind) => {
    it(`${kind}: إجماليات مجموعات التقييم تجمع إلى 100 وتطابق أقسام المصدر المركزي`, () => {
      const groups = GROUPS[kind];
      const sum = groups.reduce((acc, g) => acc + g.maxTotal, 0);
      expect(sum).toBe(AWARD_SCORING[kind].total);
      groups.forEach((group) => {
        if (kind === 'superiorityHuman' && group.key === 'block6') {
          expect(group.maxTotal).toBe(itemMax(kind, 'block6'));
          return;
        }
        if (kind === 'superiorityHuman' && group.key === 'scientificActivity') {
          // المجموعة تستثني block6 المنفصلة، فمجموعها = القسم − block6
          expect(group.maxTotal).toBe(
            (sectionMax(kind, 'scientificActivity') ?? 0) - (itemMax(kind, 'block6') ?? 0),
          );
          return;
        }
        const sectionKey = resolveSectionKey(kind, group.key);
        expect(sectionKey).withContext(`${kind} group ${group.key} بلا قسم مركزي مقابل`).toBeTruthy();
        expect(group.maxTotal).toBe(sectionMax(kind, sectionKey as string));
      });
    });

    it(`${kind}: سقوف بنود التقييم مطابقة لبنود المصدر المركزي`, () => {
      GROUPS[kind].forEach((group) => {
        group.criteria.forEach((criterion) => {
          const itemKey = resolveItemKey(kind, group.key, criterion.path);
          const centralMax = itemMax(kind, itemKey);
          expect(centralMax).withContext(`${kind} ${group.key}.${criterion.path} -> ${itemKey} غير موجود مركزياً`).toBeDefined();
          expect(criterion.max).toBe(centralMax);
        });
      });
    });
  });

  it('حدود احتساب التقديرية (علوم): مطابقة للمصدر المركزي', () => {
    const kind = 'appreciation';
    expect(APPRECIATION_SCORE_LIMITS.publication).toBe(sectionMax(kind, 'internationalPublication'));
    expect(APPRECIATION_SCORE_LIMITS.scientificActivity).toBe(sectionMax(kind, 'scientificActivity'));
    expect(APPRECIATION_SCORE_LIMITS.communityActivity).toBe(sectionMax(kind, 'communityActivity'));
    expect(APPRECIATION_SCORE_LIMITS.final).toBe(AWARD_SCORING[kind].total);
    (
      [
        'hindexScore',
        'citationsScore',
        'awardsGrantsPatents',
        'scientificBodyMembership',
        'conferenceParticipation',
        'thesisSupervision',
        'publishedWorks',
        'reviewActivities',
        'fundedResearch',
        'communityActivitySub',
        'administrativePositions',
      ] as const
    ).forEach((key) => {
      expect(APPRECIATION_SCORE_LIMITS[key]).withContext(`APPRECIATION_SCORE_LIMITS.${key}`).toBe(itemMax(kind, key));
    });
  });

  it('حدود احتساب التقديرية (إنسانية): مطابقة للمصدر المركزي', () => {
    const kind = 'appreciationHuman';
    expect(HUMAN_SCORE_LIMITS.publication).toBe(sectionMax(kind, 'scientificPublishing'));
    expect(HUMAN_SCORE_LIMITS.scientificActivity).toBe(sectionMax(kind, 'scientificActivity'));
    expect(HUMAN_SCORE_LIMITS.communityActivity).toBe(sectionMax(kind, 'communityActivity'));
    expect(HUMAN_SCORE_LIMITS.final).toBe(AWARD_SCORING[kind].total);
    expect(HUMAN_SCORE_LIMITS.awardsGrantsPatents).toBe(itemMax(kind, 'awardsGrantsPatents'));
    expect(HUMAN_SCORE_LIMITS.scientificBodyMembership).toBe(itemMax(kind, 'scientificBodyMembership'));
    expect(HUMAN_SCORE_LIMITS.conferenceParticipation).toBe(itemMax(kind, 'conferenceParticipation'));
    expect(HUMAN_SCORE_LIMITS.thesisSupervision).toBe(itemMax(kind, 'thesisSupervision'));
    expect(HUMAN_SCORE_LIMITS.combinedActivityMax).toBe(itemMax(kind, 'combinedGroupScore'));
    expect(HUMAN_SCORE_LIMITS.communityActivitiesSub).toBe(itemMax(kind, 'communityActivities'));
    expect(HUMAN_SCORE_LIMITS.administrativePositions).toBe(itemMax(kind, 'administrativePositions'));
  });
});
