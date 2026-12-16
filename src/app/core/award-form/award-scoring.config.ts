/**
 * إعدادات الدرجات الرسمية للجوائز السبعة — مصدر واحد للأقسام والحدود القصوى.
 * تُستخدم في شاشات التقييم (التحكيم) والطباعة، وفي إرشادات الدرجات
 * الظاهرة للمتقدم بجانب الحقول (award-field-hints.config).
 * كل جائزة مجموعها 100.
 */

export interface ScoringRule { label: string; points: number }

export interface AwardScoreItem {
  key: string;
  label: string;
  max: number;
  /** أسطر الاستمارة الرسمية لهذا البند (من تعريف الدرجات المشترك) */
  rules?: ReadonlyArray<ScoringRule>;
  note?: string;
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
 * (5.5 / 4.5 / 3.5 / 2.5 / 1.5). لا يُستخدم في تقييم قطاع العلوم.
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

const activity = (
  key: string,
  label: string,
  max: number,
  rules?: ReadonlyArray<ScoringRule>,
  note?: string,
): AwardScoreItem => ({ key, label, max, rules, note });


export interface ScoringItem {
  key: string;
  label: string;
  max: number;
  rules: ScoringRule[];
  note?: string;
}

export interface ScoringSection { key: string; label: string; max: number; items: ScoringItem[] }

export interface ScoringDefinition {
  key: 'encouragingHuman';
  title: string;
  total: 100;
  sections: ScoringSection[];
  councilTable: { band: string; specialized: number; general: number }[];
  internationalTable: { quarter: 'Q1' | 'Q2' | 'Q3' | 'Q4'; role: 'single' | 'corresponding' | 'coauthor'; specialized: number; general: number }[];
  rolePoints: { single: 2; corresponding: 1; coauthor: 0.5 };
  researchCap: { council: 5; international: 5 };
}

/**
 * التعريف الرسمي الكامل لدرجات جائزة الجامعة التشجيعية (القطاع الإنساني) —
 * المصدر الوحيد للحقيقة: التسميات والحدود والأسطر والجداول.
 * يُصدَّر أيضًا كملف JSON محمول بجوار هذا الملف ليقرأه الباك إند كما هو.
 */
export const ENCOURAGING_HUMAN_SCORING_DEFINITION: ScoringDefinition = {
  key: 'encouragingHuman',
  title: 'جائزة الجامعة التشجيعية في العلوم الإنسانية والتربوية والتجارية',
  total: 100,
  sections: [
    {
      key: 'scientificPublishing',
      label: 'النشر العلمي',
      max: 60,
      items: [
        {
          key: 'councilApprovedResearch',
          label: 'أبحاث المجلس الأعلى للجامعات',
          max: 25,
          note: 'بحد أقصى 5 أبحاث — آخر 5 سنوات. درجات المجلة حسب تقييم المجلس: مجلة متخصصة / مجلة غير متخصصة.',
          rules: [
            { label: 'تقييم المجلس 7 — مجلة متخصصة', points: 5 },
            { label: 'تقييم المجلس 7 — مجلة غير متخصصة', points: 4 },
            { label: 'تقييم المجلس 5–6 — مجلة متخصصة', points: 4 },
            { label: 'تقييم المجلس 5–6 — مجلة غير متخصصة', points: 3 },
            { label: 'تقييم المجلس 3–4 — مجلة متخصصة', points: 3 },
            { label: 'تقييم المجلس 3–4 — مجلة غير متخصصة', points: 2 },
            { label: 'تقييم المجلس 1–2 — مجلة متخصصة', points: 2 },
            { label: 'تقييم المجلس 1–2 — مجلة غير متخصصة', points: 1 },
          ],
        },
        {
          key: 'internationalResearchEvaluation',
          label: 'أبحاث المجلات الدولية',
          max: 35,
          note: 'بحد أقصى 5 أبحاث — تشمل مجلة إقليمية أو دولية متخصصة، ومجلة دولية مفهرسة Scopus، ومجلة دولية مفهرسة WOS. الدرجات = الربع × دور الباحث × تخصص المجلة.',
          rules: [
            { label: 'Q1 — باحث وحيد: متخصصة / غير متخصصة', points: 7 },
            { label: 'Q1 — باحث مُراسل: متخصصة / غير متخصصة', points: 6 },
            { label: 'Q1 — باحث مُشارك: متخصصة / غير متخصصة', points: 5 },
            { label: 'Q2 — باحث وحيد: متخصصة / غير متخصصة', points: 6 },
            { label: 'Q2 — باحث مُراسل: متخصصة / غير متخصصة', points: 5 },
            { label: 'Q2 — باحث مُشارك: متخصصة / غير متخصصة', points: 4 },
            { label: 'Q3 — باحث وحيد: متخصصة / غير متخصصة', points: 5 },
            { label: 'Q3 — باحث مُراسل: متخصصة / غير متخصصة', points: 4 },
            { label: 'Q3 — باحث مُشارك: متخصصة / غير متخصصة', points: 3 },
            { label: 'Q4 — باحث وحيد: متخصصة / غير متخصصة', points: 4 },
            { label: 'Q4 — باحث مُراسل: متخصصة / غير متخصصة', points: 3 },
            { label: 'Q4 — باحث مُشارك: متخصصة / غير متخصصة', points: 2 },
          ],
        },
      ],
    },
    {
      key: 'scientificActivity',
      label: 'النشاط العلمي والمجتمعي',
      max: 40,
      items: [
        {
          key: 'awardsGrantsPatents',
          label: 'الجوائز والمنح وبراءات الاختراع',
          max: 5,
          note: 'جوائز الجامعة للنشر العلمي لا تحتسب.',
          rules: [
            { label: 'جوائز ومنح عالمية وبراءات اختراع', points: 2 },
            { label: 'جوائز ومنح إقليمية', points: 1 },
            { label: 'جوائز محلية', points: 0.5 },
          ],
        },
        {
          key: 'scientificBodyMembership',
          label: 'الانضمام لهيئات النشر الدولية وعضوية الجمعيات العلمية الدولية المتخصصة',
          max: 5,
          rules: [
            { label: 'هيئة تحرير مجلة دولية مدرجة في Scopus أو WOS', points: 1 },
            { label: 'الانضمام إلى جمعية علمية متخصصة', points: 0.5 },
          ],
        },
        {
          key: 'conferenceParticipation',
          label: 'المشاركة في المؤتمرات الدولية أو ورش العمل',
          max: 10,
          rules: [
            { label: 'حضور مؤتمر دولي مع إلقاء بحث', points: 1 },
            { label: 'حضور مؤتمر محلي مع إلقاء بحث', points: 0.5 },
            { label: 'المشاركة في تنظيم مؤتمر أو ورشة أو رئاسة جلسات', points: 0.5 },
            { label: 'المشاركة في المعارض الفنية', points: 0.5 },
          ],
        },
        {
          key: 'academicActivities',
          label: 'الإشراف على الرسائل العلمية، والمؤلفات المنشورة في دور النشر، والتحكيم في المجلات',
          max: 10,
          rules: [
            { label: 'الإشراف على رسالة ماجستير أو دكتوراه (لكل رسالة)', points: 1 },
            { label: 'كتاب منشور في دار نشر دولية', points: 2 },
            { label: 'كتاب محلي', points: 1 },
            { label: 'فصل في كتاب', points: 1 },
            { label: 'تحكيم مجلة دولية مفهرسة Scopus أو WOS', points: 1 },
            { label: 'تحكيم مجلة محلية متخصصة', points: 0.5 },
            { label: 'تحكيم رسالة أو كتاب', points: 0.5 },
            { label: 'التحكيم في لجان الترقيات', points: 1 },
            { label: 'تحقيق وترجمة الكتب', points: 3 },
          ],
        },
        {
          key: 'fundedResearch',
          label: 'المشروعات البحثية الممولة وإنشاء المراكز والمعامل',
          max: 5,
          rules: [
            { label: 'باحث رئيسي لمشروع ممول من الأكاديمية أو بتمويل دولي', points: 2 },
            { label: 'باحث مشارك في مشروع ممول', points: 1 },
            { label: 'المشاركة في مشاريع ممولة من الجامعة', points: 0.5 },
            { label: 'إنشاء مركز أو معمل بحثي', points: 2 },
          ],
        },
        {
          key: 'communityActivities',
          label: 'البرامج الدراسية والمشاريع القومية والبرامج المجتمعية والقوافل واللجان العلمية والاستشارات والجمعيات الخيرية والأعمال الإنشائية وأعمال الجودة والأنشطة الجامعية والمناصب',
          max: 5,
          rules: [
            { label: 'إعداد وتنفيذ البرامج الدراسية', points: 2 },
            { label: 'المشاركة في المشاريع القومية', points: 3 },
            { label: 'الاستشارات والخدمات المجتمعية والثقافية', points: 2 },
            { label: 'البرامج ذات المردود المجتمعي', points: 2 },
            { label: 'الجمعيات الخيرية ومنظمات المجتمع المدني', points: 2 },
            { label: 'الأعمال الإنشائية', points: 2 },
            { label: 'مدير وحدة الجودة', points: 3 },
            { label: 'رئيس معيار', points: 2 },
            { label: 'عضو معيار', points: 1 },
            { label: 'الأنشطة الطلابية والمجتمعية', points: 2 },
            { label: 'رئيس جامعة أو نائب رئيس أو منصب مرموق', points: 5 },
            { label: 'عميد أو وكيل كلية', points: 4 },
            { label: 'رئيس قسم أو مدير برنامج أكاديمي', points: 3 },
          ],
        },
      ],
    },
  ],
  councilTable: [
    { band: '7', specialized: 5, general: 4 },
    { band: '5-6', specialized: 4, general: 3 },
    { band: '3-4', specialized: 3, general: 2 },
    { band: '1-2', specialized: 2, general: 1 },
  ],
  internationalTable: [
    { quarter: 'Q1', role: 'single', specialized: 7, general: 6 },
    { quarter: 'Q1', role: 'corresponding', specialized: 6, general: 5 },
    { quarter: 'Q1', role: 'coauthor', specialized: 5, general: 4 },
    { quarter: 'Q2', role: 'single', specialized: 6, general: 5 },
    { quarter: 'Q2', role: 'corresponding', specialized: 5, general: 4 },
    { quarter: 'Q2', role: 'coauthor', specialized: 4, general: 3 },
    { quarter: 'Q3', role: 'single', specialized: 5, general: 4 },
    { quarter: 'Q3', role: 'corresponding', specialized: 4, general: 3 },
    { quarter: 'Q3', role: 'coauthor', specialized: 3, general: 2 },
    { quarter: 'Q4', role: 'single', specialized: 4, general: 3 },
    { quarter: 'Q4', role: 'corresponding', specialized: 3, general: 2 },
    { quarter: 'Q4', role: 'coauthor', specialized: 2, general: 1 },
  ],
  rolePoints: { single: 2, corresponding: 1, coauthor: 0.5 },
  researchCap: { council: 5, international: 5 },
};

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
          activity('hindexScore', 'H-index (نقطة لكل H حتى 20)', 20, [{ label: "درجة لكل H-index واحد (من موقع Scopus)", points: 1 }], "بحد أقصى 20 درجة."),
          activity('citationsScore', 'الاقتباسات (نقطة لكل 50 حتى 15)', 15, [{ label: "درجة لكل 50 استشهادًا كاملًا", points: 1 }], "بحد أقصى 15 درجة."),
        ],
      },
      {
        key: 'internationalResearchEvaluation',
        title: 'التقييم العلمي للبحوث الدولية (بحد أقصى 5 أبحاث)',
        max: 30,
        items: [
          activity('quartileScore', 'درجة Quartile لكل بحث (Q1=4 … Q4=1) حتى 20', 20, [{ label: "Q1 — تصنيف المجلة (Web of Science)", points: 4 }, { label: "Q2 — تصنيف المجلة", points: 3 }, { label: "Q3 — تصنيف المجلة", points: 2 }, { label: "Q4 — تصنيف المجلة", points: 1 }], "بحد أقصى 5 أبحاث."),
          activity('researchRoleScore', 'دور الباحث: وحيد=2، مراسل=1، مشارك=0.5 حتى 10', 10, [{ label: "باحث وحيد (Single)", points: 2 }, { label: "باحث مُراسل", points: 1 }, { label: "باحث مُشارك", points: 0.5 }], "درجة البحث الواحد = درجة الربع + درجة دور الباحث."),
        ],
      },
      {
        key: 'scientificActivity',
        title: 'النشاط العلمي',
        max: 35,
        items: [
          activity('awardsGrantsPatents', 'الجوائز والمنح وبراءات الاختراع', 6, [{ label: "جوائز ومنح عالمية وبراءات اختراع", points: 2 }, { label: "جوائز ومنح إقليمية", points: 1 }, { label: "جوائز محلية (لا تحتسب جوائز الجامعة للنشر العلمي)", points: 0.5 }], "لا تحتسب جوائز الجامعة للنشر العلمي."),
          activity('scientificBodyMembership', 'الانضمام لهيئات النشر والجمعيات', 4, [{ label: "هيئة تحرير مجلة دولية مدرجة في Scopus أو WOS", points: 1 }, { label: "عضوية جمعية علمية متخصصة", points: 1 }, { label: "هيئة تحرير مجلة محلية", points: 0.5 }]),
          activity('conferenceParticipation', 'المؤتمرات وورش العمل', 4, [{ label: "حضور مؤتمر دولي مع إلقاء بحث", points: 1 }, { label: "حضور مؤتمر محلي مع إلقاء بحث", points: 0.5 }, { label: "تنظيم مؤتمر أو ورشة أو رئاسة جلسات", points: 0.5 }]),
          activity('thesisSupervision', 'الإشراف على الرسائل', 4, [{ label: "درجة لكل 3 رسائل ماجستير أو دكتوراه", points: 1 }]),
          activity('publishedWorks', 'المؤلفات (ملف + رابط)', 3, [{ label: "كتاب منشور دولي", points: 2 }, { label: "كتاب منشور محلي", points: 1 }, { label: "فصل في كتاب", points: 0.5 }, { label: "بحث مرجعي Review", points: 0.5 }]),
          activity('reviewActivities', 'التحكيم', 3, [{ label: "تحكيم مجلة دولية مدرجة في Scopus أو WOS", points: 0.5 }, { label: "تحكيم رسالة علمية", points: 0.5 }, { label: "تحكيم كتاب منشور دوليًا", points: 0.5 }]),
          activity('fundedResearch', 'المشروعات البحثية الممولة', 6, [{ label: "باحث رئيسي لمشروع ممول من الأكاديمية أو تمويل دولي", points: 1 }, { label: "باحث مشارك لمشروع ممول من الأكاديمية أو دولي", points: 0.5 }, { label: "إنشاء معمل أو مركز بحثي متخصص (لكل واحد)", points: 2 }]),
          activity('communityActivities', 'المشاركة المجتمعية والإدارية', 5, [{ label: "درجة لكل نشاط مختلف (برامج دراسية، مشاريع قومية، قوافل، لجان، استشارات، جمعيات خيرية، أعمال إنشائية، جودة، أنشطة جامعية، مناصب)", points: 1 }]),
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
          activity('hindexScore', 'H-index (1.5 لكل H حتى 20)', 20, [{ label: "درجة ونصف لكل H-index واحد (من موقع Scopus)", points: 1.5 }], "بحد أقصى 20 درجة."),
          activity('citationsScore', 'الاقتباسات (نقطة لكل 25 حتى 15)', 15, [{ label: "درجة لكل 25 استشهادًا كاملًا", points: 1 }], "بحد أقصى 15 درجة."),
        ],
      },
      {
        key: 'internationalResearchEvaluation',
        title: 'التقييم العلمي للبحوث الدولية (آخر 5 سنوات، بحد أقصى 5)',
        max: 35,
        items: [
          activity('quartileScore', 'درجة Quartile لكل بحث (Q1=5 … Q4=2) حتى 25، بحد أقصى 5 أبحاث', 25, [{ label: "Q1 — تصنيف المجلة (Web of Science)", points: 5 }, { label: "Q2 — تصنيف المجلة", points: 4 }, { label: "Q3 — تصنيف المجلة", points: 3 }, { label: "Q4 — تصنيف المجلة", points: 2 }], "بحد أقصى 5 أبحاث."),
          activity('researchRoleScore', 'دور الباحث: وحيد=2، مراسل=1، مشارك=0.5 حتى 10', 10, [{ label: "باحث وحيد (Single)", points: 2 }, { label: "باحث مُراسل", points: 1 }, { label: "باحث مُشارك", points: 0.5 }], "إجمالي درجة البحث الواحد (الربع + الدور): Q1 وحيد 7 / مراسل 6 / مشارك 5.5 — Q2: 6 / 5 / 4.5 — Q3: 5 / 4 / 3.5 — Q4: 4 / 3 / 2.5."),
        ],
      },
      {
        key: 'scientificActivity',
        title: 'النشاط العلمي والمجتمعي',
        max: 30,
        items: [
          activity('awardsGrantsPatents', 'الجوائز والمنح وبراءات الاختراع', 5, [{ label: "جوائز ومنح عالمية وبراءات اختراع", points: 2 }, { label: "جوائز ومنح إقليمية", points: 1 }, { label: "جوائز محلية (لا تحتسب جوائز الجامعة للنشر العلمي)", points: 0.5 }], "لا تحتسب جوائز الجامعة للنشر العلمي."),
          activity('scientificBodyMembership', 'الانضمام لهيئات النشر والجمعيات', 5, [{ label: "هيئة تحرير مجلة دولية مدرجة في Scopus أو WOS", points: 1 }, { label: "هيئة تحرير مجلة محلية", points: 0.5 }, { label: "عضوية جمعية علمية متخصصة", points: 0.5 }]),
          activity('conferenceParticipation', 'المؤتمرات (آخر 5 سنوات)', 5, [{ label: "حضور مؤتمر دولي مع إلقاء بحث", points: 1 }, { label: "حضور مؤتمر محلي مع إلقاء بحث", points: 0.5 }, { label: "تنظيم مؤتمر أو ورشة أو رئاسة جلسات", points: 0.5 }], "آخر 5 سنوات."),
          activity('academicActivities', 'الإشراف + المؤلفات + التحكيم', 5, [{ label: "درجة لكل رسالتين ماجستير أو دكتوراه (إشراف)", points: 1 }, { label: "كتاب منشور دولي", points: 2 }, { label: "كتاب منشور محلي", points: 1 }, { label: "فصل في كتاب", points: 0.5 }, { label: "بحث مرجعي Review", points: 0.5 }, { label: "تحكيم مجلة دولية مدرجة في Scopus أو WOS", points: 0.5 }], "بند مجمّع: إشراف + مؤلفات + تحكيم."),
          activity('fundedResearch', 'المشروعات الممولة + إنشاء المراكز والمعامل', 5, [{ label: "باحث رئيسي لمشروع ممول من الأكاديمية أو تمويل دولي", points: 1.5 }, { label: "باحث مشارك لمشروع ممول من الأكاديمية أو دولي", points: 1 }, { label: "إنشاء معمل أو مركز بحثي متخصص (لكل واحد)", points: 1 }]),
          activity('communityActivities', 'البرامج والقوافل واللجان والجودة والمناصب', 5, [{ label: "درجة لكل نشاط مختلف (برامج دراسية، مشاريع قومية، قوافل، لجان، استشارات، جمعيات خيرية، أعمال إنشائية، جودة، أنشطة جامعية، مناصب)", points: 1 }]),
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
          activity('hindexScore', 'H-index (نقطة لكل H حتى 25)', 25, [{ label: "درجة لكل H-index واحد (من موقع Scopus)", points: 1 }], "بحد أقصى 25 درجة."),
          activity('citationsScore', 'الاقتباسات (نقطة لكل 100 حتى 15)', 15, [{ label: "درجة لكل 100 استشهاد", points: 1 }], "بحد أقصى 15 درجة."),
        ],
      },
      {
        key: 'scientificActivity',
        title: 'الأنشطة العلمية',
        max: 40,
        items: [
          activity('awardsGrantsPatents', 'الجوائز والمنح وبراءات الاختراع', 5, [{ label: "جوائز ومنح عالمية وبراءات اختراع", points: 2 }, { label: "جوائز ومنح إقليمية", points: 1 }, { label: "جوائز محلية (لا تحتسب جوائز الجامعة للنشر العلمي)", points: 0.5 }], "لا تحتسب جوائز الجامعة للنشر العلمي."),
          activity('scientificBodyMembership', 'الانضمام لهيئات النشر والجمعيات', 5, [{ label: "هيئة تحرير مجلة دولية مدرجة في Scopus أو WOS", points: 1 }, { label: "عضوية جمعية علمية متخصصة", points: 1 }, { label: "هيئة تحرير مجلة محلية", points: 0.5 }]),
          activity('conferenceParticipation', 'المؤتمرات وورش العمل', 5, [{ label: "حضور مؤتمر دولي", points: 1 }, { label: "حضور مؤتمر محلي", points: 0.5 }, { label: "تنظيم مؤتمر أو ورشة أو رئاسة جلسات", points: 0.5 }]),
          activity('thesisSupervision', 'الإشراف على الرسائل', 5, [{ label: "درجة لكل 3 رسائل علمية ماجستير أو دكتوراه", points: 1 }]),
          activity('publishedWorks', 'المؤلفات', 5, [{ label: "كتاب منشور دولي", points: 2 }, { label: "كتاب منشور محلي", points: 1 }, { label: "فصل في كتاب", points: 0.5 }, { label: "بحث مرجعي Review", points: 0.5 }]),
          activity('reviewActivities', 'التحكيم', 5, [{ label: "تحكيم مجلة دولية مدرجة في Scopus أو WOS", points: 0.5 }, { label: "تحكيم رسالة علمية", points: 0.5 }, { label: "تحكيم كتاب منشور دوليًا", points: 0.5 }, { label: "التحكيم في لجان الترقيات", points: 0.5 }]),
          activity('fundedResearch', 'المشروعات البحثية الممولة', 10, [{ label: "باحث رئيسي لمشروع ممول من الأكاديمية أو تمويل دولي", points: 1.5 }, { label: "باحث مشارك لمشروع ممول من الأكاديمية أو دولي", points: 1 }, { label: "المشاركة في مشاريع ممولة من الجامعة", points: 0.5 }, { label: "إنشاء معمل أو مركز بحثي متخصص (لكل واحد)", points: 2 }]),
        ],
      },
      {
        key: 'communityActivity',
        title: 'الأنشطة الإدارية والمجتمعية',
        max: 20,
        items: [
          activity('communityActivitySub', 'المشاركة المجتمعية (نقطة لكل نشاط)', 15, [{ label: "درجة واحدة عن كل نشاط مختلف (برامج دراسية، مشاريع قومية، قوافل، استشارات، جمعيات خيرية، أعمال إنشائية، جودة، أنشطة جامعية)", points: 1 }]),
          activity('administrativePositions', 'المناصب الإدارية', 5, [{ label: "رئيس جامعة / نائب رئيس جامعة / مناصب مرموقة", points: 5 }, { label: "عميد كلية / وكيل كلية", points: 4 }, { label: "رئيس قسم / مدير برنامج أكاديمي", points: 3 }]),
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
        items: [activity('councilApprovedResearch', 'أبحاث مجلات المجلس الأعلى (آخر 5 سنوات)', 20, [{ label: "تقييم المجلس 7 — مجلة متخصصة", points: 5 }, { label: "تقييم المجلس 7 — مجلة غير متخصصة", points: 4 }, { label: "تقييم المجلس 5–6 — مجلة متخصصة", points: 4 }, { label: "تقييم المجلس 5–6 — مجلة غير متخصصة", points: 3 }, { label: "تقييم المجلس 3–4 — مجلة متخصصة", points: 3 }, { label: "تقييم المجلس 3–4 — مجلة غير متخصصة", points: 2 }, { label: "تقييم المجلس 1–2 — مجلة متخصصة", points: 2 }, { label: "تقييم المجلس 1–2 — مجلة غير متخصصة", points: 1 }], "بحد أقصى 4 أبحاث — آخر 5 سنوات.")],
      },
      {
        key: 'internationalResearchEvaluation',
        title: 'أ-2 النشر العلمي: الأبحاث الدولية (بحد أقصى 5 أبحاث)',
        max: 35,
        items: [activity('internationalResearchEvaluation', 'أبحاث المجلات الدولية (آخر 5 سنوات)', 35, [{ label: "Q1 — باحث وحيد: متخصصة / غير متخصصة", points: 7 }, { label: "Q1 — باحث مُراسل: متخصصة / غير متخصصة", points: 6 }, { label: "Q1 — باحث مُشارك: متخصصة / غير متخصصة", points: 5.5 }, { label: "Q2 — باحث وحيد: متخصصة / غير متخصصة", points: 6 }, { label: "Q2 — باحث مُراسل: متخصصة / غير متخصصة", points: 5 }, { label: "Q2 — باحث مُشارك: متخصصة / غير متخصصة", points: 4.5 }, { label: "Q3 — باحث وحيد: متخصصة / غير متخصصة", points: 5 }, { label: "Q3 — باحث مُراسل: متخصصة / غير متخصصة", points: 4 }, { label: "Q3 — باحث مُشارك: متخصصة / غير متخصصة", points: 3.5 }, { label: "Q4 — باحث وحيد: متخصصة / غير متخصصة", points: 4 }, { label: "Q4 — باحث مُراسل: متخصصة / غير متخصصة", points: 3 }, { label: "Q4 — باحث مُشارك: متخصصة / غير متخصصة", points: 2.5 }], "بحد أقصى 5 أبحاث. الدرجات = الربع × دور الباحث × تخصص المجلة.")],
      },
      {
        key: 'scientificActivity',
        title: 'ب- الأنشطة العلمية والإدارية والمجتمعية',
        max: 45,
        items: [
          activity('awardsGrantsPatents', 'الجوائز والمنح وبراءات الاختراع', 7, [{ label: "جوائز ومنح عالمية وبراءات اختراع", points: 2 }, { label: "جوائز ومنح إقليمية", points: 1 }, { label: "جوائز محلية (لا تحتسب جوائز الجامعة للنشر العلمي)", points: 0.5 }]),
          activity('scientificBodyMembership', 'الانضمام لهيئات النشر الدولية أو عضوية الجمعيات العلمية المتخصصة', 7, [{ label: "هيئة تحرير مجلة دولية مدرجة في Scopus أو WOS", points: 1 }, { label: "عضوية جمعية علمية متخصصة", points: 0.5 }]),
          activity('conferenceParticipation', 'المشاركة في المؤتمرات الدولية وورش العمل والمعارض الفنية', 7, [{ label: "حضور مؤتمر دولي مع إلقاء بحث", points: 1 }, { label: "حضور مؤتمر محلي مع إلقاء بحث", points: 0.5 }, { label: "تنظيم مؤتمر أو ورشة أو رئاسة جلسات", points: 0.5 }, { label: "المشاركة في المعارض الفنية", points: 0.5 }]),
          activity('thesisSupervision', 'الإشراف على الرسائل العلمية', 7, [{ label: "رسالة ماجستير أو دكتوراه (لكل رسالة)", points: 1 }]),
          activity('combinedGroupScore', 'المؤلفات العلمية والتحكيم الخارجي والمشروعات البحثية الممولة وتحقيق وترجمة الكتب', 7, [{ label: "كتاب منشور في دار نشر دولية", points: 2 }, { label: "كتاب منشور محلي", points: 1 }, { label: "فصل في كتاب", points: 1 }, { label: "تحكيم مجلة دولية مفهرسة Scopus أو WOS", points: 1 }, { label: "تحكيم مجلة محلية متخصصة", points: 0.5 }, { label: "تحكيم رسالة علمية أو كتاب منشور", points: 0.5 }, { label: "التحكيم في لجان الترقيات", points: 1 }, { label: "تحقيق وترجمة كتب", points: 3 }, { label: "باحث رئيسي لمشروع ممول من الأكاديمية أو تمويل دولي", points: 2 }, { label: "باحث مشارك لمشروع ممول من الأكاديمية أو تمويل دولي", points: 1 }, { label: "المشاركة في مشاريع ممولة من الجامعة", points: 0.5 }, { label: "إنشاء مركز أو معمل بحثي", points: 2 }], "بند مجمّع: مؤلفات + تحكيم + مشروعات ممولة + تحقيق وترجمة كتب."),
          activity('block6', 'الأنشطة المجتمعية والمناصب الإدارية', 10, [{ label: "إعداد وتنفيذ البرامج الدراسية", points: 2 }, { label: "المشاركة في المشاريع القومية", points: 3 }, { label: "استشارات وخدمات مجتمعية وثقافية", points: 2 }, { label: "برامج ذات مردود مجتمعي", points: 2 }, { label: "الاشتراك في جمعيات خيرية أو منظمات المجتمع المدني", points: 2 }, { label: "المشاركة في الأعمال الإنشائية", points: 2 }, { label: "مدير وحدة الجودة بالكلية", points: 3 }, { label: "رئيس معيار", points: 2 }, { label: "عضو بأحد المعايير", points: 1 }, { label: "أنشطة طلابية ومجتمعية", points: 2 }, { label: "رئيس جامعة / نائب رئيس جامعة / مناصب مرموقة", points: 5 }, { label: "عميد كلية / وكيل كلية", points: 4 }, { label: "رئيس قسم / مدير برنامج أكاديمي", points: 3 }]),
        ],
      },
    ],
  },
  encouragingHuman: {
    key: 'encouragingHuman',
    title: ENCOURAGING_HUMAN_SCORING_DEFINITION.title,
    total: ENCOURAGING_HUMAN_SCORING_DEFINITION.total,
    sections: ENCOURAGING_HUMAN_SCORING_DEFINITION.sections.map((section) => ({
      key: section.key,
      title: section.label,
      max: section.max,
      items: section.items.map((item) => ({
        key: item.key,
        label: item.label,
        max: item.max,
        rules: item.rules,
        note: item.note,
      })),
    })),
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
          activity('scientificPublishing', 'أبحاث المجلس الأعلى + الأبحاث الدولية (جدولا المجلس والدولي)', 35, undefined, "أبحاث المجلس الأعلى + الأبحاث الدولية — بحد أقصى 7 أبحاث إجمالًا (35 درجة). تشمل: مجلات متخصصة مقيمة من المجلس الأعلى، ومجلة إقليمية أو دولية متخصصة، ومجلة دولية مفهرسة Scopus، ومجلة دولية مفهرسة WOS."),
        ],
      },
      {
        key: 'scientificActivity',
        title: 'الأنشطة العلمية والمجتمعية',
        max: 40,
        items: [
          activity('awardsGrantsPatents', 'الجوائز', 5, [{ label: "جوائز ومنح عالمية وبراءات اختراع", points: 2 }, { label: "جوائز ومنح إقليمية", points: 1 }, { label: "جوائز محلية (لا تحتسب جوائز الجامعة للنشر العلمي)", points: 0.5 }]),
          activity('scientificBodyMembership', 'الانضمام', 5, [{ label: "هيئة تحرير مجلة دولية مدرجة في Scopus أو WOS", points: 1 }, { label: "عضوية جمعية علمية متخصصة", points: 0.5 }]),
          activity('conferenceParticipation', 'المؤتمرات وورش العمل والمعارض', 5, [{ label: "حضور مؤتمر دولي مع إلقاء بحث", points: 1 }, { label: "حضور مؤتمر محلي مع إلقاء بحث", points: 0.5 }, { label: "تنظيم مؤتمر أو ورشة أو رئاسة جلسات", points: 0.5 }, { label: "المشاركة في المعارض الفنية", points: 0.5 }]),
          activity('thesisSupervision', 'الإشراف', 15, [{ label: "رسالة علمية (ماجستير أو دكتوراه) — لكل رسالة", points: 1 }]),
          activity('combinedGroupScore', 'المؤلفات + التحكيم + المشروعات + تحقيق وترجمة', 10, [{ label: "كتاب منشور في دار نشر دولية", points: 2 }, { label: "كتاب منشور محلي", points: 1 }, { label: "فصل في كتاب", points: 1 }, { label: "تحكيم مجلة دولية مفهرسة Scopus أو WOS", points: 1 }, { label: "تحكيم مجلة محلية متخصصة", points: 0.5 }, { label: "تحكيم رسالة علمية أو كتاب منشور", points: 0.5 }, { label: "التحكيم في لجان الترقيات", points: 1 }, { label: "تحقيق وترجمة كتب", points: 3 }, { label: "باحث رئيسي لمشروع ممول من الأكاديمية أو تمويل دولي", points: 2 }, { label: "باحث مشارك لمشروع ممول من الأكاديمية أو تمويل دولي", points: 1 }, { label: "المشاركة في مشاريع ممولة من الجامعة", points: 0.5 }, { label: "إنشاء مركز أو معمل بحثي", points: 2 }], "بند مجمّع: مؤلفات + تحكيم + مشروعات ممولة + تحقيق وترجمة كتب."),
        ],
      },
      {
        key: 'communityActivity',
        title: 'الأنشطة الإدارية والمجتمعية',
        max: 25,
        items: [
          activity('communityActivities', 'المشاركة المجتمعية', 20, [{ label: "إعداد وتنفيذ البرامج الدراسية", points: 2 }, { label: "المشاركة في المشاريع القومية", points: 3 }, { label: "استشارات وخدمات مجتمعية وثقافية", points: 2 }, { label: "برامج ذات مردود مجتمعي", points: 2 }, { label: "الاشتراك في جمعيات خيرية أو منظمات المجتمع المدني", points: 2 }, { label: "المشاركة في الأعمال الإنشائية", points: 2 }, { label: "مدير وحدة الجودة بالكلية", points: 3 }, { label: "رئيس معيار", points: 2 }, { label: "عضو بأحد المعايير", points: 1 }, { label: "أنشطة طلابية ومجتمعية", points: 2 }]),
          activity('administrativePositions', 'المناصب الإدارية', 5, [{ label: "رئيس جامعة / نائب رئيس جامعة / مناصب مرموقة", points: 5 }, { label: "عميد كلية / وكيل كلية", points: 4 }, { label: "رئيس قسم / مدير برنامج أكاديمي", points: 3 }]),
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

/**
 * المصدر الوحيد لحدود الدرجات في الواجهة: كل صفحة (فورم، تقييم، تفاصيل،
 * هنتس، دليل درجات) تشتق أرقامها من هنا — لا أرقام مكررة يدوياً في أي مكان.
 * القيم مطابقة لملفات سكورنج الباك في `utils/<prize>/<sector>/scoring.js`.
 */
export const awardItemMaxOf = (kind: string, itemKey: string): number | undefined =>
  AWARD_SCORING[kind]?.sections.flatMap((s) => s.items).find((i) => i.key === itemKey)?.max;

export const awardSectionMaxOf = (kind: string, sectionKey: string): number | undefined =>
  AWARD_SCORING[kind]?.sections.find((s) => s.key === sectionKey)?.max;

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
