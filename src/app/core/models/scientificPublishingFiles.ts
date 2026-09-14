/* ============================================================
   Scientific Publishing - Frontend Model (Angular)
   كل الـ interfaces + constants + normalizers + validators
============================================================ */

/* ============================================================
   Types & Interfaces
============================================================ */
export type ApplicationStatus =
  | "draft"
  | "pending"
  | "under_review"
  | "evaluated"
  | "rejected"
  | "accepted";

export type JournalEntryStatus = "pending" | "approved" | "rejected";

export type AttachmentCategory =
  | "invoiceFile"
  | "confirmationFile"
  | "declarationFile"
  | "journalFile"
  | "certificateFile"
  | "other";

export type Currency = "USD" | "EUR" | "CHF" | "GBP" | "JPY" | "EGP" | "SAR";

export type PaymentMethod = "نقدي" | "تحويل من حساب" | "فيزا";

/* ============================================================
   Interfaces
============================================================ */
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

export interface Attachment {
  id?: string | null;
  url: string;
  fileName: string;
  mimeType: string;
  category: AttachmentCategory;
  uploadedAt?: string | null;
}

export interface JournalEntry {
  _id?: string;
  title: string;
  journalName: string;
  publicationDate: string | null;
  doi: string;
  status: JournalEntryStatus;
  rejectionReason: string | null;
  financialDetails: FinancialDetails;
  attachments: Record<string, string>; // { [category]: url }
}

export interface Application {
  _id?: string;
  awardId: string | null;
  award?: any | null;
  applicantId: string | null;
  applicant?: any | null;
  judgmentIds: string[];
  judgers?: any[];
  referenceCode: string | null;
  status: ApplicationStatus;
  statusReason: string | null;
  internationalResearchEvaluation: JournalEntry[];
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

export const JOURNAL_ENTRY_STATUS = {
  PENDING: "pending" as JournalEntryStatus,
  APPROVED: "approved" as JournalEntryStatus,
  REJECTED: "rejected" as JournalEntryStatus,
};

export const JOURNAL_ENTRY_STATUS_LABELS: Record<JournalEntryStatus, string> = {
  pending: "قيد الانتظار",
  approved: "مقبول",
  rejected: "مرفوض",
};

export const ALLOWED_CATEGORIES: AttachmentCategory[] = [
  "invoiceFile",
  "confirmationFile",
  "declarationFile",
  "journalFile",
  "certificateFile",
  "other",
];

export const CATEGORY_LABELS: Record<AttachmentCategory, string> = {
  invoiceFile: "فاتورة",
  confirmationFile: "إيصال تأكيد",
  declarationFile: "إقرار",
  journalFile: "ملف البحث",
  certificateFile: "شهادة",
  other: "أخرى",
};

export const CURRENCIES: Currency[] = [
  "USD",
  "EUR",
  "CHF",
  "GBP",
  "JPY",
  "EGP",
  "SAR",
];

export const PAYMENT_METHODS: PaymentMethod[] = [
  "نقدي",
  "تحويل من حساب",
  "فيزا",
];

export const MAX_JOURNAL_ENTRIES = 3;
export const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB

export const ALLOWED_MIME_TYPES = [
  "application/pdf",
  "image/jpeg",
  "image/png",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
];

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

export const createBlankAttachment = (): Attachment => ({
  id: null,
  url: "",
  fileName: "",
  mimeType: "",
  category: "other",
  uploadedAt: null,
});

export const createBlankJournalEntry = (): JournalEntry => ({
  _id: undefined,
  title: "",
  journalName: "",
  publicationDate: null,
  doi: "",
  status: JOURNAL_ENTRY_STATUS.PENDING,
  rejectionReason: null,
  financialDetails: createBlankFinancialDetails(),
  attachments: {},
});

export const createBlankApplication = (): Application => ({
  _id: undefined,
  awardId: null,
  applicantId: null,
  judgmentIds: [],
  referenceCode: null,
  status: APPLICATION_STATUS.DRAFT,
  statusReason: null,
  internationalResearchEvaluation: [createBlankJournalEntry()],
});

/* ============================================================
   Normalizers
============================================================ */
export const normalizeFinancialDetails = (
  raw: any = {}
): FinancialDetails => ({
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

export const normalizeJournalEntry = (raw: any = {}): JournalEntry => ({
  _id: raw._id,
  title: raw.title || "",
  journalName: raw.journalName || "",
  publicationDate: raw.publicationDate || null,
  doi: raw.doi || "",
  status: raw.status || JOURNAL_ENTRY_STATUS.PENDING,
  rejectionReason: raw.rejectionReason || null,
  financialDetails: normalizeFinancialDetails(raw.financialDetails),
  attachments: raw.attachments || {},
});

export const normalizeApplication = (raw: any = {}): Application => ({
  _id: raw._id,
  awardId: raw.awardId?._id || raw.awardId || null,
  award: typeof raw.awardId === "object" ? raw.awardId : null,
  applicantId: raw.applicantId?._id || raw.applicantId || null,
  applicant: typeof raw.applicantId === "object" ? raw.applicantId : null,
  judgmentIds: (raw.judgmentIds || []).map((j: any) => j?._id || j),
  judgers: (raw.judgmentIds || []).filter(
    (j: any) => typeof j === "object"
  ),
  referenceCode: raw.referenceCode || null,
  status: raw.status || APPLICATION_STATUS.DRAFT,
  statusReason: raw.statusReason || null,
  internationalResearchEvaluation: (
    raw.internationalResearchEvaluation || []
  ).map(normalizeJournalEntry),
  createdAt: raw.createdAt,
  updatedAt: raw.updatedAt,
});

/* ============================================================
   FormData Builder
============================================================ */
export const buildApplicationFormData = (params: {
  application: Application;
  newFiles?: NewFilesMap;
  removedAttachments?: RemovedAttachmentsMap;
}): FormData => {
  const { application, newFiles = {}, removedAttachments = {} } = params;
  const fd = new FormData();

  if (application.awardId) fd.append("awardId", application.awardId);
  if (application.status) fd.append("status", application.status);

  const entries = application.internationalResearchEvaluation.map(
    (entry, idx) => {
      const entryAttachments: Record<string, string> = {};
      const removed = removedAttachments[idx] || [];
      for (const cat of removed) entryAttachments[cat] = "remove";

      return {
        ...(entry._id ? { _id: entry._id } : {}),
        title: entry.title,
        journalName: entry.journalName,
        publicationDate: entry.publicationDate,
        doi: entry.doi,
        financialDetails: entry.financialDetails,
        ...(Object.keys(entryAttachments).length
          ? { attachments: entryAttachments }
          : {}),
      };
    }
  );

  fd.append("internationalResearchEvaluation", JSON.stringify(entries));

  Object.entries(newFiles).forEach(([entryIdx, filesByCat]) => {
    Object.entries(filesByCat).forEach(([category, file]) => {
      if (file instanceof File) {
        fd.append(`files[${entryIdx}][${category}]`, file);
      }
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

  const entries = application.internationalResearchEvaluation || [];
  if (entries.length === 0) {
    errors["internationalResearchEvaluation"] = "يجب إضافة بحث واحد على الأقل";
  } else if (entries.length > MAX_JOURNAL_ENTRIES) {
    errors[
      "internationalResearchEvaluation"
    ] = `لا يمكن إضافة أكثر من ${MAX_JOURNAL_ENTRIES} أبحاث`;
  }

  if (requireComplete) {
    entries.forEach((entry, idx) => {
      if (!entry.title) errors[`entry_${idx}_title`] = "عنوان البحث مطلوب";
      if (!entry.journalName)
        errors[`entry_${idx}_journalName`] = "اسم المجلة مطلوب";

      const fd = entry.financialDetails;
      if (fd?.isPaidByApplicant) {
        const p = fd.payment;
        if (p.valueNumber == null || !p.currency || !p.method || !p.date) {
          errors[`entry_${idx}_payment`] = "بيانات الدفع غير مكتملة";
        }
      }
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
   Permission Helpers
============================================================ */
export const canEdit = (application?: Application | null): boolean =>
  !!application &&
  [APPLICATION_STATUS.DRAFT, APPLICATION_STATUS.PENDING].includes(
    application.status
  );

export const canSubmitAsPending = (application?: Application | null): boolean =>
  application?.status === APPLICATION_STATUS.DRAFT;

export const canDeleteJournalEntry = (
  application?: Application | null
): boolean => canEdit(application);

export const canDeleteApplication = (
  application?: Application | null
): boolean =>
  !!application &&
  [APPLICATION_STATUS.DRAFT, APPLICATION_STATUS.REJECTED].includes(
    application.status
  );

/* ============================================================
   Display Helpers
============================================================ */
export const getStatusLabel = (status: ApplicationStatus): string =>
  APPLICATION_STATUS_LABELS[status] || status;

export const getStatusColor = (status: ApplicationStatus): string =>
  APPLICATION_STATUS_COLORS[status] || "gray";

export const getCategoryLabel = (cat: string): string =>
  CATEGORY_LABELS[cat as AttachmentCategory] || cat;

export const getJournalStatusLabel = (status: JournalEntryStatus): string =>
  JOURNAL_ENTRY_STATUS_LABELS[status] || status;
