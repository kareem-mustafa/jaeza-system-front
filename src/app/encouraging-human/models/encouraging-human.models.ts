/* ============================================================
   Human Encouraging Award — Model (مطابق للباك: encouraging/human)
   المسار الأساسي: /encouraging/human/applications
   ============================================================ */

/* العناوين الرسمية للأقسام مكتوبة داخل HUMAN_EVALUATION_GROUPS أدناه (مطابقة للاستمارة Z2). */

/* نموذج مستقل للنشاط العلمي في التشجيعية (القطاع الإنساني). البنية مطابقة
 * لباقي جوائز العلوم الإنسانية، لكنه لا يستورد نموذج جائزة التفوق حتى تظل
 * الجوائز منفصلة تمامًا. */
export interface HumanScientificActivity {
  awardsGrantsPatents?: any;
  scientificBodyMembership?: any;
  conferenceParticipation?: any;
  thesisSupervision?: any;
  publishedWorks?: any[];
  reviewActivities?: any;
  fundedResearch?: any;
  academicActivities?: { bookTranslations?: any[]; [key: string]: any };
  communityActivities?: any[];
  administrativePositions?: any[];
  [key: string]: any;
}

/* ============================================================
   Types
   ============================================================ */

export type HumanEncouragingStatus =
  | 'draft'
  | 'pending'
  | 'under_review'
  | 'evaluated'
  | 'finished';

export type HumanCouncilRatingBand = '7' | '5-6' | '3-4' | '1-2';

export type HumanQuartile = 'q1' | 'q2' | 'q3' | 'q4';

/** ✅ researcherRole — المصدر الرسمي في الخلفية (وحيد / مراسل / مشارك) */
export const HUMAN_RESEARCHER_ROLES = ['وحيد', 'مراسل', 'مشارك'] as const;
export type HumanResearcherRole = typeof HUMAN_RESEARCHER_ROLES[number];

/** legacy journalRole — تقرأه الخلفية القديمة في حساب researchRoleScore */
export const HUMAN_JOURNAL_ROLES = ['باحث اول', 'باحث مراسل', 'غير ذلك'] as const;
export type HumanJournalRole = typeof HUMAN_JOURNAL_ROLES[number];

/* ============================================================
   Shared refs
   ============================================================ */

export type HumanAwardRef = string | { _id: string; title?: string } | null;
export type HumanUserRef = string | { _id: string; fullName?: string } | null;

export interface HumanAcademicRef {
  _id?: string;
  title?: string;
}

export interface HumanApplicant {
  _id?: string;
  email?: string;
  fullName?: string;
  scientificDegree?: string | null;
  phoneNumber?: string;
  NID?: string;
  university?: HumanAcademicRef | null;
  college?: HumanAcademicRef | null;
  department?: HumanAcademicRef | null;
  [key: string]: any;
}

export type HumanResearchAuthorRef = string | { _id: string };

/* ============================================================
   Research Author & Journal Entry
   ============================================================ */

export interface HumanResearchAuthor {
  _id?: string;
  nameAr?: string;
  nameEn?: string;
  email?: string;
  college?: string | null;
  department?: string | null;
  job?: string | null;
  academicDegree?: string | null;
}

export interface HumanJournalEntry {
  _id?: string;
  researchTitle: string;
  journalTitle: string;
  journalUrl?: string;
  researchUrl?: string;
  publishDate?: string | null;
  journal_ISSN?: string;
  pageCountFrom?: string;
  pageCountTo?: string;
  DOIFactor?: string;
  impactFactor?: number | null;
  isSpecialized?: boolean;
  journalRole?: HumanJournalRole | '' | null;
  quartile?: HumanQuartile;
  researcherRole?: HumanResearcherRole;
  councilRatingBand?: HumanCouncilRatingBand;
}

/* ============================================================
   Research Entries
   ============================================================ */

export interface HumanResearchEntryBase {
  _id?: string;
  journalTitle: string;
  journalUrl: string;
  researchTitle: string;
  researchUrl: string;
  publishDate: string | null;
  journal_ISSN: string;
  pageCountFrom: string;
  pageCountTo: string;
  DOIFactor: string;
  impactFactor: number | null;
  isSpecialized: boolean;
  /** بحث مفهرس Scopus/WOS درجة واحدة (3 درجات عند الغياب). */
  isScopusIndexed?: boolean;
  /** تصنيف المجلس الأعلى للجامعات (يُستخدم في التقييم العلمي للبحوث الدولية). */
  councilRatingBand?: HumanCouncilRatingBand;
  /** legacy — للتوافق فقط */
  journalRole?: HumanJournalRole | '';
}

export interface HumanCouncilResearchEntry extends HumanResearchEntryBase {
  councilRatingBand: HumanCouncilRatingBand;
}

export interface HumanInternationalResearchEntry extends HumanResearchEntryBase {
  quartile: HumanQuartile;
  researcherRole: HumanResearcherRole;
  /** أدوار الباحث لقسم «دور الباحث» في التقييم العلمي (باحث اول / باحث مراسل / غير ذلك). */
  researcherRoles?: HumanJournalRole[];
  isFirstAuthor?: boolean;
  isCorrespondingAuthor?: boolean;
}

export type HumanScientificClassification = 'scopusWos' | 'council';
export type HumanScientificCouncilBand = '1-3' | '4-7';

export type HumanScientificInternationalResearchEntry = Omit<
  HumanResearchEntryBase,
  'councilRatingBand'
> & {
  quartile?: HumanQuartile;
  researcherRole: HumanResearcherRole;
  classification: HumanScientificClassification | '';
  councilRatingBand?: HumanScientificCouncilBand;
  file?: string | null;
};

/* ============================================================
   Published works & translation works
   ============================================================ */

export interface HumanPublishedWork {
  _id?: string;
  /** نوع المؤلف: كتاب دولي / كتاب محلي / فصل في كتاب / بحث مرجعي. */
  scope?: 'international' | 'local' | 'chapter' | 'review' | '';
  file?: string | null;
  link?: string;
  publishingHousesName?: string;
  publisherName?: string;
  publishYear?: number | null;
  /* حقول قديمة — للتوافق مع الطلبات المحفوظة قبل توحيد الشكل. */
  title?: string | null;
  publisher?: string | null;
  year?: number | null;
  url?: string | null;
  active?: boolean;
  count?: number | null;
}

export interface HumanTranslationWork {
  _id?: string;
  title?: string;
  file?: string | null;
  url?: string | null;
}

/* ============================================================
   Activity / Evaluation View Types
   ============================================================ */

export interface HumanCountedItem {
  active?: boolean;
  count?: number | null;
}

export interface HumanCommunityActivity {
  _id?: string;
  title?: string | string[];
  file?: string | null;
  active?: boolean;
  count?: number | null;
}

export interface HumanAdministrativePosition {
  _id?: string;
  title?: string | string[];
  file?: string | null;
  active?: boolean;
  count?: number | null;
}

export interface HumanActivityField {
  key: string;
  label: string;
  active: boolean;
  count: number | null;
}

export interface HumanActivityGroup {
  key: string;
  title: string;
  fields: HumanActivityField[];
}

export interface HumanJudgeView {
  id: string;
  name: string;
  email: string | null;
  scientificDegree: string | null;
  university: string | null;
  college: string | null;
  department: string | null;
}

/* ============================================================
   Judge view
   ============================================================ */

export type HumanJudgeEntry = string | HumanApplicant;

export interface HumanJudgeProgress {
  judgeId: string | { _id?: string };
  status: string;
  /** primary = محكّم أساسي، fourth = المحكّم الرابع. */
  slot?: 'primary' | 'fourth' | string | null;
  statusLabel?: string | null;
  startedAt?: string | null;
  finishedAt?: string | null;
}

export interface HumanJudgeOption {
  id: string;
  fullName: string;
  email: string;
  scientificDegree: string | null;
  college: string | null;
  department: string | null;
}

export interface HumanStatusHistoryItem {
  _id?: string;
  changedBy?: string;
  from?: string | null;
  to?: string;
  changedAt?: string;
}

/* ============================================================
   Application
   ============================================================ */

export interface HumanEncouragingApplication {
  _id: string;
  referenceCode: string | null;
  awardId: HumanAwardRef;
  applicantId: HumanApplicant | string | null;
  judgmentIds: HumanJudgeEntry[];
  judgmentsBy?: HumanJudgeEntry[];
  judgeProgress?: HumanJudgeProgress[];

  status: HumanEncouragingStatus;
  statusReason?: string | null;
  statusHistory?: HumanStatusHistoryItem[];
  finalAvgScore: number | null;
  fourthJudgeEligible?: boolean;
  effectiveStatus?: string | null;
  attachments?: any[] | null;
  councilApprovedResearch: HumanCouncilResearchEntry[];
  internationalResearchEvaluation: HumanInternationalResearchEntry[];
  scientificInternationalResearch: HumanScientificInternationalResearchEntry[];
  scientificActivity: HumanScientificActivity;
  createdAt: string;
  updatedAt: string;
  __v?: number;
}

/* ============================================================
   API Response Wrappers
   ============================================================ */

export interface HumanApiResponse<T> {
  success: boolean;
  data: T;
  message?: string;
}

export interface HumanDeleteResponse {
  success: boolean;
  message: string;
  data: HumanEncouragingApplication | null;
}

/* ============================================================
   Service method payloads
   ============================================================ */

export interface HumanCreateParams {
  formData: FormData;
}

export interface HumanUpdateParams {
  id: string;
  formData: FormData;
}

export interface HumanStatusParams {
  applicationId: string;
  status: HumanEncouragingStatus;
  reason?: string;
}

export interface HumanAssignJudgersParams {
  applicationId: string;
  judgeIds: string[];
}

/* ============================================================
   Judge Evaluation Input
   ============================================================ */

export interface HumanResearchScore {
  researchId: string;
  researchScore?: number | null;
  researcherRoleScore?: number | null;
  note?: string | null;
  fromCouncil?: boolean;
}


export interface HumanEvaluationInput {
  /** قسم النشر العلمي الدولي — بحد أقصى 45 */
  councilApprovedResearchScore?: number;
  /** التقييم العلمي للبحوث الدولية — إجمالي 15 */
  internationalResearchEvaluationScore?: Partial<{
    researchTypeScore: number;
    researchRoleScore: number;
  }>;
  scientificActivity?: Partial<{
    awardsGrantsPatents: number;
    scientificBodyMembership: number;
    conferenceParticipation: number;
    publishedWorks_reviewActivities_thesisSupervision: number;
    fundedResearch: number;
    communityActivities: number;
  }>;
  finalScore?: number;
  /** درجات كل بحث على حدة (درجة البحث + درجة دور الباحث). */
  researchScores?: HumanResearchScore[];
  /** درجة كل بحث معتمد من المجلس — منفصلة عن أبحاث القسم الدولي. */
  councilApproved?: HumanResearchScore[];
  /** ملاحظات البنود: مفتاح البند → نص الملاحظة. */
  notes?: Record<string, string>;
  /** بيانات المحكّم في تذييل الاستمارة. */
}

export interface HumanEvaluationCriterion {
  path: string;
  label: string;
  max: number;
  hint: string;
}

export interface HumanEvaluationGroup {
  key: string;
  title: string;
  maxTotal: number;
  criteria: HumanEvaluationCriterion[];
}

/*
 * ✅ مجموعات تقييم جائزة الجامعة التشجيعية — القطاع الإنساني (مطابق للباك — استمارة Z2):
 *   أ) النشر العلمي الدولي (45): جدول المجلس + جدول الأرباع (درجة البحث + درجة الدور)
 *   ب) التقييم العلمي للبحوث الدولية (15): نوع البحث (12) + أول باحث ومراسل (3)
 *   ج) النشاط العلمي والمجتمعي (40)
 */
export const HUMAN_EVALUATION_GROUPS: readonly HumanEvaluationGroup[] = [
  {
    key: 'councilApprovedResearchScore',
    title: 'النشر العلمي الدولي',
    maxTotal: 45,
    criteria: [
      {
        path: 'councilApprovedResearchScore',
        label: 'النشر العلمي الدولي (أبحاث المجلس + الأبحاث الدولية)',
        max: 45,
        hint: 'جدول أبحاث المجلس الأعلى + جدول الأبحاث الدولية (درجة البحث + درجة دور الباحث: وحيد=2، مراسل=1، مشارك=0)، لآخر 5 سنوات، بحد أقصى 45',
      },
    ],
  },
  {
    key: 'internationalResearchEvaluationScore',
    title: 'التقييم العلمي للبحوث الدولية (البحوث المنشورة آخر 5 سنوات)',
    maxTotal: 15,
    criteria: [
      { path: 'researchTypeScore', label: 'أبحاث منشورة في مجلات دولية أو محلية أو إقليمية متخصصة', max: 12, hint: 'مفهرسة في Scopus/WOS=3، فئة المجلس 4-7=2، فئة المجلس 1-3=1، لآخر 5 سنوات، بحد أقصى 12' },
      { path: 'researchRoleScore', label: 'نصف درجة إذا كان اسم الباحث الأول باحث مراسل ولا يعطى أي نقاط إذا كان خلاف ذلك', max: 3, hint: 'نصف درجة لكل بحث يكون فيه الباحث أول المؤلفين ومراسلًا، بحد أقصى 3' },
    ],
  },
  {
    key: 'scientificActivity',
    title: 'النشاط العلمي والمجتمعي (آخر 5 سنوات)',
    maxTotal: 40,
    criteria: [
      { path: 'awardsGrantsPatents', label: 'الجوائز والمنح وبراءات الاختراع', max: 5, hint: 'دولي=2، إقليمي=1، محلي=0.5 (لا تُحتسب جوائز الجامعة للنشر العلمي) — بحد أقصى 5' },
      { path: 'scientificBodyMembership', label: 'الانضمام لهيئات النشر الدولية وعضوية الجمعيات العلمية الدولية المتخصصة', max: 5, hint: 'هيئة تحرير مجلة دولية مفهرسة Scopus/WOS=1، جمعية علمية متخصصة=0.5 — بحد أقصى 5' },
      { path: 'conferenceParticipation', label: 'المشاركة في المؤتمرات الدولية أو ورش العمل (خلال آخر خمس سنوات قبل التقدم للجائزة)', max: 10, hint: 'مؤتمر دولي بإلقاء بحث=1، محلي=0.5، تنظيم مؤتمر/ورشة أو رئاسة جلسات=0.5، المعارض الفنية=0.5 — بحد أقصى 10' },
      {
        path: 'publishedWorks_reviewActivities_thesisSupervision',
        label: 'الإشراف على الرسائل العلمية - مؤلفات كتب علمية تم نشرها في دور نشر - التحكيم في المجلات العلمية',
        max: 10,
        hint: 'رسالة ماجستير/دكتوراه=1، كتاب دولي=2، محلي/فصل=1؛ تحكيم مجلة دولية Scopus/WOS=1، محلية متخصصة=0.5، رسالة أو كتاب=0.5، لجان ترقيات=1؛ تحقيق وترجمة كتب=3 — بحد أقصى 10',
      },
      { path: 'fundedResearch', label: 'المشروعات البحثية الممولة - إنشاء مراكز ومعامل بحثية بالجامعة', max: 5, hint: 'باحث رئيسي/مركز أو معمل=2، باحث مشارك=1، مشاركة في مشروع جامعي=0.5 — بحد أقصى 5' },
      { path: 'communityActivities', label: 'المشاركة في إعداد وتنفيذ البرامج الدراسية - المشاريع القومية - برامج ذات مردود مجتمعي - القوافل - عضوية لجان علمية بالجامعة أو خارجها - استشارات وخدمات مجتمعية - الاشتراك في جمعيات خيرية ومنظمات المجتمع المدني - مشاركة في أعمال إنشائية - المشاركة في أعمال الجودة - الأنشطة الجامعية - مناصب إدارية أو مناصب مرموقة', max: 5, hint: 'أوزان الأنشطة والمناصب معًا (رئيس جامعة/نائب/مرموقة=5، عميد/وكيل=4، رئيس قسم/مدير برنامج=3) — بحد أقصى 5' },
    ],
  },
];

/* ============================================================
   Score details
   ============================================================ */


/* ============================================================
   Evaluations
   ============================================================ */

export interface HumanEvaluationScores {
  councilApprovedResearchScore?: number | null;
  /** التقييم العلمي للبحوث الدولية (التشجيعية فقط) */
  internationalResearchEvaluationScore?: {
    total?: number | null;
    researchTypeScore?: number | null;
    researchRoleScore?: number | null;
  } | null;
  scientificActivity?: {
    awardsGrantsPatents?: number | null;
    scientificBodyMembership?: number | null;
    conferenceParticipation?: number | null;
    publishedWorks_reviewActivities_thesisSupervision?: number | null;
    fundedResearch?: number | null;
    communityActivities?: number | null;
    total?: number | null;
  } | null;
  researchScores?: HumanResearchScore[] | null;
  /** درجة كل بحث معتمد من المجلس — منفصلة عن أبحاث القسم الدولي. */
  councilApproved?: HumanResearchScore[] | null;
  researchEvaluations?: Array<{
    researchId?: string | null;
    role?: string | null;
    quartile?: string | null;
    councilRating?: string | null;
    isSpecialized?: boolean | null;
    score?: number | null;
    note?: string | null;
  }> | null;
  notes?: Record<string, string> | null;
  finalScore?: number | null;
}

export interface HumanEvaluation {
  _id?: string;
  awardId?: string | null;
  applicantId?: string | null;
  judgeId?: HumanJudgeEntry | null;
  application?: string | null;
  evaluation?: HumanEvaluationScores | null;
  /** درجة المحكّم النهائية المحفوظة على التقييم نفسه. */
  myFinalScore?: number | null;
  statusOfJudgment?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface HumanMyEvaluation {
  evaluation?: HumanEvaluation | null;
  message?: string;
  application?: string;
}

export interface HumanEvaluationSummary {
  finalAvgScore?: number | null;
  evaluationsCount?: number | null;
  countedEvaluations?: number | null;
  totalEvaluationsCount?: number | null;
  fourthJudge?: { judgeId: string; statusLabel: string } | null;
  replacedJudges?: Array<{ judgeId: string; statusLabel: string; finalScore: number | null }> | null;
  evaluations?: HumanEvaluation[] | null;
  mine?: HumanEvaluation | null;
}

export interface HumanEvaluationsResponse {
  evaluations: HumanEvaluation[];
  summary: HumanEvaluationSummary;
}


export interface HumanEvaluationView {
  ref: HumanEvaluation;
  id: string | null;
  judgeName: string;
  status: string;
  statusColor: string;
  hasCouncil: boolean;
  hasResearchEvaluation: boolean;
  hasActivity: boolean;
  councilApprovedResearchScore: number;
  researchEvaluation: {
    researchTypeScore: number;
    researchRoleScore: number;
    total: number;
  };
  activity: {
    awardsGrantsPatents: number;
    scientificBodyMembership: number;
    conferenceParticipation: number;
    publishedWorks_reviewActivities_thesisSupervision: number;
    fundedResearch: number;
    communityActivities: number;
    total: number;
  };
  finalScore: number | null;
  /** تفصيل درجات الأبحاث (أبحاث المجلس + الأبحاث الدولية) كما حُفظت. */
  researchScores: Array<{
    researchId: string;
    title: string;
    fromCouncil: boolean;
    researchScore: number | null;
    researcherRoleScore: number | null;
    max: number;
    roleMax: number;
    note: string;
  }>;
  /** ملاحظات/أسباب المحكّم لكل بند. */
  notes: Array<{ key: string; label: string; text: string }>;
  createdAt?: string;
  updatedAt?: string;
}

/* ============================================================
   Constants
   ============================================================ */

export const HUMAN_STATUS_LABELS: Record<HumanEncouragingStatus, string> = {
  draft: 'مسودة',
  pending: 'معلّق',
  under_review: 'قيد المراجعة',
  evaluated: 'تم التقييم',
  finished: 'مُنجز',
};

export const HUMAN_STATUS_COLORS: Record<HumanEncouragingStatus, string> = {
  draft: 'gray',
  pending: 'yellow',
  under_review: 'blue',
  evaluated: 'purple',
  finished: 'green',
};

export const HUMAN_COUNCIL_RATING_BANDS: { value: HumanCouncilRatingBand; label: string }[] = [
  { value: '7', label: '7' },
  { value: '5-6', label: '5-6' },
  { value: '3-4', label: '3-4' },
  { value: '1-2', label: '1-2' },
];

export const HUMAN_QUARTILES: HumanQuartile[] = ['q1', 'q2', 'q3', 'q4'];

export const HUMAN_QUARTILE_LABELS: Record<HumanQuartile, string> = {
  q1: 'Q1',
  q2: 'Q2',
  q3: 'Q3',
  q4: 'Q4',
};

// حدود الباك لجائزة التشجيعية — القطاع الإنساني: 5 أبحاث قصوى
export const MAX_HUMAN_RESEARCH_ENTRIES = 5;

export const MAX_FILE_SIZE = 100 * 1024 * 1024;
export const ALLOWED_FILE_MIME_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
];
/* ============================================================
   Factories
   ============================================================ */

export const createBlankHumanCouncilEntry = (): HumanCouncilResearchEntry => ({
  _id: undefined,
  journalTitle: '',
  journalUrl: '',
  researchTitle: '',
  researchUrl: '',
  publishDate: null,
  journal_ISSN: '',
  pageCountFrom: '',
  pageCountTo: '',
  DOIFactor: '',
  impactFactor: null,
  isSpecialized: false,
  isScopusIndexed: false,
  councilRatingBand: '7',
});

export const createBlankHumanInternationalEntry = (): HumanInternationalResearchEntry => ({
  _id: undefined,
  journalTitle: '',
  journalUrl: '',
  researchTitle: '',
  researchUrl: '',
  publishDate: null,
  journal_ISSN: '',
  pageCountFrom: '',
  pageCountTo: '',
  DOIFactor: '',
  impactFactor: null,
  isSpecialized: false,
  isScopusIndexed: false,
  quartile: 'q1',
  researcherRole: 'وحيد',
  councilRatingBand: undefined,
});

export const createBlankHumanScientificEntry = (): HumanScientificInternationalResearchEntry => ({
  _id: undefined,
  journalTitle: '',
  journalUrl: '',
  researchTitle: '',
  researchUrl: '',
  publishDate: null,
  journal_ISSN: '',
  pageCountFrom: '',
  pageCountTo: '',
  DOIFactor: '',
  impactFactor: null,
  isSpecialized: false,
  isScopusIndexed: false,
  quartile: undefined,
  researcherRole: 'وحيد',
  classification: '',
  councilRatingBand: undefined,
  file: null,
});

export const createBlankHumanApplication = (): HumanEncouragingApplication => ({
  _id: '',
  referenceCode: null,
  awardId: null,
  applicantId: null,
  judgmentIds: [],
  judgmentsBy: [],
  judgeProgress: [],

  status: 'draft',
  statusReason: null,
  statusHistory: [],
  finalAvgScore: null,
  councilApprovedResearch: [],
  internationalResearchEvaluation: [],
  scientificInternationalResearch: [],
  scientificActivity: {} as HumanScientificActivity,
  createdAt: '',
  updatedAt: '',
  __v: 0,
});
