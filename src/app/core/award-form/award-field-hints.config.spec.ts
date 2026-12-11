import { AwardKindKey } from './award-kinds.config';
import { assertAwardTotals } from './award-scoring.config';
import {
  awardFieldHints,
  categoryScoreHint,
  proofScoreHint,
  scoreMaxOf,
} from './award-field-hints.config';

const SCORED_KINDS: AwardKindKey[] = [
  'superiority',
  'encouraging',
  'appreciation',
  'superiorityHuman',
  'encouragingHuman',
  'appreciationHuman',
];

describe('award-field-hints (إرشادات درجات المتقدم)', () => {
  it('حدود AWARD_SCORING تجمع إلى 100 لكل جائزة', () => {
    expect(() => assertAwardTotals()).not.toThrow();
  });

  SCORED_KINDS.forEach((kind) => {
    it(`${kind}: كل الإرشادات الأساسية فيها درجات وشرح ورفع`, () => {
      const hints = awardFieldHints(kind);
      [hints.personal, hints.publishedWorks, hints.communityActivities, hints.administrativePositions]
        .forEach((hint) => {
          expect(hint.points.length).toBeGreaterThan(0);
          expect(hint.detail.length).toBeGreaterThan(0);
          expect(hint.upload.length).toBeGreaterThan(0);
        });
      Object.values(hints.byCategory).forEach((hint) => {
        expect(hint.points).toBeTruthy(`${kind} category without points`);
        expect(hint.detail).toBeTruthy(`${kind} category without detail`);
        expect(hint.upload).toBeTruthy(`${kind} category without upload`);
      });
    });

    it(`${kind}: شارة الدرجات مطابقة للحد الأقصى في AWARD_SCORING`, () => {
      const awards = categoryScoreHint(kind, 'awardsGrantsPatents');
      expect(awards.points).toContain(String(scoreMaxOf(kind, 'awardsGrantsPatents')));
      const membership = categoryScoreHint(kind, 'scientificBodyMembership');
      expect(membership.points).toContain(String(scoreMaxOf(kind, 'scientificBodyMembership')));
    });

    it(`${kind}: إرشاد زر الرفع يتبع مفتاح الملف في الاستمارة`, () => {
      const proofKeys = [
        'scientificActivity.awardsGrantsPatents.isGlobal.award',
        'scientificActivity.publishedWorks.0',
        'scientificActivity.communityActivities.0',
        'scientificActivity.administrativePositions.0',
        'publishedWorks.0',
        'communityActivities.0',
        'administrativePositions.0',
      ];
      proofKeys.forEach((key) => {
        const hint = proofScoreHint(kind, key);
        expect(hint.upload.length).toBeGreaterThan(0);
        expect(hint.points.length).toBeGreaterThan(0);
        expect(hint.detail.length).toBeGreaterThan(0);
      });
    });
  });

  it('التفوق التطبيقي: المناصب الإدارية ضمن بند المشاركة المجتمعية (حتى 5)', () => {
    const hint = categoryScoreHint('superiority', 'administrativePositions');
    expect(hint.points).toContain('5');
    expect(hint.detail).toContain('مجتمعية');
  });

  it('أبحاث المجلس الأعلى تظهر للإنسانية فقط، والتقديرية التطبيقية بلا خطوة أبحاث', () => {
    expect(awardFieldHints('superiorityHuman').councilResearch).toBeTruthy();
    expect(awardFieldHints('superiority').councilResearch).toBeUndefined();
    expect(awardFieldHints('appreciation').internationalResearch).toBeUndefined();
    expect(awardFieldHints('encouragingHuman').classificationResearch).toBeTruthy();
  });
});
