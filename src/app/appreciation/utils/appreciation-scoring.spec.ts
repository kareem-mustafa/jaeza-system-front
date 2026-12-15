import {
  appreciationAdministrativePositionsScore,
  appreciationAwardsScore,
  appreciationCitationsScore,
  appreciationCommunityActivitiesScore,
  appreciationCriterionScore,
  appreciationHIndexScore,
  appreciationSupervisionScore,
} from './appreciation-scoring';

/**
 * احتساب درجات «جائزة الجامعة التقديرية في العلوم» — مرآة لقواعد الباك
 * (utils/appreciation/general/scoring.js). لا تُستخدم في أي جائزة أخرى.
 */
describe('احتساب درجات التقديرية (العلوم)', () => {
  describe('H-index = min(H-index, 25)', () => {
    it('0 → 0', () => expect(appreciationHIndexScore(0)).toBe(0));
    it('12 → 12', () => expect(appreciationHIndexScore(12)).toBe(12));
    it('30 → 25 (سقف)', () => expect(appreciationHIndexScore(30)).toBe(25));
    it('فارغ → null', () => expect(appreciationHIndexScore(null)).toBeNull());
  });

  describe('الاستشهادات = min(floor(Citations / 100), 15)', () => {
    it('لا تُحتسب المجموعة الناقصة: 99 → 0', () =>
      expect(appreciationCitationsScore(99)).toBe(0));
    it('100 → 1', () => expect(appreciationCitationsScore(100)).toBe(1));
    it('250 → 2', () => expect(appreciationCitationsScore(250)).toBe(2));
    it('2000 → 15 (سقف)', () => expect(appreciationCitationsScore(2000)).toBe(15));
  });

  describe('الإشراف على الرسائل = floor(العدد / 3) بحد أقصى 5', () => {
    it('2 → 0', () =>
      expect(appreciationSupervisionScore({ isSupervised: { active: true, count: 2 } })).toBe(0));
    it('8 → 2', () =>
      expect(appreciationSupervisionScore({ isSupervised: { active: true, count: 8 } })).toBe(2));
    it('30 → 5 (سقف)', () =>
      expect(appreciationSupervisionScore({ isSupervised: { active: true, count: 30 } })).toBe(5));
  });

  describe('الجوائز والمنح والبراءات: عالمي=2، إقليمي=1، محلي=0.5 بحد أقصى 5', () => {
    it('جائزة عالمية واحدة → 2', () =>
      expect(
        appreciationAwardsScore({
          isGlobal: { active: true, award: { active: true, count: 1 } },
        }),
      ).toBe(2));
    it('لا تتجاوز السقف 5', () =>
      expect(
        appreciationAwardsScore({
          isGlobal: {
            active: true,
            award: { active: true, count: 3 },
            grants: { active: true, count: 3 },
          },
        }),
      ).toBe(5));
  });

  describe('الأنشطة المجتمعية = عدد العناوين المختلفة بحد أقصى 15', () => {
    it('عنوانان مختلفان → 2 (مع تجاهل تكرار العنوان)', () =>
      expect(
        appreciationCommunityActivitiesScore([
          { title: 'نشاط أول' },
          { title: 'نشاط أول' },
          { title: 'نشاط ثانٍ' },
        ]),
      ).toBe(2));
    it('لا يُحتسب عنوان «مناصب إدارية»', () =>
      expect(appreciationCommunityActivitiesScore([{ title: 'مناصب إدارية' }])).toBe(0));
  });

  describe('المناصب الإدارية: 5/4/3 بحد أقصى 5', () => {
    it('رئيس قسم → 3', () =>
      expect(appreciationAdministrativePositionsScore([{ title: 'رئيس قسم' }])).toBe(3));
    it('رئيس جامعة → 5', () =>
      expect(appreciationAdministrativePositionsScore([{ title: 'رئيس جامعة' }])).toBe(5));
    it('مجموع المناصب لا يتجاوز 5', () =>
      expect(
        appreciationAdministrativePositionsScore([{ title: 'رئيس جامعة' }, { title: 'عميد كلية' }]),
      ).toBe(5));
  });

  describe('الدرجة المحتسبة من بيانات الطلب', () => {
    const application = {
      internationalPublishing: { hIndex: 30, citations: 250 },
      scientificActivity: {
        awardsGrantsPatents: { isGlobal: { active: true, award: { active: true, count: 1 } } },
        thesisSupervision: { isSupervised: { active: true, count: 8 } },
        communityActivities: [{ title: 'نشاط أول' }, { title: 'نشاط ثانٍ' }],
        administrativePositions: [{ title: 'رئيس قسم' }],
      },
    };

    it('H-index وCitations من بيانات النشر', () => {
      expect(appreciationCriterionScore(application, 'scipScore', 'hindexScore')).toBe(25);
      expect(appreciationCriterionScore(application, 'scipScore', 'citationsScore')).toBe(2);
    });

    it('بنود الأنشطة العلمية من بيانات الطلب', () => {
      expect(
        appreciationCriterionScore(application, 'scientificActivity', 'awardsGrantsPatents'),
      ).toBe(2);
      expect(
        appreciationCriterionScore(application, 'scientificActivity', 'thesisSupervision'),
      ).toBe(2);
    });

    it('بنود الأنشطة المجتمعية من بيانات الطلب', () => {
      expect(
        appreciationCriterionScore(application, 'communityActivity', 'communityActivitySub'),
      ).toBe(2);
      expect(
        appreciationCriterionScore(application, 'communityActivity', 'administrativePositions'),
      ).toBe(3);
    });

    it('البند غير المتوفر في الطلب يرجع null (تُقبل درجة المحكّم)', () => {
      expect(
        appreciationCriterionScore(application, 'scientificActivity', 'conferenceParticipation'),
      ).toBeNull();
    });
  });
});
