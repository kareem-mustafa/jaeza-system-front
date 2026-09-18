/* ============================================================
   Scientific Publishing - Model
============================================================ */

/* ============================================================
   Types
============================================================ */
export type ApplicationStatus =
  | "draft"
  | "pending"
  | "under_review"
  | "evaluated"
  | "rejected"
  | "accepted";

export type WosQuartile = "q1" | "q2" | "q3" | "q4";
export type ScopusQuartile = "q1" | "q2" | "q3" | "q4";

export type JournalRole =
  | "باحث اول"
  | "باحث مراسل"
  | "باحث مشارك"
  | "غير ذلك";

export type AttachmentCategory =
  | "invoiceFile"
  | "confirmationFile"
  | "declarationFile"
  | "other";

export type Currency = "USD" | "EUR" | "CHF" | "GBP" | "JPY" | "EGP" | "SAR";
export type PaymentMethod = "نقدي" | "تحويل من حساب" | "فيزا";

/* ✅ جديد: حالة البحث */
export type JournalEntryStatus = "pending" | "approved" | "rejected";

/** النشاط العلمي/المهني */
export type ScientificActivityKey =
  | "awardsAndPatents"
  | "scientificMembership"
  | "conferences"
  | "thesesSupervision"
  | "publishedBooks"
  | "arbitration"
  | "fundedProjects"
  | "translation"
  | "communityService";

/* ============================================================
   Interfaces
============================================================ */
export interface WosClassification {
  active: boolean;
  wosQuartile: WosQuartile | null;
}

export interface ScopusClassification {
  active: boolean;
  scopusQuartile: ScopusQuartile | null;
}

export interface Payment {
  valueNumber: number | null;
  valueWords: string;
  currency: Currency;
  date: string | null;
  name: string;
  receiptNumber: string;
  method: PaymentMethod;
}

export interface FinancialDetails {
  isPaidByApplicant: boolean;
  payment: Payment;
}

export interface JournalEntry {
  _id?: string;
  journalTitle: string;
  journalUrl: string;
  isDrafted: boolean;
  wosClassification: WosClassification;
  scopusClassification: ScopusClassification;
  journalRole: JournalRole | "";
  impactFactor: number | null;
  researchTitle: string;
  researchUrl: string;
  researchAuthors: string[];
  publishDate: string | null;
  journalId: string;
  status?: JournalEntryStatus | string;
  reviewReason?: string;
  rejectionReason?: string | null;
  pageCountFrom: string;
  pageCountTo: string;
  DOIFactor: string;
  financialDetails: FinancialDetails;

  // ✅ جديد: المرفقات الخام + قائمة موحّدة للعرض
  attachments?: Record<string, string>;
  attachmentsList?: ServerAttachment[];
}

export interface InternationalResearchEvaluation {
  journals: JournalEntry[];
}

export interface ApplicantPersonalData {
  fullName: string;
  email: string;
  nationalId: string;
  phoneNumber: string;
  college: string;
  department: string;
  academicRank: string;
  specialization: string;
}

export interface ScientificActivity {
  key: ScientificActivityKey;
  enabled: boolean;
  count: number;
  notes?: string;
}

export interface GeneralAttachments {
  cv: File | null;
  nationalIdPhoto: File | null;
  publicationsList: File | null;
  departmentLetter: File | null;
}

export interface ServerGeneralAttachments {
  cv?: ServerAttachment;
  nationalIdPhoto?: ServerAttachment;
  publicationsList?: ServerAttachment;
  departmentLetter?: ServerAttachment;
}

export interface ServerAttachment {
  _id: string;
  originalName: string;
  storedName?: string;
  path?: string;
  url: string;
  mimeType: string;
  size?: number;
  category: string;
  application?: string;
  entryIndex?: number;
  createdAt?: string;
  updatedAt?: string;
}

/* ============================================================
   Application
============================================================ */
export interface Application {
  _id?: string;
  awardId: string | null;
  award?: any | null;
  applicantId: string | null;
  applicant?: any | null;
  personalData?: ApplicantPersonalData;
  scientificActivities?: ScientificActivity[];
  judgmentIds: string[];
  referenceCode: string | null;
  status: ApplicationStatus;
  statusReason: string | null;
  internationalResearchEvaluation: InternationalResearchEvaluation;
  attachments?: ServerAttachment[];
  createdAt?: string;
  updatedAt?: string;
}

export interface NewFilesMap {
  [entryIdx: number]: { [category: string]: File };
}

export interface RemovedAttachmentsMap {
  [entryIdx: number]: string[];
}

export interface ValidationResult {
  valid: boolean;
  errors: Record<string, string>;
}

/* ============================================================
   Constants
============================================================ */
export const APPLICATION_STATUS = {
  DRAFT: "draft" as ApplicationStatus,
  PENDING: "pending" as ApplicationStatus,
  UNDER_REVIEW: "under_review" as ApplicationStatus,
  EVALUATED: "evaluated" as ApplicationStatus,
  REJECTED: "rejected" as ApplicationStatus,
  ACCEPTED: "accepted" as ApplicationStatus,
};

export const APPLICATION_STATUS_LABELS: Record<ApplicationStatus, string> = {
  draft: "مسودة",
  pending: "معلّق",
  under_review: "تحت المراجعة",
  evaluated: "تم التقييم",
  rejected: "مرفوض",
  accepted: "مقبول",
};

export const APPLICATION_STATUS_COLORS: Record<ApplicationStatus, string> = {
  draft: "gray",
  pending: "yellow",
  under_review: "blue",
  evaluated: "purple",
  rejected: "red",
  accepted: "green",
};

/* ✅ جديد: labels لحالة البحث */
export const JOURNAL_ENTRY_STATUS_LABELS: Record<JournalEntryStatus, string> = {
  pending: "معلّق",
  approved: "مقبول",
  rejected: "مرفوض",
};

/* ============================================================
   النشاط العلمي — labels + icons
============================================================ */
export const SCIENTIFIC_ACTIVITIES_META: Array<{
  key: ScientificActivityKey;
  label: string;
  icon: string;
}> = [
  { key: "awardsAndPatents", label: "الجوائز والمنح وبراءات الاختراع", icon: "fa-solid fa-trophy" },
  { key: "scientificMembership", label: "العضوية في الهيئات العلمية", icon: "fa-solid fa-users" },
  { key: "conferences", label: "المشاركة في المؤتمرات العلمية", icon: "fa-solid fa-chalkboard" },
  { key: "thesesSupervision", label: "الإشراف على الرسائل العلمية", icon: "fa-solid fa-graduation-cap" },
  { key: "publishedBooks", label: "المؤلفات المنشورة", icon: "fa-solid fa-book" },
  { key: "arbitration", label: "أنشطة التحكيم والمراجعة", icon: "fa-solid fa-clipboard-check" },
  { key: "fundedProjects", label: "الأبحاث الممولة", icon: "fa-solid fa-flask" },
  { key: "translation", label: "ترجمة الكتب والمراجع", icon: "fa-solid fa-language" },
  { key: "communityService", label: "أنشطة خدمة المجتمع", icon: "fa-regular fa-heart" },
];

/* ============================================================
   مرفقات عامة
============================================================ */
export const GENERAL_ATTACHMENTS_META: Array<{
  key: keyof GeneralAttachments;
  label: string;
  required: boolean;
  accept: string;
  hint: string;
}> = [
  {
    key: "cv",
    label: "السيرة الذاتية",
    required: true,
    accept: ".pdf,.jpg,.jpeg,.png",
    hint: "PDF أو صورة — الحد الأقصى 1MB",
  },
  {
    key: "nationalIdPhoto",
    label: "صورة الهوية الوطنية",
    required: true,
    accept: ".pdf,.jpg,.jpeg,.png",
    hint: "PDF أو صورة — الحد الأقصى 1MB",
  },
  {
    key: "publicationsList",
    label: "قائمة المنشورات العلمية",
    required: true,
    accept: ".pdf,.jpg,.jpeg,.png",
    hint: "PDF أو صورة — الحد الأقصى 1MB",
  },
  {
    key: "departmentLetter",
    label: "خطاب التزكية من رئيس القسم",
    required: false,
    accept: ".pdf,.jpg,.jpeg,.png",
    hint: "PDF أو صورة — الحد الأقصى 1MB",
  },
];

/* ============================================================
   باقي الثوابت
============================================================ */
export const ALLOWED_CATEGORIES: AttachmentCategory[] = [
  "invoiceFile",
  "confirmationFile",
  "declarationFile",
  "other",
];

export const CATEGORY_LABELS: Record<string, string> = {
  invoiceFile: "فاتورة",
  confirmationFile: "إيصال تأكيد",
  declarationFile: "إقرار",
  other: "أخرى",
  cv: "السيرة الذاتية",
  nationalIdPhoto: "صورة الهوية",
  publicationsList: "قائمة المنشورات",
  departmentLetter: "خطاب التزكية",
};

export const CURRENCIES: Currency[] = ["USD", "EUR", "CHF", "GBP", "JPY", "EGP", "SAR"];
export const PAYMENT_METHODS: PaymentMethod[] = ["نقدي", "تحويل من حساب", "فيزا"];

export const WOS_QUARTILES: WosQuartile[] = ["q1", "q2", "q3", "q4"];
export const SCOPUS_QUARTILES: ScopusQuartile[] = ["q1", "q2", "q3", "q4"];

export const JOURNAL_ROLES: JournalRole[] = [
  "باحث اول",
  "باحث مراسل",
  "باحث مشارك",
  "غير ذلك",
];

export const MAX_JOURNAL_ENTRIES = 3;
export const MAX_FILE_SIZE = 10 * 1024 * 1024;
export const ALLOWED_MIME_TYPES = [
  "application/pdf",
  "image/jpeg",
  "image/png",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
];

/* ============================================================
   Financial Categories
============================================================ */
export const FINANCIAL_CATEGORIES = [
  "invoiceFile",
  "confirmationFile",
  "declarationFile",
] as const;

export type FinancialCategory = typeof FINANCIAL_CATEGORIES[number];

export const FINANCIAL_CATEGORY_LABELS: Record<FinancialCategory, string> = {
  invoiceFile: "الفاتورة",
  confirmationFile: "تأكيد الفاتورة",
  declarationFile: "الإقرار",
};

export const FINANCIAL_CATEGORY_ICONS: Record<FinancialCategory, string> = {
  invoiceFile: "fa-solid fa-file-invoice-dollar",
  confirmationFile: "fa-solid fa-file-circle-check",
  declarationFile: "fa-solid fa-file-signature",
};

export const DECLARATION_TEMPLATE_URL = "assets/قرار_عدم_السداد.pdf";

export const isFinancialCategory = (cat: string): boolean =>
  FINANCIAL_CATEGORIES.includes(cat as FinancialCategory);

/* ============================================================
   Factories
============================================================ */
export const createBlankPayment = (): Payment => ({
  valueNumber: null,
  valueWords: "",
  currency: "EGP",
  date: null,
  name: "",
  receiptNumber: "",
  method: "نقدي",
});

export const createBlankFinancialDetails = (): FinancialDetails => ({
  isPaidByApplicant: false,
  payment: createBlankPayment(),
});

export const createBlankJournalEntry = (): JournalEntry => ({
  _id: undefined,
  journalTitle: "",
  journalUrl: "",
  isDrafted: false,
  wosClassification: { active: false, wosQuartile: null },
  scopusClassification: { active: false, scopusQuartile: null },
  journalRole: "",
  impactFactor: null,
  researchTitle: "",
  researchUrl: "",
  researchAuthors: [""],
  publishDate: null,
  journalId: "",
  pageCountFrom: "",
  pageCountTo: "",
  DOIFactor: "",
  financialDetails: createBlankFinancialDetails(),
});

export const createBlankEvaluation = (): InternationalResearchEvaluation => ({
  journals: [createBlankJournalEntry()],
});

export const createBlankPersonalData = (): ApplicantPersonalData => ({
  fullName: "",
  email: "",
  nationalId: "",
  phoneNumber: "",
  college: "",
  department: "",
  academicRank: "",
  specialization: "",
});

export const createBlankActivities = (): ScientificActivity[] =>
  SCIENTIFIC_ACTIVITIES_META.map((m) => ({
    key: m.key,
    enabled: false,
    count: 0,
    notes: "",
  }));

export const createBlankApplication = (): Application => ({
  _id: undefined,
  awardId: null,
  applicantId: null,
  personalData: createBlankPersonalData(),
  scientificActivities: createBlankActivities(),
  judgmentIds: [],
  referenceCode: null,
  status: APPLICATION_STATUS.DRAFT,
  statusReason: null,
  internationalResearchEvaluation: createBlankEvaluation(),
});

/* ============================================================
   Normalizers
============================================================ */
export const normalizeFinancialDetails = (raw: any = {}): FinancialDetails => ({
  isPaidByApplicant: !!raw.isPaidByApplicant,
  payment: {
    valueNumber: raw.payment?.valueNumber ?? null,
    valueWords: raw.payment?.valueWords || "",
    currency: raw.payment?.currency || "EGP",
    date: raw.payment?.date || null,
    name: raw.payment?.name || "",
    receiptNumber: raw.payment?.receiptNumber || "",
    method: raw.payment?.method || "نقدي",
  },
});

export const normalizeJournalEntry = (raw: any = {}): JournalEntry => {
  // ✅ researchAuthors دايمًا array
  let authors: string[] = [];
  if (Array.isArray(raw.researchAuthors)) {
    authors = raw.researchAuthors.filter(Boolean);
  } else if (typeof raw.researchAuthors === "string" && raw.researchAuthors.trim()) {
    authors = [raw.researchAuthors];
  }

  // ✅ attachments دايمًا object
  let attObj: Record<string, string> = {};
  if (raw.attachments instanceof Map) {
    attObj = Object.fromEntries(raw.attachments);
  } else if (
    raw.attachments &&
    typeof raw.attachments === "object" &&
    !Array.isArray(raw.attachments)
  ) {
    attObj = { ...raw.attachments };
  }

  return {
    _id: raw._id,
    journalTitle: raw.journalTitle || "",
    journalUrl: raw.journalUrl || "",
    isDrafted: !!raw.isDrafted,
    wosClassification: {
      active: !!raw.wosClassification?.active,
      wosQuartile: raw.wosClassification?.wosQuartile || null,
    },
    scopusClassification: {
      active: !!raw.scopusClassification?.active,
      scopusQuartile: raw.scopusClassification?.scopusQuartile || null,
    },
    journalRole: raw.journalRole || "",
    impactFactor: raw.impactFactor ?? null,
    researchTitle: raw.researchTitle || "",
    researchUrl: raw.researchUrl || "",
    researchAuthors: authors.length ? authors : [""],
    publishDate: raw.publishDate || null,
    journalId: raw.journalId || "",
    status: raw.status || "pending",
    reviewReason: raw.rejectionReason || raw.reviewReason || "",
    rejectionReason: raw.rejectionReason || null,
    pageCountFrom: raw.pageCountFrom ?? "",
    pageCountTo: raw.pageCountTo ?? "",
    DOIFactor: raw.DOIFactor || "",
    financialDetails: normalizeFinancialDetails(raw.financialDetails),
    attachments: attObj,
  };
};

export const normalizeEvaluation = (
  raw: any = {}
): InternationalResearchEvaluation => {
  let journalsRaw: any[] = [];
  if (raw && Array.isArray(raw.journals)) journalsRaw = raw.journals;
  else if (Array.isArray(raw)) journalsRaw = raw;

  return { journals: journalsRaw.map(normalizeJournalEntry) };
};

export const normalizePersonalData = (
  raw: any = {}
): ApplicantPersonalData => ({
  fullName: raw.fullName || "",
  email: raw.email || "",
  nationalId: raw.nationalId || raw.NID || "",
  phoneNumber: raw.phoneNumber || "",
  college: raw.college || "",
  department: raw.department || "",
  academicRank: raw.academicRank || "",
  specialization: raw.specialization || "",
});

export const normalizeActivities = (raw: any = []): ScientificActivity[] => {
  const map = new Map<string, any>();
  if (Array.isArray(raw)) {
    raw.forEach((a: any) => {
      if (a?.key) map.set(a.key, a);
    });
  }
  return SCIENTIFIC_ACTIVITIES_META.map((m) => {
    const found = map.get(m.key);
    return {
      key: m.key,
      enabled: !!found?.enabled,
      count: found?.count ?? 0,
      notes: found?.notes || "",
    };
  });
};

export const normalizeApplication = (raw: any = {}): Application => ({
  _id: raw._id,
  awardId: raw.awardId?._id || raw.awardId || null,
  award:
    (typeof raw.awardId === "object" ? raw.awardId : null) ||
    raw.award ||
    null,
  applicantId: raw.applicantId?._id || raw.applicantId || null,
  applicant: typeof raw.applicantId === "object" ? raw.applicantId : null,
  personalData: normalizePersonalData(
    raw.personalData ||
      (typeof raw.applicantId === "object" ? raw.applicantId : {})
  ),
  scientificActivities: normalizeActivities(raw.scientificActivities),
  judgmentIds: (raw.judgmentIds || []).map((j: any) => j?._id || j),
  referenceCode: raw.referenceCode || null,
  status: raw.status || APPLICATION_STATUS.DRAFT,
  statusReason: raw.statusReason || null,
  internationalResearchEvaluation: normalizeEvaluation(
    raw.internationalResearchEvaluation
  ),
  attachments: raw.attachments || [],
  createdAt: raw.createdAt,
  updatedAt: raw.updatedAt,
});

/* ============================================================
   FormData Builder
============================================================ */
export const buildApplicationFormData = (params: {
  application: Application;
  newFiles?: NewFilesMap;
  generalFiles?: Partial<Record<keyof GeneralAttachments, File | null>>;
  removedAttachments?: RemovedAttachmentsMap;
}): FormData => {
  const {
    application,
    newFiles = {},
    generalFiles = {},
    removedAttachments = {},
  } = params;
  const fd = new FormData();

  if (application.awardId) fd.append("awardId", application.awardId);
  if (application.status) fd.append("status", application.status);

  const { journals } = application.internationalResearchEvaluation;

  journals.forEach((j, idx) => {
    const p = `internationalResearchEvaluation[${idx}]`;

    fd.append(`${p}[journalTitle]`, j.journalTitle ?? "");
    fd.append(`${p}[journalUrl]`, j.journalUrl ?? "");
    fd.append(`${p}[isDrafted]`, String(!!j.isDrafted));
    fd.append(
      `${p}[wosClassification][active]`,
      String(!!j.wosClassification?.active)
    );
    if (j.wosClassification?.active && j.wosClassification.wosQuartile)
      fd.append(
        `${p}[wosClassification][wosQuartile]`,
        j.wosClassification.wosQuartile
      );
    fd.append(
      `${p}[scopusClassification][active]`,
      String(!!j.scopusClassification?.active)
    );
    if (j.scopusClassification?.active && j.scopusClassification.scopusQuartile)
      fd.append(
        `${p}[scopusClassification][scopusQuartile]`,
        j.scopusClassification.scopusQuartile
      );
    if (j.journalRole) fd.append(`${p}[journalRole]`, j.journalRole);
    if (j.impactFactor != null)
      fd.append(`${p}[impactFactor]`, String(j.impactFactor));

    fd.append(`${p}[researchTitle]`, j.researchTitle ?? "");
    fd.append(`${p}[researchUrl]`, j.researchUrl ?? "");
    (j.researchAuthors || []).forEach((a, ai) => {
      if (a) fd.append(`${p}[researchAuthors][${ai}]`, a);
    });
    if (j.publishDate) fd.append(`${p}[publishDate]`, j.publishDate);
    if (j.journalId) fd.append(`${p}[journalId]`, j.journalId);
    if (j.pageCountFrom !== "")
      fd.append(`${p}[pageCountFrom]`, String(j.pageCountFrom));
    if (j.pageCountTo !== "")
      fd.append(`${p}[pageCountTo]`, String(j.pageCountTo));
    if (j.DOIFactor) fd.append(`${p}[DOIFactor]`, j.DOIFactor);

    const f = j.financialDetails || createBlankFinancialDetails();
    fd.append(
      `${p}[financialDetails][isPaidByApplicant]`,
      String(!!f.isPaidByApplicant)
    );
    if (f.isPaidByApplicant) {
      const pay = f.payment;
      const fp = `${p}[financialDetails][payment]`;
      if (pay.valueNumber != null)
        fd.append(`${fp}[valueNumber]`, String(pay.valueNumber));
      if (pay.valueWords) fd.append(`${fp}[valueWords]`, pay.valueWords);
      if (pay.currency) fd.append(`${fp}[currency]`, pay.currency);
      if (pay.date) fd.append(`${fp}[date]`, pay.date);
      if (pay.name) fd.append(`${fp}[name]`, pay.name);
      if (pay.receiptNumber) fd.append(`${fp}[receiptNumber]`, pay.receiptNumber);
      if (pay.method) fd.append(`${fp}[method]`, pay.method);
    }
  });

  Object.entries(newFiles).forEach(([entryIdx, filesByCat]) => {
    Object.entries(filesByCat).forEach(([category, file]) => {
      if (file instanceof File) fd.append(`add${entryIdx}_${category}`, file);
    });
  });

  Object.entries(removedAttachments).forEach(([entryIdx, categories]) => {
    (categories || []).forEach((category: string) => {
      fd.append(
        `internationalResearchEvaluation[${entryIdx}][attachments][${category}]`,
        "remove"
      );
    });
  });

  return fd;
};

/* ============================================================
   Validators
============================================================ */
export const validateApplication = (
  application: Application,
  options: { requireComplete?: boolean } = {}
): ValidationResult => {
  const { requireComplete = false } = options;
  const errors: Record<string, string> = {};

  if (!application.awardId) errors["awardId"] = "يجب اختيار الجائزة";

  const journals =
    application.internationalResearchEvaluation?.journals || [];
  if (journals.length === 0)
    errors["internationalResearchEvaluation"] =
      "يجب إضافة بحث واحد على الأقل";

  if (requireComplete) {
    journals.forEach((j, idx) => {
      if (!j.journalTitle)
        errors[`entry_${idx}_journalTitle`] = "عنوان المجلة مطلوب";
      if (!j.researchTitle)
        errors[`entry_${idx}_researchTitle`] = "عنوان البحث مطلوب";
      if (!j.researchAuthors?.filter(Boolean).length)
        errors[`entry_${idx}_researchAuthors`] =
          "يجب إضافة مؤلف واحد على الأقل";
    });
  }

  return { valid: Object.keys(errors).length === 0, errors };
};

export const validateFile = (
  file: File | null
): { valid: boolean; error?: string } => {
  if (!file) return { valid: false, error: "لم يتم اختيار ملف" };
  if (file.size > MAX_FILE_SIZE) {
    return {
      valid: false,
      error: `حجم الملف أكبر من ${MAX_FILE_SIZE / 1024 / 1024}MB`,
    };
  }
  if (!ALLOWED_MIME_TYPES.includes(file.type)) {
    return { valid: false, error: "نوع الملف غير مدعوم" };
  }
  return { valid: true };
};

/* ============================================================
   Display Helpers
============================================================ */
export const getStatusLabel = (s: ApplicationStatus): string =>
  APPLICATION_STATUS_LABELS[s] || s;

export const getStatusColor = (s: ApplicationStatus): string =>
  APPLICATION_STATUS_COLORS[s] || "gray";

export const getCategoryLabel = (cat: string): string =>
  CATEGORY_LABELS[cat] || cat;

export const getJournalStatusLabel = (s?: string): string => {
  if (s === "approved") return "مقبول";
  if (s === "rejected") return "مرفوض";
  return "معلّق";
};

export const canEdit = (app?: Application | null): boolean =>
  !!app &&
  [APPLICATION_STATUS.DRAFT, APPLICATION_STATUS.PENDING].includes(app.status);

export const canDeleteApplication = (app?: Application | null): boolean =>
  !!app &&
  [APPLICATION_STATUS.DRAFT, APPLICATION_STATUS.REJECTED].includes(app.status);

export const canDeleteJournalEntry = (app?: Application | null): boolean =>
  canEdit(app);
