import { ItemFileCard } from '../../core/award-form/item-file-cards';
import { awardItemMaxOf, awardSectionMaxOf } from '../../core/award-form/award-scoring.config';
/* ============================================================
   Superiority - Model (مطابق 100% لوثائق Apidog: superiority/general-app)
   المسار الأساسي: /superiority/general/applications
   ============================================================ */

/* ============================================================
   Types
   ============================================================ */

/** ✅ حالات طلب التفوق المطابقة للباك (enum من documentation):
 * draft | pending | under_review | evaluated | finished
 */
export type SuperiorityStatus =
  | 'draft'
  | 'pending'
  | 'under_review'
  | 'evaluated'
  | 'finished';

/** حالة البحث (الداخلية) المطابقة للباك */
export type SuperiorityResearchStatus = 'pending' | 'approved' | 'rejected';

/** دور الباحث في البحث */
export type SuperiorityResearcherRole = 'first_author' | 'corresponding_author' | 'other';

/** تصنيف WOS/Scopus */
export type SuperiorityQuartile = 'q1' | 'q2' | 'q3' | 'q4';

/* ============================================================
   Interfaces — GeneralApplicationData (المخطط الأساسي)
   ============================================================ */

export interface SuperiorityAward {
  _id?: string;
  category?: string | { _id: string; title: string } | null;
  type?: string | { _id: string; title: string } | null;
  title?: string | null;
  description?: string;
  startDate?: string;
  endDate?: string;
  status?: string;
  isActive?: boolean;
}

export interface SuperiorityAcademicRef {
  _id?: string;
  title?: string;
}

/** محكّم بعد التطبيع — للعرض في صفحة التفاصيل. */
export interface SuperiorityJudgeView {
  id: string;
  name: string;
  email: string | null;
  scientificDegree: string | null;
  university: string | null;
  college: string | null;
  department: string | null;
}

/** خيار محكّم في نافذة التعيين. */
export interface SuperiorityJudgeOption {
  id: string;
  fullName: string;
  email: string;
  scientificDegree: string | null;
  college: string | null;
  department: string | null;
}

export interface SuperiorityApplicant {
  _id?: string;
  email?: string;
  fullName?: string;
  scientificDegree?: string | null;
  phoneNumber?: string;
  NID?: string;
  university?: SuperiorityAcademicRef | null;
  college?: SuperiorityAcademicRef | null;
  department?: SuperiorityAcademicRef | null;
  [key: string]: any;
}

export interface SuperiorityStatusHistoryItem {
  _id?: string;
  changedBy?: string;
  from?: string | null;
  to?: string;
  changedAt?: string;
}

/**
 * محكّم معيّن على الطلب.
 * تأتي `judgmentIds` في رد الـGET معبّأة (populated) ببيانات المستخدم كاملة،
 * وقد تكون سلسلة نصية (string) قبل التعبئة.
 */
export type SuperiorityJudgeEntry = string | SuperiorityApplicant;

export interface SuperiorityInternationalPublishing {
  _id?: string;
  hIndex?: number;
  citations?: number;
  file?: string | null;
}

/** مؤلف البحث (يشكله الباك ككائن أو يُرسل كمعرّف نصّي عند الإنشاء) */
export type SuperiorityResearchAuthorInput = string | { _id: string };

export interface SuperiorityResearchAuthor {
  _id?: string;
  belongsToQU?: boolean;
  nameAr?: string;
  nameEn?: string;
  email?: string;
  college?: string;
  department?: string;
  job?: string;
  academicDegree?: string;
}

export interface SuperiorityAttachment {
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

export interface SuperiorityJournalEntry {
  _id?: string;
  journalTitle: string;
  journalUrl: string;
  impactFactor: number | null;
  quartile: SuperiorityQuartile | '';
  researcherRole: SuperiorityResearcherRole | '';
  isWosIndexed: boolean;
  file?: string | null;
  researchTitle: string;
  researchUrl: string;
  publishDate: string | null;
  journal_ISSN: string;
  pageCountFrom: string;
  pageCountTo: string;
  DOIFactor: string;
  status?: SuperiorityResearchStatus | string | null;
  statusAfterGrievance?: string | null;
  rejectionReason?: string | null;
  rejectionReasonAfterGrievance?: string | null;
  attachments?: Record<string, string>;
  effectiveStatus?: string | null;
  effectiveRejectionReason?: string | null;
}

/* ============================================================
   Scientific Activity
   ============================================================ */

export interface SuperiorityCountedItem {
  _id?: string;
  active?: boolean;
  count?: number;
  file?: string | null;
}

export interface SuperiorityAwardGrantPatentGroup {
  active?: boolean;
  award?: SuperiorityCountedItem;
  grants?: SuperiorityCountedItem;
  patents?: SuperiorityCountedItem;
}

export interface SuperiorityAwardsGrantsPatents {
  isGlobal?: SuperiorityAwardGrantPatentGroup;
  isRegional?: SuperiorityAwardGrantPatentGroup;
  isLocal?: SuperiorityAwardGrantPatentGroup;
}

export interface SuperiorityScientificBodyMembership {
  isInternational?: SuperiorityCountedItem;
  isSpecial?: SuperiorityCountedItem;
  isLocal?: SuperiorityCountedItem;
}

export interface SuperiorityConferenceParticipation {
  isInternationalConference?: SuperiorityCountedItem;
  isLocalConference?: SuperiorityCountedItem;
  isOrganizing?: SuperiorityCountedItem;
  isInternationalArtsExhibition?: SuperiorityCountedItem;
  isLocalArtsExhibition?: SuperiorityCountedItem;
}

export interface SuperiorityThesisSupervision {
  isSupervised?: SuperiorityCountedItem;
}

export interface SuperiorityPublishedWork {
  _id?: string;
  scope?: 'international' | 'local' | 'chapter' | 'review';
  file?: string | null;
  link?: string;
  publishingHousesName?: string;
  publisherName?: string;
  publishYear?: number | null;
}

export interface SuperiorityReviewActivity {
  isInternational?: SuperiorityCountedItem;
  isThesis?: SuperiorityCountedItem;
  isBook?: SuperiorityCountedItem;
}

export interface SuperiorityFundedResearch {
  isMain?: SuperiorityCountedItem;
  isParticipant?: SuperiorityCountedItem;
  isCenterOrLab?: SuperiorityCountedItem;
}

export interface SuperiorityAcademicActivities {
  thesisSupervision?: SuperiorityThesisSupervision;
  reviewActivities?: SuperiorityReviewActivity;
  bookTranslation?: SuperiorityCountedItem;
  publishedWorks?: SuperiorityPublishedWork[];
}

export interface SuperiorityCommunityActivity {
  _id?: string;
  title?: string[];
  count?: number;
  file?: string | null;
}

export interface SuperiorityAdministrativePosition {
  _id?: string;
  title?: string[];
  file?: string | null;
}

/** عنوان «مناصب إدارية» الأب — لا يظهر في قائمة الأنشطة، والمناصب قسم مستقل. */
export const SUPERIORITY_ADMINISTRATIVE_POSITION_PARENT = 'مناصب إدارية';

export interface SuperiorityScientificActivity {
  awardsGrantsPatents?: SuperiorityAwardsGrantsPatents;
  scientificBodyMembership?: SuperiorityScientificBodyMembership;
  conferenceParticipation?: SuperiorityConferenceParticipation;
  thesisSupervision?: SuperiorityThesisSupervision;
  publishedWorks?: SuperiorityPublishedWork[];
  reviewActivities?: SuperiorityReviewActivity;
  fundedResearch?: SuperiorityFundedResearch;
  academicActivities?: SuperiorityAcademicActivities;
  communityActivities?: SuperiorityCommunityActivity[];
  administrativePositions?: SuperiorityAdministrativePosition[];
  [key: string]: any;
}

/* ============================================================
   Application (الطلب الكامل)
   ============================================================ */

export interface SuperiorityJudgeProgress {
  judgeId: string | { _id?: string };
  status: string;
  /** primary = محكّم أساسي، fourth = المحكّم الرابع. */
  slot?: 'primary' | 'fourth' | string | null;
  statusLabel?: string | null;
  startedAt?: string | null;
  finishedAt?: string | null;
}

export interface SuperiorityApplication {
  _id: string;
  referenceCode: string | null;
  awardId: SuperiorityAward | string | null;
  applicantId: SuperiorityApplicant | string | null;
  judgmentIds: SuperiorityJudgeEntry[];
  judgmentsBy?: SuperiorityJudgeEntry[];
  /** تقدّم كل محكّم (من الباك: not_started / started / finished). */
  judgeProgress?: SuperiorityJudgeProgress[];
  status: SuperiorityStatus;
  statusReason?: string | null;
  statusHistory: SuperiorityStatusHistoryItem[];
  internationalPublishing: SuperiorityInternationalPublishing;
  scientificActivity: SuperiorityScientificActivity;
  internationalResearchEvaluation: SuperiorityJournalEntry[];
  createdAt: string;
  updatedAt: string;
  __v: number;
  finalAvgScore: number | null;
  fourthJudgeEligible?: boolean;
  effectiveStatus: string | null;
  attachments: SuperiorityAttachment[];
}

/* ============================================================
   API Response Wrappers
   ============================================================ */

export interface SuperiorityApiResponse<T> {
  success: boolean;
  data: T;
  message?: string;
}

export interface SuperiorityDeleteResponse {
  success: boolean;
  message: string;
  data: SuperiorityApplication | null;
}

/* ============================================================
   Service method payloads
   ============================================================ */

export interface SuperiorityCreateParams {
  formData: FormData;
}

export interface SuperiorityUpdateParams {
  id: string;
  formData: FormData;
}

export interface SuperiorityStatusParams {
  applicationId: string;
  status: SuperiorityStatus;
  reason?: string;
}

export interface SuperiorityAssignJudgersParams {
  applicationId: string;
  judgeIds: string[];
}

export interface SuperiorityResearchStatusParams {
  applicationId: string;
  researchId: string;
  status: SuperiorityResearchStatus;
  reason?: string;
}

/* ============================================================
   Judge Evaluation
   ============================================================ */

export interface SuperiorityScoreField {
  [field: string]: number | undefined;
}

export interface SuperiorityEvaluationInput {
  scipScore?: {
    hindexScore?: number;
    citationsScore?: number;
  };
  internationalResearchEvaluationScore?: {
    researchRoleScore?: number;
    quartileScore?: number;
  };
  scientificActivity?: {
    awardsGrantsPatents?: number;
    scientificBodyMembership?: number;
    conferenceParticipation?: number;
    thesisSupervision?: number;
    publishedWorks?: number;
    reviewActivities?: number;
    fundedResearch?: number;
    communityActivities?: number;
  };
}

export interface SuperiorityMyEvaluation {
  evaluation?: SuperiorityEvaluation | null;
  message?: string;
  application?: string;
}

export interface SuperiorityEvaluationCriterion {
  path: string;
  label: string;
  max: number;
  hint: string;
}

export interface SuperiorityEvaluationGroup {
  key: 'scipScore' | 'internationalResearchEvaluationScore' | 'scientificActivity';
  title: string;
  maxTotal: number;
  criteria: SuperiorityEvaluationCriterion[];
}

export const SUPERIORITY_EVALUATION_GROUPS: readonly SuperiorityEvaluationGroup[] = [
  {
    key: 'scipScore',
    title: 'النشر العلمي',
    maxTotal: awardSectionMaxOf('superiority', 'internationalPublication') ?? 35,
    criteria: [
      { path: 'hindexScore', label: 'درجة مؤشر هيرش (H-index)', max: awardItemMaxOf('superiority', 'hindexScore') ?? 20, hint: 'نقطة لكل درجة h-index (بحد أقصى 20)' },
      { path: 'citationsScore', label: 'درجة الاقتباسات', max: awardItemMaxOf('superiority', 'citationsScore') ?? 15, hint: 'نقطة لكل 50 اقتباس كامل (بحد أقصى 15)' },
    ],
  },
  {
    key: 'internationalResearchEvaluationScore',
    title: 'الأبحاث الدولية',
    maxTotal: awardSectionMaxOf('superiority', 'internationalResearchEvaluation') ?? 30,
    criteria: [
      { path: 'researchRoleScore', label: 'درجة دور الباحث', max: awardItemMaxOf('superiority', 'researchRoleScore') ?? 10, hint: 'الباحث الوحيد=2، الباحث المراسل=1، الباحث المشارك=0.5 — بحد أقصى 10 درجات ولأول 5 أبحاث' },
      { path: 'quartileScore', label: 'درجة ربع المجلة (Quartile)', max: awardItemMaxOf('superiority', 'quartileScore') ?? 20, hint: 'WOS فقط: Q1=4، Q2=3، Q3=2، Q4=1 — بحد أقصى 5 أبحاث و20 درجة' },
    ],
  },
  {
    key: 'scientificActivity',
    title: 'النشاط العلمي',
    maxTotal: awardSectionMaxOf('superiority', 'scientificActivity') ?? 35,
    criteria: [
      { path: 'awardsGrantsPatents', label: 'الجوائز والمنح وبراءات الاختراع', max: awardItemMaxOf('superiority', 'awardsGrantsPatents') ?? 6, hint: 'عالمي=2، إقليمي=1، محلي=0.5' },
      { path: 'scientificBodyMembership', label: 'العضوية في الهيئات العلمية', max: awardItemMaxOf('superiority', 'scientificBodyMembership') ?? 4, hint: 'مجلس تحرير دولي=1، جمعية متخصصة=1، مجلس تحرير محلي=0.5' },
      { path: 'conferenceParticipation', label: 'المشاركة في المؤتمرات', max: awardItemMaxOf('superiority', 'conferenceParticipation') ?? 4, hint: 'مؤتمر دولي=1، محلي=0.5، تنظيم/رئيس=0.5' },
      { path: 'thesisSupervision', label: 'الإشراف على الرسائل', max: awardItemMaxOf('superiority', 'thesisSupervision') ?? 4, hint: 'نقطة لكل 3 رسائل (نقاط كاملة فقط)' },
      { path: 'publishedWorks', label: 'مؤلفات علمية تم نشرها في دور نشر دولية', max: awardItemMaxOf('superiority', 'publishedWorks') ?? 3, hint: 'دولي=2، محلي=1، فصل كتاب=0.5، مراجعة=0.5' },
      { path: 'reviewActivities', label: 'أنشطة التحكيم والمراجعة', max: awardItemMaxOf('superiority', 'reviewActivities') ?? 3, hint: '0.5 لكل مراجعة (دورية/رسالة/كتاب)' },
      { path: 'fundedResearch', label: 'الأبحاث الممولة', max: awardItemMaxOf('superiority', 'fundedResearch') ?? 6, hint: 'باحث رئيسي=1، مشارك=0.5، مركز/معمل=2' },
      { path: 'communityActivities', label: 'الأنشطة المجتمعية', max: awardItemMaxOf('superiority', 'communityActivities') ?? 5, hint: 'نقطة لكل نشاط' },
    ],
  },
];

/* ============================================================
   Scientific Activity — View Models
   ============================================================ */

export interface SuperiorityActivityField {
  key: string;
  label: string;
  active: boolean;
  count: number | null;
  file: string | null;
  /** بطاقة لكل بند فرعي مفعّل وله ملف، بعدده وتسميته. */
  fileCards: ItemFileCard[];
}

export interface SuperiorityActivityGroup {
  key: string;
  title: string;
  fields: SuperiorityActivityField[];
}

/* ============================================================
   Evaluations
   ============================================================ */

export interface SuperiorityScipScore {
  hindexScore?: number | null;
  citationsScore?: number | null;
  total?: number | null;
}

export interface SuperiorityResearchScore {
  researchRoleScore?: number | null;
  quartileScore?: number | null;
  total?: number | null;
}

export interface SuperiorityActivityScore {
  awardsGrantsPatents?: number | null;
  scientificBodyMembership?: number | null;
  conferenceParticipation?: number | null;
  thesisSupervision?: number | null;
  publishedWorks?: number | null;
  reviewActivities?: number | null;
  fundedResearch?: number | null;
  communityActivities?: number | null;
  total?: number | null;
}

export type SuperiorityEvaluationStatus = 'قيد المراجعة' | 'مقبول' | 'مرفوض' | 'مستبدل';


export interface SuperiorityEvaluationScores {
  scipScore?: SuperiorityScipScore | null;
  internationalResearchEvaluationScore?: SuperiorityResearchScore | null;
  scientificActivity?: SuperiorityActivityScore | null;
  finalScore?: number | null;
}

export interface SuperiorityEvaluation {
  _id?: string;
  awardId?: string | null;
  applicantId?: string | null;
  judgeId?: SuperiorityJudgeEntry | null;
  application?: string | null;
  evaluation?: SuperiorityEvaluationScores | null;
  /** درجة المحكّم النهائية المحفوظة على التقييم نفسه. */
  myFinalScore?: number | null;
  statusOfJudgment?: SuperiorityEvaluationStatus | string | null;
  createdAt?: string;
  updatedAt?: string;
}


export interface SuperiorityEvaluationSummary {
  finalAvgScore?: number | null;
  evaluationsCount?: number | null;
  countedEvaluations?: number | null;
  totalEvaluationsCount?: number | null;
  fourthJudge?: { judgeId: string; statusLabel: string } | null;
  replacedJudges?: Array<{ judgeId: string; statusLabel: string; finalScore: number | null }> | null;
  evaluations?: SuperiorityEvaluation[] | null;
}

export interface SuperiorityEvaluationsResponse {
  evaluations: SuperiorityEvaluation[];
  summary: SuperiorityEvaluationSummary;
}

/* ============================================================
   Evaluation View Model
   ============================================================ */

export interface SuperiorityScipScoreView {
  hindexScore: number;
  citationsScore: number;
  total: number;
}

export interface SuperiorityResearchScoreView {
  researchRoleScore: number;
  quartileScore: number;
  total: number;
}

export interface SuperiorityActivityScoreView {
  awardsGrantsPatents: number;
  scientificBodyMembership: number;
  conferenceParticipation: number;
  thesisSupervision: number;
  publishedWorks: number;
  reviewActivities: number;
  fundedResearch: number;
  communityActivities: number;
  total: number;
}

export interface SuperiorityEvaluationView {
  ref: SuperiorityEvaluation;
  id: string | null;
  judgeName: string;
  status: string;
  statusColor: string;
  hasScip: boolean;
  hasResearch: boolean;
  hasActivity: boolean;
  scip: SuperiorityScipScoreView;
  research: SuperiorityResearchScoreView;
  activity: SuperiorityActivityScoreView;
  finalScore: number | null;
  /** ملاحظات/أسباب المحكّم لكل بند. */
  notes: Array<{ key: string; label: string; text: string }>;
  createdAt?: string;
  updatedAt?: string;
}

/* ============================================================
   Constants
   ============================================================ */

export const SUPERIORITY_STATUS_LABELS: Record<SuperiorityStatus, string> = {
  draft: 'مسودة',
  pending: 'معلّق',
  under_review: 'قيد المراجعة',
  evaluated: 'تم التقييم',
  finished: 'مُنجز',
};

export const SUPERIORITY_STATUS_COLORS: Record<SuperiorityStatus, string> = {
  draft: 'gray',
  pending: 'yellow',
  under_review: 'blue',
  evaluated: 'purple',
  finished: 'green',
};

export const SUPERIORITY_RESEARCH_STATUS_LABELS: Record<SuperiorityResearchStatus, string> = {
  pending: 'معلّق',
  approved: 'مقبول',
  rejected: 'مرفوض',
};

/*
 * ⚠️ حالات المحكّم (قيد المراجعة / مقبول / مرفوض / مستبدل) آتية من الخلفية:
 *    FormRulesService.judgmentStatus (من GET /api/config/form-rules).
 *    لا توجد نسخة مكتوبة هنا.
 */

export const SUPERIORITY_RESEARCHER_ROLES: Array<{
  value: SuperiorityResearcherRole;
  label: string;
}> = [
  { value: 'first_author', label: 'باحث وحيد' },
  { value: 'corresponding_author', label: 'باحث مراسل' },
  { value: 'other', label: 'باحث مشارك' },
];

export const SUPERIORITY_QUARTILES: SuperiorityQuartile[] = ['q1', 'q2', 'q3', 'q4'];

export const MAX_SUPERIORITY_RESEARCH_ENTRIES = 5;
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

export const createBlankJournalEntry = (): SuperiorityJournalEntry => ({
  _id: undefined,
  journalTitle: '',
  journalUrl: '',
  impactFactor: null,
  quartile: '',
  researcherRole: '',
  isWosIndexed: false,
  file: null,
  researchTitle: '',
  researchUrl: '',
  publishDate: null,
  journal_ISSN: '',
  pageCountFrom: '',
  pageCountTo: '',
  DOIFactor: '',
  attachments: {},
});

export const createBlankInternationalPublishing = (): SuperiorityInternationalPublishing => ({
  hIndex: 0,
  citations: 0,
  file: null,
});

export const createBlankCountedItem = (): SuperiorityCountedItem => ({
  _id: undefined,
  active: false,
  count: 0,
  file: null,
});

export const createBlankAwardGrantPatentGroup = (): SuperiorityAwardGrantPatentGroup => ({
  active: false,
  award: createBlankCountedItem(),
  grants: createBlankCountedItem(),
  patents: createBlankCountedItem(),
});

export const createBlankScientificActivity = (): SuperiorityScientificActivity => ({
  awardsGrantsPatents: {
    isGlobal: createBlankAwardGrantPatentGroup(),
    isRegional: createBlankAwardGrantPatentGroup(),
    isLocal: createBlankAwardGrantPatentGroup(),
  },
  scientificBodyMembership: {
    isInternational: createBlankCountedItem(),
    isSpecial: createBlankCountedItem(),
    isLocal: createBlankCountedItem(),
  },
  conferenceParticipation: {
    isInternationalConference: createBlankCountedItem(),
    isLocalConference: createBlankCountedItem(),
    isOrganizing: createBlankCountedItem(),
  },
  thesisSupervision: { isSupervised: createBlankCountedItem() },
  publishedWorks: [],
  reviewActivities: {
    isInternational: createBlankCountedItem(),
    isThesis: createBlankCountedItem(),
    isBook: createBlankCountedItem(),
  },
  fundedResearch: {
    isMain: createBlankCountedItem(),
    isParticipant: createBlankCountedItem(),
    isCenterOrLab: createBlankCountedItem(),
  },
  academicActivities: {
    thesisSupervision: { isSupervised: createBlankCountedItem() },
    reviewActivities: {
      isInternational: createBlankCountedItem(),
      isThesis: createBlankCountedItem(),
      isBook: createBlankCountedItem(),
    },
    bookTranslation: createBlankCountedItem(),
    publishedWorks: [],
  },
  communityActivities: [],
  administrativePositions: [],
});

export const createBlankSuperiorityApplication = (): SuperiorityApplication => ({
  _id: '',
  referenceCode: null,
  awardId: null,
  applicantId: null,
  judgmentIds: [],
  judgmentsBy: [],
  status: 'draft',
  statusReason: null,
  statusHistory: [],
  internationalPublishing: createBlankInternationalPublishing(),
  scientificActivity: createBlankScientificActivity(),
  internationalResearchEvaluation: [createBlankJournalEntry()],
  createdAt: '',
  updatedAt: '',
  __v: 0,
  finalAvgScore: null,
  effectiveStatus: null,
  attachments: [],
});
