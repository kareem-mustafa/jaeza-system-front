/* ============================================================
   Encouraging Human Award — Model (مطابق للباك: encouraging/human)
   المسار الأساسي: /encouraging/human/applications
   ============================================================ */

import { SuperiorityScientificActivity } from '../../superiority/models/superiority.models';
import { EVALUATION_STEP_TITLES } from '../../core/constants/evaluation-form.config';

/* ============================================================
   Types
   ============================================================ */

export type HumanEncouragingStatus =
  | 'draft'
  | 'pending'
  | 'under_review'
  | 'evaluated'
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
  image?: string | null;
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
  researchAuthors?: HumanResearchAuthor[] | HumanResearchAuthorRef[];
  attachments?: Record<string, string>;
}

/* ============================================================
   Research Entries
   ============================================================ */

export interface HumanResearchEntryBase {
  _id?: string;
  researchAuthors: HumanResearchAuthorRef[];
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
  attachments?: Record<string, string>;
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
  pdf?: string | null;
  image?: string | null;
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
  pdf?: string | null;
  image?: string | null;
  count?: number | null;
}

/* ============================================================
   Activity / Evaluation View Types
   ============================================================ */

export interface HumanCountedItem {
  active?: boolean;
  count?: number | null;
  pdf?: string | null;
  image?: string | null;
}

export interface HumanCommunityActivity {
  _id?: string;
  title?: string | string[];
  administrativePosition?: string | null;
  pdf?: string | null;
  image?: string | null;
  active?: boolean;
  count?: number | null;
}

export interface HumanAdministrativePosition {
  _id?: string;
  title?: string | string[];
  pdf?: string | null;
  active?: boolean;
  count?: number | null;
}

export interface HumanActivityField {
  key: string;
  label: string;
  active: boolean;
  count: number | null;
  pdf?: string | null;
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
   Attachments
   ============================================================ */

export interface HumanAttachment {
  _id?: string;
  kind: 'research' | 'item';
  category: string;
  url: string;
  originalName: string;
  mimeType: string;
  isImage: boolean;
  createdAt?: string;
  journalEntryId?: string;
  entryIndex?: number;
  researchTitle?: string | null;
  itemType?: string | null;
  itemId?: string | null;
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
  internationalPublishing: HumanInternationalPublishing;
  councilApprovedResearch: HumanCouncilResearchEntry[];
  internationalResearchEvaluation: HumanInternationalResearchEntry[];
  scientificActivity: SuperiorityScientificActivity;
  attachments?: HumanAttachment[];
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
  reason?: string;
}

/* ============================================================
   Judge Evaluation Input
   ============================================================ */

export interface HumanEvaluationInput {
  /** قسم النشر العلمي الدولي — بحد أقصى 45 */
  councilApprovedResearchScore?: number;
  /** قسم التقييم العلمي للبحوث الدولية — إجمالي 15 */
  internationalResearchEvaluationScore?: {
    researchTypeScore?: number;
    researchRoleScore?: number;
  };
  scientificActivity?: Partial<{
    awardsGrantsPatents: number;
    scientificBodyMembership: number;
    conferenceParticipation: number;
    publishedWorks_reviewActivities_thesisSupervision: number;
    fundedResearch: number;
    communityActivities: number;
  }>;
  finalScore?: number;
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
 * ✅ مجموعات تقييم جائزة الجامعة التشجيعية — القطاع الإنساني (مطابق للباك):
 *   أ) النشر العلمي الدولي (45)
 *   ب) التقييم العلمي للبحوث الدولية (15 — كل بحث بدرجة جدول الربع كاملة حتى 7)
 *   ج) النشاط العلمي والمجتمعي (40)
 *
 * ⚠️ تعديل المحكّم على درجات الأبحاث يمر عبر researchScores[]
 *   (researchScore بحد أقصى 7 لكل بحث — الدور محسوب داخل جدول الربع) —
 *   والدور أو اختيار البحث يُلخّص من نماذج الأبحاث نفسها.
 */
export const HUMAN_EVALUATION_GROUPS: readonly HumanEvaluationGroup[] = [
  {
    key: 'councilApprovedResearchScore',
    title: EVALUATION_STEP_TITLES.research,
    maxTotal: 45,
    criteria: [
      {
        path: 'councilApprovedResearchScore',
        label: 'درجة النشر العلمي الدولي (الباحث)',
        max: 45,
        hint: 'جدول أبحاث المجلس الأعلى + جدول الأبحاث الدولية، لآخر 5 سنوات — بحد أقصى 45',
      },
    ],
  },
  {
    key: 'internationalResearchEvaluationScore',
    title: EVALUATION_STEP_TITLES.internationalResearch,
    maxTotal: 15,
    criteria: [
      { path: 'researchTypeScore', label: 'درجة جدول الربع', max: 15, hint: 'لكل بحث درجة جدول الربع كاملة (Q1/وحيد/متخصص = 7) — بحد أقصى 15 للقسم' },
      { path: 'researchRoleScore', label: 'دور الباحث', max: 0, hint: 'دور الباحث محسوب داخل جدول الربع (وحيد/مراسل/مشارك)' },
    ],
  },
  {
    key: 'scientificActivity',
    title: EVALUATION_STEP_TITLES.scientificActivity,
    maxTotal: 40,
    criteria: [
      { path: 'awardsGrantsPatents', label: 'الجوائز والمنح وبراءات الاختراع', max: 5, hint: 'عالمي=2، إقليمي=1، والمحلي لا يُحتسب — بحد أقصى 5' },
      { path: 'scientificBodyMembership', label: 'عضوية الهيئات العلمية', max: 5, hint: 'عضوية Scopus/WOS=1، جمعية متخصصة=0.5 — بحد أقصى 5' },
      { path: 'conferenceParticipation', label: 'المشاركة في المؤتمرات والمعارض', max: 10, hint: 'دولي=1، محلي/مشاركة/تنظيم=0.5 — بحد أقصى 10' },
      {
        path: 'publishedWorks_reviewActivities_thesisSupervision',
        label: 'الرسائل والمؤلفات والتحكيم',
        max: 10,
        hint: 'رسالة=1، كتاب دولي=2، كتاب محلي/فصل=1، تحكيم دولي=1، محلي/رسالة/كتاب=0.5، لجان ترقية=1، ترجمة=3 — بحد أقصى 10',
      },
      { path: 'fundedResearch', label: 'الأبحاث الممولة والمراكز', max: 5, hint: 'باحث رئيسي/مركز=2، مشارك=1، مشاركة جامعية=0.5 — بحد أقصى 5' },
      { path: 'communityActivities', label: 'الأنشطة المجتمعية والمناصب الإدارية', max: 5, hint: 'أوزان الأنشطة والمناصب معًا — بحد أقصى 5' },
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
  /** التقييم العلمي للبحوث (التشجيعية فقط) */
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
  suggested?: { evaluation?: HumanEvaluationScores | null; scoreDetails?: HumanScoreDetail[] | null } | null;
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
  rejected: 'مرفوض',
  accepted: 'مقبول',
};

export const HUMAN_STATUS_COLORS: Record<HumanEncouragingStatus, string> = {
  draft: 'gray',
  pending: 'yellow',
  under_review: 'blue',
  evaluated: 'purple',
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

// حدود الباك لجائزة التشجيعية — القطاع الإنساني: 5 أبحاث قصوى
export const MAX_HUMAN_RESEARCH_ENTRIES = 5;

/** تفصيل درجة كل بحث داخل قسم التقييم العلمي للبحوث الدولية (يحدده المحكّم) — مطابق للباك */
export const HUMAN_RESEARCH_DETAIL = {
  maxResearchScore: 7,
  maxRoleScore: 0,
} as const;
export const MAX_FILE_SIZE = 100 * 1024 * 1024;
export const ALLOWED_FILE_MIME_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
];

/* ============================================================
   Factories
   ============================================================ */

export const createBlankHumanCouncilEntry = (): HumanCouncilResearchEntry => ({
  _id: undefined,
  researchAuthors: [],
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
  journalRole: '',
  councilRatingBand: '7',
  attachments: {},
});

export const createBlankHumanInternationalEntry = (): HumanInternationalResearchEntry => ({
  _id: undefined,
  researchAuthors: [],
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
  researcherRoles: [],
  journalRole: '',
  attachments: {},
});

export const createBlankHumanInternationalPublishing = (): HumanInternationalPublishing => ({
  _id: undefined,
  hIndex: 0,
  citations: 0,
  image: null,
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
  internationalPublishing: createBlankHumanInternationalPublishing(),
  councilApprovedResearch: [],
  internationalResearchEvaluation: [],
  scientificActivity: {} as SuperiorityScientificActivity,
  attachments: [],
  createdAt: '',
  updatedAt: '',
  __v: 0,
});
