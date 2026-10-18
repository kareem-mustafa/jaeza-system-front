/* ============================================================
   Superiority - Model (مطابق 100% لوثائق Apidog: superiority/general-app)
   المسار الأساسي: /superiority/general/applications
   ============================================================ */

/* ============================================================
   Types
   ============================================================ */

/**
 * ✅ حالات طلب التفوق المطابقة للباك (enum من documentation):
 * draft | pending | under_review | evaluated
 */
export type SuperiorityStatus = 'draft' | 'pending' | 'under_review' | 'evaluated';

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

/**
 * ✅ محكّم بعد التطبيع — للعرض في صفحة التفاصيل.
 *    (`judgmentIds` في رد الـGET ممكن يكون object متـpopulate أو string)
 */
export interface SuperiorityJudgeView {
  /** معرّف المحكّم (لإرساله في `PATCH /:id/judges`) */
  id: string;
  name: string;
  email: string | null;
  scientificDegree: string | null;
  university: string | null;
  college: string | null;
  department: string | null;
}

/**
 * ✅ خيار محكّم في نافذة التعيين.
 *
 * ⚠️ مهم: الحقل اسمه `id` (مش `_id`) لأن `PATCH /:id/judges` بيتوقع
 *    `judgeIds: string[]` والـtemplate بيربط `j.id`.
 */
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
  /** ✅ `statusHistory[].changedBy` في رد الباك = **معرّف نصّي** (مش object) */
  changedBy?: string;
  from?: string | null;
  to?: string;
  changedAt?: string;
}

/**
 * ✅ محكّم معيّن على الطلب.
 *
 * ⚠️ سلوك حقيقي متحقَّق منه على `GET /:id`:
 *   - الحقل اللي بيخزّن المحكمين المعيَّنين = **`judgmentIds`**
 *     وهو بيتـpopulate في رد الـGET (مستخدم كامل).
 *   - `judgmentsBy` حقل تاني موجود في الموديل بس **مش بيتكتب**
 *     في مسار `assignJudgers` → يفضل ObjectId نصّي.
 *   فالمستخدم ممكن يبقى string (قبل الـpopulate) أو object (بعده).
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

/**
 * ⚠️ اسم الحقل في الباك = `wosQuartile` (مش `quartile`).
 *    `classificationSchema("wosQuartile", "WOS")` في
 *    `validators/superiority/generalApplicationValidators.js`.
 */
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
  /**
   * ⚠️ قطاع التفوق (general) بيستخدم **WOS بس**.
   * الباك: `generalSectorResearchEntrySchema = journalEntrySchema.clone().omit(["scopusClassification"])`
   * فأي `scopusClassification` بنبّعته كان بيتشال من الـZod بصمت
   * وبيظهر للمستخدم كحقل مش بيشتغل. اتشال من الـmodel والـpayload.
   */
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
   Scientific Activity (الأنشطة العلمية) — المُخطط المتداخل من Apidog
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
  /**
   * ⚠️ الـenum في الباك 4 قيم:
   * `["international", "local", "chapter", "review"]`
   * (كان ناقص `chapter` و`review` → الـZod كان بيرفض أي قيمة منهم).
   */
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

export interface SuperiorityApplication {
  _id: string;
  referenceCode: string | null;
  awardId: SuperiorityAward | string | null;
  applicantId: SuperiorityApplicant | string | null;
  /**
   * ✅ المحكمون المعيَّنون — بيتـpopulate في رد الـGET.
   *    (`controller/.../application.js:1454` بيحفظهم هنا)
   */
  judgmentIds: SuperiorityJudgeEntry[];
  /** ⚠️ حقل موجود في موديل الباك بس مش بيتستخدم في التعيين */
  judgmentsBy?: SuperiorityJudgeEntry[];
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
   API Response Wrappers (المستجيب من الباك: { success, data })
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
   Judge Evaluation — إرسال تقييم المحكّم
   ------------------------------------------------------------
   ⚠️ المصدر: `validators/superiority/generalEvaluationValidators.js`
      + `utils/superiority/general/generalSectorGrades.js`
   ⚠️ **مافيش total ولا finalScore** في الـpayload — السيرفر هو اللي
      بيحسب الإجماليات. كل الدرجات الفرعية `.optional()`.
   ============================================================ */

/** ✅ درجة فرعية واحدة (رقم بين 0 والحد الأقصى) */
export interface SuperiorityScoreField {
  [field: string]: number | undefined;
}

/** ✅ payload التقييم اللي بنبعته للـbackend */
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

/** ✅ رد `GET /:id/evaluations/mine` */
export interface SuperiorityMyEvaluation {
  evaluation?: SuperiorityEvaluation | null;
  /** ✅ موجود لو مافيش تقييم لسه (backend بيرجّع reason) */
  message?: string;
  application?: string;
}

/** ✅ metaCriterion واحد في نموذج التقييم (labels + حدود) */
export interface SuperiorityEvaluationCriterion {
  /** ✅ مسار الحقل داخل `evaluation` — مثال: `scipScore.hindexScore` */
  path: string;
  label: string;
  /** ✅ الحد الأقصى (من `EVALUATION_LIMITS`) */
  max: number;
  /** ✅ إزاي يتحدد (نفس formula في `scoreDetails` من الباك) */
  hint: string;
}

/** ✅ قسم (group) في نموذج التقييم */
export interface SuperiorityEvaluationGroup {
  key: 'scipScore' | 'internationalResearchEvaluationScore' | 'scientificActivity';
  title: string;
  /** ✅ الحد الأقصى للإجمالي — للعرض فقط، مش بنبعته */
  maxTotal: number;
  criteria: SuperiorityEvaluationCriterion[];
}

/**
 * ✅ أقسام التقييم كما هي في الباك — **مصدر واحد للحقيقة**.
 * الحدود من `EVALUATION_LIMITS` والوصف من `scoreDetails`.
 */
export const SUPERIORITY_EVALUATION_GROUPS: readonly SuperiorityEvaluationGroup[] = [
  {
    key: 'scipScore',
    title: 'النشر العلمي',
    maxTotal: 35,
    criteria: [
      {
        path: 'hindexScore',
        label: 'درجة مؤشر هيرش (H-index)',
        max: 20,
        hint: 'نقطة لكل درجة h-index (بحد أقصى 20)',
      },
      {
        path: 'citationsScore',
        label: 'درجة الاقتباسات',
        max: 15,
        hint: 'نقطة لكل 50 اقتباس كامل (بحد أقصى 15)',
      },
    ],
  },
  {
    key: 'internationalResearchEvaluationScore',
    title: 'الأبحاث الدولية',
    maxTotal: 30,
    criteria: [
      {
        path: 'researchRoleScore',
        label: 'درجة دور الباحث',
        max: 6,
        hint: '0.5 لكل بحث هو فيه الباحث أول/corresponding (الأبحاث المعتمدة فقط)',
      },
      {
        path: 'quartileScore',
        label: 'درجة ربع المجلة (Quartile)',
        max: 24,
        hint: 'WOS فقط: q1=4، q2=3، q3=2، q4=1، other=0 (الأبحاث المعتمدة فقط)',
      },
    ],
  },
  {
    key: 'scientificActivity',
    title: 'النشاط العلمي',
    maxTotal: 35,
    criteria: [
      {
        path: 'awardsGrantsPatents',
        label: 'الجوائز والمنح وبراءات الاختراع',
        max: 6,
        hint: 'عالمي=2، إقليمي=1، محلي=0.5',
      },
      {
        path: 'scientificBodyMembership',
        label: 'العضوية في الهيئات العلمية',
        max: 4,
        hint: 'مجلس تحرير دولي=1، جمعية متخصصة=1، مجلس تحرير محلي=0.5',
      },
      {
        path: 'conferenceParticipation',
        label: 'المشاركة في المؤتمرات',
        max: 4,
        hint: 'مؤتمر دولي=1، محلي=0.5، تنظيم/رئيس=0.5',
      },
      {
        path: 'thesisSupervision',
        label: 'الإشراف على الرسائل',
        max: 4,
        hint: 'نقطة لكل 3 رسائل (نقاط كاملة فقط)',
      },
      {
        path: 'publishedWorks',
        label: 'المؤلفات العلمية',
        max: 3,
        hint: 'دولي=2، محلي=1، فصل كتاب=0.5، مراجعة=0.5',
      },
      {
        path: 'reviewActivities',
        label: 'أنشطة التحكيم والمراجعة',
        max: 3,
        hint: '0.5 لكل مراجعة (دورية/رسالة/كتاب)',
      },
      {
        path: 'fundedResearch',
        label: 'الأبحاث الممولة',
        max: 6,
        hint: 'باحث رئيسي=1، مشارك=0.5، مركز/معمل=2',
      },
      {
        path: 'communityActivities',
        label: 'الأنشطة المجتمعية',
        max: 5,
        hint: 'نقطة لكل نشاط',
      },
    ],
  },
];

/* ============================================================
   Scientific Activity — للعرض فقط (View Models)
   ------------------------------------------------------------
   ⚠️ دي مش من الباك — دي structs بنبنيها في الواجهة عشان
      نعرض `scientificActivity` كمجموعات مقروءة بدل JSON مسطّح.
   ============================================================ */

/** ✅ عنصر واحد قابل للعدّ: `{ active, count?, pdf? }` */
export interface SuperiorityActivityField {
  /** مفتاح فريد (للـtrackBy) */
  key: string;
  /** اسم العنصر بالعربي */
  label: string;
  /** `active === true` → "مفعل" */
  active: boolean;
  /** العدد (مش موجود في كل العناصر) */
  count: number | null;
  /** مسار الملف في الباك (`/uploads/...`) أو null */
  pdf: string | null;
}

/** ✅ مجموعة عناصر تحت عنوان واحد */
export interface SuperiorityActivityGroup {
  key: string;
  title: string;
  fields: SuperiorityActivityField[];
}

/* ============================================================
   Evaluations (التقييمات)
   ------------------------------------------------------------
   مطابقة لـ`models/superiority/general/evaluation.js` — الأسماء
   والحدود_max من نفس الملف.
   ============================================================ */

/** ✅ درجات النشر العلمي — الحد الأقصى 35 */
export interface SuperiorityScipScore {
  hindexScore?: number | null; // max 20
  citationsScore?: number | null; // max 15
  total?: number | null; // max 35
}

/** ✅ درجات الأبحاث — الحد الأقصى 30 */
export interface SuperiorityResearchScore {
  researchRoleScore?: number | null; // max 6
  quartileScore?: number | null; // max 24
  total?: number | null; // max 30
}

/** ✅ درجات النشاط العلمي — الحد الأقصى 35 */
export interface SuperiorityActivityScore {
  awardsGrantsPatents?: number | null; // max 6
  scientificBodyMembership?: number | null; // max 4
  conferenceParticipation?: number | null; // max 4
  thesisSupervision?: number | null; // max 4
  publishedWorks?: number | null; // max 3
  reviewActivities?: number | null; // max 3
  fundedResearch?: number | null; // max 6
  communityActivities?: number | null; // max 5
  total?: number | null; // max 35
}

/**
 * ⚠️ حالة التقييم في الباك **نصوص عربية**:
 * `enum: ["قيد المراجعة", "مقبول", "مرفوض", "مستبدل"]`
 * (مش draft/pending زي حالة الطلب).
 */
export type SuperiorityEvaluationStatus =
  | 'قيد المراجعة'
  | 'مقبول'
  | 'مرفوض'
  | 'مستبدل';

/**
 * ✅ رد `GET /:id/grades`.
 *
 * ⚠️ ده **مختلف** عن `/:id/evaluations/summary`: مافيش `suggested`
 *    ولا `evaluationsCount`، وفيه `limits` و`status` و`referenceCode`.
 */
export interface SuperioritySuggestedGrades {
  /** الدرجات المقترحة (نفس درجات التقييم بس بدون تقييم مرتبط بمحكّم) */
  evaluation?: SuperiorityEvaluationScores | null;
  scoreDetails?: SuperiorityScoreDetail[] | null;
  /** الحدود الأقصى لكل قسم */
  limits?: Record<string, unknown> | null;
  status?: string | null;
  referenceCode?: string | null;
  finalAvgScore?: number | null;
}

/**
 * ✅ تقييم محكّم واحد — الشكل الحقيقي من الباك.
 *
 * ⚠️ مهم جدًا — الشكل ده **مش** زي موديل الـevaluation في قاعدة البيانات:
 *   - الدرجات كلها **متدفّلة** تحت `evaluation` (مش في الـroot).
 *   - حالة التقييم اسمها **`statusOfJudgment`** (مش `status`).
 *   - `judgmentId` بيتـpopulate (مستخدم كامل).
 *   من `controller/superiority/general/evaluation.js:getAllEvaluations`.
 */
export interface SuperiorityEvaluationScores {
  scipScore?: SuperiorityScipScore | null;
  internationalResearchEvaluationScore?: SuperiorityResearchScore | null;
  scientificActivity?: SuperiorityActivityScore | null;
  finalScore?: number | null; // max 100
}

export interface SuperiorityEvaluation {
  _id?: string;
  awardId?: string | null;
  applicantId?: string | null;
  /** ✅ بيتـpopulate — ممكن string لو مش متـpopulate */
  judgmentId?: SuperiorityJudgeEntry | null;
  application?: string | null;

  /** ✅ الدرجات كلها هنا */
  evaluation?: SuperiorityEvaluationScores | null;

  /** ✅ حالة التقييم — **مش** `status` */
  statusOfJudgment?: SuperiorityEvaluationStatus | string | null;

  createdAt?: string;
  updatedAt?: string;
}

/** ✅ سطر تفاصيل النقطة في `scoreDetails` (من الـsummary) */
export interface SuperiorityScoreDetail {
  key?: string;
  formula?: string;
  quantity?: number | null;
  pointsPerItem?: number | null;
  proof?: boolean | null;
  score?: number | null;
  limit?: number | null;
}

/** ✅ `GET /:id/evaluations/summary` و `GET /:id/grades` */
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

/**
 * ✅ رد `GET /:id/evaluations` — **مش مصفوفة**:
 *    الباك بيرجّع `{ evaluations, summary }` في نفس الوقت
 *    (`controller/.../evaluation.js:430`).
 */
export interface SuperiorityEvaluationsResponse {
  evaluations: SuperiorityEvaluation[];
  summary: SuperiorityEvaluationSummary;
}

/* ============================================================
   Evaluation View Model — للعرض فقط
   ------------------------------------------------------------
   ⚠️ الدرجات في الباك متدفّلة تحت `evaluation` وكلها nullable،
      والـtemplate كان هيبقى مليان `?.` لو رُبطت مباشرة.
      فبنطبّعها مرة واحدة عند تحميل التقييمات.
   ============================================================ */

/** ✅ درجات النشر العلمي — أرقام مضمونة (0 لو مش موجودة) */
export interface SuperiorityScipScoreView {
  hindexScore: number;
  citationsScore: number;
  total: number;
}

/** ✅ درجات الأبحاث — أرقام مضمونة */
export interface SuperiorityResearchScoreView {
  researchRoleScore: number;
  quartileScore: number;
  total: number;
}

/** ✅ درجات النشاط العلمي — أرقام مضمونة */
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

/** ✅ تقييم واحد جاهز للعرض */
export interface SuperiorityEvaluationView {
  /** ✅ التقييم الأصلي (للأفعال: تغيير الحالة / حذف) */
  ref: SuperiorityEvaluation;
  id: string | null;
  judgeName: string;
  status: string;
  statusColor: string;
  /** ✅ هل فيه درجة أصلاً في الـpayload؟ (لإخفاء الكارت الفاضي) */
  hasScip: boolean;
  hasResearch: boolean;
  hasActivity: boolean;
  scip: SuperiorityScipScoreView;
  research: SuperiorityResearchScoreView;
  activity: SuperiorityActivityScoreView;
  finalScore: number | null;
  createdAt?: string;
  updatedAt?: string;
}

/* ============================================================
   Constants (العناوين والألوان بالعربية)
   ============================================================ */

export const SUPERIORITY_STATUS_LABELS: Record<SuperiorityStatus, string> = {
  draft: 'مسودة',
  pending: 'معلّق',
  under_review: 'قيد المراجعة',
  evaluated: 'تم التقييم',
};

export const SUPERIORITY_STATUS_COLORS: Record<SuperiorityStatus, string> = {
  draft: 'gray',
  pending: 'yellow',
  under_review: 'blue',
  evaluated: 'purple',
};

export const SUPERIORITY_RESEARCH_STATUS_LABELS: Record<SuperiorityResearchStatus, string> = {
  pending: 'معلّق',
  approved: 'مقبول',
  rejected: 'مرفوض',
};

/**
 * ✅ **كل** الحالات الممكنة للتقييم — للعرض فقط.
 * (من `enum` موديل `models/superiority/general/evaluation.js`)
 */
export const SUPERIORITY_EVALUATION_STATUS_LABELS: Record<string, string> = {
  'قيد المراجعة': 'قيد المراجعة',
  'مقبول': 'مقبول',
  'مرفوض': 'مرفوض',
  'مستبدل': 'مستبدل',
};

/**
 * ⚠️ **الحالات اللي المدير/رئيس اللجنة يقدر يختارها** — للـdropdown فقط.
 *
 * مُقصود إنها **من غير** `"قيد المراجعة"`:
 * `validators/superiority/generalEvaluationValidators.js:12`
 *   `const JUDGMENT_STATUSES = ["مقبول", "مرفوض", "مستبدل"];`
 * (تعليق الباك نفسه: "نفس enum الموديل من غير 'قيد المراجعة'" —
 *  الحالة دي بتتحط أوتوماتيك لما المحكّم يقدّم تقييمه.)
 *
 * فأي PATCH بحالة `"قيد المراجعة"` بيرجع **400** من الـZod.
 */
export const SUPERIORITY_EVALUATION_STATUSES: readonly string[] = [
  'مقبول',
  'مرفوض',
  'مستبدل',
];

/** ✅ لون شارة حالة التقييم */
export const SUPERIORITY_EVALUATION_STATUS_COLORS: Record<string, string> = {
  'قيد المراجعة': 'blue',
  'مقبول': 'green',
  'مرفوض': 'red',
  'مستبدل': 'purple',
};

export const SUPERIORITY_JOURNAL_ROLES: SuperiorityJournalRole[] = [
  'باحث اول',
  'باحث مراسل',
  'غير ذلك',
];

export const SUPERIORITY_QUARTILES: SuperiorityQuartile[] = ['q1', 'q2', 'q3', 'q4', 'other'];

export const MAX_SUPERIORITY_RESEARCH_ENTRIES = 10;
export const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 ميجابايت
export const ALLOWED_FILE_MIME_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
];

/* ============================================================
   Factories (قيم افتراضية فارغة)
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
