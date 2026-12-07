/* ============================================================
   Human Appreciation Award — Model (مطابق للباك: appreciation/human)
   المسار الأساسي: /appreciation/human/applications
   ============================================================ */

import { EVALUATION_STEP_TITLES } from '../../core/constants/evaluation-form.config';

/* نموذج مستقل للنشاط العلمي في التقديرية (القطاع الإنساني). البنية مطابقة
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

export type HumanAppreciationStatus =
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

export interface HumanAppreciationApplication {
  _id: string;
  referenceCode: string | null;
  awardId: HumanAwardRef;
  applicantId: HumanApplicant | string | null;
  judgmentIds: HumanJudgeEntry[];
  judgmentsBy?: HumanJudgeEntry[];
  judgeProgress?: HumanJudgeProgress[];

  status: HumanAppreciationStatus;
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
  data: HumanAppreciationApplication | null;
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
  status: HumanAppreciationStatus;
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
  /** قسم النشر العلمي الدولي — بحد أقصى 40 */
  councilApprovedResearchScore?: number;
  scientificActivity?: Partial<{
    awardsGrantsPatents: number;
    scientificBodyMembership: number;
    conferenceParticipation: number;
    thesisSupervision: number;
    publishedWorks_reviewActivities_fundedResearch_bookTranslation: number;
  }>;
  /** الأنشطة الإدارية والمجتمعية — إجمالي 25 */
  communityActivities?: Partial<{
    communityActivitiesSub: number;
    administrativePositions: number;
  }>;
  finalScore?: number;
  /** درجات كل بحث على حدة (درجة البحث + درجة دور الباحث). */
  researchScores?: HumanResearchScore[];
  /** ملاحظات البنود: مفتاح البند → نص الملاحظة. */
  notes?: Record<string, string>;
  /** بيانات المحكّم في تذييل الاستمارة. */
  reviewer?: HumanReviewerInfo;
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
 * ✅ مجموعات تقييم جائزة الجامعة التقديرية — القطاع الإنساني (مطابق للباك):
 *   أ) النشر العلمي الدولي (40)
 *   ب) الأنشطة العلمية والمجتمعية (35)
 *   ج) الأنشطة الإدارية والمجتمعية (25)
 */
export const HUMAN_EVALUATION_GROUPS: readonly HumanEvaluationGroup[] = [
  {
    key: 'councilApprovedResearchScore',
    title: EVALUATION_STEP_TITLES.research,
    maxTotal: 40,
    criteria: [
      {
        path: 'councilApprovedResearchScore',
        label: 'النشر العلمي الدولي (أبحاث المجلس + الأبحاث الدولية)',
        max: 40,
        hint: 'جدول أبحاث المجلس الأعلى + جدول الأبحاث الدولية (درجة البحث + درجة دور الباحث: وحيد=2، مراسل=1، مشارك=0)، لآخر 5 سنوات، بحد أقصى 40',
      },
    ],
  },
  {
    key: 'scientificActivity',
    title: EVALUATION_STEP_TITLES.scientificActivity,
    maxTotal: 35,
    criteria: [
      { path: 'awardsGrantsPatents', label: 'الجوائز والمنح وبراءات الاختراع', max: 5, hint: 'عالمي=2، إقليمي=1، محلي=0.5 — بحد أقصى 5' },
      { path: 'scientificBodyMembership', label: 'الانضمام لهيئات النشر أو عضوية الجمعيات العلمية المتخصصة', max: 5, hint: 'عضوية Scopus/WOS=1، جمعية متخصصة/محلية=0.5 — بحد أقصى 5' },
      { path: 'conferenceParticipation', label: 'المشاركة في المؤتمرات الدولية وورش العمل - المشاركة في المعارض الفنية', max: 5, hint: 'دولي=1، محلي/مشاركة/تنظيم=0.5 — بحد أقصى 5' },
      { path: 'thesisSupervision', label: 'الإشراف على الرسائل العلمية', max: 10, hint: 'درجة لكل رسالة ماجستير أو دكتوراه — بحد أقصى 10' },
      {
        path: 'publishedWorks_reviewActivities_fundedResearch_bookTranslation',
        label: 'مؤلفات علمية تم نشرها في دور نشر - التحكيم للمجلات والتحكيم الخارجي للرسائل واللجان (الترقيات) ويمكن الكتب المنشورة بدور نشر علمية - المشاركة في المشروعات البحثية الممولة - تحقيق وترجمة كتب',
        max: 10,
        hint: 'كتاب دولي=2، محلي=1، فصل=1؛ تحكيم دولي أو لجان ترقيات=1، تحكيم محلي أو رسائل أو كتب=0.5؛ تحقيق وترجمة=3/كتاب؛ مشروع ممول=2/1/0.5؛ بحد أقصى 10',
      },
    ],
  },
  {
    key: 'communityActivities',
    title: 'ج) الأنشطة الإدارية والمجتمعية',
    maxTotal: 25,
    criteria: [
      { path: 'communityActivitiesSub', label: 'المشاركة في إعداد وتنفيذ البرامج الدراسية - المشاركة في المشاريع القومية - برامج ذات مردود مجتمعي - القوافل - عضوية لجان علمية بالجامعة أو خارجها - استشارات وخدمات مجتمعية - الاشتراك في جمعيات خيرية ومنظمات المجتمع المدني - مشاركة في أعمال إنشائية - المشاركة في أعمال الجودة - الأنشطة الجامعية والتفاعلية المتحققة', max: 20, hint: 'أوزان أنواع الأنشطة المجتمعية — بحد أقصى 20' },
      { path: 'administrativePositions', label: 'مناصب إدارية', max: 5, hint: 'رئيس/نائب/مرموق=5، عميد/وكيل=4، رئيس قسم/مدير برنامج=3 — بحد أقصى 5' },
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
  scientificActivity?: {
    awardsGrantsPatents?: number | null;
    scientificBodyMembership?: number | null;
    conferenceParticipation?: number | null;
    thesisSupervision?: number | null;
    publishedWorks_reviewActivities_fundedResearch_bookTranslation?: number | null;
    total?: number | null;
  } | null;
  /** الأنشطة الإدارية والمجتمعية (التقديرية فقط) */
  communityActivities?: {
    communityActivitiesSub?: number | null;
    administrativePositions?: number | null;
    total?: number | null;
  } | null;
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
  hasCommunity: boolean;
  councilApprovedResearchScore: number;
  activity: {
    awardsGrantsPatents: number;
    scientificBodyMembership: number;
    conferenceParticipation: number;
    thesisSupervision: number;
    publishedWorks_reviewActivities_fundedResearch_bookTranslation: number;
    total: number;
  };
  community: {
    communityActivitiesSub: number;
    administrativePositions: number;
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

export const HUMAN_STATUS_LABELS: Record<HumanAppreciationStatus, string> = {
  draft: 'مسودة',
  pending: 'معلّق',
  under_review: 'قيد المراجعة',
  evaluated: 'تم التقييم',
  finished: 'مُنجز',
  rejected: 'مرفوض',
  accepted: 'مقبول',
};

export const HUMAN_STATUS_COLORS: Record<HumanAppreciationStatus, string> = {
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

export const createBlankHumanApplication = (): HumanAppreciationApplication => ({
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
