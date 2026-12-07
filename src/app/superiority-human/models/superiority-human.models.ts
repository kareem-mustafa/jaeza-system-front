/* ============================================================
   Human Superiority Award — Model (مطابق للباك: superiority/human)
   المسار الأساسي: /superiority/human/applications
   ============================================================ */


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
  | 'finished'
  | 'rejected'
  | 'accepted';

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

export interface HumanInternationalPublishing {
  _id?: string;
  hIndex?: number;
  citations?: number;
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
  /** بحث مفهرس Scopus درجة واحدة (3 درجات عند الغياب). */
  isScopusIndexed?: boolean;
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

/* ============================================================
   Published works & translation works
   ============================================================ */

export interface HumanPublishedWork {
  _id?: string;
  /** نوع المؤلف: كتاب دولي / كتاب محلي / فصل في كتاب / بحث مرجعي. */
  scope?: 'international' | 'local' | 'chapter' | 'review' | '';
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
  url?: string | null;
  count?: number | null;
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
  administrativePosition?: string | null;
  active?: boolean;
  count?: number | null;
}

export interface HumanAdministrativePosition {
  _id?: string;
  title?: string | string[];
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
  internationalPublishing: HumanInternationalPublishing;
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
  reason?: string;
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

export interface HumanReviewerInfo {
  name?: string;
  nationalId?: string;
  mobile?: string;
  specialization?: string;
  signature?: string;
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
  /** ملاحظات البنود: مفتاح البند → نص الملاحظة. */
  notes?: Record<string, string>;
  /** بيانات المحكّم في تذييل الاستمارة. */
  reviewer?: HumanReviewerInfo;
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
    title: 'أبحاث منشورة في مجالات مخصصة من المجلس الأعلى للجامعات (آخر 5 سنوات)',
    maxTotal: 20,
    criteria: [
      {
        path: 'councilApprovedResearchScore',
        label: 'أبحاث منشورة في مجالات مخصصة من المجلس الأعلى للجامعات (آخر 5 سنوات)',
        max: 20,
        hint: 'آخر 5 سنوات — بحد أقصى 20 درجة',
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
    title: 'أبحاث منشورة في مجلات دولية (آخر 5 سنوات)',
    maxTotal: 35,
    criteria: [
      {
        path: 'total',
        label: 'أبحاث منشورة في مجلات دولية (آخر 5 سنوات)',
        max: 35,
        hint: 'آخر 5 سنوات — بحد أقصى 35 درجة',
        basis: {
          head: ['الربع × دور المتقدم', 'باحث وحيد (Single)', 'باحث مُراسل', 'باحث مُشارك'],
          rows: [
            { label: 'Q1 متخصصة', values: ['7', '6', '5'] },
            { label: 'Q1 غير متخصصة', values: ['6', '5', '4'] },
            { label: 'Q2 متخصصة', values: ['6', '5', '4'] },
            { label: 'Q2 غير متخصصة', values: ['5', '4', '3'] },
            { label: 'Q3 متخصصة', values: ['5', '4', '3'] },
            { label: 'Q3 غير متخصصة', values: ['4', '3', '2'] },
            { label: 'Q4 متخصصة', values: ['4', '3', '2'] },
            { label: 'Q4 غير متخصصة', values: ['3', '2', '1'] },
          ],
        },
      },
    ],
  },
  {
    key: 'scientificActivity',
    title: 'ب- الأنشطة العلمية والأنشطة الإدارية والمجتمعية',
    maxTotal: 35,
    criteria: [
      { path: 'awardsGrantsPatents', label: 'الجوائز والمنح وبراءات الاختراع', max: 7, hint: 'عالمي 2، إقليمي 1، محلي 0.5 — بحد أقصى 7 درجات' },
      { path: 'scientificBodyMembership', label: 'الانضمام لهيئات النشر الدولية أو عضوية الجمعيات العلمية الدولية المتخصصة', max: 7, hint: 'هيئة دولية 1، جمعية متخصصة 0.5، محلية 0.5 — بحد أقصى 7 درجات' },
      { path: 'conferenceParticipation', label: 'المشاركة في المؤتمرات الدولية أو ورش العمل والمشاركة في المعارض العلمية', max: 7, hint: 'مؤتمر دولي 1، محلي/تنظيم/معارض 0.5 — بحد أقصى 7 درجات' },
      { path: 'thesisSupervision', label: 'الإشراف على الرسائل العلمية', max: 7, hint: 'درجة لكل رسالتين (ماجستير أو دكتوراه) — بحد أقصى 7 درجات' },
      {
        path: 'combinedGroupScore',
        label: 'مؤلفات علمية منشورة في دور نشر دولية - التحكيم للمجلات والرسائل والكتب - المشاركة في المشروعات البحثية الممولة',
        max: 7,
        hint: 'كتاب دولي 2، محلي 1، فصل 1؛ تحكيم دولي أو لجان ترقيات 1، تحكيم محلي أو رسائل أو كتب 0.5؛ تحقيق وترجمة 3/كتاب؛ مشروع ممول 2/1/0.5 — بحد أقصى 7 درجات',
      },
    ],
  },
  {
    key: 'block6',
    title: 'المشاركة في إعداد وتنفيذ البرامج الدراسية والمشروعات القومية، والقوافل والاستشارات والخدمات المجتمعية والثقافية، وأنشطة الجودة والمناصب الإدارية',
    maxTotal: 10,
    criteria: [
      {
        path: 'total',
        label: 'المشاركة في إعداد وتنفيذ البرامج الدراسية والفعاليات والاستشارات والخدمات المجتمعية، والأنشطة الجودة والمناصب الإدارية',
        max: 10,
        hint: 'البرامج الدراسية 2، المشروعات القومية 3، القوافل والاستشارات 2، البرامج المجتمعية 2، الجمعيات الخيرية 2، الخدمة العامة 2، الجودة 3/2/1، الأنشطة الطلابية 2، المناصب الإدارية 5/4/3 — بحد أقصى 10 درجات',
      },
    ],
  },
];

/* ============================================================
   Score details
   ============================================================ */

export interface HumanScoreDetail {
  key: string;
  suggested?: number | null;
  max?: number | null;
  quantity?: number | null;
  label?: string;
  hint?: string;
  breakdown?: Record<string, number> | null;
}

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
  notes?: Record<string, string> | null;
  reviewer?: HumanReviewerInfo | null;
  finalScore?: number | null;
}

export interface HumanEvaluation {
  _id?: string;
  awardId?: string | null;
  applicantId?: string | null;
  judgmentId?: HumanJudgeEntry | null;
  application?: string | null;
  evaluation?: HumanEvaluationScores | null;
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
  suggested?: { evaluation?: HumanEvaluationScores | null; scoreDetails?: HumanScoreDetail[] | null; researchScores?: HumanResearchScore[] | null } | null;
  finalAvgScore?: number | null;
  evaluationsCount?: number | null;
  countedEvaluations?: number | null;
  totalEvaluationsCount?: number | null;
  evaluations?: HumanEvaluation[] | null;
  mine?: HumanEvaluation | null;
}

export interface HumanEvaluationsResponse {
  evaluations: HumanEvaluation[];
  summary: HumanEvaluationSummary;
}

export interface HumanSuggestedGrades {
  evaluation?: HumanEvaluationScores | null;
  scoreDetails?: HumanScoreDetail[] | null;
  researchScores?: HumanResearchScore[] | null;
  limits?: Record<string, unknown> | null;
  status?: string | null;
  referenceCode?: string | null;
  finalAvgScore?: number | null;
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
  internationalResearchEvaluationScore: number;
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
  rejected: 'مرفوض',
  accepted: 'مقبول',
};

export const HUMAN_STATUS_COLORS: Record<HumanSuperiorityStatus, string> = {
  draft: 'gray',
  pending: 'yellow',
  under_review: 'blue',
  evaluated: 'purple',
  finished: 'green',
  rejected: 'red',
  accepted: 'green',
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

// لا يوجد حد أقصى لعدد الأبحاث في الطلب (وفق المتطلبات المعتمدة).
export const MAX_HUMAN_RESEARCH_ENTRIES: number | null = null;

/** تفصيل درجة كل بحث داخل قسم النشر (يحدده المحكّم) — مطابق للباك */
export const HUMAN_RESEARCH_DETAIL = {
  /** البحث الدولي: أعلى درجة بحث في جدول الأرباع بعمود «مشارك» */
  maxResearchScore: 5,
  /** بحث المجلس الأعلى: أعلى درجة في جدول تقييم المجلس */
  councilMaxResearchScore: 5,
  /** درجة دور الباحث للأبحاث الدولية فقط: وحيد = 2، مراسل = 1، مشارك = 0 */
  maxRoleScore: 2,
} as const;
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
});

export const createBlankHumanInternationalPublishing = (): HumanInternationalPublishing => ({
  _id: undefined,
  hIndex: 0,
  citations: 0,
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
  internationalPublishing: createBlankHumanInternationalPublishing(),
  councilApprovedResearch: [],
  internationalResearchEvaluation: [],
  scientificActivity: {} as HumanScientificActivity,
  createdAt: '',
  updatedAt: '',
  __v: 0,
});
