/**
 * أسماء وبنية استمارة التقييم الرسمية (استمارة Z2 — الجائزة التشجيعية 2025-2026،
 * العلوم الإنسانية والتربوية والتجارية). الإجمالي 100 درجة.
 *
 * ⚠️ هذا الملف للأسماء والحدود الأقصى للعرض فقط.
 * لا يغيّر أي مفاتيح Payload أو واجهات التسجيل في الباك.
 */

export interface EvaluationFormItem {
  /** المفتاح المستخدم في الـreview/العرض */
  key: string;
  /** الاسم الرسمي كما في الاستمارة */
  label: string;
  /** الدرجة القصوى للبند */
  max: number;
  /** ملاحظة/تفصيل اختياري */
  hint?: string;
  /** بنود فرعية (للأسماء الطويلة) */
  bullets?: string[];
}

export interface EvaluationFormSection {
  key: string;
  /** الاسم مع إجمالي القسم: مثال "أ- النشر العلمي الدولي (45)" */
  title: string;
  /** الاسم بدون الإجمالي — لعناوين البطاقات داخل شاشة التقييم */
  label: string;
  max: number;
  items: EvaluationFormItem[];
}

/* ============================================================
   عناوين أقسام الأبحاث في الخطوة الثانية من المعالج
============================================================ */

export const COUNCIL_RESEARCH_SECTION_TITLE = 'أبحاث المجلس الأعلى للجامعات';
export const INTERNATIONAL_RESEARCH_SECTION_TITLE = 'الأبحاث الدولية';

export const RESEARCH_SECTIONS_HINT =
  `أضف أبحاثك في القسمين: ${COUNCIL_RESEARCH_SECTION_TITLE}، و${INTERNATIONAL_RESEARCH_SECTION_TITLE}.`;

/* ============================================================
   عناوين خطوات المعالج
============================================================ */

/**
 * عناوين خطوات المعالج كما يراها مقدّم الطلب — بدون حروف أو أرقام أو درجات.
 * الدرجات تظهر فقط في شاشات التحكيم والاستمارة الرسمية للطباعة.
 */
export const EVALUATION_STEP_TITLES = {
  personalData: 'البيانات الشخصية',
  councilResearch: COUNCIL_RESEARCH_SECTION_TITLE,
  research: COUNCIL_RESEARCH_SECTION_TITLE,
  internationalResearch: INTERNATIONAL_RESEARCH_SECTION_TITLE,
  scientificActivity: 'النشاط العلمي والمجتمعي',
  review: 'المراجعة والتقديم',
} as const;

/** العناوين الرسمية لأقسام الاستمارة (للتحكيم والطباعة فقط). */
export const EVALUATION_SECTION_OFFICIAL_TITLES = {
  internationalPublication: 'أ- النشر العلمي الدولي (45)',
  internationalResearch:
    'ب- التقييم العلمي للبحوث الدولية (البحوث المنشورة آخر 5 سنوات) (15)',
  scientificActivity: 'ج- النشاط العلمي والمجتمعي (آخر 5 سنوات) (40)',
} as const;

/* ============================================================
   أ- النشر العلمي الدولي (45)
============================================================ */

export const RESEARCH_PUBLICATION_TYPES: readonly string[] = [
  'أبحاث منشورة في مجلات متخصصة مقيمة من المجلس الأعلى للجامعات',
  'أبحاث منشورة في مجلة إقليمية أو دولية متخصصة',
  'أبحاث منشورة في مجلات دولية متخصصة مفهرسة Scopus/WOS',
  'أبحاث منشورة في مجلات دولية متخصصة ومفهرسة في WOS',
];

/** جدول المجلس الأعلى للجامعات (آخر 5 سنوات): التقييم → (متخصصة / غير متخصصة) */
export const COUNCIL_RESEARCH_SCORING: ReadonlyArray<{
  band: string;
  specialized: number;
  general: number;
}> = [
  { band: '7', specialized: 5, general: 4 },
  { band: '5-6', specialized: 4, general: 3 },
  { band: '3-4', specialized: 3, general: 2 },
  { band: '1-2', specialized: 2, general: 1 },
];

/** جدول المجلات الدولية (آخر 5 سنوات): Quartile → درجات دور الباحث */
export type InternationalQuartile = 'q1' | 'q2' | 'q3' | 'q4';
export type InternationalResearcherRole = 'single' | 'corresponding' | 'participant';

export const INTERNATIONAL_QUARTILE_SCORING: ReadonlyArray<{
  quartile: InternationalQuartile;
  scores: Record<InternationalResearcherRole, { specialized: number; general: number }>;
}> = [
  { quartile: 'q1', scores: { single: { specialized: 7, general: 6 }, corresponding: { specialized: 6, general: 5 }, participant: { specialized: 5, general: 4 } } },
  { quartile: 'q2', scores: { single: { specialized: 6, general: 5 }, corresponding: { specialized: 5, general: 4 }, participant: { specialized: 4, general: 3 } } },
  { quartile: 'q3', scores: { single: { specialized: 5, general: 4 }, corresponding: { specialized: 4, general: 3 }, participant: { specialized: 3, general: 2 } } },
  { quartile: 'q4', scores: { single: { specialized: 4, general: 3 }, corresponding: { specialized: 3, general: 2 }, participant: { specialized: 2, general: 1 } } },
];

/* ============================================================
   ب- التقييم العلمي للبحوث الدولية (15)
============================================================ */

export const INTERNATIONAL_RESEARCH_SCORING_NOTES: readonly string[] = [
  'مجلة مفهرسة في سكوبس: 3 درجات',
  'مجلة مقيمة من 1-3 مجلس أعلى للجامعات: درجتان',
  'مجلة مقيمة من 4-7: درجتان',
];

export const INTERNATIONAL_RESEARCH_ITEMS: EvaluationFormItem[] = [
  {
    key: 'publishedResearch',
    label: 'أبحاث منشورة في مجلات دولية أو محلية أو إقليمية متخصصة',
    max: 12,
  },
  {
    key: 'correspondingAuthor',
    label: 'نصف درجة إذا كان اسم الباحث الأول باحث مراسل ولا يعطى أي نقاط إذا كان خلاف ذلك',
    max: 3,
  },
];

/* ============================================================
   ج- النشاط العلمي والمجتمعي (آخر 5 سنوات) (40)
============================================================ */

export const SCIENTIFIC_ACTIVITY_ITEMS: EvaluationFormItem[] = [
  {
    key: 'awardsGrantsPatents',
    label: 'الجوائز والمنح وبراءات الاختراع',
    max: 5,
  },
  {
    key: 'scientificBodyMembership',
    label: 'الانضمام لهيئات النشر الدولية وعضوية الجمعيات العلمية الدولية المتخصصة',
    max: 5,
  },
  {
    key: 'conferenceParticipation',
    label:
      'المشاركة في المؤتمرات الدولية أو ورش العمل (خلال آخر خمس سنوات قبل التقدم للجائزة)',
    max: 10,
  },
  {
    key: 'thesisSupervision',
    label:
      'الإشراف على الرسائل العلمية – مؤلفات كتب علمية تم نشرها في دور نشر – التحكيم في المجلات العلمية',
    max: 10,
  },
  {
    key: 'fundedProjects',
    label: 'المشروعات البحثية الممولة – إنشاء مراكز ومعامل بحثية بالجامعة',
    max: 5,
  },
  {
    key: 'communityParticipation',
    label:
      'المشاركة في إعداد وتنفيذ البرامج الدراسية – المشاريع القومية – برامج ذات مردود مجتمعي – قوافل – عضوية لجان علمية بالجامعة أو خارجها – استشارات وخدمات مجتمعية – الاشتراك في جمعيات خيرية ومنظمات المجتمع المدني – مشاركة في أعمال إنشائية – المشاركة في أعمال الجودة – الأنشطة الجامعية – مناصب إدارية أو مناصب مرموقة',
    max: 5,
    bullets: [
      'المشاركة في إعداد وتنفيذ البرامج الدراسية',
      'المشاريع القومية',
      'برامج ذات مردود مجتمعي',
      'القوافل',
      'عضوية لجان علمية بالجامعة أو خارجها',
      'استشارات وخدمات مجتمعية',
      'الاشتراك في جمعيات خيرية ومنظمات المجتمع المدني',
      'مشاركة في أعمال إنشائية',
      'المشاركة في أعمال الجودة',
      'الأنشطة الجامعية',
      'مناصب إدارية أو مناصب مرموقة',
    ],
  },
];

/* ============================================================
   البنية الكاملة (الإجمالي 100)
============================================================ */

export const EVALUATION_FORM_SECTIONS: readonly EvaluationFormSection[] = [
  {
    key: 'internationalPublication',
    title: EVALUATION_SECTION_OFFICIAL_TITLES.internationalPublication,
    label: 'أ- النشر العلمي الدولي',
    max: 45,
    items: RESEARCH_PUBLICATION_TYPES.map((label, index) => ({
      key: `publicationType${index + 1}`,
      label,
      max: 0,
    })),
  },
  {
    key: 'internationalResearchEvaluation',
    title: EVALUATION_SECTION_OFFICIAL_TITLES.internationalResearch,
    label: 'ب- التقييم العلمي للبحوث الدولية (البحوث المنشورة آخر 5 سنوات)',
    max: 15,
    items: INTERNATIONAL_RESEARCH_ITEMS,
  },
  {
    key: 'scientificActivity',
    title: EVALUATION_SECTION_OFFICIAL_TITLES.scientificActivity,
    label: 'ج- النشاط العلمي والمجتمعي (آخر 5 سنوات)',
    max: 40,
    items: SCIENTIFIC_ACTIVITY_ITEMS,
  },
];

export const EVALUATION_FORM_TOTAL = 100;

/* ============================================================
   ربط مجموعات التقييم القائمة بالبنية الرسمية
   (المفاتيح كما في HUMAN_EVALUATION_GROUPS والـAPI)
============================================================ */

export const EVALUATION_GROUP_TITLES: Record<string, string> = {
  councilApprovedResearchScore: `${COUNCIL_RESEARCH_SECTION_TITLE} — أ- النشر العلمي الدولي`,
  internationalResearchEvaluationScore: 'ب- التقييم العلمي للبحوث الدولية (البحوث المنشورة آخر 5 سنوات)',
  scientificActivity: 'ج- النشاط العلمي والمجتمعي (آخر 5 سنوات)',
  block6:
    'المشاركة في إعداد وتنفيذ البرامج الدراسية – المشاريع القومية – برامج ذات مردود مجتمعي – قوافل – عضوية لجان علمية بالجامعة أو خارجها – استشارات وخدمات مجتمعية – الاشتراك في جمعيات خيرية ومنظمات المجتمع المدني – مشاركة في أعمال إنشائية – المشاركة في أعمال الجودة – الأنشطة الجامعية – مناصب إدارية أو مناصب مرموقة',
};

/** أسماء بنود النشاط العلمي الرسمية — مفتاح الـAPI → الاسم في الاستمارة */
export const SCIENTIFIC_ACTIVITY_LABELS: Record<string, string> = {
  awardsGrantsPatents: SCIENTIFIC_ACTIVITY_ITEMS[0].label,
  scientificBodyMembership: SCIENTIFIC_ACTIVITY_ITEMS[1].label,
  conferenceParticipation: SCIENTIFIC_ACTIVITY_ITEMS[2].label,
  thesisSupervision: SCIENTIFIC_ACTIVITY_ITEMS[3].label,
  combinedGroupScore: SCIENTIFIC_ACTIVITY_ITEMS[3].label,
  fundedProjects: SCIENTIFIC_ACTIVITY_ITEMS[4].label,
  fundedResearchScore: SCIENTIFIC_ACTIVITY_ITEMS[4].label,
  communityParticipation: SCIENTIFIC_ACTIVITY_ITEMS[5].label,
  studyPrograms: SCIENTIFIC_ACTIVITY_ITEMS[5].label,
  nationalProjects: SCIENTIFIC_ACTIVITY_ITEMS[5].label,
  caravansConsultations: SCIENTIFIC_ACTIVITY_ITEMS[5].label,
  communityPrograms: SCIENTIFIC_ACTIVITY_ITEMS[5].label,
  charitableAssociations: SCIENTIFIC_ACTIVITY_ITEMS[5].label,
  publicServiceWorks: SCIENTIFIC_ACTIVITY_ITEMS[5].label,
  qualityActivities: SCIENTIFIC_ACTIVITY_ITEMS[5].label,
  studentCommunityActivities: SCIENTIFIC_ACTIVITY_ITEMS[5].label,
  administrativePositions: SCIENTIFIC_ACTIVITY_ITEMS[5].label,
};
