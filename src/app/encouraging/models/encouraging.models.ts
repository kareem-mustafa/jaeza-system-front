import { ItemFileCard } from '../../core/award-form/item-file-cards';
import { awardItemMaxOf, awardSectionMaxOf, ENCOURAGING_SCIENCE_QUARTILE_POINTS, ENCOURAGING_SCIENCE_ROLE_POINTS } from '../../core/award-form/award-scoring.config';
/* ============================================================
   Encouraging - Model (مطابق 100% لوثائق Apidog: encouraging/general-app)
   المسار الأساسي: /encouraging/general/applications
   ============================================================ */

/* ============================================================
   Types
   ============================================================ */

/** ✅ حالات جائزة الجامعة التشجيعية المطابقة للباك (enum من documentation):
 * draft | pending | under_review | evaluated | finished
 */
export type EncouragingStatus =
  | 'draft'
  | 'pending'
  | 'under_review'
  | 'evaluated'
  | 'finished';

/** حالة البحث (الداخلية) المطابقة للباك */
export type EncouragingResearchStatus = 'pending' | 'approved' | 'rejected';

/** دور الباحث في البحث */
export type EncouragingJournalRole = 'باحث اول' | 'باحث مراسل' | 'غير ذلك';

/** دور الباحث في استمارة التشجيعية في العلوم:
 *  القيم المعتمدة sole_author / corresponding_author / co_author. */
export type EncouragingApplicantRole =
  | 'sole_author'
  | 'corresponding_author'
  | 'co_author';

/** تصنيف WOS/Scopus */
export type EncouragingQuartile = 'q1' | 'q2' | 'q3' | 'q4';

/* ============================================================
   Interfaces — GeneralApplicationData (المخطط الأساسي)
   ============================================================ */

export interface EncouragingAward {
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

export interface EncouragingAcademicRef {
  _id?: string;
  title?: string;
}

/** محكّم بعد التطبيع — للعرض في صفحة التفاصيل. */
export interface EncouragingJudgeView {
  id: string;
  name: string;
  email: string | null;
  scientificDegree: string | null;
  university: string | null;
  college: string | null;
  department: string | null;
}

/** خيار محكّم في نافذة التعيين. */
export interface EncouragingJudgeOption {
  id: string;
  fullName: string;
  email: string;
  scientificDegree: string | null;
  college: string | null;
  department: string | null;
}

export interface EncouragingApplicant {
  _id?: string;
  email?: string;
  fullName?: string;
  scientificDegree?: string | null;
  phoneNumber?: string;
  NID?: string;
  university?: EncouragingAcademicRef | null;
  college?: EncouragingAcademicRef | null;
  department?: EncouragingAcademicRef | null;
  [key: string]: any;
}

export interface EncouragingStatusHistoryItem {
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
export type EncouragingJudgeEntry = string | EncouragingApplicant;

export interface EncouragingInternationalPublishing {
  _id?: string;
  hIndex?: number;
  citations?: number;
  file?: string | null;
}

/** مؤلف البحث (يشكله الباك ككائن أو يُرسل كمعرّف نصّي عند الإنشاء) */
export type EncouragingResearchAuthorInput = string | { _id: string };

export interface EncouragingResearchAuthor {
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
export interface EncouragingClassification {
  active: boolean;
  wosQuartile: EncouragingQuartile | null;
}

export interface EncouragingAttachment {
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

export interface EncouragingJournalEntry {
  _id?: string;
  researchAuthors: (EncouragingResearchAuthor | string)[];
  journalTitle: string;
  journalUrl: string;
  isDrafted: boolean;
  impactFactor: number | null;
  journalRole: EncouragingJournalRole | '';
  /** دور الباحث التراكمي (0.5 باحث أول + 0.5 باحث مراسل لكل بحث). */
  researcherRoles?: EncouragingJournalRole[];
  isFirstAuthor?: boolean;
  isCorrespondingAuthor?: boolean;
  researchTitle: string;
  researchUrl: string;
  publishDate: string | null;
  journal_ISSN: string;
  pageCountFrom: string;
  pageCountTo: string;
  DOIFactor: string;
  /** ⚠️ القطاع العام بيستخدم WOS فقط */
  wosClassification: EncouragingClassification;
  status?: EncouragingResearchStatus | string | null;
  statusAfterGrievance?: string | null;
  rejectionReason?: string | null;
  rejectionReasonAfterGrievance?: string | null;
  attachments?: Record<string, string>;
  effectiveStatus?: string | null;
  effectiveRejectionReason?: string | null;
}

/** عنصر بحث في استمارة Z1 (القطاع العام). */
export interface EncouragingResearchEntry {
  _id?: string;
  journalTitle: string;
  journalUrl: string;
  researchTitle: string;
  researchUrl: string;
  journal_ISSN: string;
  publishDate: string | null;
  pageCountFrom: string;
  pageCountTo: string;
  DOIFactor: string;
  impactFactor: number | null;
  quartile: EncouragingQuartile | '';
  researcherRole: EncouragingApplicantRole | '';
  isWosIndexed: boolean | null;
  file?: string | null;
  attachments?: Record<string, string>;
}

/* ============================================================
   Scientific Activity
   ============================================================ */

export interface EncouragingCountedItem {
  _id?: string;
  active?: boolean;
  count?: number;
  file?: string | null;
}

export interface EncouragingAwardGrantPatentGroup {
  active?: boolean;
  award?: EncouragingCountedItem;
  grants?: EncouragingCountedItem;
  patents?: EncouragingCountedItem;
}

export interface EncouragingAwardsGrantsPatents {
  isGlobal?: EncouragingAwardGrantPatentGroup;
  isRegional?: EncouragingAwardGrantPatentGroup;
  isLocal?: EncouragingAwardGrantPatentGroup;
}

export interface EncouragingScientificBodyMembership {
  isInternational?: EncouragingCountedItem;
  isSpecial?: EncouragingCountedItem;
  isLocal?: EncouragingCountedItem;
}

export interface EncouragingConferenceParticipation {
  isInternationalConference?: EncouragingCountedItem;
  isLocalConference?: EncouragingCountedItem;
  isOrganizing?: EncouragingCountedItem;
}

export interface EncouragingThesisSupervision {
  isSupervised?: EncouragingCountedItem;
}

export interface EncouragingPublishedWork {
  _id?: string;
  scope?: 'international' | 'local' | 'chapter' | 'review';
  file?: string | null;
  link?: string;
  publishingHousesName?: string;
  publisherName?: string;
  publishYear?: number | null;
}

export interface EncouragingReviewActivity {
  isInternational?: EncouragingCountedItem;
  isThesis?: EncouragingCountedItem;
  isBook?: EncouragingCountedItem;
}

export interface EncouragingFundedResearch {
  isMain?: EncouragingCountedItem;
  isParticipant?: EncouragingCountedItem;
  isCenterOrLab?: EncouragingCountedItem;
}

export interface EncouragingAcademicActivities {
  thesisSupervision?: EncouragingThesisSupervision;
  reviewActivities?: EncouragingReviewActivity;
  bookTranslation?: EncouragingCountedItem;
  publishedWorks?: EncouragingPublishedWork[];
}

export interface EncouragingCommunityActivity {
  _id?: string;
  title?: string[];
  count?: number;
  file?: string | null;
}

export interface EncouragingAdministrativePosition {
  _id?: string;
  title?: string[];
  file?: string | null;
}

export interface EncouragingScientificActivity {
  awardsGrantsPatents?: EncouragingAwardsGrantsPatents;
  scientificBodyMembership?: EncouragingScientificBodyMembership;
  conferenceParticipation?: EncouragingConferenceParticipation;
  thesisSupervision?: EncouragingThesisSupervision;
  publishedWorks?: EncouragingPublishedWork[];
  reviewActivities?: EncouragingReviewActivity;
  fundedResearch?: EncouragingFundedResearch;
  academicActivities?: EncouragingAcademicActivities;
  communityActivities?: EncouragingCommunityActivity[];
  administrativePositions?: EncouragingAdministrativePosition[];
  [key: string]: any;
}

/* ============================================================
   Application (الطلب الكامل)
   ============================================================ */

export interface EncouragingJudgeProgress {
  judgeId: string | { _id?: string };
  status: string;
  /** primary = محكّم أساسي، fourth = المحكّم الرابع. */
  slot?: 'primary' | 'fourth' | string | null;
  statusLabel?: string | null;
  startedAt?: string | null;
  finishedAt?: string | null;
}

export interface EncouragingApplication {
  _id: string;
  referenceCode: string | null;
  awardId: EncouragingAward | string | null;
  applicantId: EncouragingApplicant | string | null;
  judgmentIds: EncouragingJudgeEntry[];
  judgmentsBy?: EncouragingJudgeEntry[];
  /** تقدّم كل محكّم (من الباك: not_started / started / finished). */
  judgeProgress?: EncouragingJudgeProgress[];
  status: EncouragingStatus;
  statusReason?: string | null;
  statusHistory: EncouragingStatusHistoryItem[];
  internationalPublishing: EncouragingInternationalPublishing;
  scientificActivity: EncouragingScientificActivity;
  researches: EncouragingResearchEntry[];
  createdAt: string;
  updatedAt: string;
  __v: number;
  finalAvgScore: number | null;
  fourthJudgeEligible?: boolean;
  effectiveStatus: string | null;
  attachments: EncouragingAttachment[];
}

/* ============================================================
   API Response Wrappers
   ============================================================ */

export interface EncouragingApiResponse<T> {
  success: boolean;
  data: T;
  message?: string;
}

export interface EncouragingDeleteResponse {
  success: boolean;
  message: string;
  data: EncouragingApplication | null;
}

/* ============================================================
   Service method payloads
   ============================================================ */

export interface EncouragingCreateParams {
  formData: FormData;
}

export interface EncouragingUpdateParams {
  id: string;
  formData: FormData;
}

export interface EncouragingStatusParams {
  applicationId: string;
  status: EncouragingStatus;
  reason?: string;
}

export interface EncouragingAssignJudgersParams {
  applicationId: string;
  judgeIds: string[];
}

export interface EncouragingResearchStatusParams {
  applicationId: string;
  researchId: string;
  status: EncouragingResearchStatus;
  reason?: string;
}

/* ============================================================
   Judge Evaluation
   ============================================================ */

export interface EncouragingScoreField {
  [field: string]: number | undefined;
}

export interface EncouragingEvaluationInput {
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
    academicActivities?: number;
    fundedResearch?: number;
    communityActivities?: number;
  };
  researchScores?: EncouragingResearchScoreRow[];
  notes?: Record<string, string>;
}

export interface EncouragingMyEvaluation {
  evaluation?: EncouragingEvaluation | null;
  message?: string;
  application?: string;
}

export interface EncouragingEvaluationCriterion {
  path: string;
  label: string;
  max: number;
  hint: string;
}

export interface EncouragingEvaluationGroup {
  key: 'scipScore' | 'internationalResearchEvaluationScore' | 'scientificActivity';
  title: string;
  maxTotal: number;
  criteria: EncouragingEvaluationCriterion[];
}

export const ENCOURAGING_EVALUATION_GROUPS: readonly EncouragingEvaluationGroup[] = [
  {
    key: 'scipScore',
    title: 'أ- النشر العلمي الدولي',
    maxTotal: awardSectionMaxOf('encouraging', 'internationalPublication') ?? 35,
    criteria: [
      { path: 'hindexScore', label: 'عدد H-index', max: awardItemMaxOf('encouraging', 'hindexScore') ?? 20, hint: 'بواقع درجة ونصف لكل H-index واحد، بحد أقصى 20 درجة' },
      { path: 'citationsScore', label: 'مجمل عدد الاستشهادات Citations', max: awardItemMaxOf('encouraging', 'citationsScore') ?? 15, hint: 'بواقع درجة لكل 25 استشهاد، بحد أقصى 15 درجة' },
    ],
  },
  {
    key: 'internationalResearchEvaluationScore',
    title: 'ب- التقييم العلمي للبحوث الدولية (آخر 5 سنوات)',
    maxTotal: awardSectionMaxOf('encouraging', 'internationalResearchEvaluation') ?? 35,
    criteria: [
      { path: 'quartileScore', label: 'تصنيف المجلة وفق الـQuartile في WOS', max: awardItemMaxOf('encouraging', 'quartileScore') ?? 25, hint: 'Q1=5، Q2=4، Q3=3، Q4=2، بحد أقصى 5 أبحاث وبحد أقصى 25 درجة' },
      { path: 'researchRoleScore', label: 'درجة دور الباحث', max: awardItemMaxOf('encouraging', 'researchRoleScore') ?? 10, hint: 'باحث وحيد=2، باحث مراسل=1، باحث مشارك=0.5، بحد أقصى 5 أبحاث وبحد أقصى 10 درجات' },
    ],
  },
  {
    key: 'scientificActivity',
    title: 'ج- النشاط العلمي والمجتمعي',
    maxTotal: awardSectionMaxOf('encouraging', 'scientificActivity') ?? 30,
    criteria: [
      { path: 'awardsGrantsPatents', label: 'الجوائز والمنح وبراءات الاختراع', max: awardItemMaxOf('encouraging', 'awardsGrantsPatents') ?? 5, hint: 'عالمي=2، إقليمي=1، محلي=0.5' },
      { path: 'scientificBodyMembership', label: 'العضوية في الهيئات العلمية', max: awardItemMaxOf('encouraging', 'scientificBodyMembership') ?? 5, hint: 'هيئة تحرير دولية=1، جمعية متخصصة=0.5، هيئة تحرير محلية=0.5' },
      { path: 'conferenceParticipation', label: 'المشاركة في المؤتمرات', max: awardItemMaxOf('encouraging', 'conferenceParticipation') ?? 5, hint: 'مؤتمر دولي=1، محلي=0.5، تنظيم/رئاسة=0.5' },
      { path: 'academicActivities', label: 'الأنشطة الأكاديمية', max: awardItemMaxOf('encouraging', 'academicActivities') ?? 5, hint: 'درجة لكل رسالتين + المؤلفات (دولي=2، محلي=1، فصل/مراجعة=0.5) + 0.5 لكل تحكيم مجلة دولية' },
      { path: 'fundedResearch', label: 'الأبحاث الممولة', max: awardItemMaxOf('encouraging', 'fundedResearch') ?? 5, hint: 'باحث رئيسي=1.5، مشارك=1، مركز/معمل=1' },
      { path: 'communityActivities', label: 'الأنشطة المجتمعية', max: awardItemMaxOf('encouraging', 'communityActivities') ?? 5, hint: 'نقطة لكل نشاط مختلف' },
    ],
  },
];

/** درجات الربع للبحث الواحد (الاستمارة الرسمية للتشجيعية في العلوم). */
export const PAPER_QUARTILE_POINTS: Record<string, number> = {
  ...ENCOURAGING_SCIENCE_QUARTILE_POINTS,
};

/** درجات دور الباحث للبحث الواحد. */
export const PAPER_ROLE_POINTS: Record<string, number> = {
  sole_author: ENCOURAGING_SCIENCE_ROLE_POINTS['first_author'],
  corresponding_author: ENCOURAGING_SCIENCE_ROLE_POINTS['corresponding_author'],
  co_author: ENCOURAGING_SCIENCE_ROLE_POINTS['other'],
};

/** جدول إجمالي درجة البحث الواحد (درجة الربع + درجة دور الباحث)
 *  بترتيب الأدوار [وحيد، مراسل، مشارك]. */
export const COMBINED_PAPER_TABLE: Record<string, [number, number, number]> = Object.fromEntries(
  Object.entries(PAPER_QUARTILE_POINTS).map(([quartile, points]) => [
    quartile,
    [
      points + PAPER_ROLE_POINTS['sole_author'],
      points + PAPER_ROLE_POINTS['corresponding_author'],
      points + PAPER_ROLE_POINTS['co_author'],
    ],
  ]),
) as Record<string, [number, number, number]>;

/* ============================================================
   Scientific Activity — View Models
   ============================================================ */

export interface EncouragingActivityField {
  key: string;
  label: string;
  active: boolean;
  count: number | null;
  file: string | null;
  /** بطاقة لكل بند فرعي مفعّل وله ملف، بعدده وتسميته. */
  fileCards: ItemFileCard[];
}

export interface EncouragingActivityGroup {
  key: string;
  title: string;
  fields: EncouragingActivityField[];
}

/* ============================================================
   Evaluations
   ============================================================ */

export interface EncouragingScipScore {
  hindexScore?: number | null;
  citationsScore?: number | null;
  total?: number | null;
}

export interface EncouragingResearchScore {
  researchRoleScore?: number | null;
  quartileScore?: number | null;
  total?: number | null;
}

/** صف بحث واحد في جدول الأبحاث (درجة الربع بسقف 5 + درجة الدور بسقف 2). */
export interface EncouragingResearchScoreRow {
  researchId?: string | null;
  researchScore?: number | null;
  researcherRoleScore?: number | null;
  note?: string | null;
  total?: number | null;
}

export interface EncouragingActivityScore {
  awardsGrantsPatents?: number | null;
  scientificBodyMembership?: number | null;
  conferenceParticipation?: number | null;
  academicActivities?: number | null;
  fundedResearch?: number | null;
  communityActivities?: number | null;
  total?: number | null;
}

export type EncouragingEvaluationStatus = 'قيد المراجعة' | 'مقبول' | 'مرفوض' | 'مستبدل';


export interface EncouragingEvaluationScores {
  scipScore?: EncouragingScipScore | null;
  internationalResearchEvaluationScore?: EncouragingResearchScore | null;
  scientificActivity?: EncouragingActivityScore | null;
  researchScores?: EncouragingResearchScoreRow[] | null;
  finalScore?: number | null;
}

export interface EncouragingEvaluation {
  _id?: string;
  awardId?: string | null;
  applicantId?: string | null;
  judgeId?: EncouragingJudgeEntry | null;
  application?: string | null;
  evaluation?: EncouragingEvaluationScores | null;
  /** درجة المحكّم النهائية المحفوظة على التقييم نفسه. */
  myFinalScore?: number | null;
  statusOfJudgment?: EncouragingEvaluationStatus | string | null;
  createdAt?: string;
  updatedAt?: string;
}


export interface EncouragingEvaluationSummary {
  finalAvgScore?: number | null;
  evaluationsCount?: number | null;
  countedEvaluations?: number | null;
  totalEvaluationsCount?: number | null;
  fourthJudge?: { judgeId: string; statusLabel: string } | null;
  replacedJudges?: Array<{ judgeId: string; statusLabel: string; finalScore: number | null }> | null;
  evaluations?: EncouragingEvaluation[] | null;
}

export interface EncouragingEvaluationsResponse {
  evaluations: EncouragingEvaluation[];
  summary: EncouragingEvaluationSummary;
}

/* ============================================================
   Evaluation View Model
   ============================================================ */

export interface EncouragingScipScoreView {
  hindexScore: number;
  citationsScore: number;
  total: number;
}

export interface EncouragingResearchScoreView {
  researchRoleScore: number;
  quartileScore: number;
  total: number;
}

export interface EncouragingActivityScoreView {
  awardsGrantsPatents: number;
  scientificBodyMembership: number;
  conferenceParticipation: number;
  academicActivities: number;
  fundedResearch: number;
  communityActivities: number;
  total: number;
}

export interface EncouragingEvaluationView {
  ref: EncouragingEvaluation;
  id: string | null;
  judgeName: string;
  status: string;
  statusColor: string;
  hasScip: boolean;
  hasResearch: boolean;
  hasActivity: boolean;
  scip: EncouragingScipScoreView;
  research: EncouragingResearchScoreView;
  activity: EncouragingActivityScoreView;
  finalScore: number | null;
  /** ملاحظات/أسباب المحكّم لكل بند. */
  notes: Array<{ key: string; label: string; text: string }>;
  createdAt?: string;
  updatedAt?: string;
}

/* ============================================================
   Constants
   ============================================================ */

export const ENCOURAGING_STATUS_LABELS: Record<EncouragingStatus, string> = {
  draft: 'مسودة',
  pending: 'معلّق',
  under_review: 'قيد المراجعة',
  evaluated: 'تم التقييم',
  finished: 'مُنجز',
};

export const ENCOURAGING_STATUS_COLORS: Record<EncouragingStatus, string> = {
  draft: 'gray',
  pending: 'yellow',
  under_review: 'blue',
  evaluated: 'purple',
  finished: 'green',
};

export const ENCOURAGING_RESEARCH_STATUS_LABELS: Record<EncouragingResearchStatus, string> = {
  pending: 'معلّق',
  approved: 'مقبول',
  rejected: 'مرفوض',
};

/*
 * ⚠️ حالات المحكّم (قيد المراجعة / مقبول / مرفوض / مستبدل) آتية من الخلفية:
 *    FormRulesService.judgmentStatus (من GET /api/config/form-rules).
 *    لا توجد نسخة مكتوبة هنا.
 */

export const ENCOURAGING_JOURNAL_ROLES: EncouragingJournalRole[] = [
  'باحث اول',
  'باحث مراسل',
  'غير ذلك',
];

export const ENCOURAGING_QUARTILES: EncouragingQuartile[] = ['q1', 'q2', 'q3', 'q4'];

/** الأرباع المقبولة في استمارة Z1 (بدون «أخرى»). */
export const ENCOURAGING_RESEARCH_QUARTILES: EncouragingQuartile[] = ['q1', 'q2', 'q3', 'q4'];

/** أدوار الباحث في استمارة التشجيعية في العلوم (القيم الجديدة للاختيار). */
export const ENCOURAGING_APPLICANT_ROLES: Array<{
  value: EncouragingApplicantRole;
  label: string;
}> = [
  { value: 'sole_author', label: 'باحث وحيد' },
  { value: 'corresponding_author', label: 'باحث مراسل' },
  { value: 'co_author', label: 'باحث مشارك' },
];

export const MAX_ENCOURAGING_RESEARCH_ENTRIES = 5;

/** فئات مرفقات البحث في التشجيعية (بدون أي فئات مالية). */
export const ENCOURAGING_RESEARCH_FILE_CATEGORIES = [
  'journalFile',
  'certificateFile',
  'other',
] as const;

export type EncouragingResearchFileCategory =
  (typeof ENCOURAGING_RESEARCH_FILE_CATEGORIES)[number];

export const ENCOURAGING_RESEARCH_FILE_LABELS: Record<string, string> = {
  journalFile: 'ملف المجلة',
  certificateFile: 'شهادة النشر',
  other: 'مرفق آخر',
};

export const ENCOURAGING_PUBLICATION_SCOPES = ['international', 'local', 'chapter', 'review'] as const;

export const ENCOURAGING_PUBLICATION_SCOPE_LABELS: Record<string, string> = {
  international: 'كتاب منشور دولي',
  local: 'كتاب منشور محلي',
  chapter: 'فصل في كتاب',
  review: 'بحث مرجعي (Review)',
};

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

export const createBlankClassification = (): EncouragingClassification => ({
  active: false,
  wosQuartile: null,
});

export const createBlankJournalEntry = (): EncouragingJournalEntry => ({
  _id: undefined,
  researchAuthors: [],
  journalTitle: '',
  journalUrl: '',
  isDrafted: false,
  impactFactor: null,
  journalRole: '',
  researcherRoles: [],
  isFirstAuthor: false,
  isCorrespondingAuthor: false,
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

/** عنصر بحث فارغ بشكل استمارة Z1. */
export const createBlankResearchEntry = (): EncouragingResearchEntry => ({
  _id: undefined,
  journalTitle: '',
  journalUrl: '',
  researchTitle: '',
  researchUrl: '',
  journal_ISSN: '',
  publishDate: null,
  pageCountFrom: '',
  pageCountTo: '',
  DOIFactor: '',
  impactFactor: null,
  quartile: '',
  researcherRole: '',
  isWosIndexed: false,
  file: null,
  attachments: {},
});

export const createBlankInternationalPublishing = (): EncouragingInternationalPublishing => ({
  _id: undefined,
  hIndex: 0,
  citations: 0,
  file: null,
});

export const createBlankCountedItem = (): EncouragingCountedItem => ({
  _id: undefined,
  active: false,
  count: 0,
  file: null,
});

export const createBlankAwardGrantPatentGroup = (): EncouragingAwardGrantPatentGroup => ({
  active: false,
  award: createBlankCountedItem(),
  grants: createBlankCountedItem(),
  patents: createBlankCountedItem(),
});

export const createBlankScientificActivity = (): EncouragingScientificActivity => ({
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

export const createBlankEncouragingApplication = (): EncouragingApplication => ({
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
  researches: [createBlankResearchEntry()],
  createdAt: '',
  updatedAt: '',
  __v: 0,
  finalAvgScore: null,
  effectiveStatus: null,
  attachments: [],
});
