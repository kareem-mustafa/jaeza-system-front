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
  from?: string;
  to?: string;
  changedBy?: string;
  changedAt?: string;
}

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

export interface SuperiorityClassification {
  active: boolean;
  quartile: SuperiorityQuartile | null;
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
  wosClassification: SuperiorityClassification;
  scopusClassification: SuperiorityClassification;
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
  scope?: 'international' | 'local';
  pdf?: string | null;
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
}

export interface SuperiorityAdministrativePosition {
  _id?: string;
  title?: string[];
  pdf?: string | null;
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
  judgmentIds: string[];
  judgmentsBy: any[];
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
  quartile: null,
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
  scopusClassification: createBlankClassification(),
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
