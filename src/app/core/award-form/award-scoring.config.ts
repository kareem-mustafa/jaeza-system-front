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

/**
 * جدول الأبحاث الدولية لاستمارة التفوق — القطاع الإنساني (النسخة الجديدة).
 * القيم هي مجموع درجة البحث + درجة دور الباحث، وتشمل كسور الاستمارة
 * (5.5 / 4.5 / 3.5 / 2.5 / 1.5). لا يُستخدم في تقييم القطاع التطبيقي.
 */
export const SUPERIORITY_HUMAN_INTERNATIONAL_SCORE_TABLE = {
  q1: { 'وحيد': [7, 6], 'مراسل': [6, 5], 'مشارك': [5.5, 4.5] },
  q2: { 'وحيد': [6, 5], 'مراسل': [5, 4], 'مشارك': [4.5, 3.5] },
  q3: { 'وحيد': [5, 4], 'مراسل': [4, 3], 'مشارك': [3.5, 2.5] },
  q4: { 'وحيد': [4, 3], 'مراسل': [3, 2], 'مشارك': [2.5, 1.5] },
} as const;

/** درجات دور الباحث في استمارة التفوق الإنساني (تُضاف لدرجة البحث). */
export const SUPERIORITY_HUMAN_ROLE_POINTS: Readonly<Record<string, number>> = {
  'وحيد': 2,
  'مراسل': 1,
  'مشارك': 0.5,
};

/** قاعدة الدور: 0.5 للمؤلف الأول + 0.5 للمراسل (بحد أقصى 1 لكل بحث) */
export const ROLE_RULE_POINTS = { firstAuthor: 0.5, corresponding: 0.5, maxPerResearch: 1 };

/* ============================================================
   القطاع العلمي — احتساب العرض (مطابق لـ utils/superiority/general/scoring.js)
   ============================================================ */

/** أقصى عدد أبحاث تُحتسب في القسم ب. */
export const SUPERIORITY_SCIENCE_MAX_RESEARCHES = 5;

/** حدود القسم ب في القطاع العلمي. */
export const SUPERIORITY_SCIENCE_QUARTILE_MAX = 20;
export const SUPERIORITY_SCIENCE_ROLE_MAX = 10;
export const SUPERIORITY_SCIENCE_RESEARCH_MAX = 30;

/** درجة البحث الواحد: Q1=4، Q2=3، Q3=2، Q4=1. */
export const SUPERIORITY_SCIENCE_QUARTILE_POINTS: Readonly<Record<string, number>> = {
  q1: 4,
  q2: 3,
  q3: 2,
  q4: 1,
};

/** درجة دور الباحث: وحيد=2، مراسل=1، مشارك=0.5. */
export const SUPERIORITY_SCIENCE_ROLE_POINTS: Readonly<Record<string, number>> = {
  first_author: 2,
  corresponding_author: 1,
  other: 0.5,
};

/** حدود القسم ب في التشجيعية العلمية (جدول الربع × الدور الخاص بها فقط). */
export const ENCOURAGING_SCIENCE_MAX_RESEARCHES = 5;
export const ENCOURAGING_SCIENCE_QUARTILE_MAX = 25;
export const ENCOURAGING_SCIENCE_ROLE_MAX = 10;
export const ENCOURAGING_SCIENCE_RESEARCH_MAX = 35;

/** درجة البحث الواحد في التشجيعية العلمية: Q1=5، Q2=4، Q3=3، Q4=2. */
export const ENCOURAGING_SCIENCE_QUARTILE_POINTS: Readonly<Record<string, number>> = {
  q1: 5,
  q2: 4,
  q3: 3,
  q4: 2,
};

/** درجة دور الباحث في التشجيعية العلمية: وحيد=2، مراسل=1، مشارك=0.5. */
export const ENCOURAGING_SCIENCE_ROLE_POINTS: Readonly<Record<string, number>> = {
  first_author: 2,
  corresponding_author: 1,
  other: 0.5,
};

const round2 = (value: number): number => Math.round(value * 100) / 100;

const numberOf = (value: unknown): number | null => {
  if (value === null || value === undefined || String(value).trim() === '') return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
};

const quartileKeyOf = (quartile: unknown): string => {
  const value = String(quartile ?? '').trim().toLowerCase().replace(/\s+/g, '');
  if (/^q?1$/.test(value)) return 'q1';
  if (/^q?2$/.test(value)) return 'q2';
  if (/^q?3$/.test(value)) return 'q3';
  if (/^q?4$/.test(value)) return 'q4';
  return value;
};

const roleKeyOf = (role: unknown): string => {
  const value = String(role ?? '')
    .trim()
    .toLowerCase()
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/[ًٌٍَُِّْـ]/g, '')
    .replace(/[_-]+/g, ' ');
  if (value.includes('first') || value.includes('single') || value.includes('وحيد') || value === 'author') {
    return 'first_author';
  }
  if (value.includes('correspond') || value.includes('مراسل')) return 'corresponding_author';
  if (
    value.includes('other') ||
    value.includes('coauthor') ||
    value.includes('co author') ||
    value.includes('مشارك') ||
    value.includes('غير ذلك')
  ) {
    return 'other';
  }
  return value;
};

/** درجة H-index في القطاع العلمي = min(H-index, 20). */
export const scienceHIndexScore = (value: unknown): number => {
  const number = numberOf(value);
  if (number === null) return 0;
  return Math.max(0, Math.min(Math.floor(number), 20));
};

/** درجة الاقتباسات = min(floor(Citations / 50), 15) — مجموعات كاملة فقط. */
export const scienceCitationsScore = (value: unknown): number => {
  const number = numberOf(value);
  if (number === null) return 0;
  return Math.max(0, Math.min(Math.floor(number / 50), 15));
};

/** درجة Quartile للبحث الواحد. */
export const scienceQuartileScore = (quartile: unknown): number => {
  const key = quartileKeyOf(quartile);
  return SUPERIORITY_SCIENCE_QUARTILE_POINTS[key] ?? 0;
};

/** درجة دور الباحث الواحد. */
export const scienceRoleScore = (role: unknown): number => {
  const key = roleKeyOf(role);
  return SUPERIORITY_SCIENCE_ROLE_POINTS[key] ?? 0;
};

/** درجة الإشراف = floor(عدد الرسائل / 3) بحد أقصى 4. */
export const scienceThesisSupervisionScore = (count: unknown): number => {
  const number = numberOf(count);
  if (number === null) return 0;
  return Math.max(0, Math.min(Math.floor(number / 3), 4));
};

export interface ScienceResearchTotals {
  quartileScore: number;
  researchRoleScore: number;
  total: number;
}

/** إجمالي القسم ب لأول 5 أبحاث فقط مع سقف كل بند. */
export const scienceResearchTotals = (
  rows: ReadonlyArray<{ quartile?: string | null; role?: string | null } | null | undefined>,
): ScienceResearchTotals => {
  const counted = (rows || []).filter(Boolean).slice(0, SUPERIORITY_SCIENCE_MAX_RESEARCHES);
  const quartileScore = Math.min(
    SUPERIORITY_SCIENCE_QUARTILE_MAX,
    round2(counted.reduce((sum, row) => sum + scienceQuartileScore(row?.quartile), 0)),
  );
  const researchRoleScore = Math.min(
    SUPERIORITY_SCIENCE_ROLE_MAX,
    round2(counted.reduce((sum, row) => sum + scienceRoleScore(row?.role), 0)),
  );
  return {
    quartileScore,
    researchRoleScore,
    total: Math.min(
      SUPERIORITY_SCIENCE_RESEARCH_MAX,
      round2(quartileScore + researchRoleScore),
    ),
  };
};

/** الدرجة النهائية للقطاع العلمي — مجموع الأقسام بحد أقصى 100. */
export const scienceFinalScore = (
  sectionA: unknown,
  sectionB: unknown,
  sectionC: unknown,
): number => {
  const sum = (numberOf(sectionA) ?? 0) + (numberOf(sectionB) ?? 0) + (numberOf(sectionC) ?? 0);
  return Math.min(100, round2(Math.max(0, sum)));
};

const activity = (key: string, label: string, max: number): AwardScoreItem => ({ key, label, max });

export const AWARD_SCORING: Readonly<Record<string, AwardScoreConfig>> = {
  superiority: {
    key: 'superiority',
    title: 'جائزة الجامعة للتفوق في العلوم',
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
        title: 'التقييم العلمي للبحوث الدولية (بحد أقصى 5 أبحاث)',
        max: 30,
        items: [
          activity('quartileScore', 'درجة Quartile لكل بحث (Q1=4 … Q4=1) حتى 20', 20),
          activity('researchRoleScore', 'دور الباحث: وحيد=2، مراسل=1، مشارك=0.5 حتى 10', 10),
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
    title: 'جائزة الجامعة التشجيعية في العلوم',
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
          activity('quartileScore', 'درجة Quartile لكل بحث (Q1=5 … Q4=2) حتى 25، بحد أقصى 5 أبحاث', 25),
          activity('researchRoleScore', 'دور الباحث: وحيد=2، مراسل=1، مشارك=0.5 حتى 10', 10),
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
    title: 'جائزة الجامعة التقديرية في العلوم',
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
        title: 'الأنشطة الإدارية والمجتمعية',
        max: 20,
        items: [
          activity('communityActivitySub', 'المشاركة المجتمعية (نقطة لكل نشاط)', 15),
          activity('administrativePositions', 'المناصب الإدارية', 5),
        ],
      },
    ],
  },
  superiorityHuman: {
    key: 'superiorityHuman',
    title: 'جائزة الجامعة للتفوق في العلوم الإنسانية والتربوية والتجارية',
    total: 100,
    sections: [
      {
        key: 'councilApprovedResearch',
        title: 'أ-1 النشر العلمي: أبحاث المجلس الأعلى للجامعات (بحد أقصى 4 أبحاث)',
        max: 20,
        items: [activity('councilApprovedResearch', 'أبحاث مجلات المجلس الأعلى (آخر 5 سنوات)', 20)],
      },
      {
        key: 'internationalResearchEvaluation',
        title: 'أ-2 النشر العلمي: الأبحاث الدولية (بحد أقصى 5 أبحاث)',
        max: 35,
        items: [activity('internationalResearchEvaluation', 'أبحاث المجلات الدولية (آخر 5 سنوات)', 35)],
      },
      {
        key: 'scientificActivity',
        title: 'ب- الأنشطة العلمية والإدارية والمجتمعية',
        max: 45,
        items: [
          activity('awardsGrantsPatents', 'الجوائز والمنح وبراءات الاختراع', 7),
          activity('scientificBodyMembership', 'الانضمام لهيئات النشر الدولية أو عضوية الجمعيات العلمية المتخصصة', 7),
          activity('conferenceParticipation', 'المشاركة في المؤتمرات الدولية وورش العمل والمعارض الفنية', 7),
          activity('thesisSupervision', 'الإشراف على الرسائل العلمية', 7),
          activity('combinedGroupScore', 'المؤلفات العلمية والتحكيم الخارجي والمشروعات البحثية الممولة وتحقيق وترجمة الكتب', 7),
          activity('block6', 'الأنشطة المجتمعية والمناصب الإدارية', 10),
        ],
      },
    ],
  },
  encouragingHuman: {
    key: 'encouragingHuman',
    title: 'جائزة الجامعة التشجيعية في العلوم الإنسانية والتربوية والتجارية',
    total: 100,
    sections: [
      {
        key: 'scientificPublishing',
        title: 'النشر العلمي الدولي',
        max: 60,
        items: [
          activity('councilApprovedResearch', 'أبحاث المجلس الأعلى — بحد أقصى 5 أبحاث', 25),
          activity('internationalResearchEvaluation', 'الأبحاث الدولية — بحد أقصى 5 أبحاث', 35),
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
    title: 'جائزة الجامعة التقديرية في العلوم الإنسانية والتربوية والتجارية',
    total: 100,
    sections: [
      {
        key: 'scientificPublishing',
        title: 'النشر العلمي (المجلس الأعلى + الدولي)',
        max: 35,
        items: [
          activity('scientificPublishing', 'أبحاث المجلس الأعلى + الأبحاث الدولية (جدولا المجلس والدولي)', 35),
        ],
      },
      {
        key: 'scientificActivity',
        title: 'الأنشطة العلمية والمجتمعية',
        max: 40,
        items: [
          activity('awardsGrantsPatents', 'الجوائز', 5),
          activity('scientificBodyMembership', 'الانضمام', 5),
          activity('conferenceParticipation', 'المؤتمرات وورش العمل والمعارض', 5),
          activity('thesisSupervision', 'الإشراف', 15),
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
