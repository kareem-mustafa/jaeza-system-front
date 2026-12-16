import { awardItemMaxOf, awardSectionMaxOf } from '../../core/award-form/award-scoring.config';
﻿/* ============================================================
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
  /** بحث مفهرس Scopus درجة واحدة (3 درجات عند الغياب). */
  isScopusIndexed?: boolean;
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
  /** قسم النشر العلمي الدولي — بحد أقصى 35 */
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
 *   أ) النشر العلمي الدولي (35)
 *   ب) الأنشطة العلمية والمجتمعية (40)
 *   ج) الأنشطة الإدارية والمجتمعية (25)
 */
export const HUMAN_EVALUATION_GROUPS: readonly HumanEvaluationGroup[] = [
  {
    key: 'councilApprovedResearchScore',
    title: EVALUATION_STEP_TITLES.research,
    maxTotal: awardSectionMaxOf('appreciationHuman', 'scientificPublishing') ?? 35,
    criteria: [
      {
        path: 'councilApprovedResearchScore',
        label: 'النشر العلمي الدولي (أبحاث المجلس + الأبحاث الدولية)',
        max: awardItemMaxOf('appreciationHuman', 'scientificPublishing') ?? 35,
        hint: 'أبحاث المجلس الأعلى (آخر 5 سنوات): تقدير 7 = 5 متخصصة/4 غير متخصصة، 5-6 = 4/3، 3-4 = 3/2، 1-2 = 2/1. الأبحاث الدولية (آخر 5 سنوات): جدول Q1-Q4 حسب التخصص والدور، وتُحتسب درجة البحث = درجة الجدول − درجة الدور (وحيد=2، مراسل=1، مشارك=0.5). بحد أقصى 7 أبحاث إجمالًا و35 درجة',
      },
    ],
  },
  {
    key: 'scientificActivity',
    title: EVALUATION_STEP_TITLES.scientificActivity,
    maxTotal: awardSectionMaxOf('appreciationHuman', 'scientificActivity') ?? 40,
    criteria: [
      { path: 'awardsGrantsPatents', label: 'الجوائز والمنح وبراءات الاختراع', max: awardItemMaxOf('appreciationHuman', 'awardsGrantsPatents') ?? 5, hint: 'جائزة/منحة عالمية أو براءة اختراع=2، إقليمية=1، محلية=0.5 (لا تُحتسب جوائز الجامعة للنشر العلمي) — بحد أقصى 5' },
      { path: 'scientificBodyMembership', label: 'الانضمام لهيئات النشر أو عضوية الجمعيات العلمية المتخصصة', max: awardItemMaxOf('appreciationHuman', 'scientificBodyMembership') ?? 5, hint: 'هيئة تحرير مجلة دولية مفهرسة Scopus/WOS=1، جمعية علمية متخصصة=0.5 — بحد أقصى 5' },
      { path: 'conferenceParticipation', label: 'المشاركة في المؤتمرات الدولية وورش العمل - المشاركة في المعارض الفنية', max: awardItemMaxOf('appreciationHuman', 'conferenceParticipation') ?? 5, hint: 'حضور مؤتمر دولي بإلقاء بحث=1، حضور مؤتمر محلي بإلقاء بحث=0.5، تنظيم مؤتمر أو ورشة عمل علمية أو رئاسة جلسات=0.5، معرض فني=0.5 — بحد أقصى 5' },
      { path: 'thesisSupervision', label: 'الإشراف على الرسائل العلمية', max: awardItemMaxOf('appreciationHuman', 'thesisSupervision') ?? 15, hint: 'درجة واحدة لكل رسالة علمية (ماجستير أو دكتوراه) — بحد أقصى 15' },
      {
        path: 'publishedWorks_reviewActivities_fundedResearch_bookTranslation',
        label: 'مؤلفات علمية تم نشرها في دور نشر - التحكيم للمجلات والتحكيم الخارجي للرسائل واللجان (الترقيات) وتحكيم الكتب المنشورة بدور نشر علمية - المشاركة في المشروعات البحثية الممولة - تحقيق وترجمة كتب',
        max: awardItemMaxOf('appreciationHuman', 'combinedGroupScore') ?? 10,
        hint: 'كتاب دولي=2، محلي=1، فصل في كتاب=1، بحث Review=0.5؛ تحكيم مجلة دولية في Scopus/WOS=1، مجلة محلية متخصصة=0.5، رسالة علمية أو كتاب منشور=0.5، لجان ترقيات=1؛ تحقيق وترجمة كتب=3 للكتاب؛ باحث رئيسي ممول من الأكاديمية أو تمويل دولي=2، باحث مشارك ممول من الأكاديمية=1، مشارك في مشروع ممول من الجامعة=0.5 — بحد أقصى 10',
      },
    ],
  },
  {
    key: 'communityActivities',
    title: 'ج) الأنشطة الإدارية والمجتمعية',
    maxTotal: awardSectionMaxOf('appreciationHuman', 'communityActivity') ?? 25,
    criteria: [
      { path: 'communityActivitiesSub', label: 'المشاركة في إعداد وتنفيذ البرامج الدراسية - المشاركة في المشاريع القومية - الاستشارات والخدمات المجتمعية والثقافية - برامج ذات مردود مجتمعي - الجمعيات الخيرية أو منظمات المجتمع المدني - المشاركة في الأعمال الإنشائية - مدير وحدة الجودة بالكلية - رئيس معيار - عضو بأحد المعايير - أنشطة طلابية ومجتمعية', max: awardItemMaxOf('appreciationHuman', 'communityActivities') ?? 20, hint: 'إعداد وتنفيذ البرامج الدراسية=2، المشاريع القومية=3، استشارات وخدمات مجتمعية وثقافية=2، برامج ذات مردود مجتمعي=2، جمعيات خيرية ومنظمات المجتمع المدني=2، أعمال إنشائية=2، مدير وحدة الجودة بالكلية=3، رئيس معيار=2، عضو بأحد المعايير=1، أنشطة طلابية ومجتمعية=2 — بحد أقصى 20' },
      { path: 'administrativePositions', label: 'مناصب إدارية', max: awardItemMaxOf('appreciationHuman', 'administrativePositions') ?? 5, hint: 'رئيس/نائب/مرموق=5، عميد/وكيل=4، رئيس قسم/مدير برنامج=3 — بحد أقصى 5' },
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
  /** تفصيل درجات الأبحاث (القسم أ) كما حُفظت في التقييم. */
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

export const HUMAN_STATUS_LABELS: Record<HumanAppreciationStatus, string> = {
  draft: 'مسودة',
  pending: 'معلّق',
  under_review: 'قيد المراجعة',
  evaluated: 'تم التقييم',
  finished: 'مُنجز',
};

export const HUMAN_STATUS_COLORS: Record<HumanAppreciationStatus, string> = {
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

// حد القسم (أ) في التقديرية الإنسانية: 7 أبحاث إجمالًا (مجلس + دولي).
export const MAX_HUMAN_RESEARCH_ENTRIES = 7;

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
  councilApprovedResearch: [],
  internationalResearchEvaluation: [],
  scientificActivity: {} as HumanScientificActivity,
  createdAt: '',
  updatedAt: '',
  __v: 0,
});
