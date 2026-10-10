// application-details.component.ts
import {
  Component,
  OnInit,
  OnDestroy,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
} from '@angular/core';
import {
  FormBuilder,
  AbstractControl,
  FormGroup,
  FormArray,
  Validators,
} from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Subject, takeUntil, finalize, combineLatest, of, forkJoin } from 'rxjs';
import { catchError } from 'rxjs/operators';

import {
  Application,
  ApplicationStatus,
  JournalEntry,
  NewFilesMap,
  RemovedAttachmentsMap,
  getStatusLabel,
  APPLICATION_STATUS,
  APPLICATION_STATUS_LABELS,
  allowedStatusTransitionsFrom,
  ALLOWED_CATEGORIES,
  validateFile,
  WOS_QUARTILES,
  SCOPUS_QUARTILES,
  PAYMENT_METHODS,
} from '../../../core/models/scientificPublishingFiles';
import { ScientificPublishingService } from '../../../core/services/scientific-publishing.service';
import { AuthService } from '../../../core/services/auth.service';
import { FileService } from '../../../core/services/attachment.service';
import { AuthorService } from '../../../core/services/author.service';
import { Author } from '../../../core/models/author';
import {
  displayUrl as toDisplayUrl,
  externalHref as toExternalHref,
} from '../../../core/utils/url-display';
import {
  getComponentErrorMessage,
  isErrorPresentedGlobally,
} from '../../../core/utils/error-presentation';
import { ServerFieldErrorState } from '../../../core/utils/server-field-error-state';
import {
  getEffectiveStatus,
  getEffectiveRejectionReason,
} from '../../../core/utils/effective-status';
import { authorLabel as displayAuthorLabel } from '../../../core/utils/author-display';
import { UserRole } from '../../../core/models/auth';
import { ConfirmationService } from '../../../core/services/confirmation.service';
import { NotificationService } from '../../../core/services/notification.service';
import { AttachmentPreviewService } from '../../../core/services/attachment-preview.service';
import {
  AcademicRefLike,
  academicTitle,
} from '../../../core/models/college-department';

/**
 * الـbackend بيرجّع مسارات متداخلة على شكل
 * `internationalResearchEvaluation.<i>.financialDetails.payment.valueNumber`،
 * بس الـFormArray عندنا بيسمي الـcontrols بشكل مسطح (`paymentValueNumber`).
 * الخريطة دي بتوصّل بين الاسمين.
 */
const JOURNAL_ERROR_PATHS: Record<string, string> = {
  researchTitle: 'researchTitle',
  researchAuthors: 'researchAuthors',
  journalTitle: 'journalTitle',
  isPaidByApplicant: 'financialDetails.isPaidByApplicant',
  declarationFile: 'attachments.declarationFile',
  paymentValueNumber: 'financialDetails.payment.valueNumber',
  paymentValueWords: 'financialDetails.payment.valueWords',
  paymentCurrency: 'financialDetails.payment.currency',
  paymentMethod: 'financialDetails.payment.method',
  paymentDate: 'financialDetails.payment.date',
  paymentName: 'financialDetails.payment.name',
  paymentReceiptNumber: 'financialDetails.payment.receiptNumber',
};

/** نفس الخريطة معكوسة: مسار الـbackend → اسم الـcontrol */
const JOURNAL_CONTROL_BY_PATH: Record<string, string> = Object.entries(
  JOURNAL_ERROR_PATHS,
).reduce(
  (acc, [control, path]) => ({ ...acc, [path]: control }),
  {} as Record<string, string>,
);

const JOURNAL_PATH_PREFIX = 'internationalResearchEvaluation';

type PageMode = 'view' | 'judges' | 'status';

export interface JudgeOption {
  _id: string;
  fullName: string;
  email: string;
  college?: AcademicRefLike;
  department?: AcademicRefLike;
  isUnknown?: boolean;
}

interface EditFilePreview {
  url: string;
  name: string;
  isNew: boolean;
  _id?: string;
  category?: string;
  mimeType?: string;
  size?: number;
  /**
   * ✅ الـBlob الأصلي (الملفات الجديدة بس).
   * بنحتفظ بيه عشان نقدر نعمل Object URL **مستقل** للمعاينة،
   * من غير ما نتصادم مع الـURL اللي بتستخدمه شبكة التعديل
   * (اللي بيتعمل لها revoke لما الملف يتشال).
   */
  blob?: Blob;
}

const EDIT_ATTACHMENT_MIME_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
];

export interface EnrichedApplicant {
  _id?: string;
  fullName?: string;
  email?: string;
  phoneNumber?: string;
  nationalId?: string;
  college?: AcademicRefLike;
  department?: AcademicRefLike;
}

export type JournalEntryStatus = 'pending' | 'approved' | 'rejected';

@Component({
  selector: 'app-application-details',
  templateUrl: './application-details.component.html',
  styleUrls: ['./application-details.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ApplicationDetailsComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();

  /** يتحطّ في الـtemplate لعرض عنوان الكلية/القسم من الـref */
  readonly academicTitle = academicTitle;

  /** عرض الروابط (رابط البحث/المجلة) بالعربي زي ما هي */
  readonly displayUrl = toDisplayUrl;
  readonly externalHref = toExternalHref;

  // ============ Data ============
  application: Application | null = null;
  applicationId: string | null = null;

  // ============ ✅ Role / Mode ============
  /**
   * نفس الـComponent بيتشارك بين كل الأدوار، والفرق بيتم من الـRole:
   *   admin / supervisor → كل الصلاحيات (زي الأول)
   *   judge              → Reviewer Mode (تحكيم الأبحاث فقط)
   */
  currentRole: UserRole | null = null;

  /** وضع التحكيم — المحكّم مش مشرف ولا أدمن */
  get isReviewerMode(): boolean {
    return this.currentRole === 'judge';
  }

  /** إدارة المحكّمين متاحة للمدير والمشرف فقط */
  get canManageReviewers(): boolean {
    return this.currentRole === 'admin' || this.currentRole === 'supervisor';
  }

  /**
   * ✅ التقارير (عرض التقرير / إنشاء تقرير PDF) — متاحة لكل الأدوار
   *    اللي بتشتغل على الطلب (الأدمن والمشرف والمحكّم).
   */
  get canViewReports(): boolean {
    return true;
  }

  /**
   * ✅ تغيير حالة الطلب متاح لكل الأدوار (admin / supervisor / judge)
   *    القاعدة: من أي حالة لأي حالة — ما عدا "مسودة"
   *    (نفس قاعدة الباك `application.js:1366-1367`).
   *    لو الطلب لسه مسودة → مافيش انتقال مسموح والمودال بيختفي.
   */
  get canChangeApplicationStatus(): boolean {
    if (!this.application) return true;
    return this.availableStatusOptions.length > 0;
  }

  /**
   * الحالات المسموحة نقل الطلب ليها من الحالة الحالية:
   * كل الحالات ما عدا "مسودة" والحالة الحالية نفسها
   * (مطابق لقاعدة الباك `application.js:1366-1367`).
   */
  private get allowedTargets(): ApplicationStatus[] {
    return allowedStatusTransitionsFrom(this.application?.status);
  }

  /** قائمة الحالات المتاحة في مودال تغيير الحالة (انتقالات من الحالة الحالية) */
  get availableStatusOptions(): Array<{
    value: ApplicationStatus;
    label: string;
  }> {
    const allowed = this.allowedTargets;
    return this.statusOptions.filter((o) => allowed.includes(o.value));
  }

  /** ✅ تحقق: هل الانتقال ده مسموح من الحالة الحالية؟ */
  isStatusChangeAllowed(status: string): boolean {
    return this.allowedTargets.includes(status as ApplicationStatus);
  }

  /**
   * ✅ خيار غير متاح في القائمة (مسودة أو الحالة الحالية نفسها) —
   *    بيظهر في الـ dropdown لكن معطّل (الباك بيرفضهم).
   */
  isStatusOptionDisabled(status: ApplicationStatus): boolean {
    return (
      status === APPLICATION_STATUS.DRAFT ||
      status === this.application?.status
    );
  }

  /** نص تنبيه المودال: الحالات المتاحة مفصولة بفاصلة */
  get availableStatusLabelsText(): string {
    const labels = this.availableStatusOptions.map((o) => o.label);
    return labels.length ? labels.join('، ') : 'لا يوجد';
  }

  /** التقارير (عرض التقرير / إنشاء تقرير PDF) — لكل الأدوار */
  get canManageApplication(): boolean {
    return true;
  }

  /** ✅ تعديل الطلب — المحكّم فقط (الأدمن والمشرف مالهميش تعديل) */
  get canEditApplication(): boolean {
    return this.isReviewerMode;
  }

  /** ✅ حذف الطلب — لكل الأدوار */
  get canDeleteApplication(): boolean {
    return true;
  }

  /**
   * ✅ حذف بحث من داخل الطلب — إداري بس
   *    (المحكّم يعدّل البحث ويغيّر حالته، بس ما بيحذفش).
   */
  get canDeleteJournal(): boolean {
    return !this.isReviewerMode;
  }

  /** رابط الرجوع حسب الدور */
  private get backRoute(): string[] {
    return this.isReviewerMode
      ? ['/judge/assigned-applications']
      : ['/admin/applications'];
  }

  enrichedApplicant: EnrichedApplicant | null = null;
  applicantLoading = false;

  // ============ UI State ============
  loading = false;
  error: string | null = null;
  activeTab: 'overview' | 'personal' | 'journals' = 'overview';

  // ============ Judges Modal ============
  showJudgeModal = false;
  judgesList: JudgeOption[] = [];
  selectedJudgeIds: string[] = [];
  judgesLoading = false;
  judgesError: string | null = null;
  private _judgeAssignmentError: string | null = null;

  get judgeAssignmentError(): string | null {
    return this._judgeAssignmentError;
  }

  set judgeAssignmentError(value: string | null) {
    this._judgeAssignmentError = value;
    if (value) {
      this.notificationService.showError(value, value);
    }
  }
  judgeDropdownOpen = false;
  judgeSearchTerm = '';
  savingJudges = false;

  // ============ Status Modal ============
  showStatusModal = false;
  newStatus: ApplicationStatus = 'pending';
  statusReason = '';
  savingStatus = false;

  // ============ Journal Status Modal ============
  showJournalStatusModal = false;
  journalStatusTarget: JournalEntry | null = null;
  journalNewStatus: JournalEntryStatus = 'pending';
  journalStatusReason = '';
  savingJournalStatus = false;

  // ============ Delete Journal ============
  showDeleteJournalConfirm = false;
  journalDeleteTarget: JournalEntry | null = null;
  deletingJournal = false;

  showDeleteConfirm = false;
  deleting = false;

  // ============ Attachment Viewer ============
  attachmentLoading: Record<string, boolean> = {};
  private _attachmentError: string | null = null;

  get attachmentError(): string | null {
    return this._attachmentError;
  }

  set attachmentError(value: string | null) {
    this._attachmentError = value;
    if (value) {
      this.notificationService.showError(value, value);
    }
  }

  // ============ PDF Report ============
  reportLoading = false;
  reportViewLoading = false;

  // ============ ✅ Edit Modal (شامل) ============
  showEditModal = false;
  editForm!: FormGroup;
  savingEdit = false;
  private _editErrorMessage: string | null = null;

  get editErrorMessage(): string | null {
    return this._editErrorMessage;
  }

  set editErrorMessage(value: string | null) {
    this._editErrorMessage = value;
    if (value) {
      this.notificationService.showError(value, value);
    }
  }

  readonly serverErrors = new ServerFieldErrorState();
  expandedJournalIndex: number | null = 0;

  // ============ Editable Attachments ============
  editNewFiles: NewFilesMap = {};
  editRemovedAttachments: RemovedAttachmentsMap = {};
  editFilePreviews: Record<number, Record<string, EditFilePreview>> = {};

  // ============ Authors dropdown (للمؤلفين في مودال التعديل) ============
  /** مؤلفات المتقدّم صاحب الطلب — بتتحمّل من GET /api/authors?owner= */
  authorsList: Author[] = [];
  authorsLoading = false;
  /** اتحمّلت لـصاحب الطلب ده قبل كده؟ (عشان مانعيدش الجلب) */
  private authorsRequestedFor: string | null = null;
  /** توكن عشان الرد القديم ما يبقاش يكتب فوق قائمة جديدة */
  private authorsToken = 0;

  // ============ Options ============
  readonly statusOptions: Array<{ value: ApplicationStatus; label: string }> = [
    { value: 'draft', label: APPLICATION_STATUS_LABELS.draft },
    { value: 'pending', label: APPLICATION_STATUS_LABELS.pending },
    { value: 'under_review', label: APPLICATION_STATUS_LABELS.under_review },
    { value: 'evaluated', label: APPLICATION_STATUS_LABELS.evaluated },
    { value: 'grievance', label: APPLICATION_STATUS_LABELS.grievance },
    { value: 'finished', label: APPLICATION_STATUS_LABELS.finished },
  ];

  readonly journalStatusOptions: Array<{
    value: JournalEntryStatus;
    label: string;
  }> = [
    { value: 'pending', label: 'معلّق' },
    { value: 'approved', label: 'مقبول' },
    { value: 'rejected', label: 'مرفوض' },
  ];

  // ✅ Dropdown options لمودال التعديل
  readonly wosQuartiles = WOS_QUARTILES;
  readonly scopusQuartiles = SCOPUS_QUARTILES;
  readonly paymentMethods = PAYMENT_METHODS;
  readonly journalRoleOptions: readonly string[] = [
    'باحث اول',
    'باحث مراسل',
    'غير ذلك',
  ];

  readonly editAttachmentCategories = ALLOWED_CATEGORIES;

  readonly editAttachmentIcons: Record<string, string> = {
    invoiceFile: 'fa-solid fa-file-invoice-dollar',
    confirmationFile: 'fa-solid fa-file-circle-check',
    declarationFile: 'fa-solid fa-file-signature',
  };

  readonly tabs = [
    { key: 'overview', label: 'نظرة عامة', icon: 'fa-solid fa-chart-pie' },
    { key: 'personal', label: 'البيانات الشخصية', icon: 'fa-solid fa-user' },
    {
      key: 'journals',
      label: 'الأبحاث والمجلات',
      icon: 'fa-solid fa-book-open',
    },
  ] as const;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private service: ScientificPublishingService,
    private auth: AuthService,
    private fileService: FileService,
    private cdr: ChangeDetectorRef,
    private fb: FormBuilder,
    private confirmationService: ConfirmationService,
    private notificationService: NotificationService,
    private previewService: AttachmentPreviewService,
    private authorService: AuthorService,
  ) {
    this.initEditForm();
  }

  ngOnInit(): void {
    // ✅ قراءة الدور الحالي (snapshot فوري + تحديث لو تغيّر)
    this.currentRole = this.auth.getCurrentUser()?.role ?? null;

    this.auth.currentUser$.pipe(takeUntil(this.destroy$)).subscribe((user) => {
      this.currentRole = user?.role ?? null;
      this.cdr.markForCheck();
    });

    // قائمة المؤلفين (بتوع المتقدّم) بتتحمّل بعد ما نجيب الطلب
    // → شوف `loadApplication`

    combineLatest([this.route.paramMap, this.route.queryParamMap])
      .pipe(takeUntil(this.destroy$))
      .subscribe(([params, query]) => {
        const id = params.get('id');

        if (id && id !== this.applicationId) {
          this.applicationId = id;
          this.loadApplication();
        } else if (!id) {
          this.error = 'معرّف الطلب غير موجود';
        }

        const mode = (query.get('mode') as PageMode) || 'view';
        this.applyMode(mode);
      });

    // ✅ قائمة المحكّمين College/Admin only — المحكّم مش محتاجها
    if (this.canManageReviewers) {
      this.loadJudgesList();
    }
  }

  ngOnDestroy(): void {
    this.clearEditAttachments();
    this.destroy$.next();
    this.destroy$.complete();
  }

  /* =========================================================
     Mode handling
  ========================================================= */
  private applyMode(mode: PageMode): void {
    this.showJudgeModal = false;
    this.showStatusModal = false;

    // ✅ وضع التحكيم: مفيش إدارة محكّمين (حالة الطلب مسموحة بحالات محدودة)
    if (this.isReviewerMode && mode === 'judges') {
      this.resetModeInUrl();
      this.cdr.markForCheck();
      return;
    }

    switch (mode) {
      case 'judges':
        this.openJudgeModalInternal();
        break;
      case 'status':
        this.openStatusModalInternal();
        break;
      default:
        break;
    }

    this.cdr.markForCheck();
  }

  private resetModeInUrl(): void {
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { mode: 'view' },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  /* =========================================================
     Load Application
  ========================================================= */
  loadApplication(): void {
    if (!this.applicationId) return;

    this.loading = true;
    this.error = null;

    this.service
      .getApplication(this.applicationId)
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.loading = false;
          this.cdr.markForCheck();
        }),
      )
      .subscribe({
        next: (app: any) => {
          this.application = this.normalizeApplication(app);
          this.extractEnrichedApplicant(app);

          // ✅ مؤلفات صاحب الطلب (لعرض الأسماء بدل الـid + dropdown)
          this.loadAuthors();

          if (this.showJudgeModal) {
            this.selectedJudgeIds = this.extractJudgeIds(app.judgmentIds);
            this.reconcileSelectedJudges();
          }
          if (this.showStatusModal) {
            // ✅ الحالة الحالية مش هدف انتقال — نبدأ من أول خيار مسموح
            this.newStatus = this.availableStatusOptions[0]?.value ?? 'pending';
            this.statusReason = app.statusReason || '';
          }

          this.cdr.markForCheck();
        },
        error: (err) => {
          this.error = getComponentErrorMessage(err, 'فشل تحميل تفاصيل الطلب');
        },
      });
  }

  /* =========================================================
     Normalize Application
  ========================================================= */
  private normalizeApplication(app: any): Application {
    if (!app) return app;

    const normalized: any = { ...app };

    if (!normalized.applicant && app.applicantId) {
      normalized.applicant =
        typeof app.applicantId === 'object'
          ? {
              _id: app.applicantId._id,
              email: app.applicantId.email,
              fullName: app.applicantId.fullName,
              phoneNumber: app.applicantId.phoneNumber,
              NID: app.applicantId.NID,
              college: app.applicantId.college,
              department: app.applicantId.department,
            }
          : { _id: app.applicantId };
    }

    const rawEval = app.internationalResearchEvaluation;
    normalized.internationalResearchEvaluation = Array.isArray(rawEval)
      ? rawEval
      : [];

    normalized.attachments = Array.isArray(app.attachments)
      ? app.attachments
      : [];

    if (!Array.isArray(normalized.judgmentIds)) {
      normalized.judgmentIds = normalized.judgmentIds
        ? [normalized.judgmentIds]
        : [];
    }

    return normalized as Application;
  }

  /* =========================================================
     Extract Enriched Applicant
  ========================================================= */
  private extractEnrichedApplicant(app: any): void {
    const applicantAny = app?.applicantId;

    if (applicantAny && typeof applicantAny === 'object') {
      this.enrichedApplicant = {
        _id: applicantAny._id,
        email: applicantAny.email,
        fullName: applicantAny.fullName,
        phoneNumber: applicantAny.phoneNumber,
        nationalId:
          applicantAny.NID ||
          applicantAny.nationalId ||
          applicantAny.nationalID ||
          applicantAny.nid,
        college: applicantAny.college,
        department: applicantAny.department,
      };

      if (!this.hasFullApplicantData()) {
        this.fetchFullApplicant(this.enrichedApplicant._id!);
      }
    } else if (typeof applicantAny === 'string') {
      this.fetchFullApplicant(applicantAny);
    }
  }

  private hasFullApplicantData(): boolean {
    const a = this.enrichedApplicant;
    return !!(
      a?.fullName &&
      (a?.nationalId || a?.phoneNumber) &&
      a?.college &&
      a?.department
    );
  }

  private fetchFullApplicant(applicantId: string): void {
    this.applicantLoading = true;

    this.auth
      .getUserById(applicantId)
      .pipe(
        takeUntil(this.destroy$),
        catchError(() => of(null)),
        finalize(() => {
          this.applicantLoading = false;
          this.cdr.markForCheck();
        }),
      )
      .subscribe({
        next: (res: any) => {
          const user = res?.user || res?.data || res;
          if (!user) return;

          this.enrichedApplicant = {
            _id: user._id || user.id || applicantId,
            email: user.email || this.enrichedApplicant?.email,
            fullName: user.fullName || this.enrichedApplicant?.fullName,
            phoneNumber:
              user.phoneNumber || this.enrichedApplicant?.phoneNumber,
            nationalId:
              user.NID ||
              user.nationalId ||
              user.nationalID ||
              user.nid ||
              this.enrichedApplicant?.nationalId,
            college: user.college || this.enrichedApplicant?.college,
            department: user.department || this.enrichedApplicant?.department,
          };

          this.cdr.markForCheck();
        },
      });
  }

  refresh(): void {
    this.loadApplication();
  }

  /* =========================================================
     Judges
  ========================================================= */
  loadJudgesList(): void {
    // ✅ إدارة المحكّمين للمدير/المشرف فقط
    if (!this.canManageReviewers) {
      this.judgesList = [];
      this.judgesLoading = false;
      return;
    }

    this.judgesLoading = true;
    this.judgesError = null;

    this.auth
      .getAllUsers(1, 100, 'judge' as UserRole)
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.judgesLoading = false;
          this.cdr.markForCheck();
        }),
      )
      .subscribe({
        next: (res: any) => {
          this.judgesList = (res.users || []).map((u: any) => ({
            _id: u.id || u._id,
            fullName: u.fullName || 'بدون اسم',
            email: u.email,
            college: u.college,
            department: u.department,
            isUnknown: false,
          }));

          this.reconcileSelectedJudges();
        },
        error: (err) => {
          this.judgesError = this.getJudgeAssignmentErrorMessage(err);
        },
      });
  }

  private reconcileSelectedJudges(): void {
    const knownIds = new Set(this.judgesList.map((j) => j._id));
    const additions: JudgeOption[] = [];

    for (const id of this.selectedJudgeIds) {
      if (!knownIds.has(id)) {
        additions.push({
          _id: id,
          fullName: 'محكّم غير معروف',
          email: `ID: ${id}`,
          isUnknown: true,
        });
      }
    }

    if (additions.length) {
      this.judgesList = [...this.judgesList, ...additions];
    }

    this.cdr.markForCheck();
  }

  private extractJudgeIds(judgmentIds: any[] | undefined): string[] {
    if (!judgmentIds) return [];
    return judgmentIds
      .map((j) => {
        if (typeof j === 'string') return j;
        return j?._id || j?.id;
      })
      .filter((id): id is string => !!id);
  }

  /* =========================================================
     Tabs
  ========================================================= */
  setTab(tab: typeof this.activeTab): void {
    this.activeTab = tab;
    this.cdr.markForCheck();
  }

  /* =========================================================
     Judges Modal
  ========================================================= */
  openJudgeModal(): void {
    // ✅ إدارة المحكّمين للمدير/المشرف فقط
    if (!this.canManageReviewers) return;

    this.openJudgeModalInternal();
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { mode: 'judges' },
      queryParamsHandling: 'merge',
    });
  }

  private openJudgeModalInternal(): void {
    if (!this.canManageReviewers) return;

    this.selectedJudgeIds = this.extractJudgeIds(this.application?.judgmentIds);
    this.judgeSearchTerm = '';
    this.judgeAssignmentError = null;
    this.judgeDropdownOpen = false;
    this.showJudgeModal = true;
    this.reconcileSelectedJudges();
  }

  closeJudgeModal(): void {
    this.showJudgeModal = false;
    this.savingJudges = false;
    this.judgeAssignmentError = null;
    this.judgeDropdownOpen = false;
    this.resetModeInUrl();
  }

  toggleJudgeDropdown(event?: Event): void {
    if (event) event.stopPropagation();
    this.judgeDropdownOpen = !this.judgeDropdownOpen;
    this.cdr.markForCheck();
  }

  closeJudgeDropdown(): void {
    if (this.judgeDropdownOpen) {
      this.judgeDropdownOpen = false;
      this.cdr.markForCheck();
    }
  }

  onJudgeSearchChange(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.judgeSearchTerm = input?.value || '';
    this.cdr.markForCheck();
  }

  toggleJudgeSelection(judge: JudgeOption, event?: Event): void {
    if (event) event.stopPropagation();
    if (judge.isUnknown) return;

    const idx = this.selectedJudgeIds.indexOf(judge._id);
    if (idx >= 0) {
      this.selectedJudgeIds = this.selectedJudgeIds.filter(
        (id) => id !== judge._id,
      );
    } else {
      this.selectedJudgeIds = [...this.selectedJudgeIds, judge._id];
    }
    this.cdr.markForCheck();
  }

  isJudgeSelected(judgeId: string): boolean {
    return this.selectedJudgeIds.includes(judgeId);
  }

  removeJudge(judgeId: string, event?: Event): void {
    if (event) event.stopPropagation();
    this.selectedJudgeIds = this.selectedJudgeIds.filter(
      (id) => id !== judgeId,
    );
    this.cdr.markForCheck();
  }

  get filteredJudges(): JudgeOption[] {
    const term = this.judgeSearchTerm.trim().toLowerCase();

    const known = this.judgesList.filter((j) => !j.isUnknown);
    const unknown = this.judgesList.filter((j) => j.isUnknown);

    const filteredKnown = term
      ? known.filter((j) => {
          const hay =
            `${j.fullName} ${j.email} ${academicTitle(j.college)} ${academicTitle(j.department)}`.toLowerCase();
          return hay.includes(term);
        })
      : known;

    return [...filteredKnown, ...unknown];
  }

  get selectedJudges(): JudgeOption[] {
    return this.selectedJudgeIds
      .map((id) => this.judgesList.find((j) => j._id === id))
      .filter((j): j is JudgeOption => !!j);
  }

  get unknownJudgesCount(): number {
    return this.selectedJudges.filter((j) => j.isUnknown).length;
  }

  get hasUnknownJudges(): boolean {
    return this.unknownJudgesCount > 0;
  }

  private getJudgeAssignmentErrorMessage(err: unknown): string {
    return getComponentErrorMessage(err, 'حدث خطأ');
  }

  async saveJudges(): Promise<void> {
    // ✅ endpoint التعيين مسموح لـ admin/supervisor فقط
    if (!this.applicationId || !this.canManageReviewers) return;

    if (this.hasUnknownJudges) {
      const confirmed = await this.confirmationService.confirm(
        `تحذير: فيه ${this.unknownJudgesCount} محكّم غير معروف في الطلب.\n\n` +
          `هل عايز تكمل؟ هيتشالوا من الطلب.`,
        {
          title: 'تأكيد تعيين المحكّمين',
          confirmText: 'متابعة',
          tone: 'warning',
        },
      );
      if (!confirmed) return;
    }

    this.savingJudges = true;
    this.judgeAssignmentError = null;

    this.service
      .assignJudgers({
        applicationId: this.applicationId,
        judgeIds: this.selectedJudgeIds,
      })
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.savingJudges = false;
          this.cdr.markForCheck();
        }),
      )
      .subscribe({
        next: (result) => {
          this.application = this.normalizeApplication(result.application);
          this.showJudgeModal = false;
          this.resetModeInUrl();
        },
        error: (err) => {
          this.judgeAssignmentError = this.getJudgeAssignmentErrorMessage(err);
          this.cdr.markForCheck();
        },
      });
  }

  /* =========================================================
     Status Modal
  ========================================================= */
  openStatusModal(): void {
    // ✅ تغيير حالة الطلب متاح من أي حالة لأي حالة ما عدا مسودة
    if (!this.canChangeApplicationStatus) return;

    this.openStatusModalInternal();
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { mode: 'status' },
      queryParamsHandling: 'merge',
    });
  }

  private openStatusModalInternal(): void {
    if (!this.canChangeApplicationStatus) return;

    // ✅ نبدأ من أول حالة مسموحة (الحالة الحالية نفسها عمرها ما هدف انتقال)
    this.newStatus = this.availableStatusOptions[0]?.value ?? 'pending';

    this.statusReason = this.application?.statusReason || '';
    this.showStatusModal = true;
  }

  closeStatusModal(): void {
    this.showStatusModal = false;
    this.savingStatus = false;
    this.resetModeInUrl();
  }

  saveStatus(): void {
    if (!this.applicationId || !this.application) return;
    if (!this.canChangeApplicationStatus) return;

    // ✅ كل الحالات ما عدا "مسودة" والحالة الحالية نفسها (نفس قاعدة الباك)
    if (!this.isStatusChangeAllowed(this.newStatus)) {
      this.error = 'لا يمكن نقل الطلب إلى هذه الحالة من حالتها الحالية';
      return;
    }

    // ✅ سبب الرفض اختياري — طلب المستخدم إنه يفضل اختياري
    this.savingStatus = true;

    this.service
      .updateApplicationStatus({
        applicationId: this.applicationId,
        status: this.newStatus,
        reason: this.statusReason || undefined,
      })
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.savingStatus = false;
          this.cdr.markForCheck();
        }),
      )
      .subscribe({
        next: (app) => {
          this.application = this.normalizeApplication(app);
          this.showStatusModal = false;
          this.resetModeInUrl();
        },
        error: (err) => {
          this.error = getComponentErrorMessage(err, 'فشل تحديث الحالة');
        },
      });
  }

  /* =========================================================
     Journal Status Modal
  ========================================================= */
  openJournalStatusModal(entry: JournalEntry): void {
    if (!entry._id) return;
    if (!this.isReviewerMode) return;

    this.journalStatusTarget = entry;
    this.journalNewStatus =
      (this.journalEffectiveStatus(entry) as JournalEntryStatus) || 'pending';
    this.journalStatusReason =
      getEffectiveRejectionReason(entry) || entry.reviewReason || '';
    this.showJournalStatusModal = true;
    this.cdr.markForCheck();
  }

  closeJournalStatusModal(): void {
    this.showJournalStatusModal = false;
    this.journalStatusTarget = null;
    this.journalNewStatus = 'pending';
    this.journalStatusReason = '';
    this.savingJournalStatus = false;
    this.cdr.markForCheck();
  }

  saveJournalStatus(): void {
    if (!this.isReviewerMode) return;

    const target = this.journalStatusTarget;
    if (!this.applicationId || !target?._id) return;

    if (
      this.journalNewStatus === 'rejected' &&
      !this.journalStatusReason.trim()
    ) {
      this.error = 'يجب إدخال سبب الرفض';
      return;
    }

    this.savingJournalStatus = true;

    this.service
      .updateJournalEntryStatus({
        applicationId: this.applicationId,
        journal_ISSN: target._id,
        status: this.journalNewStatus,
        reason: this.journalStatusReason.trim() || undefined,
      })
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.savingJournalStatus = false;
          this.cdr.markForCheck();
        }),
      )
      .subscribe({
        next: (app) => {
          this.application = this.normalizeApplication(app);
          this.closeJournalStatusModal();
        },
        error: (err) => {
          this.error = getComponentErrorMessage(err, 'فشل تحديث حالة البحث');
          this.savingJournalStatus = false;
          this.cdr.markForCheck();
        },
      });
  }

  /* =========================================================
     Delete Journal Modal
  ========================================================= */
  openDeleteJournalConfirm(entry: JournalEntry): void {
    // ✅ حذف بحث إجراء إداري — المحكّم يعدّل ويغيّر الحالة بس
    if (!entry._id || !this.canDeleteJournal) return;

    this.journalDeleteTarget = entry;
    this.showDeleteJournalConfirm = true;
    this.cdr.markForCheck();
  }

  cancelDeleteJournal(): void {
    this.showDeleteJournalConfirm = false;
    this.journalDeleteTarget = null;
    this.deletingJournal = false;
    this.cdr.markForCheck();
  }

  executeDeleteJournal(): void {
    const target = this.journalDeleteTarget;
    if (!this.applicationId || !target?._id || !this.canDeleteJournal) return;

    this.deletingJournal = true;

    this.service
      .deleteJournalEntry({
        applicationId: this.applicationId,
        journal_ISSN: target._id,
      })
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.deletingJournal = false;
          this.cdr.markForCheck();
        }),
      )
      .subscribe({
        next: (app) => {
          this.application = this.normalizeApplication(app);
          this.cancelDeleteJournal();
        },
        error: (err) => {
          this.error = getComponentErrorMessage(err, 'فشل حذف البحث');
          this.deletingJournal = false;
          this.cdr.markForCheck();
        },
      });
  }

  /* =========================================================
     PDF Report — Download
  ========================================================= */
  downloadReport(): void {
    // ✅ تقرير PDF إداري — مش ظاهر للمحكّم
    if (!this.applicationId || this.reportLoading || !this.canManageApplication)
      return;

    this.reportLoading = true;
    this.attachmentError = null;
    this.cdr.markForCheck();

    this.service
      .generateApplicationReportPDF(this.applicationId)
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.reportLoading = false;
          this.cdr.markForCheck();
        }),
      )
      .subscribe({
        next: (blob: Blob) => {
          const fileName = this.buildReportFileName();

          const objectUrl = URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = objectUrl;
          link.download = fileName;
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);

          setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);

          this.cdr.markForCheck();
        },
        error: async (err) => {
          if (isErrorPresentedGlobally(err)) {
            this.attachmentError = null;
          } else {
            this.attachmentError = await this.fileService.parseBlobError(err);
          }
          this.cdr.markForCheck();
        },
      });
  }

  /* =========================================================
     PDF Report — View in new tab
  ========================================================= */
  viewReport(): void {
    // ✅ عرض التقرير إداري — مش ظاهر للمحكّم
    if (
      !this.applicationId ||
      this.reportViewLoading ||
      !this.canManageApplication
    )
      return;

    this.reportViewLoading = true;
    this.attachmentError = null;
    this.cdr.markForCheck();

    // ✅ بنحمّل التقرير الأول، وبعدين نعرضه في الـpreview Modal
    //    جوّه الصفحة.
    //
    // ❌ Flow القديم كان بيفتح تاب فاضي بـ`window.open`، يكتب فيه
    //    صفحة "جارٍ تحميل التقرير..." بـspinner، وبعدين يحاول
    //    `newWindow.location.href = objectUrl`.
    //    كروم **بيتجاهل** التعيين ده بصمت (اتأكدت: رجع "ok"
    //    والـhref فضل `about:blank`) — فالمستخدم بيفضل قاعد
    //    على **spinner مش بيتحرك للأبد** في تاب مش بيتقفل.
    this.service
      .generateApplicationReportPDF(this.applicationId)
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.reportViewLoading = false;
          this.cdr.markForCheck();
        }),
      )
      .subscribe({
        next: (blob: Blob) => {
          // ✅ نعرضه في نفس الـModal بتاع معاينة المرفقات
          this.previewService.open(blob, this.buildReportFileName());
          this.cdr.markForCheck();
        },
        error: async (err) => {
          if (isErrorPresentedGlobally(err)) {
            this.attachmentError = null;
            this.cdr.markForCheck();
            return;
          }

          this.attachmentError = await this.fileService.parseBlobError(err);
          this.cdr.markForCheck();
        },
      });
  }

  private buildReportFileName(): string {
    const code =
      this.application?.referenceCode || this.applicationId || 'application';
    return `application-${code}.pdf`;
  }

  /* =========================================================
     Attachment Viewer / Downloader
  ========================================================= */
  /**
   * ✅ عرض المرفق في الـModal المشترك.
   *
   * مافيش `window.open` خالص — كان بيسيب تاب `about:blank` فاضي
   * (بيبان كأنه ريلود) وبيتحجب من الـpopup blocker.
   */
  viewAttachment(att: any): void {
    if (!att?._id && !att?.url) return;

    const key = att._id || att.url;
    const params = att._id ? { id: att._id } : { url: att.url };

    this.attachmentLoading[key] = true;
    this.attachmentError = null;
    this.cdr.markForCheck();

    this.fileService.fetchAttachmentViewBlob(params).subscribe({
      next: (blob) => {
        this.attachmentLoading[key] = false;
        this.previewService.open(blob, att.originalName || att.name || att.url);
        this.cdr.markForCheck();
      },
      error: async (err) => {
        this.attachmentLoading[key] = false;
        if (isErrorPresentedGlobally(err)) {
          this.attachmentError = null;
        } else {
          this.attachmentError = await this.fileService.parseBlobError(err);
        }
        this.cdr.markForCheck();
      },
    });
  }

  downloadAttachment(att: any): void {
    if (!att?._id && !att?.url) return;

    const key = att._id || att.url;
    this.attachmentLoading[key] = true;
    this.attachmentError = null;
    this.cdr.markForCheck();

    const params = att._id ? { id: att._id } : { url: att.url };
    const fallbackName =
      att.originalName || this.getCategoryLabel(att.category) || 'attachment';

    this.fileService.downloadAttachment(params, fallbackName).subscribe({
      next: () => {
        this.attachmentLoading[key] = false;
        this.cdr.markForCheck();
      },
      error: async (err) => {
        this.attachmentLoading[key] = false;
        if (isErrorPresentedGlobally(err)) {
          this.attachmentError = null;
        } else {
          this.attachmentError = await this.fileService.parseBlobError(err);
        }
        this.cdr.markForCheck();
      },
    });
  }

  isAttachmentLoading(att: any): boolean {
    const key = att?._id || att?.url;
    return !!(key && this.attachmentLoading[key]);
  }

  isImage(mimeType?: string): boolean {
    return !!mimeType?.startsWith('image/');
  }

  isPdf(mimeType?: string): boolean {
    return mimeType === 'application/pdf';
  }

  /* =========================================================
     Helpers — Applicant
  ========================================================= */
  readonly getStatusLabel = getStatusLabel;

  getApplicantName(): string {
    return (
      this.enrichedApplicant?.fullName ||
      (this.application?.applicant as any)?.fullName ||
      (this.application?.applicant as any)?.email ||
      'غير معروف'
    );
  }

  getApplicantEmail(): string {
    return (
      this.enrichedApplicant?.email ||
      (this.application?.applicant as any)?.email ||
      '—'
    );
  }

  getApplicantPhone(): string {
    return this.enrichedApplicant?.phoneNumber || '—';
  }

  getApplicantNationalId(): string {
    return this.enrichedApplicant?.nationalId || '—';
  }

  getApplicantCollege(): string {
    return academicTitle(this.enrichedApplicant?.college) || '—';
  }

  getApplicantDepartment(): string {
    return academicTitle(this.enrichedApplicant?.department) || '—';
  }

  getApplicantfullname(): string {
    return this.enrichedApplicant?.fullName || '—';
  }

  getApplicantInitial(): string {
    const name = this.getApplicantName();
    return name ? name.charAt(0).toUpperCase() : '?';
  }

  /* =========================================================
     Helpers — Award
  ========================================================= */
  getAwardTitle(): string {
    const award: any =
      this.application?.award || (this.application as any)?.awardId;
    if (!award || typeof award === 'string') return '—';
    return award.title || '—';
  }

  getAwardDescription(): string {
    const award: any =
      this.application?.award || (this.application as any)?.awardId;
    if (!award || typeof award === 'string') return '';
    return award.description || '';
  }

  getAwardStartDate(): string {
    const award: any =
      this.application?.award || (this.application as any)?.awardId;
    if (!award || typeof award === 'string') return '—';
    return this.formatDate(award.startDate);
  }

  getAwardEndDate(): string {
    const award: any =
      this.application?.award || (this.application as any)?.awardId;
    if (!award || typeof award === 'string') return '—';
    return this.formatDate(award.endDate);
  }

  /* =========================================================
     Helpers — Journals
  ========================================================= */
  getJournalsCount(): number {
    const evalData: any = this.application?.internationalResearchEvaluation;
    if (Array.isArray(evalData)) return evalData.length;
    return evalData?.journals?.length || 0;
  }

  getJournals(): JournalEntry[] {
    const evalData: any = this.application?.internationalResearchEvaluation;
    if (Array.isArray(evalData)) return evalData;
    return evalData?.journals || [];
  }

  getJudgesCount(): number {
    return this.application?.judgmentIds?.length || 0;
  }

  /* =========================================================
     Helpers — Attachments
  ========================================================= */
  getAttachments(): any[] {
    const attachments = (this.application as any)?.attachments;
    return Array.isArray(attachments) ? attachments : [];
  }

  getAttachmentsCount(): number {
    return this.getAttachments().length;
  }

  getAttachmentsForEntry(entryIndex: number): any[] {
    return this.getAttachments().filter(
      (a: any) => Number(a.entryIndex ?? 0) === entryIndex,
    );
  }

  getEntryAttachments(
    entry: JournalEntry,
  ): Array<{ category: string; url: string }> {
    const att = (entry as any)?.attachments;
    if (!att || typeof att !== 'object') return [];

    return Object.entries(att)
      .filter(([_, url]) => typeof url === 'string' && url)
      .map(([category, url]) => ({ category, url: url as string }));
  }

  getCategoryLabel(category: string): string {
    const labels: Record<string, string> = {
      invoiceFile: 'الفاتورة',
      confirmationFile: 'تأكيد الفاتورة',
      declarationFile: 'الإقرار',
    };
    return labels[category] || category;
  }

  /* =========================================================
     Helpers — Financial Details
  ========================================================= */
  hasFinancialDetails(journal: JournalEntry): boolean {
    const fd: any = (journal as any)?.financialDetails;
    if (!fd) return false;

    if (fd.isPaidByApplicant === true) return true;

    const p = fd.payment;
    if (!p || typeof p !== 'object') return false;

    return !!(
      p.valueNumber != null ||
      (typeof p.valueWords === 'string' && p.valueWords.trim()) ||
      (typeof p.name === 'string' && p.name.trim()) ||
      (typeof p.method === 'string' && p.method.trim()) ||
      (typeof p.receiptNumber === 'string' && p.receiptNumber.trim()) ||
      p.date ||
      (typeof p.currency === 'string' && p.currency.trim())
    );
  }

  getPaymentMethodLabel(method?: string | null): string {
    if (!method) return '—';
    return method;
  }

  /* =========================================================
     Helpers — Journal Status
     الحالة الفعّالة أثناء الاعتراض = statusAfterGrievance ?? status
     (مطابق لـ back-end/utils/effectiveStatus.js)
  ========================================================= */
  private journalEffectiveStatus(
    entryOrStatus?: JournalEntry | string | null,
  ): string | undefined {
    if (!entryOrStatus) return undefined;
    if (typeof entryOrStatus === 'string') return entryOrStatus;
    return (
      (getEffectiveStatus(entryOrStatus) as string | undefined) ??
      entryOrStatus.status
    );
  }

  getJournalStatusLabel(
    entryOrStatus?: JournalEntry | string | null,
  ): string {
    switch (this.journalEffectiveStatus(entryOrStatus)) {
      case 'approved':
        return 'مقبول';
      case 'rejected':
        return 'مرفوض';
      default:
        return 'معلّق';
    }
  }

  getJournalStatusColor(entryOrStatus?: JournalEntry | string | null): string {
    switch (this.journalEffectiveStatus(entryOrStatus)) {
      case 'approved':
        return 'approved';
      case 'rejected':
        return 'rejected';
      default:
        return 'pending';
    }
  }

  /* =========================================================
     Format Helpers
  ========================================================= */
  formatDate(date?: string | null): string {
    if (!date) return '—';
    try {
      return new Intl.DateTimeFormat('ar-EG', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      }).format(new Date(date));
    } catch {
      return '—';
    }
  }

  formatDateTime(date?: string | null): string {
    if (!date) return '—';
    try {
      return new Intl.DateTimeFormat('ar-EG', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(date));
    } catch {
      return '—';
    }
  }

  formatCurrency(
    value: number | null | undefined,
    currency?: string | null,
  ): string {
    if (value == null) return '—';
    return `${value.toLocaleString('ar-EG')} ${currency || ''}`.trim();
  }

  getFileIcon(mimeType: string): string {
    if (mimeType?.includes('pdf')) return 'fa-solid fa-file-pdf';
    if (mimeType?.includes('image')) return 'fa-solid fa-file-image';
    if (mimeType?.includes('word')) return 'fa-solid fa-file-word';
    return 'fa-solid fa-file';
  }

  formatFileSize(bytes: number): string {
    if (!bytes) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${(bytes / Math.pow(k, i)).toFixed(1)} ${sizes[i]}`;
  }

  /* =========================================================
     Actions
  ========================================================= */
  goBack(): void {
    this.router.navigate(this.backRoute);
  }

  /**
   * ✅ فتح مودال التعديل الشامل (بدون تحويل)
   */
  editApplication(): void {
    if (!this.application) return;
    this.openEditModal();
  }

  /* =========================================================
     ✅ Edit Modal (شامل — تعديل الطلب + كل الأبحاث)
  ========================================================= */
  private initEditForm(): void {
    this.editForm = this.fb.group({
      referenceCode: [''],
      journals: this.fb.array([]),
    });
  }

  get journalsFormArray(): FormArray {
    return this.editForm.get('journals') as FormArray;
  }

  private journalErrorPath(index: number, controlName: string): string | null {
    const suffix = JOURNAL_ERROR_PATHS[controlName];
    if (!suffix) return null;
    return `${JOURNAL_PATH_PREFIX}.${index}.${suffix}`;
  }

  /** رسالة خطأ الـbackend لحقل جوا بحث معيّن */
  journalFieldError(index: number, controlName: string): string | null {
    const path = this.journalErrorPath(index, controlName);
    if (!path) return null;

    const exact = this.serverErrors.message(path);
    if (exact) return exact;

    // مسارات متداخلة جوّه الـFormArray (زي `researchAuthors.2`)
    const snapshot = this.serverErrors.snapshot();
    const prefix = `${path.toLowerCase()}.`;
    const key = Object.keys(snapshot).find((k) =>
      k.toLowerCase().startsWith(prefix),
    );
    return key ? snapshot[key] : '';
  }

  hasJournalFieldError(index: number, controlName: string): boolean {
    return !!this.journalFieldError(index, controlName);
  }

  /** المستخدم عدّل الحقل → الخطأ يتحمل على طول */
  onJournalFieldInput(index: number, controlName: string): void {
    const path = this.journalErrorPath(index, controlName);
    if (path) this.serverErrors.clearByPrefix(path);
  }

  /**
   * الـcontrol اللي بيقابل مسار خطأ معيّن، أو null لو المسار مالوش
   * input في الفورم (زي المرفقات).
   */
  private controlForServerPath(path: string): AbstractControl | null {
    if (!path.startsWith(JOURNAL_PATH_PREFIX + '.')) {
      return this.editForm.get(path);
    }

    const rest = path.slice(JOURNAL_PATH_PREFIX.length + 1);
    const dot = rest.indexOf('.');
    if (dot === -1) return null;

    const index = Number(rest.slice(0, dot));
    const fieldPath = rest.slice(dot + 1);
    const controlName =
      JOURNAL_CONTROL_BY_PATH[fieldPath] ??
      // مسارات متداخلة جوّه FormArray (زي `researchAuthors.2`)
      (fieldPath.includes('.')
        ? JOURNAL_CONTROL_BY_PATH[fieldPath.slice(0, fieldPath.lastIndexOf('.'))]
        : undefined);
    if (!controlName) return null;

    const group = this.journalsFormArray.at(index) as FormGroup | null;
    return group?.get(controlName) ?? null;
  }

  /**
   * أخطاء الـbackend على حقول مالها control في الفورم (زي المرفقات)
   * مفيش مكان نعرضها فيه inline، فبنبعتها للـbanner عشان ماتضيعش.
   */
  private unmappedServerErrorMessages(): string[] {
    return Object.entries(this.serverErrors.snapshot())
      .filter(([path]) => !this.controlForServerPath(path))
      .map(([, message]) => message);
  }

  /** نلمس الـcontrols اللي عليها أخطاء عشان رسائل الـclient تظهر */
  private markServerErrorsTouched(): void {
    Object.keys(this.serverErrors.snapshot()).forEach((path) => {
      this.controlForServerPath(path)?.markAsTouched();
    });
  }

  private handleSaveError(err: any): void {
    const banner = this.serverErrors.apply(err, 'فشل حفظ التعديلات');
    this.editErrorMessage = [banner, ...this.unmappedServerErrorMessages()]
      .filter(Boolean)
      .join('، ');
    this.markServerErrorsTouched();
  }

  /** ✅ cast helper للقالب */
  asFormGroup(ctrl: any): FormGroup {
    return ctrl as FormGroup;
  }

  /**
   * ✅ هل القيمة الحالية للـcontrol مش من قائمة الاختيارات؟
   * (قيمة قديمة متسجلة كنص حر) — بنعرضها كـoption إضافي عشان ماتضيعش.
   */
  isLegacyOption(
    group: AbstractControl,
    controlName: string,
    options: readonly string[],
  ): boolean {
    const value = group.get(controlName)?.value;
    return !!value && !options.includes(value);
  }

  private toDateInputValue(date?: string | null): string {
    if (!date) return '';
    try {
      const d = new Date(date);
      if (isNaN(d.getTime())) return '';
      const yyyy = d.getFullYear();
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const dd = String(d.getDate()).padStart(2, '0');
      return `${yyyy}-${mm}-${dd}`;
    } catch {
      return '';
    }
  }

  /* =========================================================
     ✅ Authors dropdown — GET /api/authors
  ========================================================= */
  /**
   * الباك بيحد الـlimit بـ100، فبنجيب كل الصفحات لحد 1000 مؤلف.
   * الفشل ما بيقفش المودال — القيم المحفوظة بتفضل ظاهرة كخيار محجوز.
   *
   * ✅ `owner` = المتقدّم صاحب الطلب — القايمة لازم تكون بتوعه هو
   *    (مش بتوع المحكّم/المشرف)، والأسماء بتظهر بدل الـid.
   */
  private loadAuthors(): void {
    const owner = this.applicantOwnerId();
    if (!owner) return;
    if (this.authorsRequestedFor === owner) return;

    this.authorsRequestedFor = owner;
    const token = ++this.authorsToken;
    this.authorsList = [];
    this.authorsLoading = true;
    const LIMIT = 100;
    const MAX_PAGES = 10;
    const params = { limit: LIMIT, page: 1, owner };

    this.authorService
      .getAuthors(params)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          if (token !== this.authorsToken) return;
          const first = Array.isArray(res?.data) ? res.data : [];
          const totalPages = Math.min(res?.pagination?.pages || 1, MAX_PAGES);
          this.authorsList = first;

          if (totalPages <= 1) {
            this.authorsLoading = false;
            return;
          }

          const rest$ = Array.from({ length: totalPages - 1 }, (_, k) =>
            this.authorService.getAuthors({
              limit: LIMIT,
              page: k + 2,
              owner,
            }),
          );
          forkJoin(rest$)
            .pipe(
              takeUntil(this.destroy$),
              finalize(() => {
                if (token === this.authorsToken) this.authorsLoading = false;
              }),
            )
            .subscribe({
              next: (pages) => {
                if (token !== this.authorsToken) return;
                pages.forEach((p) => {
                  if (Array.isArray(p?.data)) this.authorsList.push(...p.data);
                });
              },
              error: () => {
                // نكمل بالصفحة الأولى بس
              },
            });
        },
        error: () => {
          if (token !== this.authorsToken) return;
          this.authorsList = [];
          this.authorsLoading = false;
          this.authorsRequestedFor = null;
        },
      });
  }

  /** معرّف المتقدّم (صاحب الطلب) — مؤلفاته هي اللي بتتحمّل */
  private applicantOwnerId(): string {
    const app: any = this.application as any;
    const raw = app?.applicantId ?? app?.applicant?._id;
    if (raw && typeof raw === 'object') return String(raw._id || '');
    return raw ? String(raw) : '';
  }

  /**
   * عرض قيمة مؤلف كاسم — أبداً ما نعرض الـid.
   * لو الـid مش موجود في القائمة (مؤلف اتحذف/بيانات قديمة)
   * بنعرض وصف واضح بدل معرّف طويل.
   */
  authorLabel(value: any): string {
    return displayAuthorLabel(value, this.authorsList);
  }

  /** هل القيمة المختارة فعلاً من قائمة المؤلفين؟ */
  isKnownAuthor(value: any): boolean {
    const v = String(value ?? '').trim();
    return !!v && this.authorsList.some((a) => a._id === v);
  }

  /**
   * قيم الـFormArray بتاعت المؤلفين من بيانات البحث:
   * array of ids / نصوص قديمة مفصولة بفاصلة / objects الباك عملها populate.
   */
  private authorsInitialValues(raw: any): string[] {
    const list: any[] = Array.isArray(raw)
      ? raw
      : typeof raw === 'string' && raw.trim()
        ? raw.split(',')
        : [];

    const values = list
      .map((a) =>
        a && typeof a === 'object' ? String(a._id || '') : String(a ?? ''),
      )
      .map((s) => s.trim())
      .filter((s) => s.length > 0);

    return values.length ? values : [''];
  }

  getAuthorsArray(index: number): FormArray {
    const group = this.journalsFormArray.at(index) as FormGroup | null;
    return group?.get('researchAuthors') as FormArray;
  }

  addAuthor(index: number): void {
    const arr = this.getAuthorsArray(index);
    if (!arr) return;
    arr.push(this.fb.control(''));
    this.cdr.markForCheck();
  }

  removeAuthor(index: number, authorIndex: number): void {
    const arr = this.getAuthorsArray(index);
    if (!arr || arr.length <= 1) return;
    arr.removeAt(authorIndex);
    this.cdr.markForCheck();
  }

  private createJournalGroup(j: JournalEntry): FormGroup {
    const fd: any = (j as any)?.financialDetails || {};
    const p: any = fd?.payment || {};
    const wos: any = (j as any)?.wosClassification || {};
    const scopus: any = (j as any)?.scopusClassification || {};

    return this.fb.group({
      _id: [j._id || ''],
      researchTitle: [j.researchTitle || '', Validators.required],
      journalRole: [(j as any).journalRole || ''],
      journalTitle: [(j as any).journalTitle || ''],
      journalUrl: [(j as any).journalUrl || ''],
      researchUrl: [(j as any).researchUrl || ''],
      journal_ISSN: [(j as any).journal_ISSN || ''],
      DOIFactor: [(j as any).DOIFactor || ''],
      impactFactor: [(j as any).impactFactor ?? null],
      isDrafted: [!!(j as any).isDrafted],
      publishDate: [this.toDateInputValue((j as any).publishDate)],
      pageCountFrom: [(j as any).pageCountFrom ?? null],
      pageCountTo: [(j as any).pageCountTo ?? null],

      researchAuthors: this.fb.array(
        this.authorsInitialValues((j as any).researchAuthors).map((v) =>
          this.fb.control(v),
        ),
      ),

      wosActive: [!!wos.active],
      wosQuartile: [wos.wosQuartile || ''],

      scopusActive: [!!scopus.active],
      scopusQuartile: [scopus.scopusQuartile || ''],

      paymentValueNumber: [p.valueNumber ?? null],
      paymentValueWords: [p.valueWords || ''],
      paymentCurrency: [p.currency || 'EGP'],
      paymentName: [p.name || ''],
      paymentMethod: [p.method || ''],
      paymentReceiptNumber: [p.receiptNumber || ''],
      paymentDate: [this.toDateInputValue(p.date)],
      isPaidByApplicant: [!!fd.isPaidByApplicant],
    });
  }

  openEditModal(): void {
    if (!this.application) return;

    this.serverErrors.clearAll();

    // امسح أي أبحاث قديمة
    while (this.journalsFormArray.length !== 0) {
      this.journalsFormArray.removeAt(0);
    }

    // أضف كل بحث كـ FormGroup
    const journals = this.getJournals();
    journals.forEach((j) => {
      this.journalsFormArray.push(this.createJournalGroup(j));
    });

    this.initializeEditAttachments();

    this.editForm.patchValue({
      referenceCode: this.application.referenceCode || '',
    });

    this.editErrorMessage = null;
    this.expandedJournalIndex = journals.length > 0 ? 0 : null;
    this.showEditModal = true;
    this.cdr.markForCheck();
  }

  closeEditModal(): void {
    this.serverErrors.clearAll();
    this.showEditModal = false;
    this.savingEdit = false;
    this.editErrorMessage = null;
    this.expandedJournalIndex = null;

    while (this.journalsFormArray.length !== 0) {
      this.journalsFormArray.removeAt(0);
    }

    this.clearEditAttachments();
    this.cdr.markForCheck();
  }

  toggleJournalAccordion(index: number): void {
    this.expandedJournalIndex =
      this.expandedJournalIndex === index ? null : index;
    this.cdr.markForCheck();
  }

  private initializeEditAttachments(): void {
    this.clearEditAttachments();

    const flatAttachments = Array.isArray(this.getAttachments())
      ? this.getAttachments()
      : [];

    flatAttachments.forEach((att: any) => {
      if (!att?.url && !att?._id) return;

      const parsedIndex = Number(att.entryIndex ?? 0);
      const entryIndex = Number.isFinite(parsedIndex) ? parsedIndex : 0;
      const category = String(att.category || 'other');

      if (this.editFilePreviews[entryIndex]?.[category]) return;

      this.setEditFilePreview(entryIndex, category, {
        url: att.url || '',
        name: att.originalName || this.getCategoryLabel(category),
        isNew: false,
        _id: att._id,
        category,
        mimeType: att.mimeType,
        size: att.size,
      });
    });

    // دعم الشكل القديم اللي كانت فيه المرفقات محفوظة داخل كل journal
    this.getJournals().forEach((journal, entryIndex) => {
      this.getEntryAttachments(journal).forEach((att) => {
        if (!att?.url || this.editFilePreviews[entryIndex]?.[att.category]) {
          return;
        }

        this.setEditFilePreview(entryIndex, att.category, {
          url: att.url,
          name: this.getCategoryLabel(att.category),
          isNew: false,
          category: att.category,
        });
      });
    });
  }

  private clearEditAttachments(): void {
    Object.values(this.editFilePreviews).forEach((files) => {
      Object.values(files || {}).forEach((preview) => {
        if (preview?.isNew && preview.url?.startsWith('blob:')) {
          URL.revokeObjectURL(preview.url);
        }
      });
    });

    this.editNewFiles = {};
    this.editRemovedAttachments = {};
    this.editFilePreviews = {};
  }

  private setEditFilePreview(
    entryIndex: number,
    category: string,
    preview: EditFilePreview,
  ): void {
    this.editFilePreviews[entryIndex] = this.editFilePreviews[entryIndex] || {};
    this.editFilePreviews[entryIndex][category] = preview;
  }

  getEditAttachmentCategories(entryIndex: number): string[] {
    const categories = new Set<string>(this.editAttachmentCategories);

    Object.keys(this.editFilePreviews[entryIndex] || {}).forEach((category) => {
      if (
        this.editAttachmentCategories.some((allowed) => allowed === category)
      ) {
        categories.add(category);
      }
    });

    return Array.from(categories);
  }

  getEditFilePreview(
    entryIndex: number,
    category: string,
  ): EditFilePreview | null {
    return this.editFilePreviews[entryIndex]?.[category] || null;
  }

  isEditAttachmentMarkedForRemoval(
    entryIndex: number,
    category: string,
  ): boolean {
    return !!this.editRemovedAttachments[entryIndex]?.includes(category);
  }

  getEditAttachmentIcon(category: string): string {
    return this.editAttachmentIcons[category] || 'fa-solid fa-paperclip';
  }

  private markEditAttachmentForRemoval(
    entryIndex: number,
    category: string,
  ): void {
    this.editRemovedAttachments[entryIndex] =
      this.editRemovedAttachments[entryIndex] || [];

    if (!this.editRemovedAttachments[entryIndex].includes(category)) {
      this.editRemovedAttachments[entryIndex].push(category);
    }
  }

  onEditFileSelected(event: Event, entryIndex: number, category: string): void {
    if (this.savingEdit) return;

    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    const validation = validateFile(file);
    if (!EDIT_ATTACHMENT_MIME_TYPES.includes(file.type)) {
      this.editErrorMessage = 'نوع الملف غير مدعوم. المسموح: PDF أو JPG أو PNG';
      input.value = '';
      this.cdr.markForCheck();
      return;
    }

    if (!validation.valid) {
      this.editErrorMessage = validation.error || 'الملف غير صالح';
      input.value = '';
      this.cdr.markForCheck();
      return;
    }

    const existing = this.getEditFilePreview(entryIndex, category);

    // استبدال ملف محفوظ: نرسل حذف القديم مع الملف الجديد في نفس الطلب.
    if (existing && !existing.isNew) {
      this.markEditAttachmentForRemoval(entryIndex, category);
    }

    if (existing?.isNew && existing.url.startsWith('blob:')) {
      URL.revokeObjectURL(existing.url);
    }

    this.editNewFiles[entryIndex] = this.editNewFiles[entryIndex] || {};
    this.editNewFiles[entryIndex][category] = file;

    this.setEditFilePreview(entryIndex, category, {
      url: URL.createObjectURL(file),
      name: file.name,
      isNew: true,
      category,
      mimeType: file.type,
      size: file.size,
      // ✅ نخزّن الـBlob عشان المعاينة تقدر تعمل Object URL مستقل
      blob: file,
    });

    input.value = '';
    this.editErrorMessage = null;
    this.cdr.markForCheck();
  }

  removeEditFile(entryIndex: number, category: string): void {
    if (this.savingEdit) return;

    const preview = this.getEditFilePreview(entryIndex, category);
    if (!preview) return;

    if (preview.isNew) {
      if (preview.url.startsWith('blob:')) {
        URL.revokeObjectURL(preview.url);
      }

      if (this.editNewFiles[entryIndex]) {
        delete this.editNewFiles[entryIndex][category];
        if (Object.keys(this.editNewFiles[entryIndex]).length === 0) {
          delete this.editNewFiles[entryIndex];
        }
      }
    } else {
      this.markEditAttachmentForRemoval(entryIndex, category);
    }

    delete this.editFilePreviews[entryIndex]?.[category];
    if (
      this.editFilePreviews[entryIndex] &&
      Object.keys(this.editFilePreviews[entryIndex]).length === 0
    ) {
      delete this.editFilePreviews[entryIndex];
    }

    this.editErrorMessage = null;
    this.cdr.markForCheck();
  }

  viewEditFile(entryIndex: number, category: string): void {
    const preview = this.getEditFilePreview(entryIndex, category);
    if (!preview) return;

    if (preview.isNew) {
      // ✅ الملف لسه متاخدش من السيرفر — عارضه في الـModal زي الباقي
      //    (كان `window.open` فبيطلع تاب فاضي/محجوب).
      if (preview.blob) {
        this.previewService.open(preview.blob, preview.name);
      } else {
        // ⛔ حالة نادرة: نعرض الـURL الموجود من غير ما ناخد ملكيته
        //    (عشان شبكة التعديل هي اللي تعمله revoke).
        this.previewService.openUrl(
          preview.url,
          preview.name,
          preview.mimeType || null,
        );
      }
      this.cdr.markForCheck();
      return;
    }

    const attachment = this.getAttachmentsForEntry(entryIndex).find(
      (att: any) => att?.category === category,
    );

    this.viewAttachment(
      attachment || {
        _id: preview._id,
        url: preview.url,
        originalName: preview.name,
        category,
        mimeType: preview.mimeType,
      },
    );
  }

  downloadEditFile(entryIndex: number, category: string): void {
    const preview = this.getEditFilePreview(entryIndex, category);
    if (!preview) return;

    if (preview.isNew) {
      const link = document.createElement('a');
      link.href = preview.url;
      link.download = preview.name;
      document.body.appendChild(link);
      link.click();
      link.remove();
      return;
    }

    const attachment = this.getAttachmentsForEntry(entryIndex).find(
      (att: any) => att?.category === category,
    );

    this.downloadAttachment(
      attachment || {
        _id: preview._id,
        url: preview.url,
        originalName: preview.name,
        category,
      },
    );
  }

  /**
   * ✅ حفظ التعديلات: نبني الطلب المحدّث ونستخدم updateApplication
   *
   * تغيير حالة الطلب/البحث مش جزء من مودال التعديل — بيتم من
   * مودالات الحالة المنفصلة.
   */
  saveEdit(): void {
    if (!this.applicationId || !this.editForm || !this.application) return;

    if (this.editForm.invalid) {
      this.editForm.markAllAsTouched();
      return;
    }

    const v = this.editForm.value;

    this.savingEdit = true;
    this.editErrorMessage = null;

    const updatedApplication: any = {
      ...this.application,
      referenceCode:
        (v.referenceCode || '').trim() || this.application.referenceCode,
      internationalResearchEvaluation: this.buildUpdatedJournals(),
    };

    // ⚠️ الباك (`updateApplicationSchema`) بيقبل `status` من
    //   draft/pending بس، فلو بعتنا حالة الطلب الحقيقية
    //   (مثلاً under_review) الـZod بيرفض الطلب كله بـ400.
    //   وبما إن التعديل مبقاش بيغيّر الحالة، بنشيلها بالكامل
    //   (`...this.application` بيجيبها معانا).
    delete updatedApplication.status;
    delete updatedApplication.statusReason;

    this.service
      .updateApplication({
        id: this.applicationId,
        application: updatedApplication,
        newFiles: this.editNewFiles,
        removedAttachments: this.editRemovedAttachments,
      })
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.savingEdit = false;
          this.cdr.markForCheck();
        }),
      )
      .subscribe({
        next: (result) => {
          this.application = this.normalizeApplication(result.application);
          this.closeEditModal();

          this.notificationService.showSuccess(
            'تم حفظ التعديلات بنجاح',
            'تم الحفظ',
          );
        },
        error: (err) => {
          this.handleSaveError(err);
          this.notificationService.showError(
            this.editErrorMessage || 'فشل حفظ التعديلات، حاول مرة أخرى',
          );
        },
      });
  }

  /**
   * ✅ نبني الأبحاث المحدّثة من الـ FormArray
   * (حالة البحث وسبب الرفض بيتحافظ عليهم من `...original`)
   */
  private buildUpdatedJournals(): any[] {
    const originalJournals = this.getJournals();

    return this.journalsFormArray.controls.map((ctrl, idx) => {
      const val = (ctrl as FormGroup).value;
      const original: any = originalJournals[idx] || {};

      const authors = (Array.isArray(val.researchAuthors)
        ? val.researchAuthors
        : []
      )
        .map((a: any) => String(a ?? '').trim())
        .filter((a: string) => a.length > 0);

      return {
        ...original,
        _id: original._id || val._id,
        researchTitle: val.researchTitle?.trim() || '',
        journalRole: val.journalRole?.trim() || '',
        journalTitle: val.journalTitle?.trim() || '',
        journalUrl: val.journalUrl?.trim() || '',
        researchUrl: val.researchUrl?.trim() || '',
        journal_ISSN: val.journal_ISSN?.trim() || '',
        DOIFactor: val.DOIFactor?.trim() || '',
        impactFactor:
          val.impactFactor === '' || val.impactFactor == null
            ? null
            : Number(val.impactFactor),
        isDrafted: !!val.isDrafted,
        publishDate: val.publishDate || null,
        pageCountFrom:
          val.pageCountFrom === '' || val.pageCountFrom == null
            ? null
            : Number(val.pageCountFrom),
        pageCountTo:
          val.pageCountTo === '' || val.pageCountTo == null
            ? null
            : Number(val.pageCountTo),
        researchAuthors: authors,

        // التصنيف بيتحفظ بس لو المجلة مصنفة
        wosClassification: {
          active: !!val.isDrafted && !!val.wosActive,
          wosQuartile:
            val.isDrafted && val.wosActive ? val.wosQuartile || null : null,
        },
        scopusClassification: {
          active: !!val.isDrafted && !!val.scopusActive,
          scopusQuartile:
            val.isDrafted && val.scopusActive
              ? val.scopusQuartile || null
              : null,
        },

        financialDetails: {
          isPaidByApplicant: !!val.isPaidByApplicant,
          payment: {
            valueNumber:
              val.paymentValueNumber === '' || val.paymentValueNumber == null
                ? null
                : Number(val.paymentValueNumber),
            valueWords: val.paymentValueWords || '',
            currency: val.paymentCurrency || '',
            name: val.paymentName || '',
            method: val.paymentMethod || '',
            receiptNumber: val.paymentReceiptNumber || '',
            date: val.paymentDate || null,
          },
        },
      };
    });
  }

  /* =========================================================
     Delete Application
  ========================================================= */
  openDeleteConfirm(): void {
    // ✅ حذف الطلب إجراء إداري
    if (!this.canDeleteApplication) return;

    this.showDeleteConfirm = true;
    this.cdr.markForCheck();
  }

  cancelDelete(): void {
    this.showDeleteConfirm = false;
    this.deleting = false;
  }

  executeDelete(): void {
    if (!this.applicationId || !this.canDeleteApplication) return;

    this.deleting = true;

    this.service
      .deleteApplication(this.applicationId)
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.deleting = false;
          this.cdr.markForCheck();
        }),
      )
      .subscribe({
        next: () => {
          this.router.navigate(this.backRoute);
        },
        error: (err) => {
          this.error = getComponentErrorMessage(err, 'فشل حذف الطلب');
          this.showDeleteConfirm = false;
        },
      });
  }

  /* =========================================================
     Track By
  ========================================================= */
  trackByIndex(index: number): number {
    return index;
  }

  trackByjournal_ISSN(_: number, j: JournalEntry): string {
    return j._id || j.journal_ISSN || String(_);
  }

  trackByFileId(_: number, f: any): string {
    return f._id || f.url || String(_);
  }

  trackByJudgeId(_: number, j: JudgeOption): string {
    return j._id;
  }
}
