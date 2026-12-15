import {
  HUMAN_SCORE_LIMITS,
  humanAdministrativePositionsScore,
  humanAwardsScore,
  humanCombinedActivityScore,
  humanCommunityActivitiesScore,
  humanConferenceScore,
  humanCountedResearchIndexes,
  humanCouncilResearchParts,
  humanCriterionScore,
  humanInternationalResearchParts,
  humanMembershipScore,
  humanThesisSupervisionScore,
} from './appreciation-human-scoring';

/**
 * احتساب درجات «جائزة الجامعة التقديرية — العلوم الإنسانية والتربوية
 * والتجارية» — مرآة لقواعد الباك (utils/appreciation/human/scoring.js).
 * لا تُستخدم في أي جائزة أخرى.
 */
describe('احتساب درجات التقديرية (الإنسانية)', () => {
  it('حدود الأقسام: أ=35، ب=40، ج=25، المجموع 100', () => {
    expect(HUMAN_SCORE_LIMITS.publication).toBe(35);
    expect(HUMAN_SCORE_LIMITS.scientificActivity).toBe(40);
    expect(HUMAN_SCORE_LIMITS.communityActivity).toBe(25);
    expect(HUMAN_SCORE_LIMITS.final).toBe(100);
    expect(HUMAN_SCORE_LIMITS.maxResearchPapers).toBe(7);
  });

  describe('أبحاث المجلس الأعلى (آخر 5 سنوات)', () => {
    const cases: Array<[string, boolean, number]> = [
      ['7', true, 5], ['7', false, 4],
      ['5-6', true, 4], ['5-6', false, 3],
      ['3-4', true, 3], ['3-4', false, 2],
      ['1-2', true, 2], ['1-2', false, 1],
    ];
    cases.forEach(([band, specialized, expected]) => {
      it(`تقييم ${band} ${specialized ? 'متخصصة' : 'غير متخصصة'} ← ${expected}`, () => {
        const parts = humanCouncilResearchParts({
          councilRatingBand: band,
          isSpecialized: specialized,
        });
        expect(parts?.total).toBe(expected);
        expect(parts?.researchScore).toBe(expected);
        expect(parts?.researcherRoleScore).toBe(0);
      });
    });

    it('بيانات ناقصة ← null', () =>
      expect(humanCouncilResearchParts({ isSpecialized: true })).toBeNull());
  });

  describe('الأبحاث الدولية: الجدول الكلي = درجة البحث + درجة الدور', () => {
    const roleScore = { 'وحيد': 2, 'مراسل': 1, 'مشارك': 0.5 } as const;
    const base: Record<string, Record<string, number>> = {
      q1: { 'وحيد': 7, 'مراسل': 6, 'مشارك': 5 },
      q2: { 'وحيد': 6, 'مراسل': 5, 'مشارك': 4 },
      q3: { 'وحيد': 5, 'مراسل': 4, 'مشارك': 3 },
      q4: { 'وحيد': 4, 'مراسل': 3, 'مشارك': 2 },
    };

    Object.entries(base).forEach(([quartile, roles]) => {
      Object.entries(roles).forEach(([role, specializedTotal]) => {
        it(`${quartile.toUpperCase()} ${role} متخصصة ← ${specializedTotal} (بحث ${specializedTotal - roleScore[role as keyof typeof roleScore]} + دور ${roleScore[role as keyof typeof roleScore]})`, () => {
          const parts = humanInternationalResearchParts({
            quartile,
            researcherRole: role,
            isSpecialized: true,
          });
          expect(parts?.total).toBe(specializedTotal);
          expect(parts?.researcherRoleScore).toBe(roleScore[role as keyof typeof roleScore]);
          expect(parts?.researchScore).toBe(specializedTotal - roleScore[role as keyof typeof roleScore]);
        });

        it(`${quartile.toUpperCase()} ${role} غير متخصصة ← ${specializedTotal - 1}`, () => {
          const parts = humanInternationalResearchParts({
            quartile,
            researcherRole: role,
            isSpecialized: false,
          });
          expect(parts?.total).toBe(specializedTotal - 1);
        });
      });
    });

    it('Q1 وحيد متخصصة: بحث=5 + دور=2 = 7', () => {
      expect(
        humanInternationalResearchParts({ quartile: 'q1', researcherRole: 'وحيد', isSpecialized: true }),
      ).toEqual({ total: 7, researchScore: 5, researcherRoleScore: 2 });
    });

    it('قيم journalRole القديمة تُطبَّع لدور الباحث', () => {
      const parts = humanInternationalResearchParts({
        quartile: 'Q1',
        journalRole: 'باحث مراسل',
        isSpecialized: true,
      });
      expect(parts?.total).toBe(6);
      expect(parts?.researcherRoleScore).toBe(1);
    });
  });

  describe('احتساب أفضل 7 أبحاث ضمن آخر 5 سنوات', () => {
    const application = { createdAt: '2026-01-15T00:00:00.000Z' };
    const rows = (totals: number[], year = 2025) =>
      totals.map((total) => ({ total, publishDate: `${year}-06-01` }));

    it('8 أبحاث ← أفضل 7 فقط', () => {
      const counted = humanCountedResearchIndexes(rows([1, 2, 3, 4, 5, 6, 7, 7]), application);
      expect(counted.size).toBe(7);
      expect(counted.has(0)).toBeFalse(); // الأضعف (1) خارج الحساب
    });

    it('بحث أقدم من 5 سنوات لا يُحتسب حتى لو كان الأعلى درجة', () => {
      const all = rows([7, 7, 7, 7, 7, 7, 7]);
      all.push({ total: 7, publishDate: '2019-06-01' });
      const counted = humanCountedResearchIndexes(all, application);
      expect(counted.has(7)).toBeFalse();
      expect(counted.size).toBe(7);
    });

    it('تساوي الدرجات ← الأسبق أولًا', () => {
      const counted = humanCountedResearchIndexes(rows([5, 5, 5, 5, 5, 5, 5, 5]), application);
      expect(counted.has(7)).toBeFalse();
      expect(counted.has(0)).toBeTrue();
    });
  });

  describe('القسم (ب)', () => {
    it('الجوائز والمنح وبراءات الاختراع: عالمي=2، إقليمي=1، محلي=0.5 بسقف 5', () => {
      expect(
        humanAwardsScore({
          isGlobal: { active: true, award: { active: true, count: 1 }, patents: { active: true, count: 1 } },
          isRegional: { active: true, award: { active: true, count: 1 } },
          isLocal: { active: true, award: { active: true, count: 1 } },
        }),
      ).toBe(5);
      expect(
        humanAwardsScore({ isGlobal: { active: true, award: { active: true, count: 9 } } }),
      ).toBe(5);
    });

    it('العضوية: تحرير مجلة Scopus/WOS=1، جمعية متخصصة=0.5 بسقف 5', () => {
      expect(
        humanMembershipScore({
          isInternational: { active: true, count: 2 },
          isSpecial: { active: true, count: 1 },
        }),
      ).toBe(2.5);
    });

    it('المؤتمرات: بإلقاء بحث شرط أساسي، والمعرض الفني=0.5 بسقف 5', () => {
      expect(
        humanConferenceScore({
          isInternationalConference: { active: true, count: 1 },
          isLocalConference: { active: true, count: 1 },
          isParticipatingConference: { active: true, count: 1 },
          isInternationalArtsExhibition: { active: true, count: 1 },
          isLocalArtsExhibition: { active: true, count: 1 },
        }),
      ).toBe(3);
    });

    it('الإشراف: درجة لكل رسالة بسقف 15', () => {
      expect(humanThesisSupervisionScore({ isSupervised: { active: true, count: 1 } })).toBe(1);
      expect(humanThesisSupervisionScore({ isSupervised: { active: true, count: 5 } })).toBe(5);
      expect(humanThesisSupervisionScore({ isSupervised: { active: true, count: 15 } })).toBe(15);
      expect(humanThesisSupervisionScore({ isSupervised: { active: true, count: 40 } })).toBe(15);
    });

    it('البند المجمع (ب5): كتاب دولي=2، محلي=1، فصل=1؛ تحكيم دولي=1 ومحلي=0.5 ولجان ترقيات=1؛ ترجمة=3؛ PI=2 ومشارك=1 وجامعي=0.5 — بسقف 10', () => {
      expect(
        humanCombinedActivityScore({
          publishedWorks: [{ scope: 'international' }, { scope: 'local' }, { scope: 'chapter' }],
          reviewActivities: {
            isInternational: { active: true, count: 1 },
            isLocal: { active: true, count: 1 },
            isPromotionCommittee: { active: true, count: 1 },
          },
          fundedResearch: { isMain: { active: true, count: 1 } },
          bookTranslations: [],
        }),
      ).toBe(8.5); // مؤلفات 4 + تحكيم 2.5 + مشروعات 2
    });

    it('البند المجمع لا يتجاوز 10 مهما كثرت العناصر', () => {
      expect(
        humanCombinedActivityScore({
          publishedWorks: Array.from({ length: 10 }, () => ({ scope: 'international' })),
          reviewActivities: { isInternational: { active: true, count: 10 } },
        }),
      ).toBe(10);
    });

    it('تحقيق وترجمة الكتب: 3 درجات للكتاب', () => {
      expect(
        humanCombinedActivityScore({ bookTranslations: [{ title: 'كتاب' }] }),
      ).toBe(3);
    });
  });

  describe('القسم (ج)', () => {
    it('الأنشطة المختلفة: قيم الاستمارة الرسمية بسقف 20', () => {
      expect(
        humanCommunityActivitiesScore([
          { title: 'المشاركة في إعداد وتنفيذ البرامج الدراسية' },
          { title: 'المشروعات القومية' },
          { title: 'مدير وحدة الجودة بالكلية' },
          { title: 'عضو بأحد المعايير' },
        ]),
      ).toBe(9); // 2 + 3 + 3 + 1
    });

    it('الأنشطة لا تتجاوز 20 ولا تُحتسب العناوين المكررة أو عنوان المناصب', () => {
      expect(
        humanCommunityActivitiesScore([
          { title: 'المشروعات القومية' },
          { title: 'المشروعات القومية' },
          { title: 'مناصب إدارية' },
          { title: 'مدير وحدة الجودة بالكلية' },
          { title: 'المشاركة في إعداد وتنفيذ البرامج الدراسية' },
          { title: 'استشارات وخدمات مجتمعية' },
          { title: 'برامج ذات مردود مجتمعي' },
          { title: 'الاشتراك في جمعيات خيرية ومنظمات المجتمع المدني' },
          { title: 'المشاركة في الأعمال الإنشائية' },
          { title: 'رئيس معيار' },
          { title: 'أنشطة طلابية ومجتمعية' },
        ]),
      ).toBe(20);
    });

    it('المناصب الإدارية: مرموقة=5، عميد/وكيل=4، رئيس قسم/مدير برنامج=3 — بسقف 5', () => {
      expect(humanAdministrativePositionsScore([{ title: 'رئيس جامعة' }])).toBe(5);
      expect(humanAdministrativePositionsScore([{ title: 'عميد كلية' }])).toBe(4);
      expect(humanAdministrativePositionsScore([{ title: 'رئيس قسم' }])).toBe(3);
      expect(
        humanAdministrativePositionsScore([{ title: 'عميد كلية' }, { title: 'رئيس قسم' }]),
      ).toBe(5);
    });

    it('المناصب المدمجة داخل الأنشطة المجتمعية تُحتسب أيضًا', () => {
      expect(
        humanAdministrativePositionsScore([], [
          { title: 'مناصب إدارية', administrativePosition: 'وكيل كلية' },
        ]),
      ).toBe(4);
    });
  });

  describe('الدرجة المحتسبة لبند من بيانات الطلب', () => {
    const application = {
      scientificActivity: {
        awardsGrantsPatents: {
          isGlobal: { active: true, award: { active: true, count: 1 } },
        },
        thesisSupervision: { isSupervised: { active: true, count: 20 } },
        communityActivities: [{ title: 'المشروعات القومية' }],
        administrativePositions: [{ title: 'رئيس قسم' }],
      },
    };

    it('بنود القسمين (ب) و(ج) من بيانات الطلب', () => {
      expect(humanCriterionScore(application, 'scientificActivity', 'awardsGrantsPatents')).toBe(2);
      expect(humanCriterionScore(application, 'scientificActivity', 'thesisSupervision')).toBe(15);
      expect(humanCriterionScore(application, 'communityActivities', 'communityActivitiesSub')).toBe(3);
      expect(humanCriterionScore(application, 'communityActivities', 'administrativePositions')).toBe(3);
    });

    it('البند غير المتوفر في الطلب يرجع null (تُقبل درجة المحكّم)', () => {
      expect(humanCriterionScore(application, 'scientificActivity', 'conferenceParticipation')).toBeNull();
    });
  });
});
