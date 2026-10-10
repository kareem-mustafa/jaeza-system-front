/* ============================================================
   Scientific Publishing - Model (مطابق 100% للباك)
============================================================ */

/* ============================================================
   Types
============================================================ */

/**
 * ✅ مطابق لـ `back-end/utils/applicationStatus.js` (مصدر الحقيقة الوحيد)
 * draft | pending | under_review | evaluated | grievance | finished
 */
export type ApplicationStatus =
  | 'draft'
  | 'pending'
  | 'under_review'
  | 'evaluated'
  | 'grievance'
  | 'finished';

export type JournalEntryStatus = 'pending' | 'approved' | 'rejected';

export type WosQuartile = 'q1' | 'q2' | 'q3' | 'q4';
export type ScopusQuartile = 'q1' | 'q2' | 'q3' | 'q4';

export type JournalRole = 'باحث اول' | 'باحث مراسل' | 'باحث مشارك' | 'غير ذلك';

/**
 * ✅ مطابق لـ ALLOWED_CATEGORIES في Attachment model في الباك
 */
export type AttachmentCategory =
  | 'invoiceFile'
  | 'confirmationFile'
  | 'declarationFile';

export type Currency = 'USD' | 'EUR' | 'CHF' | 'GBP' | 'JPY' | 'EGP' | 'SAR';
export type PaymentMethod = 'نقدي' | 'تحويل من حساب' | 'فيزا';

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
  journalRole: JournalRole | '';
  impactFactor: number | null;
  researchTitle: string;
  researchUrl: string;
  researchAuthors: string[];
  publishDate: string | null;
  journal_ISSN: string;
  status?: JournalEntryStatus | string;
  reviewReason?: string;
  rejectionReason?: string | null;
  /**
   * ✅ أثناء الاعتراض: النتيجة الجديدة بتتخزن هنا لحد الخروج من الاعتراض
   * (`back-end/controller/scientificPublishing/application.js:1290-1300`)
   * الحالة الفعّالة = statusAfterGrievance ?? status
   */
  statusAfterGrievance?: string | null;
  rejectionReasonAfterGrievance?: string | null;
  pageCountFrom: string;
  pageCountTo: string;
  DOIFactor: string;
  financialDetails: FinancialDetails;

  /** المرفقات كـ map { category: url } */
  attachments?: Record<string, string>;
}

/**
 * ✅ الباك بيتوقع internationalResearchEvaluation كـ array مباشرة
 * (مش object فيه journals)
 */
export type InternationalResearchEvaluation = JournalEntry[];

/* ---------- مرفقات من السيرفر ---------- */

export interface ServerAttachment {
  _id: string;
  originalName: string;
  url: string;
  mimeType: string;
  category: string;
  applicationId?: string;
  journalEntryId?: string;
  entryIndex?: number;
  createdAt?: string;
  updatedAt?: string;
}

/**
 * ✅ Application مطابق للباك
 * ملاحظة: personalData و scientificActivities
 *          مش موجودين في الباك Schema
 */
export interface Application {
  _id?: string;
  awardId: string | null;
  award?: any | null;
  applicantId: string | null;
  applicant?: any | null;
  judgmentIds: string[];
  referenceCode: string | null;
  status: ApplicationStatus;
  statusReason: string | null;
  /** أثناء الاعتراض: الحالة قبل دخوله (`back-end/models/.../Application.js:63`) */
  statusBeforeGrievance?: ApplicationStatus | null;
  grievanceReason?: string | null;
  grievanceAt?: string | null;
  /** الحالة الفعّالة كما يحسبها الباك ويرسلها في الاستجابات */
  effectiveStatus?: ApplicationStatus;
  internationalResearchEvaluation: InternationalResearchEvaluation;
  attachments?: ServerAttachment[];
  createdAt?: string;
  updatedAt?: string;
}

/* ---------- Maps للـ FormData ---------- */

/**
 * خريطة الملفات الجديدة
 * key = entry index
 * value = { category: File }
 */
export interface NewFilesMap {
  [entryIdx: number]: { [category: string]: File };
}

/**
 * خريطة المرفقات اللي هيتم حذفها
 * key = entry index
 * value = array of categories
 */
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
  DRAFT: 'draft' as ApplicationStatus,
  PENDING: 'pending' as ApplicationStatus,
  UNDER_REVIEW: 'under_review' as ApplicationStatus,
  EVALUATED: 'evaluated' as ApplicationStatus,
  GRIEVANCE: 'grievance' as ApplicationStatus,
  FINISHED: 'finished' as ApplicationStatus,
};

/** ✅ مطابق لـ STATUS_LABELS في `back-end/utils/applicationStatus.js` */
export const APPLICATION_STATUS_LABELS: Record<ApplicationStatus, string> = {
  draft: 'مسودة',
  pending: 'معلّق',
  under_review: 'قيد المراجعة',
  evaluated: 'تم التقييم',
  grievance: 'قيد اعتراض',
  finished: 'مُنجز',
};

export const APPLICATION_STATUS_COLORS: Record<ApplicationStatus, string> = {
  draft: 'gray',
  pending: 'yellow',
  under_review: 'blue',
  evaluated: 'purple',
  grievance: 'orange',
  finished: 'green',
};

/**
 * ✅ قاعدة تغيير الحالة في الباك
 *    (`back-end/controller/scientificPublishing/application.js:1366-1367`):
 *    أي حد ليه صلاحية تغيير الحالة يقدر ينقل الطلب من أي حالة لأي حالة
 *    عاديًا — ما عدا "مسودة".
 *    القيود المطبقة فعليًا:
 *    - الهدف "مسودة" → مرفوض (`CANNOT_SET_DRAFT`)
 *    - المصدر "مسودة" (الطلب لسه ما اتسلّمش) → مرفوض (`CANNOT_CHANGE_UNSUBMITTED`)
 *    - الانتقال لنفس الحالة → مرفوض
 *    (جدول `APPLICATION_TRANSITIONS` الخطّي اتشال من الباك ومن هنا.)
 */

/**
 * الحالات المسموحة نقل الطلب ليها من `from` عبر `PATCH /:id/status`.
 * - الطلب لسه مسودة (أو الحالة مجهولة) → [] (الزر بيختفي).
 * - غير كده → كل الحالات ما عدا "مسودة" والحالة الحالية نفسها.
 */
export function allowedStatusTransitionsFrom(
  from: ApplicationStatus | null | undefined,
): ApplicationStatus[] {
  if (!from || from === APPLICATION_STATUS.DRAFT) return [];
  return (Object.values(APPLICATION_STATUS) as ApplicationStatus[]).filter(
    (status) => status !== APPLICATION_STATUS.DRAFT && status !== from,
  );
}

export const JOURNAL_ENTRY_STATUS_LABELS: Record<JournalEntryStatus, string> = {
  pending: 'معلّق',
  approved: 'مقبول',
  rejected: 'مرفوض',
};

/* ============================================================
   Financial Categories
============================================================ */

export const FINANCIAL_CATEGORIES = [
  'invoiceFile',
  'confirmationFile',
  'declarationFile',
] as const;

export type FinancialCategory = (typeof FINANCIAL_CATEGORIES)[number];

export const FINANCIAL_CATEGORY_LABELS: Record<FinancialCategory, string> = {
  invoiceFile: 'الفاتورة',
  confirmationFile: 'تأكيد الفاتورة',
  declarationFile: 'الإقرار',
};

export const FINANCIAL_CATEGORY_ICONS: Record<FinancialCategory, string> = {
  invoiceFile: 'fa-solid fa-file-invoice-dollar',
  confirmationFile: 'fa-solid fa-file-circle-check',
  declarationFile: 'fa-solid fa-file-signature',
};

export const DECLARATION_TEMPLATE_URL = 'assets/قرار_عدم_السداد.pdf';

export const isFinancialCategory = (cat: string): boolean =>
  FINANCIAL_CATEGORIES.includes(cat as FinancialCategory);

/**
 * ✅ مطابق لـ ALLOWED_CATEGORIES في Attachment model
 */
export const ALLOWED_CATEGORIES: AttachmentCategory[] = [
  'invoiceFile',
  'confirmationFile',
  'declarationFile',
];

export const CATEGORY_LABELS: Record<string, string> = {
  invoiceFile: 'فاتورة',
  confirmationFile: 'إيصال تأكيد',
  declarationFile: 'إقرار',
};

export const CURRENCIES: Currency[] = [
  'USD',
  'EUR',
  'CHF',
  'GBP',
  'JPY',
  'EGP',
  'SAR',
];
export const PAYMENT_METHODS: PaymentMethod[] = [
  'نقدي',
  'تحويل من حساب',
  'فيزا',
];

export const WOS_QUARTILES: WosQuartile[] = ['q1', 'q2', 'q3', 'q4'];
export const SCOPUS_QUARTILES: ScopusQuartile[] = ['q1', 'q2', 'q3', 'q4'];

export const JOURNAL_ROLES: JournalRole[] = [
  'باحث اول',
  'باحث مراسل',
  'غير ذلك',
];

export const MAX_JOURNAL_ENTRIES = 3;
export const MAX_FILE_SIZE = 10 * 1024 * 1024;
export const ALLOWED_MIME_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
];

/* ============================================================
   Factories
============================================================ */

export const createBlankPayment = (): Payment => ({
  valueNumber: null,
  valueWords: '',
  currency: 'EGP',
  date: null,
  name: '',
  receiptNumber: '',
  method: 'نقدي',
});

export const createBlankFinancialDetails = (): FinancialDetails => ({
  isPaidByApplicant: false,
  payment: createBlankPayment(),
});

export const createBlankJournalEntry = (): JournalEntry => ({
  _id: undefined,
  journalTitle: '',
  journalUrl: '',
  isDrafted: false,
  wosClassification: { active: false, wosQuartile: null },
  scopusClassification: { active: false, scopusQuartile: null },
  journalRole: '',
  impactFactor: null,
  researchTitle: '',
  researchUrl: '',
  researchAuthors: [''],
  publishDate: null,
  journal_ISSN: '',
  pageCountFrom: '',
  pageCountTo: '',
  DOIFactor: '',
  financialDetails: createBlankFinancialDetails(),
});

/** ✅ الباك بيتوقع array مباشرة */
export const createBlankEvaluation = (): InternationalResearchEvaluation => [
  createBlankJournalEntry(),
];

export const createBlankApplication = (): Application => ({
  _id: undefined,
  awardId: null,
  applicantId: null,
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
    valueWords: raw.payment?.valueWords || '',
    currency: raw.payment?.currency || 'EGP',
    date: raw.payment?.date || null,
    name: raw.payment?.name || '',
    receiptNumber: raw.payment?.receiptNumber || '',
    method: raw.payment?.method || 'نقدي',
  },
});

export const normalizeJournalEntry = (raw: any = {}): JournalEntry => {
  let authors: string[] = [];
  if (Array.isArray(raw.researchAuthors)) {
    authors = raw.researchAuthors.filter(Boolean);
  } else if (
    typeof raw.researchAuthors === 'string' &&
    raw.researchAuthors.trim()
  ) {
    authors = [raw.researchAuthors];
  }

  // ✅ attachments دايمًا object { category: url }
  let attObj: Record<string, string> = {};
  if (raw.attachments instanceof Map) {
    attObj = Object.fromEntries(raw.attachments);
  } else if (
    raw.attachments &&
    typeof raw.attachments === 'object' &&
    !Array.isArray(raw.attachments)
  ) {
    attObj = { ...raw.attachments };
  }

  return {
    _id: raw._id,
    journalTitle: raw.journalTitle || '',
    journalUrl: raw.journalUrl || '',
    isDrafted: !!raw.isDrafted,
    wosClassification: {
      active: !!raw.wosClassification?.active,
      wosQuartile: raw.wosClassification?.wosQuartile || null,
    },
    scopusClassification: {
      active: !!raw.scopusClassification?.active,
      scopusQuartile: raw.scopusClassification?.scopusQuartile || null,
    },
    journalRole: raw.journalRole || '',
    impactFactor: raw.impactFactor ?? null,
    researchTitle: raw.researchTitle || '',
    researchUrl: raw.researchUrl || '',
    researchAuthors: authors.length ? authors : [''],
    publishDate: raw.publishDate || null,
    journal_ISSN: raw.journal_ISSN || '',
    status: raw.status || 'pending',
    reviewReason: raw.rejectionReason || raw.reviewReason || '',
    rejectionReason: raw.rejectionReason || null,
    statusAfterGrievance: raw.statusAfterGrievance || null,
    rejectionReasonAfterGrievance: raw.rejectionReasonAfterGrievance || null,
    pageCountFrom: raw.pageCountFrom ?? '',
    pageCountTo: raw.pageCountTo ?? '',
    DOIFactor: raw.DOIFactor || '',
    financialDetails: normalizeFinancialDetails(raw.financialDetails),
    attachments: attObj,
  };
};

/**
 * ✅ الباك بيرجع array مباشرة في internationalResearchEvaluation
 */
export const normalizeEvaluation = (
  raw: any,
): InternationalResearchEvaluation => {
  if (Array.isArray(raw)) {
    return raw.map(normalizeJournalEntry);
  }
  // توافق مع شكل قديم (object فيه journals)
  if (raw && Array.isArray(raw.journals)) {
    return raw.journals.map(normalizeJournalEntry);
  }
  return [];
};

export const normalizeApplication = (raw: any = {}): Application => ({
  _id: raw._id,
  awardId: raw.awardId?._id || raw.awardId || null,
  award: typeof raw.awardId === 'object' ? raw.awardId : null,
  applicantId: raw.applicantId?._id || raw.applicantId || null,
  applicant: typeof raw.applicantId === 'object' ? raw.applicantId : null,
  judgmentIds: (raw.judgmentIds || []).map((j: any) => j?._id || j),
  referenceCode: raw.referenceCode || null,
  status: raw.status || APPLICATION_STATUS.DRAFT,
  statusReason: raw.statusReason || null,
  statusBeforeGrievance: raw.statusBeforeGrievance || null,
  grievanceReason: raw.grievanceReason || null,
  grievanceAt: raw.grievanceAt || null,
  effectiveStatus: raw.effectiveStatus || raw.status || undefined,
  internationalResearchEvaluation: normalizeEvaluation(
    raw.internationalResearchEvaluation,
  ),
  attachments: raw.attachments || [],
  createdAt: raw.createdAt,
  updatedAt: raw.updatedAt,
});

/* ============================================================
   FormData Builder — مطابق لـ parseFormDataBody في الباك
============================================================ */

export const buildApplicationFormData = (params: {
  application: Application;
  newFiles?: NewFilesMap;
  removedAttachments?: RemovedAttachmentsMap;
}): FormData => {
  const { application, newFiles = {}, removedAttachments = {} } = params;

  const fd = new FormData();

  if (application.awardId) {
    fd.append('awardId', application.awardId);
  }

  if (application.status) {
    fd.append('status', application.status);
  }

  // ✅ الباك بيتوقع internationalResearchEvaluation كـ array
  const journals = application.internationalResearchEvaluation || [];

  journals.forEach((j, idx) => {
    const p = `internationalResearchEvaluation[${idx}]`;

    fd.append(`${p}[journalTitle]`, j.journalTitle ?? '');
    fd.append(`${p}[journalUrl]`, j.journalUrl ?? '');
    fd.append(`${p}[isDrafted]`, String(!!j.isDrafted));

    fd.append(
      `${p}[wosClassification][active]`,
      String(!!j.wosClassification?.active),
    );
    if (j.wosClassification?.active && j.wosClassification.wosQuartile) {
      fd.append(
        `${p}[wosClassification][wosQuartile]`,
        j.wosClassification.wosQuartile,
      );
    }

    fd.append(
      `${p}[scopusClassification][active]`,
      String(!!j.scopusClassification?.active),
    );
    if (
      j.scopusClassification?.active &&
      j.scopusClassification.scopusQuartile
    ) {
      fd.append(
        `${p}[scopusClassification][scopusQuartile]`,
        j.scopusClassification.scopusQuartile,
      );
    }

    if (j.journalRole) fd.append(`${p}[journalRole]`, j.journalRole);
    if (j.impactFactor != null) {
      fd.append(`${p}[impactFactor]`, String(j.impactFactor));
    }

    fd.append(`${p}[researchTitle]`, j.researchTitle ?? '');
    fd.append(`${p}[researchUrl]`, j.researchUrl ?? '');

    (j.researchAuthors || []).forEach((a, ai) => {
      if (a) fd.append(`${p}[researchAuthors][${ai}]`, a);
    });

    if (j.publishDate) fd.append(`${p}[publishDate]`, j.publishDate);
    if (j.journal_ISSN) fd.append(`${p}[journal_ISSN]`, j.journal_ISSN);

    if (j.pageCountFrom !== '') {
      fd.append(`${p}[pageCountFrom]`, String(j.pageCountFrom));
    }
    if (j.pageCountTo !== '') {
      fd.append(`${p}[pageCountTo]`, String(j.pageCountTo));
    }
    if (j.DOIFactor) fd.append(`${p}[DOIFactor]`, j.DOIFactor);

    // ============================================================
    // ✅ FinancialDetails — نبعت payment دايمًا لو فيه بيانات فعلية
    // ============================================================
    const f = j.financialDetails || createBlankFinancialDetails();

    fd.append(
      `${p}[financialDetails][isPaidByApplicant]`,
      String(!!f.isPaidByApplicant),
    );

    // ✅ نبعت payment دايمًا (مش مشروط بـ isPaidByApplicant)
    const pay = f.payment;
    if (pay) {
      const fp = `${p}[financialDetails][payment]`;

      if (pay.valueNumber != null) {
        fd.append(`${fp}[valueNumber]`, String(pay.valueNumber));
      }

      // ⚠️ الحقول دي بتتبعت **دايمًا** حتى لو فاضية.
      // الباك بيقول عنها `z.string()` (مش optional)، فلو ما بعتهاش
      // كان بيرد: "Invalid input: expected string, received undefined"
      // وده كان بيمنع المستخدم يقدّم الطلب أصلاً لو سايبها فاضية.
      fd.append(`${fp}[valueWords]`, (pay.valueWords ?? '').trim());
      fd.append(`${fp}[name]`, (pay.name ?? '').trim());
      fd.append(`${fp}[receiptNumber]`, (pay.receiptNumber ?? '').trim());

      if (pay.currency) {
        fd.append(`${fp}[currency]`, pay.currency);
      }
      if (pay.date) {
        fd.append(`${fp}[date]`, pay.date);
      }
      if (pay.method) {
        fd.append(`${fp}[method]`, pay.method);
      }
    }
  });

  // ✅ الملفات الجديدة — نفس naming convention اللي groupFilesByEntryIndex بيفهمه
  Object.entries(newFiles).forEach(([entryIdx, filesByCat]) => {
    Object.entries(filesByCat).forEach(([category, file]) => {
      if (file instanceof File) {
        fd.append(`add${entryIdx}_${category}`, file);
      }
    });
  });

  // ✅ حذف المرفقات — نفس convention الباك
  Object.entries(removedAttachments).forEach(([entryIdx, categories]) => {
    (categories || []).forEach((category: string) => {
      fd.append(
        `internationalResearchEvaluation[${entryIdx}][attachments][${category}]`,
        'remove',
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
  options: { requireComplete?: boolean } = {},
): ValidationResult => {
  const { requireComplete = false } = options;
  const errors: Record<string, string> = {};

  if (!application.awardId) errors['awardId'] = 'يجب اختيار الجائزة';

  const journals = application.internationalResearchEvaluation || [];
  if (journals.length === 0) {
    errors['internationalResearchEvaluation'] = 'يجب إضافة بحث واحد على الأقل';
  }

  if (requireComplete) {
    journals.forEach((j, idx) => {
      // ⭐ المفتاح لازم يكون `entry-<i>-<field>` بالشرطة، عشان يطابق
      // اللي `errorFor()` في الـHTML بيقراه. كان `entry_<i>_<field>`
      // فالمخططات دي مكانتش بتتعرض خالص.
      if (!j.journalTitle)
        errors[`entry-${idx}-journalTitle`] = 'عنوان المجلة مطلوب';
      if (!j.researchTitle)
        errors[`entry-${idx}-researchTitle`] = 'عنوان البحث مطلوب';
      if (!j.researchAuthors?.filter(Boolean).length)
        errors[`entry-${idx}-researchAuthors`] =
          'يجب إضافة مؤلف واحد على الأقل';
    });
  }

  return { valid: Object.keys(errors).length === 0, errors };
};

export const validateFile = (
  file: File | null,
): { valid: boolean; error?: string } => {
  if (!file) return { valid: false, error: 'لم يتم اختيار ملف' };
  if (file.size > MAX_FILE_SIZE) {
    return {
      valid: false,
      error: `حجم الملف أكبر من ${MAX_FILE_SIZE / 1024 / 1024}MB`,
    };
  }
  if (!ALLOWED_MIME_TYPES.includes(file.type)) {
    return { valid: false, error: 'نوع الملف غير مدعوم' };
  }
  return { valid: true };
};

/* ============================================================
   Display Helpers
============================================================ */

export const getStatusLabel = (s: ApplicationStatus): string =>
  APPLICATION_STATUS_LABELS[s] || s;

export const getStatusColor = (s: ApplicationStatus): string =>
  APPLICATION_STATUS_COLORS[s] || 'gray';

/** نفس نمط CSS القائم: `.status-badge.status-<status>` — لحالات الطلب فقط */
export const getApplicationStatusClass = (s?: string): string =>
  !!s && !!APPLICATION_STATUS_LABELS[s as ApplicationStatus]
    ? `status-${s}`
    : '';

export const getCategoryLabel = (cat: string): string =>
  CATEGORY_LABELS[cat] || cat;

export const getJournalStatusLabel = (s?: string): string => {
  if (s === 'approved') return 'مقبول';
  if (s === 'rejected') return 'مرفوض';
  return 'معلّق';
};

/** الحالات اللي صاحب الطلب يعدّل محتواها منها — مطابق لـ EDITABLE_STATUSES في الباك */
export const canEdit = (app?: Application | null): boolean =>
  !!app &&
  [
    APPLICATION_STATUS.DRAFT,
    APPLICATION_STATUS.PENDING,
    APPLICATION_STATUS.GRIEVANCE,
  ].includes(app.status);

/** الحذف: للمالك الحالة "مسودة" فقط (الباك: application.js:1075-1086) */
export const canDeleteApplication = (app?: Application | null): boolean =>
  !!app && [APPLICATION_STATUS.DRAFT].includes(app.status);

export const canDeleteJournalEntry = (app?: Application | null): boolean =>
  canEdit(app);
