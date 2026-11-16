/* ============================================================
   Superiority Human Sector — Model (مطابق للباك: superiority/human)
   المسار الأساسي: /superiority/human/applications
   ============================================================ */

import { SuperiorityScientificActivity } from '../../superiority/models/superiority.models';
import { EVALUATION_GROUP_TITLES } from '../../core/constants/evaluation-form.config';

/* ============================================================
   Types
   ============================================================ */

export type HumanSuperiorityStatus =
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

export interface HumanEvaluationInput {
  councilApprovedResearchScore?: number;
  internationalResearchEvaluationScore?: {
    total?: number;
    researchRoleScore?: number;
    publicationTierScore?: number;
  };
  scientificActivity?: Partial<{
    awardsGrantsPatents: number;
    scientificBodyMembership: number;
    conferenceParticipation: number;
    thesisSupervision: number;
    combinedGroupScore: number;
    publicationsScore: number;
    reviewActivitiesScore: number;
    translationWorksScore: number;
    fundedResearchScore: number;
    studyPrograms: number;
    nationalProjects: number;
    caravansConsultations: number;
    communityPrograms: number;
    charitableAssociations: number;
    publicServiceWorks: number;
    studentCommunityActivities: number;
    qualityActivities: number;
    administrativePositions: number;
    universityActivities: number;
  }>;
  scientificActivityTotal?: number;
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

export const HUMAN_EVALUATION_GROUPS: readonly HumanEvaluationGroup[] = [
  {
    key: 'councilApprovedResearchScore',
    title: EVALUATION_GROUP_TITLES['councilApprovedResearchScore'],
    maxTotal: 20,
    criteria: [
      {
        path: 'councilApprovedResearchScore',
        label: 'درجة أبحاث المجلس الأعلى',
        max: 20,
        hint: 'حسب نطاق تقييم المجلس (7 / 5-6 / 3-4 / 1-2) والمتخصصة منها فقط',
      },
    ],
  },
  {
    key: 'internationalResearchEvaluationScore',
    title: EVALUATION_GROUP_TITLES['internationalResearchEvaluationScore'],
    maxTotal: 35,
    criteria: [
      {
        path: 'researchRoleScore',
        label: 'درجة دور الباحث',
        max: 4,
        hint: 'نصف درجة لكل بحث من دور البحث الأول أو المراسل — بحد أقصى 4 درجات',
      },
      {
        path: 'publicationTierScore',
        label: 'درجة مستوى النشر (Publication Tier)',
        max: 16,
        hint: 'حسب الربع ودور الباحث: جدول الدرجة بيُحسب تلقائياً في النظام',
      },
    ],
  },
  {
    key: 'scientificActivity',
    title: EVALUATION_GROUP_TITLES['scientificActivity'],
    maxTotal: 35,
    criteria: [
      { path: 'awardsGrantsPatents', label: 'الجوائز والمنح وبراءات الاختراع', max: 7, hint: 'بحد أقصى 7 درجات' },
      { path: 'scientificBodyMembership', label: 'العضوية في الهيئات العلمية', max: 7, hint: 'بحد أقصى 7 درجات' },
      { path: 'conferenceParticipation', label: 'المشاركة في المؤتمرات', max: 7, hint: 'بحد أقصى 7 درجات' },
      { path: 'thesisSupervision', label: 'الإشراف على الرسائل', max: 7, hint: 'بحد أقصى 7 درجات' },
      {
        path: 'combinedGroupScore',
        label: 'المؤلفات والتحكيم والترجمة والمشروعات الممولة ولجان الترقيات',
        max: 7,
        hint: 'المجموع بحد أقصى 7 درجات',
      },
    ],
  },
  {
    key: 'block6',
    title: EVALUATION_GROUP_TITLES['block6'],
    maxTotal: 10,
    criteria: [
      { path: 'studyPrograms', label: 'المشاركة في إعداد وتنفيذ البرامج الدراسية', max: 2, hint: '2 لكل برنامج' },
      { path: 'nationalProjects', label: 'المشاريع القومية', max: 3, hint: 'بحد أقصى 3 درجات' },
      { path: 'caravansConsultations', label: 'القوافل والاستشارات وخدمات مجتمعية', max: 2, hint: 'بحد أقصى درجتين' },
      { path: 'communityPrograms', label: 'برامج ذات مردود مجتمعي', max: 2, hint: 'بحد أقصى درجتين' },
      { path: 'charitableAssociations', label: 'الاشتراك في جمعيات خيرية ومنظمات المجتمع المدني', max: 2, hint: 'بحد أقصى درجتين' },
      { path: 'publicServiceWorks', label: 'مشاركة في أعمال إنشائية / خدمة عامة', max: 2, hint: 'بحد أقصى درجتين' },
      { path: 'qualityActivities', label: 'أعمال الجودة (مدير وحدة / رئيس معيار / عضو)', max: 10, hint: 'مدير وحدة=3، رئيس معيار=2، عضو=1' },
      { path: 'studentCommunityActivities', label: 'الأنشطة الطلابية والمجتمعية', max: 10, hint: '2 لكل نشاط' },
      { path: 'administrativePositions', label: 'المناصب الإدارية', max: 10, hint: 'رئيس جامعة/نائب=5، عميد/وكيل=4، رئيس قسم/مدير برنامج=3' },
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
  internationalResearchEvaluationScore?: {
    total?: number | null;
    researchRoleScore?: number | null;
    publicationTierScore?: number | null;
    quartileScore?: number | null;
  } | null;
  scipScore?: {
    hindexScore?: number | null;
    citationsScore?: number | null;
    total?: number | null;
  } | null;
  scientificActivity?: {
    awardsGrantsPatents?: number | null;
    scientificBodyMembership?: number | null;
    conferenceParticipation?: number | null;
    thesisSupervision?: number | null;
    combinedGroupScore?: number | null;
    publicationsScore?: number | null;
    reviewActivitiesScore?: number | null;
    translationWorksScore?: number | null;
    fundedResearchScore?: number | null;
    publishedWorks?: number | null;
    reviewActivities?: number | null;
    fundedResearch?: number | null;
    communityActivities?: number | null;
    studyPrograms?: number | null;
    nationalProjects?: number | null;
    caravansConsultations?: number | null;
    communityPrograms?: number | null;
    charitableAssociations?: number | null;
    publicServiceWorks?: number | null;
    qualityActivities?: number | null;
    studentCommunityActivities?: number | null;
    administrativePositions?: number | null;
    universityActivities?: number | null;
    total?: number | null;
  } | null;
  scientificActivityTotal?: number | null;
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
  hasResearch: boolean;
  hasActivity: boolean;
  councilApprovedResearchScore: number;
  research: {
    total: number;
  };
  activity: {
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
    block6: number;
    total: number;
  };
  finalScore: number | null;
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
  rejected: 'مرفوض',
  accepted: 'مقبول',
};

export const HUMAN_STATUS_COLORS: Record<HumanSuperiorityStatus, string> = {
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

export const MAX_HUMAN_RESEARCH_ENTRIES = 6;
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
  quartile: 'q1',
  researcherRole: 'وحيد',
  journalRole: '',
  attachments: {},
});

export const createBlankHumanInternationalPublishing = (): HumanInternationalPublishing => ({
  _id: undefined,
  hIndex: 0,
  citations: 0,
  image: null,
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
  scientificActivity: {} as SuperiorityScientificActivity,
  attachments: [],
  createdAt: '',
  updatedAt: '',
  __v: 0,
});
