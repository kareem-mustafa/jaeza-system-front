/**
 * إعدادات الدرجات الرسمية للجوائز السبعة — مصدر واحد للأقسام والحدود القصوى.
 * تُستخدم في شاشات التقييم (التحكيم) والطباعة، وفي إرشادات الدرجات
 * الظاهرة للمتقدم بجانب الحقول (award-field-hints.config).
 * كل جائزة مجموعها 100.
 */

export interface AwardScoreItem {
  key: string;
  label: string;
  max: number;
}

export interface AwardScoreSection {
  key: string;
  title: string;
  max: number;
  items: AwardScoreItem[];
}

export interface AwardScoreConfig {
  key: string;
  title: string;
  total: number;
  sections: readonly AwardScoreSection[];
}

/** جدول أبحاث المجلس الأعلى: [درجة المجلس, متخصص, غير متخصص] */
export const COUNCIL_SCORE_TABLE: ReadonlyArray<{ band: string; specialized: number; general: number }> = [
  { band: '7', specialized: 5, general: 4 },
  { band: '5-6', specialized: 4, general: 3 },
  { band: '3-4', specialized: 3, general: 2 },
  { band: '1-2', specialized: 2, general: 1 },
];

/** جدول الأبحاث الدولية: Quartile → الدور → (متخصص/غير متخصص) */
export const INTERNATIONAL_SCORE_TABLE = {
  q1: { single: [7, 6], corresponding: [6, 5], participant: [5, 4] },
  q2: { single: [6, 5], corresponding: [5, 4], participant: [4, 3] },
  q3: { single: [5, 4], corresponding: [4, 3], participant: [3, 2] },
  q4: { single: [4, 3], corresponding: [3, 2], participant: [2, 1] },
} as const;

/** قاعدة الدور: 0.5 للمؤلف الأول + 0.5 للمراسل (بحد أقصى 1 لكل بحث) */
export const ROLE_RULE_POINTS = { firstAuthor: 0.5, corresponding: 0.5, maxPerResearch: 1 };

const activity = (key: string, label: string, max: number): AwardScoreItem => ({ key, label, max });

export const AWARD_SCORING: Readonly<Record<string, AwardScoreConfig>> = {
  superiority: {
    key: 'superiority',
    title: 'جائزة الجامعة للتفوق — العلوم التطبيقية',
    total: 100,
    sections: [
      {
        key: 'internationalPublication',
        title: 'النشر العلمي الدولي',
        max: 35,
        items: [
          activity('hindexScore', 'H-index (نقطة لكل H حتى 20)', 20),
          activity('citationsScore', 'الاقتباسات (نقطة لكل 50 حتى 15)', 15),
        ],
      },
      {
        key: 'internationalResearchEvaluation',
        title: 'التقييم العلمي للبحوث الدولية (بحد أقصى 6 أبحاث)',
        max: 30,
        items: [
          activity('quartileScore', 'درجة Quartile لكل بحث (Q1=4 … Q4=1) حتى 24', 24),
          activity('researchRoleScore', 'قاعدة الدور: 0.5 أول مؤلف + 0.5 مراسل حتى 6', 6),
        ],
      },
      {
        key: 'scientificActivity',
        title: 'النشاط العلمي',
        max: 35,
        items: [
          activity('awardsGrantsPatents', 'الجوائز والمنح وبراءات الاختراع', 6),
          activity('scientificBodyMembership', 'الانضمام لهيئات النشر والجمعيات', 4),
          activity('conferenceParticipation', 'المؤتمرات وورش العمل', 4),
          activity('thesisSupervision', 'الإشراف على الرسائل', 4),
          activity('publishedWorks', 'المؤلفات (ملف + رابط)', 3),
          activity('reviewActivities', 'التحكيم', 3),
          activity('fundedResearch', 'المشروعات البحثية الممولة', 6),
          activity('communityActivities', 'المشاركة المجتمعية والإدارية', 5),
        ],
      },
    ],
  },
  encouraging: {
    key: 'encouraging',
    title: 'الجائزة التشجيعية — العلوم التطبيقية',
    total: 100,
    sections: [
      {
        key: 'internationalPublication',
        title: 'النشر العلمي الدولي',
        max: 35,
        items: [
          activity('hindexScore', 'H-index (1.5 لكل H حتى 20)', 20),
          activity('citationsScore', 'الاقتباسات (نقطة لكل 25 حتى 15)', 15),
        ],
      },
      {
        key: 'internationalResearchEvaluation',
        title: 'التقييم العلمي للبحوث الدولية (آخر 5 سنوات، بحد أقصى 5)',
        max: 35,
        items: [
          activity('quartileScore', 'Quartile لكل بحث (Q1=6 … Q4=3) حتى 30', 30),
          activity('researchRoleScore', 'قاعدة الدور حتى 5', 5),
        ],
      },
      {
        key: 'scientificActivity',
        title: 'النشاط العلمي والمجتمعي',
        max: 30,
        items: [
          activity('awardsGrantsPatents', 'الجوائز والمنح وبراءات الاختراع', 5),
          activity('scientificBodyMembership', 'الانضمام لهيئات النشر والجمعيات', 5),
          activity('conferenceParticipation', 'المؤتمرات (آخر 5 سنوات)', 5),
          activity('academicActivities', 'الإشراف + المؤلفات + التحكيم', 5),
          activity('fundedResearch', 'المشروعات الممولة + إنشاء المراكز والمعامل', 5),
          activity('communityActivities', 'البرامج والقوافل واللجان والجودة والمناصب', 5),
        ],
      },
    ],
  },
  appreciation: {
    key: 'appreciation',
    title: 'الجائزة التقديرية — العلوم التطبيقية',
    total: 100,
    sections: [
      {
        key: 'internationalPublication',
        title: 'النشر العلمي الدولي (لا يوجد تقييم أبحاث)',
        max: 40,
        items: [
          activity('hindexScore', 'H-index (نقطة لكل H حتى 25)', 25),
          activity('citationsScore', 'الاقتباسات (نقطة لكل 100 حتى 15)', 15),
        ],
      },
      {
        key: 'scientificActivity',
        title: 'الأنشطة العلمية',
        max: 40,
        items: [
          activity('awardsGrantsPatents', 'الجوائز والمنح وبراءات الاختراع', 5),
          activity('scientificBodyMembership', 'الانضمام لهيئات النشر والجمعيات', 5),
          activity('conferenceParticipation', 'المؤتمرات وورش العمل', 5),
          activity('thesisSupervision', 'الإشراف على الرسائل', 5),
          activity('publishedWorks', 'المؤلفات', 5),
          activity('reviewActivities', 'التحكيم', 5),
          activity('fundedResearch', 'المشروعات البحثية الممولة', 10),
        ],
      },
      {
        key: 'communityActivity',
        title: 'الأنشطة الإدارية والمجتمعية (يجب بلوغ 75% من الإجمالي)',
        max: 20,
        items: [
          activity('communityActivities', 'المشاركة المجتمعية (نقطة لكل نشاط)', 15),
          activity('administrativePositions', 'المناصب الإدارية', 5),
        ],
      },
    ],
  },
  superiorityHuman: {
    key: 'superiorityHuman',
    title: 'جائزة الجامعة للتفوق — العلوم الإنسانية',
    total: 100,
    sections: [
      {
        key: 'councilApprovedResearch',
        title: 'النشر العلمي: أبحاث المجلس الأعلى للجامعات',
        max: 20,
        items: [activity('councilApprovedResearch', 'أبحاث مجلات المجلس الأعلى (آخر 5 سنوات)', 20)],
      },
      {
        key: 'internationalResearchEvaluation',
        title: 'النشر العلمي: الأبحاث الدولية',
        max: 35,
        items: [activity('internationalResearchEvaluation', 'أبحاث المجلات الدولية (آخر 5 سنوات)', 35)],
      },
      {
        key: 'scientificActivity',
        title: 'الأنشطة العلمية والإدارية والمجتمعية',
        max: 45,
        items: [
          activity('awardsGrantsPatents', 'الجوائز', 7),
          activity('scientificBodyMembership', 'الانضمام', 7),
          activity('conferenceParticipation', 'المؤتمرات والمعارض', 7),
          activity('thesisSupervision', 'الإشراف', 7),
          activity('combinedGroupScore', 'المؤلفات + التحكيم + المشروعات', 7),
          activity('block6', 'البرامج والمشاريع والقوافل والاستشارات والجودة والمناصب', 10),
        ],
      },
    ],
  },
  encouragingHuman: {
    key: 'encouragingHuman',
    title: 'الجائزة التشجيعية — العلوم الإنسانية',
    total: 100,
    sections: [
      {
        key: 'scientificPublishing',
        title: 'النشر العلمي (المجلس الأعلى + الدولي)',
        max: 45,
        items: [
          activity('scientificPublishing', 'أبحاث المجلس الأعلى + الأبحاث الدولية (جدولا المجلس والدولي)', 45),
        ],
      },
      {
        key: 'internationalResearchEvaluationScore',
        title: 'التقييم العلمي للبحوث الدولية (آخر 5 سنوات)',
        max: 15,
        items: [
          activity('researchScore', 'Scopus = 3 · مجلس 1-3 = 2 · مجلس 4-7 = 2 (حتى 12)', 12),
          activity('researcherRoleScore', 'قاعدة الدور 0.5+0.5 (حتى 3)', 3),
        ],
      },
      {
        key: 'scientificActivity',
        title: 'النشاط العلمي والمجتمعي (آخر 5 سنوات)',
        max: 40,
        items: [
          activity('awardsGrantsPatents', 'الجوائز', 5),
          activity('scientificBodyMembership', 'الانضمام', 5),
          activity('conferenceParticipation', 'المؤتمرات وورش العمل والمعارض', 10),
          activity('academicActivities', 'الإشراف + المؤلفات + التحكيم', 10),
          activity('fundedResearch', 'المشروعات الممولة + المراكز والمعامل', 5),
          activity('communityActivities', 'البرامج والمشاريع والقوافل والجودة والمناصب', 5),
        ],
      },
    ],
  },
  appreciationHuman: {
    key: 'appreciationHuman',
    title: 'الجائزة التقديرية — العلوم الإنسانية',
    total: 100,
    sections: [
      {
        key: 'scientificPublishing',
        title: 'النشر العلمي (المجلس الأعلى + الدولي)',
        max: 40,
        items: [
          activity('scientificPublishing', 'أبحاث المجلس الأعلى + الأبحاث الدولية (جدولا المجلس والدولي)', 40),
        ],
      },
      {
        key: 'scientificActivity',
        title: 'الأنشطة العلمية والمجتمعية',
        max: 35,
        items: [
          activity('awardsGrantsPatents', 'الجوائز', 5),
          activity('scientificBodyMembership', 'الانضمام', 5),
          activity('conferenceParticipation', 'المؤتمرات وورش العمل والمعارض', 5),
          activity('thesisSupervision', 'الإشراف', 10),
          activity('combinedGroupScore', 'المؤلفات + التحكيم + المشروعات + تحقيق وترجمة', 10),
        ],
      },
      {
        key: 'communityActivity',
        title: 'الأنشطة الإدارية والمجتمعية',
        max: 25,
        items: [
          activity('communityActivities', 'المشاركة المجتمعية', 20),
          activity('administrativePositions', 'المناصب الإدارية', 5),
        ],
      },
    ],
  },
  scientificPublishing: {
    key: 'scientificPublishing',
    title: 'النشر العلمي (بدون تغيير في الهيكل الحالي)',
    total: 100,
    sections: [],
  },
};

export const awardScoring = (key: string): AwardScoreConfig | undefined => AWARD_SCORING[key];

/** يتحقق أن مجموع الأقسام = 100 لكل جائزة (ما عدا النشر العلمي). */
export const assertAwardTotals = (): void => {
  Object.values(AWARD_SCORING).forEach((config) => {
    if (config.key === 'scientificPublishing') return;
    const sum = config.sections.reduce((total, section) => total + section.max, 0);
    if (sum !== config.total) {
      throw new Error(`[awardScoring] ${config.key}: مجموع الأقسام ${sum} لا يساوي ${config.total}`);
    }
  });
};
