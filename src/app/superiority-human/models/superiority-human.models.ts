import { awardItemMaxOf, awardSectionMaxOf } from '../../core/award-form/award-scoring.config';
/* ============================================================
   Human Superiority Award — Model (مطابق للباك: superiority/human)
   المسار الأساسي: /superiority/human/applications
   ============================================================ */

/** حدود استمارة جائزة التفوق — القطاع الإنساني (النسخة الجديدة). */
export const HUMAN_COUNCIL_MAX_RESEARCHES = 4;
export const HUMAN_INTERNATIONAL_MAX_RESEARCHES = 5;
export const HUMAN_RESEARCH_YEARS_WINDOW = 5;

/** درجات دور الباحث في الأبحاث الدولية. */
export const HUMAN_RESEARCHER_ROLE_POINTS: Readonly<Record<string, number>> = {
  'وحيد': 2,
  'مراسل': 1,
  'مشارك': 0.5,
};

/** جدول درجة البحث + درجة الدور للأبحاث الدولية (Q1-Q4 × الدور × التخصص). */
export const HUMAN_INTERNATIONAL_SCORE_TABLE: Readonly<
  Record<string, Readonly<Record<string, readonly [number, number]>>>
> = {
  q1: { 'وحيد': [7, 6], 'مراسل': [6, 5], 'مشارك': [5.5, 4.5] },
  q2: { 'وحيد': [6, 5], 'مراسل': [5, 4], 'مشارك': [4.5, 3.5] },
  q3: { 'وحيد': [5, 4], 'مراسل': [4, 3], 'مشارك': [3.5, 2.5] },
  q4: { 'وحيد': [4, 3], 'مراسل': [3, 2], 'مشارك': [2.5, 1.5] },
};


/* نموذج مستقل للنشاط العلمي في التفوق (القطاع الإنساني). البنية مطابقة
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

export type HumanSuperiorityStatus =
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
}

export interface HumanCouncilResearchEntry extends HumanResearchEntryBase {
  councilRatingBand: HumanCouncilRatingBand;
}

export interface HumanInternationalResearchEntry extends HumanResearchEntryBase {
  quartile: HumanQuartile;
  researcherRole: HumanResearcherRole;
  isScopusIndexed?: boolean;
}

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

export interface HumanSuperiorityApplication {
  _id: string;
  referenceCode: string | null;
  awardId: HumanAwardRef;
  applicantId: HumanApplicant | string | null;
  judgmentIds: HumanJudgeEntry[];
  judgmentsBy?: HumanJudgeEntry[];
  judgeProgress?: HumanJudgeProgress[];

  status: HumanSuperiorityStatus;
  statusReason?: string | null;
  statusHistory?: HumanStatusHistoryItem[];
  finalAvgScore: number | null;
  fourthJudgeEligible?: boolean;
  effectiveStatus?: string | null;
  attachments?: any[] | null;
  councilApprovedResearch: HumanCouncilResearchEntry[];
  internationalResearchEvaluation: HumanInternationalResearchEntry[];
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
  data: HumanSuperiorityApplication | null;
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
  status: HumanSuperiorityStatus;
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
  /** أ-1 أبحاث المجلس الأعلى — بحد أقصى 20 */
  councilApprovedResearchScore?: number;
  /** أ-2 الأبحاث الدولية — بحد أقصى 35 (حقل رقمي مستقل في الخلفية) */
  internationalResearchScore?: number;
  scientificActivity?: Partial<{
    awardsGrantsPatents: number;
    scientificBodyMembership: number;
    conferenceParticipation: number;
    thesisSupervision: number;
    combinedGroupScore: number;
    studyPrograms: number;
    nationalProjects: number;
    caravansConsultations: number;
    communityPrograms: number;
    charitableAssociations: number;
    publicServiceWorks: number;
    qualityActivities: number;
    studentCommunityActivities: number;
    administrativePositions: number;
    /** ب-6 — بحد أقصى 10 (حقل رقمي داخل scientificActivity) */
    block6: number;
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

/** جدول «أسس احتساب الدرجة» كما ورد في الورقة الرسمية. */
export interface HumanScoreBasis {
  head: string[];
  rows: { label: string; values: string[] }[];
}

export interface HumanEvaluationCriterion {
  path: string;
  label: string;
  max: number;
  hint: string;
  basis?: HumanScoreBasis;
}

export interface HumanEvaluationGroup {
  key: string;
  title: string;
  maxTotal: number;
  criteria: HumanEvaluationCriterion[];
}

/* 
 * ✅ مجموعات تقييم جائزة الجامعة للتفوق — القطاع الإنساني (مطابق للباك):
 *   أ) النشر العلمي (55): أ-1 أبحاث المجلس (20) + أ-2 الأبحاث الدولية (35)
 *   ب) الأنشطة العلمية والإدارية والمجتمعية (45): ب-1…ب-5 (7 لكل بند) + ب-6 (10)
 */
export const HUMAN_EVALUATION_GROUPS: readonly HumanEvaluationGroup[] = [
  {
    key: 'councilApprovedResearchScore',
    title: 'أ-1 أبحاث منشورة في مجالات مخصصة من المجلس الأعلى للجامعات (آخر 5 سنوات — بحد أقصى 4 أبحاث)',
    maxTotal: awardSectionMaxOf('superiorityHuman', 'councilApprovedResearch') ?? 20,
    criteria: [
      {
        path: 'councilApprovedResearchScore',
        label: 'أ-1 أبحاث منشورة في مجالات مخصصة من المجلس الأعلى للجامعات (آخر 5 سنوات — بحد أقصى 4 أبحاث)',
        max: awardItemMaxOf('superiorityHuman', 'councilApprovedResearch') ?? 20,
        hint: 'أبحاث المجلس الأعلى للجامعات (آخر 5 سنوات): تقييم 7 = 5 متخصصة / 4 غير متخصصة، 5-6 = 4 / 3، 3-4 = 3 / 2، 1-2 = 2 / 1 — بحد أقصى 4 أبحاث و20 درجة',
        basis: {
          head: ['تقييم المجلس الأعلى للجامعات', '7', '6-5', '4-3', '2-1'],
          rows: [
            { label: 'درجة المجلة المتخصصة', values: ['5', '4', '3', '2'] },
            { label: 'درجة المجلة غير المتخصصة', values: ['4', '3', '2', '1'] },
          ],
        },
      },
    ],
  },
  {
    key: 'internationalResearchEvaluationScore',
    title: 'أ-2 أبحاث منشورة في مجلات دولية (آخر 5 سنوات — بحد أقصى 5 أبحاث)',
    maxTotal: awardSectionMaxOf('superiorityHuman', 'internationalResearchEvaluation') ?? 35,
    criteria: [
      {
        path: 'total',
        label: 'أ-2 أبحاث منشورة في مجلات دولية (آخر 5 سنوات — بحد أقصى 5 أبحاث)',
        max: awardItemMaxOf('superiorityHuman', 'internationalResearchEvaluation') ?? 35,
        hint: 'أبحاث منشورة في مجلات دولية (آخر 5 سنوات): درجة البحث حسب الربع في Quartile والتخصص + درجة دور الباحث (وحيد = 2، مراسل = 1، مشارك = 0.5) — بحد أقصى 5 أبحاث و35 درجة',
        basis: {
          head: ['الربع × دور المتقدم', 'باحث وحيد (Single)', 'باحث مُراسل', 'باحث مُشارك'],
          rows: [
            { label: 'Q1 متخصصة', values: ['7', '6', '5.5'] },
            { label: 'Q1 غير متخصصة', values: ['6', '5', '4.5'] },
            { label: 'Q2 متخصصة', values: ['6', '5', '4.5'] },
            { label: 'Q2 غير متخصصة', values: ['5', '4', '3.5'] },
            { label: 'Q3 متخصصة', values: ['5', '4', '3.5'] },
            { label: 'Q3 غير متخصصة', values: ['4', '3', '2.5'] },
            { label: 'Q4 متخصصة', values: ['4', '3', '2.5'] },
            { label: 'Q4 غير متخصصة', values: ['3', '2', '1.5'] },
          ],
        },
      },
    ],
  },
  {
    key: 'scientificActivity',
    title: 'ب- الأنشطة العلمية والإدارية والمجتمعية',
    maxTotal: (awardSectionMaxOf('superiorityHuman', 'scientificActivity') ?? 45) - (awardItemMaxOf('superiorityHuman', 'block6') ?? 10),
    criteria: [
      { path: 'awardsGrantsPatents', label: 'الجوائز والمنح وبراءات الاختراع', max: awardItemMaxOf('superiorityHuman', 'awardsGrantsPatents') ?? 7, hint: 'عالمي=2، إقليمي=1، محلي=0.5، بحد أقصى 7' },
      { path: 'scientificBodyMembership', label: 'الانضمام لهيئات النشر الدولية أو عضوية الجمعيات العلمية المتخصصة', max: awardItemMaxOf('superiorityHuman', 'scientificBodyMembership') ?? 7, hint: 'هيئة تحرير مجلة دولية في Scopus/WOS=1، جمعية علمية متخصصة=0.5، هيئة نشر/تحرير محلية=0.5، بحد أقصى 7' },
      { path: 'conferenceParticipation', label: 'المشاركة في المؤتمرات الدولية وورش العمل والمعارض الفنية', max: awardItemMaxOf('superiorityHuman', 'conferenceParticipation') ?? 7, hint: 'مؤتمر دولي بإلقاء بحث=1، محلي=0.5، تنظيم/رئاسة جلسات=0.5، المعارض الفنية=0.5، بحد أقصى 7' },
      { path: 'thesisSupervision', label: 'الإشراف على الرسائل العلمية', max: awardItemMaxOf('superiorityHuman', 'thesisSupervision') ?? 7, hint: 'درجة لكل رسالة ماجستير أو دكتوراه، بحد أقصى 7' },
      {
        path: 'combinedGroupScore',
        label: 'مؤلفات علمية منشورة في دور نشر ودوريات - التحكيم الخارجي للرسائل والكتب - المشاركة في المشروعات البحثية الممولة وتحقيق وترجمة الكتب',
        max: awardItemMaxOf('superiorityHuman', 'combinedGroupScore') ?? 7,
        hint: 'كتاب دولي=2، محلي=1، فصل=1؛ تحكيم دولي أو لجان ترقيات=1، تحكيم محلي أو رسائل أو كتب=0.5؛ تحقيق وترجمة=3/كتاب؛ مشروع ممول=2/1/0.5؛ بحد أقصى 7',
      },
    ],
  },
  {
    key: 'block6',
    title: 'ب-6 الأنشطة المجتمعية والمناصب الإدارية',
    maxTotal: awardItemMaxOf('superiorityHuman', 'block6') ?? 10,
    criteria: [
      {
        path: 'total',
        label: 'الأنشطة المجتمعية والمناصب الإدارية',
        max: awardItemMaxOf('superiorityHuman', 'block6') ?? 10,
        hint: 'برامج دراسية=2، مشاريع قومية=3، استشارات=2، برامج ذات مردود=2، جمعيات خيرية=2، أعمال إنشائية=2، مدير وحدة جودة=3، رئيس معيار=2، عضو معيار=1، أنشطة طلابية ومجتمعية=2، رئيس/نائب/مرموق=5، عميد/وكيل=4، رئيس قسم/مدير برنامج=3، بحد أقصى 10',
      },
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
  internationalResearchScore?: number | null;
  internationalResearchEvaluationScore?: {
    total?: number | null;
    researchRoleScore?: number | null;
    publicationTierScore?: number | null;
  } | null;
  scientificActivity?: {
    awardsGrantsPatents?: number | null;
    scientificBodyMembership?: number | null;
    conferenceParticipation?: number | null;
    thesisSupervision?: number | null;
    combinedGroupScore?: number | null;
    studyPrograms?: number | null;
    nationalProjects?: number | null;
    caravansConsultations?: number | null;
    communityPrograms?: number | null;
    charitableAssociations?: number | null;
    publicServiceWorks?: number | null;
    qualityActivities?: number | null;
    studentCommunityActivities?: number | null;
    administrativePositions?: number | null;
    block6?: number | null;
    total?: number | null;
  } | null;
  block6?: { total?: number | null } | null;
  scientificActivityTotal?: number | null;
  researchScores?: HumanResearchScore[] | null;
  /** درجة كل بحث معتمد من المجلس — منفصلة عن أبحاث القسم الدولي. */
  councilApproved?: HumanResearchScore[] | null;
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
  hasActivity: boolean;
  councilApprovedResearchScore: number;
  internationalResearchScore: number;
  activity: {
    awardsGrantsPatents: number;
    scientificBodyMembership: number;
    conferenceParticipation: number;
    thesisSupervision: number;
    combinedGroupScore: number;
    block6Total: number;
    total: number;
  };
  finalScore: number | null;
  /** ملاحظات/أسباب المحكّم لكل بند. */
  notes: Array<{ key: string; label: string; text: string }>;
  createdAt?: string;
  updatedAt?: string;
}

/* ============================================================
   Constants
   ============================================================ */

export const HUMAN_STATUS_LABELS: Record<HumanSuperiorityStatus, string> = {
  draft: 'مسودة',
  pending: 'معلّق',
  under_review: 'قيد المراجعة',
  evaluated: 'تم التقييم',
  finished: 'مُنجز',
};

export const HUMAN_STATUS_COLORS: Record<HumanSuperiorityStatus, string> = {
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

// الحد الأقصى لعدد الأبحاث الدولية في الطلب (4 أبحاث للمجلس + 5 أبحاث دولية).
export const MAX_HUMAN_RESEARCH_ENTRIES: number | null = HUMAN_INTERNATIONAL_MAX_RESEARCHES;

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
});

export const createBlankHumanApplication = (): HumanSuperiorityApplication => ({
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
  scientificActivity: {} as HumanScientificActivity,
  createdAt: '',
  updatedAt: '',
  __v: 0,
});
