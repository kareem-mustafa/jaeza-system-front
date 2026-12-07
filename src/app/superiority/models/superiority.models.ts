/* ============================================================
   Superiority - Model (مطابق 100% لوثائق Apidog: superiority/general-app)
   المسار الأساسي: /superiority/general/applications
   ============================================================ */

/* ============================================================
   Types
   ============================================================ */

/** ✅ حالات طلب التفوق المطابقة للباك (enum من documentation):
 * draft | pending | under_review | evaluated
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
export type SuperiorityJournalRole = 'باحث اول' | 'باحث مراسل' | 'غير ذلك';

/** تصنيف WOS/Scopus */
export type SuperiorityQuartile = 'q1' | 'q2' | 'q3' | 'q4' | 'other';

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
  image?: string | null;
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

/** اسم الحقل في الباك = `wosQuartile` */
export interface SuperiorityClassification {
  active: boolean;
  wosQuartile: SuperiorityQuartile | null;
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
  researchAuthors: (SuperiorityResearchAuthor | string)[];
  journalTitle: string;
  journalUrl: string;
  isDrafted: boolean;
  impactFactor: number | null;
  journalRole: SuperiorityJournalRole | '';
  researchTitle: string;
  researchUrl: string;
  publishDate: string | null;
  journal_ISSN: string;
  pageCountFrom: string;
  pageCountTo: string;
  DOIFactor: string;
  /** ⚠️ القطاع العام بيستخدم WOS فقط */
  wosClassification: SuperiorityClassification;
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
  pdf?: string | null;
  image?: string | null;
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
  isParticipatingConference?: SuperiorityCountedItem;
  isInternationalArtsExhibition?: SuperiorityCountedItem;
  isLocalArtsExhibition?: SuperiorityCountedItem;
}

export interface SuperiorityThesisSupervision {
  isSupervised?: SuperiorityCountedItem;
}

export interface SuperiorityPublishedWork {
  _id?: string;
  scope?: 'international' | 'local' | 'chapter' | 'review';
  pdf?: string | null;
  image?: string | null;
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
  isUni?: SuperiorityCountedItem;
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
  pdf?: string | null;
  image?: string | null;
}

export interface SuperiorityAdministrativePosition {
  _id?: string;
  title?: string[];
  pdf?: string | null;
  image?: string | null;
}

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
  statusReason: string | null;
  statusHistory: SuperiorityStatusHistoryItem[];
  statusBeforeGrievance: string | null;
  grievanceReason: string | null;
  grievanceAt: string | null;
  internationalPublishing: SuperiorityInternationalPublishing;
  scientificActivity: SuperiorityScientificActivity;
  internationalResearchEvaluation: SuperiorityJournalEntry[];
  createdAt: string;
  updatedAt: string;
  __v: number;
  finalAvgScore: number | null;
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
  /** سبب استبدال محكّم (مطلوب في الباك لو فيه محكّم بيتشال من القائمة). */
  reason?: string;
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
    maxTotal: 35,
    criteria: [
      { path: 'hindexScore', label: 'درجة مؤشر هيرش (H-index)', max: 20, hint: 'نقطة لكل درجة h-index (بحد أقصى 20)' },
      { path: 'citationsScore', label: 'درجة الاقتباسات', max: 15, hint: 'نقطة لكل 50 اقتباس كامل (بحد أقصى 15)' },
    ],
  },
  {
    key: 'internationalResearchEvaluationScore',
    title: 'الأبحاث الدولية',
    maxTotal: 30,
    criteria: [
      { path: 'researchRoleScore', label: 'درجة دور الباحث', max: 6, hint: '0.5 لكل بحث هو فيه الباحث أول/corresponding (الأبحاث المعتمدة فقط)' },
      { path: 'quartileScore', label: 'درجة ربع المجلة (Quartile)', max: 24, hint: 'WOS فقط: q1=4، q2=3، q3=2، q4=1، other=0 (الأبحاث المعتمدة فقط)' },
    ],
  },
  {
    key: 'scientificActivity',
    title: 'النشاط العلمي',
    maxTotal: 35,
    criteria: [
      { path: 'awardsGrantsPatents', label: 'الجوائز والمنح وبراءات الاختراع', max: 6, hint: 'عالمي=2، إقليمي=1، محلي=0.5' },
      { path: 'scientificBodyMembership', label: 'العضوية في الهيئات العلمية', max: 4, hint: 'مجلس تحرير دولي=1، جمعية متخصصة=1، مجلس تحرير محلي=0.5' },
      { path: 'conferenceParticipation', label: 'المشاركة في المؤتمرات', max: 4, hint: 'مؤتمر دولي=1، محلي=0.5، تنظيم/رئيس=0.5' },
      { path: 'thesisSupervision', label: 'الإشراف على الرسائل', max: 4, hint: 'نقطة لكل 3 رسائل (نقاط كاملة فقط)' },
      { path: 'publishedWorks', label: 'مؤلفات علمية تم نشرها في دور نشر دولية', max: 3, hint: 'دولي=2، محلي=1، فصل كتاب=0.5، مراجعة=0.5' },
      { path: 'reviewActivities', label: 'أنشطة التحكيم والمراجعة', max: 3, hint: '0.5 لكل مراجعة (دورية/رسالة/كتاب)' },
      { path: 'fundedResearch', label: 'الأبحاث الممولة', max: 6, hint: 'باحث رئيسي=1، مشارك=0.5، مركز/معمل=2' },
      { path: 'communityActivities', label: 'الأنشطة المجتمعية', max: 5, hint: 'نقطة لكل نشاط' },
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
  pdf: string | null;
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

export interface SuperioritySuggestedGrades {
  evaluation?: SuperiorityEvaluationScores | null;
  scoreDetails?: SuperiorityScoreDetail[] | null;
  limits?: Record<string, unknown> | null;
  status?: string | null;
  referenceCode?: string | null;
  finalAvgScore?: number | null;
}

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
  judgmentId?: SuperiorityJudgeEntry | null;
  application?: string | null;
  evaluation?: SuperiorityEvaluationScores | null;
  statusOfJudgment?: SuperiorityEvaluationStatus | string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface SuperiorityScoreDetail {
  key?: string;
  formula?: string;
  quantity?: number | null;
  pointsPerItem?: number | null;
  proof?: boolean | null;
  score?: number | null;
  limit?: number | null;
  label?: string;
  hint?: string;
  max?: number | null;
  suggested?: number | null;
  breakdown?: Record<string, number> | null;
  
}

export interface SuperiorityEvaluationSummary {
  suggested?: {
    evaluation?: SuperiorityEvaluationScores | null;
    scoreDetails?: SuperiorityScoreDetail[] | null;
  } | null;
  finalAvgScore?: number | null;
  evaluationsCount?: number | null;
  countedEvaluations?: number | null;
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

export const SUPERIORITY_JOURNAL_ROLES: SuperiorityJournalRole[] = [
  'باحث اول',
  'باحث مراسل',
  'غير ذلك',
];

export const SUPERIORITY_QUARTILES: SuperiorityQuartile[] = ['q1', 'q2', 'q3', 'q4', 'other'];

export const MAX_SUPERIORITY_RESEARCH_ENTRIES = 6;
export const MAX_FILE_SIZE = 100 * 1024 * 1024;
export const ALLOWED_FILE_MIME_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
];

/* ============================================================
   Factories
   ============================================================ */

export const createBlankClassification = (): SuperiorityClassification => ({
  active: false,
  wosQuartile: null,
});

export const createBlankJournalEntry = (): SuperiorityJournalEntry => ({
  _id: undefined,
  researchAuthors: [],
  journalTitle: '',
  journalUrl: '',
  isDrafted: false,
  impactFactor: null,
  journalRole: '',
  researchTitle: '',
  researchUrl: '',
  publishDate: null,
  journal_ISSN: '',
  pageCountFrom: '',
  pageCountTo: '',
  DOIFactor: '',
  wosClassification: createBlankClassification(),
  attachments: {},
});

export const createBlankInternationalPublishing = (): SuperiorityInternationalPublishing => ({
  _id: undefined,
  hIndex: 0,
  citations: 0,
  image: null,
});

export const createBlankCountedItem = (): SuperiorityCountedItem => ({
  _id: undefined,
  active: false,
  count: 0,
  pdf: null,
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
    isParticipatingConference: createBlankCountedItem(),
    isInternationalArtsExhibition: createBlankCountedItem(),
    isLocalArtsExhibition: createBlankCountedItem(),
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
    isUni: createBlankCountedItem(),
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
  statusBeforeGrievance: null,
  grievanceReason: null,
  grievanceAt: null,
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
