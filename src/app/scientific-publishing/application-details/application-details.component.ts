// application-details.component.ts — مكوّن موحّد (admin / supervisor / judge)
import {
  Component,
  OnInit,
  OnDestroy,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  ElementRef,
} from '@angular/core';
import {
  FormBuilder,
  AbstractControl,
  FormGroup,
  FormArray,
  ValidationErrors,
  ValidatorFn,
  Validators,
} from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Subject, takeUntil, finalize, combineLatest, of, forkJoin } from 'rxjs';
import { catchError, map, switchMap } from 'rxjs/operators';
import { loadAllUsers } from '../../core/utils/load-all-users';

import {
  Application,
  ApplicationStatus,
  JournalEntry,
  NewFilesMap,
  RemovedAttachmentsMap,
  getStatusLabel,
  canEdit as canEditApplicationStatus,
  APPLICATION_STATUS,
  APPLICATION_STATUS_LABELS,
  allowedStatusTransitionsFrom,
  ALLOWED_CATEGORIES,
  WOS_QUARTILES,
  SCOPUS_QUARTILES,
  PAYMENT_METHODS,
} from '../../core/models/scientificPublishingFiles';
import { ScientificPublishingService } from '../../core/services/scientific-publishing.service';
import { FormRulesService, JudgeAssignmentRules } from '../../core/services/form-rules.service';
import { AuthService } from '../../core/services/auth.service';
import { FileService } from '../../core/services/attachment.service';
import {
  displayUrl as toDisplayUrl,
  externalHref as toExternalHref,
} from '../../core/utils/url-display';
import {
  getComponentErrorMessage,
  isErrorPresentedGlobally,
} from '../../core/utils/error-presentation';
import { ServerFieldErrorState } from '../../core/utils/server-field-error-state';
import {
  getEffectiveStatus,
  getEffectiveRejectionReason,
} from '../../core/utils/effective-status';
import { toDateInputValue } from '../../core/utils/date-input';
import { UserRole } from '../../core/models/auth';
import { ConfirmationService } from '../../core/services/confirmation.service';
import { OverlayStackService } from '../../core/services/overlay-stack.service';
import { DropdownPortal } from '../../core/utils/dropdown-portal';
import { NotificationService } from '../../core/services/notification.service';
import { AttachmentPreviewService } from '../../core/services/attachment-preview.service';
import { SelectedPrizeService } from '../../core/services/selected-prize.service';
import { isScientificPublishingPrize } from '../../core/models/prize';
import {
  applicationReadOnlyBanner,
  isApplicationAwardClosed,
  isApplicationSubmitted,
} from '../../core/utils/award-kind';
import {
  AcademicRefLike,
  academicTitle,
} from '../../core/models/college-department';

/**
 * خريطة توصيل بين أسماء الـcontrols المسطحة في الـFormArray
 * والمسارات المتداخلة التي يرجعها الـbackend في الأخطاء.
 */
const JOURNAL_ERROR_PATHS: Record<string, string> = {
  researchTitle: 'researchTitle',
  researchAuthors: 'researchAuthors',
  journalTitle: 'journalTitle',
  journalUrl: 'journalUrl',
  researchUrl: 'researchUrl',
  journal_ISSN: 'journal_ISSN',
  DOIFactor: 'DOIFactor',
  impactFactor: 'impactFactor',
  isPaidByApplicant: 'financialDetails.isPaidByApplicant',
  paymentValueNumber: 'financialDetails.payment.valueNumber',
  paymentValueWords: 'financialDetails.payment.valueWords',
  paymentCurrency: 'financialDetails.payment.currency',
  paymentMethod: 'financialDetails.payment.method',
  paymentDate: 'financialDetails.payment.date',
  paymentName: 'financialDetails.payment.name',
  paymentReceiptNumber: 'financialDetails.payment.receiptNumber',
};

const JOURNAL_CONTROL_BY_PATH: Record<string, string> = Object.entries(
  JOURNAL_ERROR_PATHS,
).reduce(
  (acc, [control, path]) => ({ ...acc, [path]: control }),
  {} as Record<string, string>,
);

const JOURNAL_PATH_PREFIX = 'internationalResearchEvaluation';

/** أنماط التحقق — مطابقة للـ Backend */
const DIGITS_ONLY = /^\d+$/;

type PageMode = 'view' | 'judges' | 'status';
type TabKey = 'overview' | 'personal' | 'journals';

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
  academicRank?: string;
  specialization?: string;
}

export type JournalEntryStatus = 'pending' | 'approved' | 'rejected';

type RoleArea = 'admin' | 'supervisor' | 'judge' | 'applicant';

@Component({
  selector: 'app-prize-application-details',
  templateUrl: './application-details.component.html',
  styleUrls: ['./application-details.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PrizeApplicationDetailsComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();

  readonly academicTitle = academicTitle;
  readonly displayUrl = toDisplayUrl;
  readonly externalHref = toExternalHref;

  // ============ Data ============
  application: Application | null = null;
  applicationId: string | null = null;

  // ============ Role / Mode ============
  readonly roleArea: RoleArea;
  currentRole: UserRole | null = null;

  /** هل المستخدم الحالي هو صاحب هذا الطلب (بغضّ النظر عن دوره أو مسار الصفحة)؟ */
  get isOwner(): boolean {
    const applicant = (this.application as any)?.applicantId;
    const applicantId =
      typeof applicant === 'string' ? applicant : applicant?._id || applicant?.id;
    const user = this.auth.getCurrentUser() as any;
    const userId = user?.id || user?._id;
    return !!userId && !!applicantId && String(applicantId) === String(userId);
  }

  get isReviewerMode(): boolean {
    return this.currentRole === 'judge' && !this.isOwner;
  }

  /**
   * وضع المتقدم: عرض فقط، بلا إجراءات إدارية.
   * المحكّم صاحب الطلب يدخل في هذا الوضع أيضًا: يرى بياناته وبيانات طلبه فقط،
   * بلا أدوات التحكيم والتقارير وإدارة المحكّمين الخاصة بوضع المحكّم.
   */
  get isApplicantMode(): boolean {
    return this.roleArea === 'applicant' || this.isOwner;
  }

  get canManageReviewers(): boolean {
    return (
      !this.isApplicantMode &&
      (this.currentRole === 'admin' || this.currentRole === 'supervisor')
    );
  }

  get canViewReports(): boolean {
    return true;
  }

  get canChangeApplicationStatus(): boolean {
    if (this.isApplicantMode) return false;
    if (!this.application) return true;
    return this.availableStatusOptions.length > 0;
  }

  private get allowedTargets(): ApplicationStatus[] {
    return allowedStatusTransitionsFrom(this.application?.status);
  }

  get availableStatusOptions(): Array<{ value: ApplicationStatus; label: string }> {
    const allowed = this.allowedTargets;
    return this.statusOptions.filter(
      (o) => allowed.includes(o.value) && this.isStatusAvailable(o.value),
    );
  }

  /** هل الجائزة المختارة هي نظام النشر العلمي؟ */
  get isScientificPublishingSelected(): boolean {
    return isScientificPublishingPrize(
      this.selectedPrizeService.getSelectedPrize(),
    );
  }

  /**
   * "مُنجز" و"قيد تظلم" و"قيد تعديل الطلب بعد التظلم" متاحة لطلبات
   * النشر العلمي فقط — باقي الحالات متاحة دائمًا.
   * و"السماح بالتعديل بعد التظلم" أيضًا يجب أن يكون هناك تظلم مفتوح.
   */
  private isStatusAvailable(status: ApplicationStatus): boolean {
    if (
      status !== APPLICATION_STATUS.GRIEVANCE &&
      status !== APPLICATION_STATUS.GRIEVANCE_EDITING &&
      status !== APPLICATION_STATUS.FINISHED
    ) {
      return true;
    }
    if (!this.isScientificPublishingSelected) return false;
    if (status === APPLICATION_STATUS.GRIEVANCE_EDITING) {
      return !!this.application?.grievanceAt;
    }
    return true;
  }

  /** خيارات مودال "تغيير حالة الطلب" (الحالة الحالية بتفضل معطّلة) */
  get statusModalOptions(): Array<{ value: ApplicationStatus; label: string }> {
    return this.statusOptions.filter((o) => this.isStatusAvailable(o.value));
  }

  isStatusChangeAllowed(status: string): boolean {
    return (
      this.allowedTargets.includes(status as ApplicationStatus) &&
      this.isStatusAvailable(status as ApplicationStatus)
    );
  }

  isStatusOptionDisabled(status: ApplicationStatus): boolean {
    return (
      status === APPLICATION_STATUS.DRAFT || status === this.application?.status
    );
  }

  get availableStatusLabelsText(): string {
    const labels = this.availableStatusOptions.map((o) => o.label);
    return labels.length ? labels.join('، ') : 'لا يوجد';
  }

  get editStatusOptions(): Array<{ value: ApplicationStatus; label: string }> {
    const current = this.application?.status;
    if (current === 'draft') {
      return this.statusOptions.filter(
        (o) => o.value === 'draft' || o.value === 'pending',
      );
    }
    return this.statusOptions.filter((o) => o.value === current);
  }

  get canManageApplication(): boolean {
    return !this.isApplicantMode;
  }

  get canEditApplication(): boolean {
    return (
      !this.isApplicantMode &&
      (this.isReviewerMode || this.roleArea === 'supervisor')
    );
  }

  /** زر تعديل المتقدم (صاحب الطلب): نفس حالة الكارت — ظاهر في الحالات القابلة
   *  للتعديل (canEdit) ومعطّل عند إغلاق الجائزة، بنفس النص والسبب. */
  get applicantEditVisible(): boolean {
    return this.isOwner && canEditApplicationStatus(this.application);
  }

  get applicantEditDisabled(): boolean {
    return this.applicantEditVisible && this.isAwardClosed;
  }

  get applicantEditReason(): string {
    return this.applicantEditDisabled
      ? 'لا يمكن التعديل: باب التقديم مغلق حالياً'
      : '';
  }

  get applicantEditLabel(): string {
    return this.application?.status === APPLICATION_STATUS.DRAFT
      ? 'استكمال الطلب'
      : 'تعديل الطلب';
  }

  /** أيقونة المتقدم تطابق الكارت: استكمال للمسودة وقلم للتعديل. */
  get applicantEditIcon(): string {
    return this.application?.status === APPLICATION_STATUS.DRAFT
      ? 'fa-file-arrow-up'
      : 'fa-pen';
  }

  /** المتقدم يروح لصفحة التعديل نفسها التي يفتحها الكارت — المودال للمحكّم/المشرف فقط. */
  editApplicationAsApplicant(): void {
    if (!this.application?._id || this.applicantEditDisabled) return;
    this.router.navigate([
      `/${this.roleArea}/scientific-publishing`,
      this.application._id,
      'edit',
    ]);
  }

  get canDeleteApplication(): boolean {
    return !this.isApplicantMode;
  }

  get canDeleteJournal(): boolean {
    return !this.isApplicantMode && !this.isReviewerMode;
  }

  /** الجائزة مغلقة فعليًا (انتهى باب التقديم أو أُغلقت يدويًا). */
  get isAwardClosed(): boolean {
    return isApplicationAwardClosed(this.application);
  }

  /** عرض فقط: الجائزة مغلقة أو الطلب خرج من مرحلة المسودة. */
  get isReadOnlyView(): boolean {
    return this.isAwardClosed || isApplicationSubmitted(this.application);
  }

  get readOnlyBanner(): string {
    return applicationReadOnlyBanner(this.application);
  }

  private get backRoute(): string[] {
    if (this.isOwner && this.roleArea === 'judge') return ['/judge/my-applications'];
    if (this.roleArea === 'applicant') return ['/applicant/my-applications'];
    return this.roleArea === 'judge'
      ? ['/judge/scientific-judge-applications']
      : [`/${this.roleArea}/applications`];
  }

  enrichedApplicant: EnrichedApplicant | null = null;
  applicantLoading = false;
  /** معرّف متقدم بانتظار جلبه في كتلة التحميل الأولي (يُستهلك مرة واحدة). */
  private pendingApplicantFetchId: string | null = null;

  // ============ UI State ============
  loading = false;
  error: string | null = null;
  activeTab: TabKey = 'overview';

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

  // ============ Edit Modal ============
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

  // ============ Options ============
  readonly statusOptions: Array<{ value: ApplicationStatus; label: string }> = [
    { value: 'draft', label: APPLICATION_STATUS_LABELS.draft },
    { value: 'pending', label: APPLICATION_STATUS_LABELS.pending },
    { value: 'under_review', label: APPLICATION_STATUS_LABELS.under_review },
    { value: 'evaluated', label: APPLICATION_STATUS_LABELS.evaluated },
    { value: 'grievance', label: APPLICATION_STATUS_LABELS.grievance },
    {
      value: 'grievance_editing',
      label: APPLICATION_STATUS_LABELS.grievance_editing,
    },
    { value: 'finished', label: APPLICATION_STATUS_LABELS.finished },
  ];

  readonly journalStatusOptions: Array<{ value: JournalEntryStatus; label: string }> = [
    { value: 'pending', label: 'معلّق' },
    { value: 'approved', label: 'مقبول' },
    { value: 'rejected', label: 'مرفوض' },
  ];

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

  readonly tabs: ReadonlyArray<{ key: TabKey; label: string; icon: string }> = [
    { key: 'overview', label: 'نظرة عامة', icon: 'fa-solid fa-chart-pie' },
    { key: 'personal', label: 'البيانات الشخصية', icon: 'fa-solid fa-user' },
    { key: 'journals', label: 'الأبحاث والمجلات', icon: 'fa-solid fa-book-open' },
  ];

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
    private selectedPrizeService: SelectedPrizeService,
    private formRules: FormRulesService,
    private hostEl: ElementRef<HTMLElement>,
    private overlayStack: OverlayStackService,
  ) {
    this.initEditForm();
    this.roleArea = this.resolveRoleArea();
    this.currentRole = this.roleArea;
  }

  ngOnInit(): void {
    this.auth.currentUser$.pipe(takeUntil(this.destroy$)).subscribe((user) => {
      this.currentRole = this.resolveRoleArea(user?.role ?? null);
      this.cdr.markForCheck();
    });

    combineLatest([this.route.paramMap, this.route.queryParamMap])
      .pipe(takeUntil(this.destroy$))
      .subscribe(([params, query]) => {
        const id = params.get('id');

        if (id && id !== this.applicationId) {
          this.applicationId = id;
          this.loadInitialBundle();
        } else if (!id) {
          this.error = 'معرّف الطلب غير موجود';
        }

        const mode = (query.get('mode') as PageMode) || 'view';
        this.applyMode(mode);
      });
  }

  /**
   * التحميل الأولي كتلة واحدة: الطلب + قائمة المحكّمين (عند الصلاحية) ثم
   * بيانات المتقدم الكاملة (تعتمد على معرّفه من رد الطلب) — لا أقسام ناقصة
   * ولا محكّمون يُطلبون قبل معرفة الصلاحية/المعرّف.
   */
  private loadInitialBundle(): void {
    if (!this.applicationId) return;
    const appId = this.applicationId;

    this.loading = true;
    this.error = null;
    if (this.canManageReviewers) this.judgesLoading = true;
    this.cdr.markForCheck();

    forkJoin({
      app: this.service.getApplication(appId),
      judges: this.canManageReviewers
        ? loadAllUsers(this.auth, 'judge').pipe(
            catchError((err) => {
              this.judgesError = this.getJudgeAssignmentErrorMessage(err);
              return of(null);
            }),
          )
        : of(null),
    })
      .pipe(
        takeUntil(this.destroy$),
        switchMap((bundle) => {
          this.application = this.normalizeApplication(bundle.app);
          this.extractEnrichedApplicant(bundle.app, false);

          if (this.showJudgeModal) {
            this.selectedJudgeIds = this.extractJudgeIds(bundle.app.judgmentIds);
            this.reconcileSelectedJudges();
          }
          if (this.showStatusModal) {
            this.newStatus = this.availableStatusOptions[0]?.value ?? 'pending';
            this.statusReason = bundle.app.statusReason || '';
          }

          const fetchId = this.pendingApplicantFetchId;
          this.pendingApplicantFetchId = null;
          if (fetchId) this.applicantLoading = true;
          const fullApplicant$ = fetchId
            ? this.auth.getUserById(fetchId).pipe(catchError(() => of(null)))
            : of(null);

          return fullApplicant$.pipe(
            map((full) => ({ bundle, full, fetchId })),
          );
        }),
        finalize(() => {
          this.loading = false;
          this.judgesLoading = false;
          this.applicantLoading = false;
          if (!this.application && !this.error) {
            this.error = "لا تملك صلاحية عرض هذا الطلب، أو أنه غير مسند إليك.";
          }
          this.cdr.markForCheck();
        }),
      )
      .subscribe({
        next: ({ bundle, full, fetchId }) => {
          if (bundle.judges) this.applyJudges(bundle.judges);
          if (fetchId && full) this.applyFullApplicant(fetchId, full);
          this.cdr.markForCheck();
        },
        error: (err) => {
          this.error = getComponentErrorMessage(err, 'فشل تحميل تفاصيل الطلب');
          this.cdr.markForCheck();
        },
      });
  }

  private applyJudges(users: any[]): void {
    this.judgesList = users.map((u: any) => ({
      _id: u.id || u._id,
      fullName: u.fullName || 'بدون اسم',
      email: u.email,
      college: u.college,
      department: u.department,
      isUnknown: false,
    }));
    this.reconcileSelectedJudges();
  }

  ngOnDestroy(): void {
    this.unregisterJudgeEscape?.();
    this._judgeMenuPortal?.destroy();
    this.clearEditAttachments();
    this.destroy$.next();
    this.destroy$.complete();
  }

  /* =========================================================
     Role resolution
  ========================================================= */
  private resolveRoleArea(fallbackRole?: UserRole | null): RoleArea {
    const area = this.route.snapshot.data['roleArea'];
    if (
      area === 'admin' ||
      area === 'supervisor' ||
      area === 'judge' ||
      area === 'applicant'
    ) {
      return area;
    }

    const role = fallbackRole ?? this.auth.getCurrentUser()?.role ?? null;
    if (role === 'applicant') return 'applicant';
    if (role === 'supervisor' || role === 'judge') return role;
    return 'admin';
  }

  /* =========================================================
     Mode handling
  ========================================================= */
  private applyMode(mode: PageMode): void {
    this.showJudgeModal = false;
    this.showStatusModal = false;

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
          // لا بيانات ولا خطأ (مثلاً 403 مُعالَج عامًا) — نوضّح السبب بدل صفحة فاضية.
          if (!this.application && !this.error) {
            this.error =
              "لا تملك صلاحية عرض هذا الطلب، أو أنه غير مسند إليك.";
          }
          this.cdr.markForCheck();
        }),
      )
      .subscribe({
        next: (app: any) => {
          this.application = this.normalizeApplication(app);
          this.extractEnrichedApplicant(app);

          if (this.showJudgeModal) {
            this.selectedJudgeIds = this.extractJudgeIds(app.judgmentIds);
            this.reconcileSelectedJudges();
          }
          if (this.showStatusModal) {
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
  private extractEnrichedApplicant(app: any, fetchImmediately = true): void {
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
        academicRank: applicantAny.academicRank,
        specialization: applicantAny.specialization,
      };

      if (!this.hasFullApplicantData() && this.enrichedApplicant._id) {
        if (fetchImmediately) this.fetchFullApplicant(this.enrichedApplicant._id);
        else this.pendingApplicantFetchId = this.enrichedApplicant._id;
      }
    } else if (typeof applicantAny === 'string') {
      if (fetchImmediately) this.fetchFullApplicant(applicantAny);
      else this.pendingApplicantFetchId = applicantAny;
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

  private applyFullApplicant(applicantId: string, res: any): void {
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
      academicRank:
        user.academicRank || this.enrichedApplicant?.academicRank,
      specialization:
        user.specialization || this.enrichedApplicant?.specialization,
    };
  }

  private fetchFullApplicant(applicantId: string): void {
    this.applicantLoading = true;

    this.auth
      .getUserById(applicantId)
      .pipe(
        catchError(() => of(null)),
        takeUntil(this.destroy$),
        finalize(() => {
          this.applicantLoading = false;
          this.cdr.markForCheck();
        }),
      )
      .subscribe({
        next: (res: any) => {
          this.applyFullApplicant(applicantId, res);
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
    if (!this.canManageReviewers) {
      this.judgesList = [];
      this.judgesLoading = false;
      return;
    }

    this.judgesLoading = true;
    this.judgesError = null;

    loadAllUsers(this.auth, 'judge')
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.judgesLoading = false;
          this.cdr.markForCheck();
        }),
      )
      .subscribe({
        next: (users) => {
          this.applyJudges(users);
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
        knownIds.add(id);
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
  setTab(tab: TabKey): void {
    this.activeTab = tab;
    this.cdr.markForCheck();
  }

  /* =========================================================
     Judges Modal
  ========================================================= */
  openJudgeModal(): void {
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
    this.unregisterJudgeEscape?.();
    this.unregisterJudgeEscape = null;
    this._judgeMenuPortal?.detach();
    this.showJudgeModal = false;
    this.savingJudges = false;
    this.judgeAssignmentError = null;
    this.judgeDropdownOpen = false;
    this.resetModeInUrl();
  }

  /* قائمة المحكّمين تُنقل لـ<body> (portal) حتى لا تُقصّ بتمرير المودال،
     وتُسجَّل في مكدّس الطبقات فيغلقها Escape وحدها قبل المودال أسفلها. */
  private _judgeMenuPortal: DropdownPortal | null = null;
  private unregisterJudgeEscape: (() => void) | null = null;

  private get judgeMenuPortal(): DropdownPortal {
    return (this._judgeMenuPortal ??= new DropdownPortal(
      this.hostEl.nativeElement,
      '.judge-dropdown-menu',
      { ancestorClass: 'app-details', maxHeight: 360 },
    ));
  }

  toggleJudgeDropdown(event?: Event): void {
    if (event) event.stopPropagation();
    this.judgeDropdownOpen = !this.judgeDropdownOpen;
    if (this.judgeDropdownOpen) {
      this.judgeMenuPortal.schedule();
      this.unregisterJudgeEscape?.();
      this.unregisterJudgeEscape = this.overlayStack.register(() => this.closeJudgeDropdown());
    } else {
      this.unregisterJudgeEscape?.();
      this.unregisterJudgeEscape = null;
      this._judgeMenuPortal?.detach();
    }
    this.cdr.markForCheck();
  }

  closeJudgeDropdown(): void {
    this.unregisterJudgeEscape?.();
    this.unregisterJudgeEscape = null;
    this._judgeMenuPortal?.detach();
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
    if (String(judge._id) === this.applicantIdValue) {
      this.judgeAssignmentError = 'لا يمكن تعيين مقدّم الطلب محكّمًا على طلبه';
      this.cdr.markForCheck();
      return;
    }
    if (judge.isUnknown) return;

    const idx = this.selectedJudgeIds.indexOf(judge._id);
    if (idx >= 0) {
      this.selectedJudgeIds = this.selectedJudgeIds.filter(
        (id) => id !== judge._id,
      );
    } else if (this.selectedJudgeIds.length >= this.requiredJudgesCount) {
      // ✅ بلوغ الحد المسموح — لا نسمح بالزيادة.
      this.judgeAssignmentError = this.judgeCountError;
      this.cdr.markForCheck();
      return;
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

    const known = this.judgesList.filter(
      (j) => !j.isUnknown && String(j._id) !== this.applicantIdValue,
    );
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

  /**
   * ✅ قواعد تعيين المحكّمين لنظام النشر العلمي — من الباك
   *    (`scientificPublishingJudgeAssignment`): محكّم واحد ثابت.
   */
  get judgeRules(): JudgeAssignmentRules {
    return this.formRules.judgeAssignmentRules('scientificPublishing');
  }

  /** أقصى عدد محكّمين مسموح (العدد المطلوب من الباك). */
  /** معرّف مقدّم الطلب — لا يُعيَّن محكّمًا على طلبه أبدًا. */
  get applicantIdValue(): string {
    const applicant: any = (this.application as any)?.applicantId;
    if (!applicant) return '';
    return typeof applicant === 'object'
      ? String(applicant._id || applicant.id || '')
      : String(applicant);
  }


  get requiredJudgesCount(): number {
    return this.judgeRules.max;
  }

  /** أقل عدد مسموح. */
  get minJudgesCount(): number {
    return this.judgeRules.min;
  }

  /** رسالة الباك إذا لم يكن العدد صحيحًا. */
  get judgeCountError(): string {
    return this.judgeRules.countMessage;
  }

  /** تلميح الباك للعدد المطلوب. */
  get judgeCountHint(): string {
    return this.judgeRules.hint;
  }

  /** هل العدد الحالي صحيح؟ */
  get isJudgeCountValid(): boolean {
    const count = this.selectedJudgeIds.length;
    return count >= this.minJudgesCount && count <= this.requiredJudgesCount;
  }

  /** ✅ العنوان: مفرد إذا كان المحكّم واحدًا، جمع إذا زاد. */
  get selectedJudgesTitle(): string {
    return this.requiredJudgesCount === 1 ? 'المحكّم المختار' : 'المحكّمون المختارون';
  }

  /** ✅ المدى المسموح للعرض: "1" إذا كان محدّدًا، "0 - 3" إن كان نطاقًا. */
  get judgeCountRange(): string {
    return this.judgeRules.isExact
      ? `${this.judgeRules.max}`
      : `${this.judgeRules.min} - ${this.judgeRules.max}`;
  }

  /** ✅ هل العدد الحالي أقل من المستهدف؟ (مسموح، لكنه أقل من المثالي) */
  get isBelowRecommendedCount(): boolean {
    return this.judgeRules.isBelowRecommended(this.selectedJudgeIds.length);
  }

  /** ✅ حالة العدّاد للستايل. */
  get judgeCountState(): 'ok' | 'below' | 'over' {
    const count = this.selectedJudgeIds.length;
    if (count > this.requiredJudgesCount) return 'over';
    if (this.isBelowRecommendedCount) return 'below';
    return 'ok';
  }

  private getJudgeAssignmentErrorMessage(err: unknown): string {
    return getComponentErrorMessage(err, 'حدث خطأ');
  }

  async saveJudges(): Promise<void> {
    if (!this.applicationId || !this.canManageReviewers) return;

    // ✅ العدد المطلوب من الباك — يُرسل الخطأ كما يرسله الباك.
    if (!this.isJudgeCountValid) {
      this.judgeAssignmentError = this.judgeCountError;
      this.cdr.markForCheck();
      return;
    }

    if (this.applicantIdValue && this.selectedJudgeIds.some((id) => String(id) === this.applicantIdValue)) {
      this.judgeAssignmentError = 'لا يمكن تعيين مقدّم الطلب محكّمًا على طلبه';
      this.cdr.markForCheck();
      return;
    }

    if (this.hasUnknownJudges) {
      const confirmed = await this.confirmationService.confirm(
        `تحذير: يوجد ${this.unknownJudgesCount} محكّم غير معروف في الطلب.\n\n` +
          `هل تريد المتابعة؟ سيُزالون من الطلب.`,
        {
          title: 'تأكيد تعيين المحكّمين',
          confirmText: 'متابعة',
          tone: 'warning',
        },
      );
      if (!confirmed) return;
    }

    // يُزال المحكّمون غير المعروفون فعليًا من الطلب (كما يقول التحذير)
    const knownSelectedIds = this.selectedJudges
      .filter((j) => !j.isUnknown)
      .map((j) => j._id);

    this.savingJudges = true;
    this.judgeAssignmentError = null;

    this.service
      .assignJudgers({
        applicationId: this.applicationId,
        judgeIds: knownSelectedIds,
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

    if (!this.isStatusChangeAllowed(this.newStatus)) {
      this.error = 'لا يمكن نقل الطلب إلى هذه الحالة من حالتها الحالية';
      return;
    }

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

    this.journalStatusTarget = entry;
    this.journalNewStatus =
      (this.journalEffectiveStatus(entry) as JournalEntryStatus) || 'pending';
    this.journalStatusReason =
      getEffectiveRejectionReason(entry) || (entry as any).reviewReason || '';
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
        journal_id: target._id,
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
        journal_id: target._id,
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
     PDF Report
  ========================================================= */
  downloadReport(): void {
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

  viewReport(): void {
    if (
      !this.applicationId ||
      this.reportViewLoading ||
      !this.canManageApplication
    )
      return;

    this.reportViewLoading = true;
    this.attachmentError = null;
    this.cdr.markForCheck();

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
  viewAttachment(att: any): void {
    if (!att?._id && !att?.url) return;

    const key = att._id || att.url;
    const params = att._id ? { id: att._id } : { url: att.url };

    this.attachmentLoading[key] = true;
    this.attachmentError = null;
    this.cdr.markForCheck();

    this.fileService
      .fetchAttachmentViewBlob(params)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (blob) => {
          this.attachmentLoading[key] = false;
          this.previewService.open(
            blob,
            att.originalName || att.name || att.url,
          );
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

    this.fileService
      .downloadAttachment(params, fallbackName)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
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

  getApplicantAcademicRank(): string {
    return this.enrichedApplicant?.academicRank || '—';
  }

  getApplicantSpecialization(): string {
    return this.enrichedApplicant?.specialization || '—';
  }

  getApplicantInitial(): string {
    const name = this.getApplicantName();
    return name ? name.charAt(0).toUpperCase() : '?';
  }

  /* =========================================================
     Helpers — Award
  ========================================================= */
  private get awardObject(): any | null {
    const award: any =
      this.application?.award || (this.application as any)?.awardId;
    if (!award || typeof award === 'string') return null;
    return award;
  }

  getAwardTitle(): string {
    return this.awardObject?.title || '—';
  }

  getAwardDescription(): string {
    return this.awardObject?.description || '';
  }

  getAwardStartDate(): string {
    const award = this.awardObject;
    return award ? this.formatDate(award.startDate) : '—';
  }

  getAwardEndDate(): string {
    const award = this.awardObject;
    return award ? this.formatDate(award.endDate) : '—';
  }

  /* =========================================================
     Helpers — Journals
  ========================================================= */
  getJournalsCount(): number {
    return this.getJournals().length;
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
      .filter(([, url]) => typeof url === 'string' && url)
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

  /* =========================================================
     Helpers — Journal Status
  ========================================================= */
  private journalEffectiveStatus(
    entryOrStatus?: JournalEntry | string | null,
  ): string | undefined {
    if (!entryOrStatus) return undefined;
    if (typeof entryOrStatus === 'string') return entryOrStatus;
    return (
      (getEffectiveStatus(entryOrStatus) as string | undefined) ??
      (entryOrStatus as any).status
    );
  }

  getJournalStatusLabel(entryOrStatus?: JournalEntry | string | null): string {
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
    if (mimeType?.includes('file')) return 'fa-solid fa-file-pdf';
    if (mimeType?.includes('image')) return 'fa-solid fa-file-image';
    if (mimeType?.includes('word')) return 'fa-solid fa-file-word';
    return 'fa-solid fa-file';
  }

  /* =========================================================
     Actions
  ========================================================= */
  goBack(): void {
    this.router.navigate(this.backRoute);
  }

  editApplication(): void {
    if (!this.application) return;
    this.openEditModal();
  }

  /* =========================================================
     Edit Modal
  ========================================================= */
  private initEditForm(): void {
    this.editForm = this.fb.group({
      referenceCode: [''],
      status: ['pending', Validators.required],
      statusReason: [''],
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

  journalFieldError(index: number, controlName: string): string {
    // أولاً: خطأ الـ backend (الأدق)
    const path = this.journalErrorPath(index, controlName);
    if (path) {
      const serverError = this.serverErrors.message(path);
      if (serverError) return serverError;

      const snapshot = this.serverErrors.snapshot();
      const prefix = `${path.toLowerCase()}.`;
      const key = Object.keys(snapshot).find((k) =>
        k.toLowerCase().startsWith(prefix),
      );
      if (key) return snapshot[key];
    }

    // ثانياً: خطأ الـ client
    const group = this.journalsFormArray.at(index) as FormGroup | null;
    if (!group) return '';

    const control = group.get(controlName);
    if (!control) return '';

    return this.getControlErrorMessage(control);
  }

  hasJournalFieldError(index: number, controlName: string): boolean {
    return !!this.journalFieldError(index, controlName);
  }

  private getControlErrorMessage(control: AbstractControl | null): string {
    if (!control || !control.errors || !control.touched) return '';

    // ✅ كل الرسايل من الباك
    for (const errorKey of Object.keys(control.errors)) {
      const message = this.formRules.errorMessage(
        'scientificPublishing',
        `internationalResearchEvaluation.*.${this.fieldRuleName(control)}`,
        errorKey,
        control.errors[errorKey],
      );
      if (message) return message;
    }

    return '';
  }

  /** اسم الحقل في القاعدة (بعض الـcontrols اسمها مختلف عن الـAPI). */
  private fieldRuleName(control: AbstractControl | null): string {
    const name = (control as unknown as { _name?: string })?._name;
    return name || '';
  }

  /** أقصى طول للحقل — من قواعد الباك. */
  private limit(path: string, fallback = 255): number {
    const rule = this.formRules.field('scientificPublishing', path);
    return rule?.maxLength ?? fallback;
  }

  /** أقصى عدد مؤلفين — من قواعد الباك. */
  private maxAuthorsLimit(): number {
    const rule = this.formRules.field(
      'scientificPublishing',
      'internationalResearchEvaluation.*.researchAuthors',
    );
    return rule?.maxItems ?? 50;
  }

  /** التحقق من صحة نطاق الصفحات على مستوى البحث */
  hasPageRangeError(index: number): boolean {
    const group = this.journalsFormArray.at(index) as FormGroup | null;
    if (!group) return false;
    return !!group.errors?.['invalidPageRange'] && group.touched;
  }

  pageRangeErrorMessage(index: number): string {
    if (!this.hasPageRangeError(index)) return '';
    return this.formRules.errorMessage(
      'scientificPublishing',
      'internationalResearchEvaluation.*.pageCountTo',
      'invalidPageRange',
    );
  }
  
  onJournalFieldInput(index: number, controlName: string): void {
    const path = this.journalErrorPath(index, controlName);
    if (path) this.serverErrors.clearByPrefix(path);
  }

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
      (fieldPath.includes('.')
        ? JOURNAL_CONTROL_BY_PATH[fieldPath.slice(0, fieldPath.lastIndexOf('.'))]
        : undefined);
    if (!controlName) return null;

    const group = this.journalsFormArray.at(index) as FormGroup | null;
    return group?.get(controlName) ?? null;
  }

  private unmappedServerErrorMessages(): string[] {
    return Object.entries(this.serverErrors.snapshot())
      .filter(([path]) => !this.controlForServerPath(path))
      .map(([, message]) => message);
  }

  private markServerErrorsTouched(): void {
    Object.keys(this.serverErrors.snapshot()).forEach((path) => {
      this.controlForServerPath(path)?.markAsTouched();
    });
  }

  private handleSaveError(err: any): void {
    const banner = this.serverErrors.apply(err, 'فشل حفظ التعديلات');
    // الـsetter يعرض الإشعار تلقائيًا، فلا داعي لإشعار آخر
    this.editErrorMessage =
      [banner, ...this.unmappedServerErrorMessages()]
        .filter(Boolean)
        .join('، ') || 'فشل حفظ التعديلات، حاول مرة أخرى';
    this.markServerErrorsTouched();
  }

  asFormGroup(ctrl: any): FormGroup {
    return ctrl as FormGroup;
  }

  /* =========================================================
     Validators مطابقة للـ Backend
   ========================================================= */

  /** Validator للتحقق من صحة الـ URL (http/https فقط) */
  private httpUrlValidator(): ValidatorFn {
    return (control: AbstractControl): ValidationErrors | null => {
      const value = String(control.value ?? '').trim();
      if (!value) return null;

      try {
        const { protocol } = new URL(value);
        return protocol === 'http:' || protocol === 'https:'
          ? null
          : { invalidHttpUrl: true };
      } catch {
        return { invalidHttpUrl: true };
      }
    };
  }

  /** Validator للتحقق من نطاق الصفحات */
  private pageRangeValidator(): ValidatorFn {
    return (group: AbstractControl): ValidationErrors | null => {
      const from = String(group.get('pageCountFrom')?.value ?? '').trim();
      const to = String(group.get('pageCountTo')?.value ?? '').trim();

      const bothDigits = DIGITS_ONLY.test(from) && DIGITS_ONLY.test(to);

      if (bothDigits && Number(from) > Number(to)) {
        return { invalidPageRange: true };
      }
      return null;
    };
  }

  /** الحد الأقصى لعدد المؤلفين (Validators.maxLength بيشتغل على length الـFormArray كمان) */
  private maxAuthorsValidator(): ValidatorFn {
    return (arr: AbstractControl): ValidationErrors | null => {
      const length = Array.isArray(arr.value) ? arr.value.length : 0;
      return length > this.maxAuthorsLimit()
        ? {
            maxlength: {
              requiredLength: this.maxAuthorsLimit(),
              actualLength: length,
            },
          }
        : null;
    };
  }

  /** منع تكرار المؤلفين */
  private uniqueAuthorsValidator(): ValidatorFn {
    return (arr: AbstractControl): ValidationErrors | null => {
      const values = (Array.isArray(arr.value) ? arr.value : [])
        .map((v: unknown) => String(v ?? '').trim())
        .filter((v: string) => v.length > 0);
      return new Set(values).size !== values.length
        ? { duplicateAuthors: true }
        : null;
    };
  }

  /** مزامنة شرط الـquartile مع حالة isDrafted + active */
  private syncQuartileValidators(group: FormGroup): void {
    const drafted = !!group.get('isDrafted')?.value;

    const apply = (activeName: string, quartileName: string) => {
      const ctrl = group.get(quartileName);
      if (!ctrl) return;
      if (drafted && group.get(activeName)?.value) {
        ctrl.setValidators([Validators.required]);
      } else {
        ctrl.clearValidators();
      }
      ctrl.updateValueAndValidity({ emitEvent: false });
    };

    apply('wosActive', 'wosQuartile');
    apply('scopusActive', 'scopusQuartile');
  }


  /* =========================================================
     Create Journal Group with all validators
  ========================================================= */
  private createJournalGroup(j: JournalEntry): FormGroup {
    const fd: any = (j as any)?.financialDetails || {};
    const p: any = fd?.payment || {};
    const wos: any = (j as any)?.wosClassification || {};
    const scopus: any = (j as any)?.scopusClassification || {};

    const group: FormGroup = this.fb.group({
      _id: [j._id || ''],

      // ===== البحث =====
      researchTitle: [
        j.researchTitle || '',
        [Validators.required, Validators.maxLength(this.limit('internationalResearchEvaluation.*.researchTitle'))],
      ],
      researchUrl: [
        (j as any).researchUrl || '',
        [Validators.maxLength(this.limit('internationalResearchEvaluation.*.researchUrl')), this.httpUrlValidator()],
      ],
      DOIFactor: [
        (j as any).DOIFactor || '',
        [Validators.maxLength(this.limit('internationalResearchEvaluation.*.DOIFactor'))],
      ],
      impactFactor: [(j as any).impactFactor ?? null, [Validators.min(0)]],
      publishDate: [toDateInputValue((j as any).publishDate)],
      pageCountFrom: [
        (j as any).pageCountFrom ?? '',
        [Validators.maxLength(this.limit('internationalResearchEvaluation.*.pageCountFrom'))],
      ],
      pageCountTo: [
        (j as any).pageCountTo ?? '',
        [Validators.maxLength(this.limit('internationalResearchEvaluation.*.pageCountFrom'))],
      ],

      // ===== المجلة =====
      journalTitle: [
        (j as any).journalTitle || '',
        [Validators.maxLength(this.limit('internationalResearchEvaluation.*.journalTitle'))],
      ],
      journalUrl: [
        (j as any).journalUrl || '',
        [Validators.maxLength(this.limit('internationalResearchEvaluation.*.researchUrl')), this.httpUrlValidator()],
      ],
      journal_ISSN: [
        (j as any).journal_ISSN || '',
        [Validators.maxLength(this.limit('internationalResearchEvaluation.*.journal_ISSN'))],
      ],
      journalRole: [(j as any).journalRole || ''],

      // ===== التصنيف =====
      isDrafted: [!!(j as any).isDrafted],
      wosActive: [!!wos.active],
      wosQuartile: [wos.wosQuartile || ''],
      scopusActive: [!!scopus.active],
      scopusQuartile: [scopus.scopusQuartile || ''],

      // ===== الدفع =====
      isPaidByApplicant: [!!fd.isPaidByApplicant],
      paymentValueNumber: [p.valueNumber ?? null, [Validators.min(0)]],
      paymentValueWords: [p.valueWords || ''],
      paymentCurrency: [p.currency || 'EGP'],
      paymentName: [p.name || ''],
      paymentMethod: [p.method || ''],
      paymentReceiptNumber: [
        p.receiptNumber || '',
        [Validators.maxLength(this.limit('internationalResearchEvaluation.*.financialDetails.payment.receiptNumber'))],
      ],
      paymentDate: [toDateInputValue(p.date)],

      // ===== حالة البحث =====
      journalStatus: [(j as any).status || 'pending'],
      journalRejectionReason: [
        (j as any).rejectionReason ||
          (j as any).reviewReason ||
          '',
      ],
    });

    // Validator نطاق الصفحات على مستوى الـgroup
    group.setValidators(this.pageRangeValidator());

    // Validator ديناميكي: سبب الرفض مطلوب لو الحالة "مرفوض"
    const initialStatus = group.get('journalStatus')?.value;
    if (initialStatus === 'rejected') {
      group.get('journalRejectionReason')?.setValidators([Validators.required]);
    }

    group
      .get('journalStatus')
      ?.valueChanges.pipe(takeUntil(this.destroy$))
      .subscribe((status: string) => {
        const reasonCtrl = group.get('journalRejectionReason');
        if (status === 'rejected') {
          reasonCtrl?.setValidators([Validators.required]);
        } else {
          reasonCtrl?.clearValidators();
        }
        reasonCtrl?.updateValueAndValidity({ emitEvent: false });
      });

    // Validator ديناميكي: WOS/Scopus quartile مطلوب لو isDrafted و active
    this.syncQuartileValidators(group);

    ['isDrafted', 'wosActive', 'scopusActive'].forEach((name) => {
      group
        .get(name)
        ?.valueChanges.pipe(takeUntil(this.destroy$))
        .subscribe(() => this.syncQuartileValidators(group));
    });

    // Validator ديناميكي: قيمة الدفع مطلوبة لو isPaidByApplicant=false
    const initialPaid = group.get('isPaidByApplicant')?.value;
    if (!initialPaid) {
      group
        .get('paymentValueNumber')
        ?.setValidators([Validators.required, Validators.min(0)]);
      group.get('paymentValueWords')?.setValidators([Validators.required]);
    }

    group
      .get('isPaidByApplicant')
      ?.valueChanges.pipe(takeUntil(this.destroy$))
      .subscribe((isPaid: boolean) => {
        const valueCtrl = group.get('paymentValueNumber');
        const wordsCtrl = group.get('paymentValueWords');

        if (!isPaid) {
          valueCtrl?.setValidators([Validators.required, Validators.min(0)]);
          wordsCtrl?.setValidators([Validators.required]);
        } else {
          valueCtrl?.setValidators([Validators.min(0)]);
          wordsCtrl?.clearValidators();
        }

        valueCtrl?.updateValueAndValidity({ emitEvent: false });
        wordsCtrl?.updateValueAndValidity({ emitEvent: false });
      });

    return group;
  }

  /* =========================================================
     Open / Close Edit Modal
  ========================================================= */
  openEditModal(): void {
    if (!this.application) return;

    this.serverErrors.clearAll();

    this.journalsFormArray.clear();

    const journals = this.getJournals();
    journals.forEach((j) => {
      this.journalsFormArray.push(this.createJournalGroup(j));
    });

    this.initializeEditAttachments();

    this.editForm.patchValue({
      referenceCode: this.application.referenceCode || '',
      status: this.application.status || 'pending',
      statusReason: this.application.statusReason || '',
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

    this.journalsFormArray.clear();

    this.clearEditAttachments();
    this.cdr.markForCheck();
  }

  toggleJournalAccordion(index: number): void {
    this.expandedJournalIndex =
      this.expandedJournalIndex === index ? null : index;
    this.cdr.markForCheck();
  }

  private findFirstInvalidJournalIndex(): number {
    for (let i = 0; i < this.journalsFormArray.length; i++) {
      const group = this.journalsFormArray.at(i) as FormGroup;
      if (group.invalid) return i;
    }
    return -1;
  }

  /* =========================================================
     Edit Attachments
  ========================================================= */
  private initializeEditAttachments(): void {
    this.clearEditAttachments();

    const flatAttachments = this.getAttachments();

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

    // التحقق من النوع والحجم بقواعد الباك
    const validation = this.formRules.validateFile(file);
    if (!validation.valid) {
      this.editErrorMessage = validation.error || 'الملف غير صالح';
      input.value = '';
      this.cdr.markForCheck();
      return;
    }

    const existing = this.getEditFilePreview(entryIndex, category);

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
      if (preview.blob) {
        this.previewService.open(preview.blob, preview.name);
      } else {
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

  /* =========================================================
     Save Edit
  ========================================================= */
  saveEdit(): void {
    if (!this.applicationId || !this.editForm || !this.application) return;

    // mark all as touched لإظهار كل الأخطاء
    this.editForm.markAllAsTouched();

    if (this.editForm.invalid) {
      const firstInvalidIndex = this.findFirstInvalidJournalIndex();
      if (firstInvalidIndex !== -1) {
        this.expandedJournalIndex = firstInvalidIndex;
      }
      this.editErrorMessage =
        'توجد حقول مطلوبة أو قيم غير صحيحة — راجع الأخطاء تحت الحقول';
      this.cdr.markForCheck();
      return;
    }

    const v = this.editForm.value;

    // التحقق من سبب الرفض لكل بحث
    for (let i = 0; i < this.journalsFormArray.length; i++) {
      const jg = this.journalsFormArray.at(i) as FormGroup;
      if (
        jg.get('journalStatus')?.value === 'rejected' &&
        !String(jg.get('journalRejectionReason')?.value || '').trim()
      ) {
        this.editErrorMessage = `يجب إدخال سبب رفض البحث رقم ${i + 1}`;
        this.expandedJournalIndex = i;
        this.cdr.markForCheck();
        return;
      }
    }

    // التحقق من نطاق الصفحات يدوياً (backup)
    for (let i = 0; i < this.journalsFormArray.length; i++) {
      const jg = this.journalsFormArray.at(i) as FormGroup;
      const from = String(jg.get('pageCountFrom')?.value ?? '').trim();
      const to = String(jg.get('pageCountTo')?.value ?? '').trim();

      if (
        DIGITS_ONLY.test(from) &&
        DIGITS_ONLY.test(to) &&
        Number(from) > Number(to)
      ) {
        this.editErrorMessage = `البحث رقم ${i + 1}: ${this.formRules.errorMessage(
          'scientificPublishing',
          'internationalResearchEvaluation.*.pageCountTo',
          'invalidPageRange',
        )}`;
        this.expandedJournalIndex = i;
        this.cdr.markForCheck();
        return;
      }
    }

    this.savingEdit = true;
    this.editErrorMessage = null;

    const updatedApplication: any = {
      ...this.application,
      referenceCode:
        (v.referenceCode || '').trim() || this.application.referenceCode,
      internationalResearchEvaluation: this.buildUpdatedJournals(),
    };

    const isSubmission =
      this.application.status === 'draft' && v.status === 'pending';

    if (isSubmission) {
      updatedApplication.status = 'pending';
    } else {
      delete updatedApplication.status;
      delete updatedApplication.statusReason;
    }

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
          // handleSaveError بيضبط editErrorMessage والـsetter بيعرض الإشعار
          this.handleSaveError(err);
          this.cdr.markForCheck();
        },
      });
  }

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

        status: val.journalStatus || 'pending',
        rejectionReason:
          val.journalStatus === 'rejected'
            ? val.journalRejectionReason?.trim() || ''
            : undefined,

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
    if (!this.canDeleteApplication) return;

    this.showDeleteConfirm = true;
    this.cdr.markForCheck();
  }

  cancelDelete(): void {
    this.showDeleteConfirm = false;
    this.deleting = false;
    this.cdr.markForCheck();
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

  trackByjournal_ISSN(index: number, j: JournalEntry): string {
    return j._id || j.journal_ISSN || String(index);
  }

  trackByFileId(index: number, f: any): string {
    return f._id || f.url || String(index);
  }

  trackByJudgeId(_index: number, j: JudgeOption): string {
    return j._id;
  }
}