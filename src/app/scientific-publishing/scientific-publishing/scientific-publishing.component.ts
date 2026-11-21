// scientific-publishing/scientific-publishing.component.ts
import { Component, OnInit, OnDestroy, inject } from '@angular/core';
import {
  FormBuilder,
  FormGroup,
  FormArray,
  AbstractControl,
  Validators,
  ValidatorFn,
} from '@angular/forms';
import { Router, ActivatedRoute } from '@angular/router';
import { Subject, takeUntil, finalize, filter, take, forkJoin } from 'rxjs';

import { ScientificPublishingService } from '../../core/services/scientific-publishing.service';
import { AwardService } from '../../core/services/award.service';
import { AuthService } from '../../core/services/auth.service';
import { AuthorService } from '../../core/services/author.service';
import { Author } from '../../core/models/author';
import { FileService } from '../../core/services/attachment.service';
import { AttachmentPreviewService } from '../../core/services/attachment-preview.service';
import { ConfirmationService } from '../../core/services/confirmation.service';
import { FormRulesService } from '../../core/services/form-rules.service';
import { FormFieldError } from '../../core/services/form-rules.service';
import { FormValidationService } from '../../core/services/form-validation.service';
import { isScientificPublishingTitle } from '../../core/utils/prize-kind';
import {
  getComponentErrorMessage,
  isErrorPresentedGlobally,
} from '../../core/utils/error-presentation';
import { NotificationService } from '../../core/services/notification.service';
import { authorLabel as displayAuthorLabel } from '../../core/utils/author-display';
import {
  getEffectiveStatus,
  getEffectiveRejectionReason,
} from '../../core/utils/effective-status';
import {
  displayUrl as toDisplayUrl,
  externalHref as toExternalHref,
} from '../../core/utils/url-display';
import {
  extractBackendFieldErrors,
  humanizeValidationMessage,
  formatValidationMessage,
} from '../../core/utils/backend-validation-errors';
import { academicTitle } from '../../core/models/college-department';
import { toDateInputValue } from '../../core/utils/date-input';

import {
  Application,
  JournalEntry,
  NewFilesMap,
  RemovedAttachmentsMap,
  APPLICATION_STATUS,
  CURRENCIES,
  PAYMENT_METHODS,
  JOURNAL_ROLES,
  WOS_QUARTILES,
  SCOPUS_QUARTILES,
  FINANCIAL_CATEGORIES,
  FINANCIAL_CATEGORY_LABELS,
  FINANCIAL_CATEGORY_ICONS,
  FinancialCategory,
  DECLARATION_TEMPLATE_URL,
  createBlankApplication,
  createBlankJournalEntry,
  createBlankFinancialDetails,
  createBlankPayment,
  canEdit,
  getStatusLabel,
} from '../../core/models/scientificPublishingFiles';

const DIGITS_ONLY = /^\d+$/;

@Component({
  selector: 'app-prize-scientific-publishing',
  templateUrl: './scientific-publishing.component.html',
  styleUrls: ['./scientific-publishing.component.css'],
})
export class PrizeScientificPublishingComponent implements OnInit, OnDestroy {
  private fb = inject(FormBuilder);
  private service = inject(ScientificPublishingService);
  private awardService = inject(AwardService);
  private authService = inject(AuthService);
  private authorService = inject(AuthorService);
  private fileService = inject(FileService);
  private previewService = inject(AttachmentPreviewService);
  private confirmationService = inject(ConfirmationService);
  private formRules = inject(FormRulesService);
  private formValidation = inject(FormValidationService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private destroy$ = new Subject<void>();

  readonly roleArea: 'applicant' | 'judge' = this.resolveRoleArea();

  private resolveRoleArea(): 'applicant' | 'judge' {
    const area = this.route.snapshot.data['roleArea'];
    if (area === 'applicant' || area === 'judge') return area;
    return this.authService.getCurrentUser()?.role === 'judge'
      ? 'judge'
      : 'applicant';
  }

  readonly displayUrl = toDisplayUrl;
  readonly externalHref = toExternalHref;

  // ====== State ======
  form!: FormGroup;
  applicationId: string | null = null;
  isEditMode = false;
  loading = false;
  saving = false;
  submitting = false;
  errorMessage = '';
  private readonly notificationService = inject(NotificationService);
  private _successMessage = '';

  get successMessage(): string {
    return this._successMessage;
  }

  set successMessage(value: string) {
    this._successMessage = value;
    if (value) {
      this.notificationService.showSuccess(value);
    }
  }

  currentStep = 1;

  missingFields: string[] = [];
  missingLinks: { key: string; text: string }[] = [];
  private missingLabels = new Map<string, string>();
  private missingFieldLabels = new Map<string, string>();
  private unmappedLabels: string[] = [];

  /**
   * ملخص الأخطاء (للـapp-error-summary في أعلى الفورم).
   * كل خطأ: { key, path, label, message, hint } — الرسالة والهينت من الباك.
   */
  summaryErrors: FormFieldError[] = [];

  /** خريطة: مفتاح الخطأ → رقم الخطوة (كي ينقل الملخص إلى الخطوة الصحيحة). */
  private errorStepByKey = new Map<string, number>();

  /**
   * ✅ هل حاول المستخدم التقديم أم لا.
   * التحقق الكامل (واللون الأحمر) يظهر بعد الضغط على «تقديم» فقط.
   */
  submitAttempted = false;

  /**
   * ✅ وضع المعاينة: التحقق معطّل والرسائل تظهر كتعليمات محايدة.
   * سلوكه مربوط بوضعي «المسودة» في قواعد الباك (validationModes).
   */
  previewMode = false;

  /** وصف وضع المعاينة (من الباك). */
  get previewDescription(): string {
    return this.formRules.validationModes?.['draft']?.description || '';
  }

  /** تفعيل/إلغاء وضع المعاينة. */
  togglePreviewMode(): void {
    this.previewMode = !this.previewMode;
    this.submitAttempted = false;
    this.summaryErrors = [];
    this.missingLabels.clear();
    this.missingFieldLabels.clear();
    this.errorMessage = '';
    this.refreshView();
  }

  /** الخروج من وضع المعاينة والرجوع للسلوك الطبيعي. */
  exitPreviewMode(): void {
    this.previewMode = false;
    this.submitAttempted = false;
    this.summaryErrors = [];
    this.missingLabels.clear();
    this.missingFieldLabels.clear();
    this.errorMessage = '';
    this.refreshView();
  }

  /** تحديث العرض (المكوّن ليس OnPush). */
  private refreshView(): void {
    this.scrollToTop();
  }

  /** التقديم النهائي متعطّل في وضع المعاينة. */
  get canSubmitFinal(): boolean {
    return !this.previewMode && !this.submitting && !this.saving;
  }

  // ====== طيّ/فتح كروت الأبحاث ======
  private openEntries = new Set<number>([0]);

  // ====== Read-only lock ======
  currentStatus: Application['status'] | null = null;

  /** ✅ نسخة من الطلب الحالي للعرض في الـbadges */
  currentApplication: Application | null = null;

  /** ✅ لقطة من البيانات الأصلية لمقارنة التعديلات */
  private originalDataSnapshot = '';

  // ====== قائمة المؤلفين ======
  authorsList: Author[] = [];
  authorsLoading = false;
  authorsOwner: string | null = null;
  private authorsRequestedFor: string | null = null;
  private authorsToken = 0;

  /** معرّف مقدّم الطلب (User id) — يُستبعد من قيم المؤلفين حتى لا يُرسل كصف ملكية. */
  private applicantAuthorId: string | null = null;

  /** هل المستخدم الحالي هو صاحب الطلب المحمّل؟ (يُحدَّد عند التحميل — المحكّم ممكن يكون متقدمًا أيضًا) */
  private isOwnApplication = true;

  /** المحكّم المعيَّن يعدّل طلب متقدم آخر — الحفظ يحافظ على الحالة ولا يُقدّم الطلب. */
  get isJudgeExternalEdit(): boolean {
    return (
      this.roleArea === 'judge' &&
      this.isEditMode &&
      !this.isOwnApplication &&
      !!this.currentStatus &&
      this.currentStatus !== APPLICATION_STATUS.DRAFT
    );
  }

  /** الطلب مقفول للعرض فقط */
  get isReadOnly(): boolean {
    if (this.isJudgeExternalEdit) return false;
    if (!this.isEditMode || !this.currentStatus) return false;
    return !canEdit({ status: this.currentStatus } as Application);
  }

  /** اسم الحالة بالعربي */
  get currentStatusLabel(): string {
    return this.currentStatus ? getStatusLabel(this.currentStatus) : '';
  }

  /**
   * ✅ هل يوجد تظلم مفتوح على الطلب؟
   * - إذا كانت الحالة "تظلم" (GRIEVANCE) → true
   * - إذا كانت الحالة "تعديل أثناء تظلم" (GRIEVANCE_EDITING) → true
   *   (كي يتحول الضغط على «إرسال» إلى "تظلم"، ويبقى الضغط على «حفظ» في التعديل)
   * - إذا وُجد grievanceAt على الطلب → true
   */
  get isGrievance(): boolean {
    return (
      this.currentStatus === APPLICATION_STATUS.GRIEVANCE ||
      this.currentStatus === APPLICATION_STATUS.GRIEVANCE_EDITING ||
      !!(this.currentApplication as any)?.grievanceAt
    );
  }

  /** ✅ هل يوجد اختلاف بين حالة الطلب وحالة التظلم؟ */
  get isEditingGrievance(): boolean {
    return this.isEditMode && this.isGrievance && !this.isReadOnly;
  }

  /**
   * ✅ هل عدّل المستخدم شيئًا الآن (لم يُحفظ بعد)؟
   * يعمل فقط في حالة التظلم
   */
  get hasUnsavedEdits(): boolean {
    if (!this.isGrievance || !this.form || !this.originalDataSnapshot) {
      return false;
    }

    const current = JSON.stringify({
      personalData: this.personalDataGroup.value,
      entries: this.entries.value,
    });

    return current !== this.originalDataSnapshot;
  }

  /**
   * ✅ هل الطلب اتعدّل بعد التظلم (من السيرفر أو محلياً)؟
   * إذا وُجدت تعديلات غير محفوظة → true
   * لو الباك رجّع editedAfterGrievance = true → true
   */
  get wasEditedAfterGrievance(): boolean {
    if (this.hasUnsavedEdits) return true;
    return !!(this.currentApplication as any)?.editedAfterGrievance;
  }

  readonly TOTAL_STEPS = 3;
  readonly STEPS = [
    { num: 1, label: 'بيانات المتقدم', icon: 'fa-solid fa-user' },
    { num: 2, label: 'الأقسام التخصصية', icon: 'fa-solid fa-book-open' },
    { num: 3, label: 'المراجعة والإرسال', icon: 'fa-solid fa-paper-plane' },
  ];

  // ====== Constants (من الباك) ======
  get MAX_JOURNAL_ENTRIES(): number {
    return this.formRules.maxEntries('scientificPublishing');
  }
  get MAX_FILE_SIZE_MB(): number {
    return this.formRules.maxFileSizeMb;
  }
  readonly CURRENCIES = CURRENCIES;
  readonly PAYMENT_METHODS = PAYMENT_METHODS;
  readonly JOURNAL_ROLES = JOURNAL_ROLES;
  readonly WOS_QUARTILES = WOS_QUARTILES;
  readonly SCOPUS_QUARTILES = SCOPUS_QUARTILES;

  readonly FINANCIAL_CATEGORIES = FINANCIAL_CATEGORIES;
  readonly FINANCIAL_CATEGORY_LABELS = FINANCIAL_CATEGORY_LABELS;
  readonly FINANCIAL_CATEGORY_ICONS = FINANCIAL_CATEGORY_ICONS;
  readonly DECLARATION_TEMPLATE_URL = DECLARATION_TEMPLATE_URL;

  readonly ENTRY_STATUS_LABELS: Record<string, string> = {
    pending: 'معلّق',
    approved: 'مقبول',
    rejected: 'مرفوض',
  };

  readonly ENTRY_STATUS_COLORS: Record<string, string> = {
    pending: 'yellow',
    approved: 'green',
    rejected: 'red',
  };

  // ====== Award ======
  currentAward: { _id: string; title: string } | null = null;
  private pendingAwardId: string | null = null;
  private awardsLoaded = false;

  // ====== Files ======
  newFiles: NewFilesMap = {};
  removedAttachments: RemovedAttachmentsMap = {};
  filePreviews: Record<number, Record<string, { url: string; name: string }>> =
    {};

  validationErrors: Record<string, string> = {};

  // ============================================================
  // Lifecycle
  // ============================================================
  ngOnInit(): void {
    this.buildForm();
    this.loadAward();
    this.loadAuthors();
    this.prefillUserData();

    this.route.paramMap.pipe(takeUntil(this.destroy$)).subscribe((params) => {
      const id = params.get('id');
      if (id) {
        this.applicationId = id;
        this.isEditMode = true;
        this.loadApplication(id);
      } else {
        this.applicationId = null;
        this.isEditMode = false;
        const awardIdFromQuery =
          this.route.snapshot.queryParamMap.get('awardId');
        if (awardIdFromQuery) this.applyAwardId(awardIdFromQuery);
      }
    });

    this.route.queryParamMap.pipe(takeUntil(this.destroy$)).subscribe((qp) => {
      const awardId = qp.get('awardId');
      if (awardId && !this.isEditMode) this.applyAwardId(awardId);
    });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
    this.revokeAllPreviews();
  }

  // ============================================================
  // Prefill
  // ============================================================
  private prefillUserData(): void {
    this.authService.currentUser$
      .pipe(filter((u) => !!u), take(1), takeUntil(this.destroy$))
      .subscribe((user: any) => {
        this.applicantAuthorId = String(user.id || user._id || '') || null;
        this.personalDataGroup.patchValue(
          {
            fullName: user.fullName || '',
            email: user.email || '',
            NID: user.NID || '',
            phoneNumber: user.phoneNumber || '',
            college: academicTitle(user.college),
            department: academicTitle(user.department),
          },
          { emitEvent: false },
        );
      });
  }

  // ============================================================
  // Form Building
  // ============================================================
  private buildForm(): void {
    this.form = this.fb.group({
      awardId: [
        null,
        this.ruleValidators('awardId'),
      ],
      personalData: this.fb.group({
        fullName: [''],
        email: [''],
        NID: [''],
        phoneNumber: [''],
        college: [''],
        department: [''],
      }),
      entries: this.fb.array([this.createEntryGroup()]),
    });
  }

  /** يبني Angular validators من قواعد الباك فقط. */
  private ruleValidators(path: string): ValidatorFn[] {
    const rule = this.formRules.field('scientificPublishing', path);
    if (!rule) return [];
    const validators: ValidatorFn[] = [];
    if (rule.required || rule.requiredOnSubmit) validators.push(Validators.required);
    if (rule.maxLength) validators.push(Validators.maxLength(rule.maxLength));
    if (rule.min !== undefined) validators.push(Validators.min(rule.min));
    if (rule.max !== undefined) validators.push(Validators.max(rule.max));
    if (rule.format === 'url') validators.push(this.optionalHttpUrlValidator());
    return validators;
  }

  /** هل العنصر هو صف مقدّم الطلب (isApplicant أو نفس User id)؟ */
  private isApplicantAuthor(author: any): boolean {
    if (author && typeof author === 'object' && author.isApplicant === true) {
      return true;
    }
    const authorId = String(
      typeof author === 'string' ? author : author?._id || '',
    ).trim();
    return !!authorId && !!this.applicantAuthorId && authorId === this.applicantAuthorId;
  }

  private createEntryGroup(entry?: JournalEntry): FormGroup {
    const e = entry || createBlankJournalEntry();
    const fd = e.financialDetails || createBlankFinancialDetails();
    const p = fd.payment || createBlankPayment();

    const group = this.fb.group({
      _id: [e._id || null],
      status: [getEffectiveStatus(e as any) ?? null],
      rejectionReason: [getEffectiveRejectionReason(e as any)],

      // ✅ كل القيود من قواعد الباك (config/formRules.js)
      journalTitle: [
        e.journalTitle || '',
        this.ruleValidators('internationalResearchEvaluation.*.journalTitle'),
      ],
      journalUrl: [
        e.journalUrl || '',
        this.ruleValidators('internationalResearchEvaluation.*.journalUrl'),
      ],
      isDrafted: [!!e.isDrafted],
      wosClassification: this.fb.group({
        active: [!!e.wosClassification?.active],
        wosQuartile: [e.wosClassification?.wosQuartile || null],
      }),
      scopusClassification: this.fb.group({
        active: [!!e.scopusClassification?.active],
        scopusQuartile: [e.scopusClassification?.scopusQuartile || null],
      }),
      journalRole: [
        e.journalRole || '',
        this.ruleValidators('internationalResearchEvaluation.*.journalRole'),
      ],
      impactFactor: [
        e.impactFactor ?? null,
        this.ruleValidators('internationalResearchEvaluation.*.impactFactor'),
      ],
      researchTitle: [
        e.researchTitle || '',
        this.ruleValidators('internationalResearchEvaluation.*.researchTitle'),
      ],
      researchUrl: [
        e.researchUrl || '',
        this.ruleValidators('internationalResearchEvaluation.*.researchUrl'),
      ],
      researchAuthors: this.fb.array(
        (() => {
          const authors = (e.researchAuthors?.length ? e.researchAuthors : [''])
            .filter((a: any) => !this.isApplicantAuthor(a));
          return (authors.length ? authors : ['']).map((a: any) => {
            const val =
              a && typeof a === 'object' ? String((a as any)._id || '') : a;
            return this.fb.control(val || '');
          });
        })(),
        [this.uniqueAuthorsValidator()],
      ),
      publishDate: [
        // ✅ الباك يرجّع ISO-8601 ("2026-09-30T00:00:00.000Z") — نحوّله
        //    إلى "YYYY-MM-DD" ليعرض `<input type="date">` بشكل صحيح.
        toDateInputValue(e.publishDate),
        this.ruleValidators('internationalResearchEvaluation.*.publishDate'),
      ],
      journal_ISSN: [
        e.journal_ISSN || '',
        this.ruleValidators('internationalResearchEvaluation.*.journal_ISSN'),
      ],
      pageCountFrom: [
        e.pageCountFrom || '',
        this.ruleValidators('internationalResearchEvaluation.*.pageCountFrom'),
      ],
      pageCountTo: [
        e.pageCountTo || '',
        this.ruleValidators('internationalResearchEvaluation.*.pageCountTo'),
      ],
      DOIFactor: [
        e.DOIFactor || '',
        this.ruleValidators('internationalResearchEvaluation.*.DOIFactor'),
      ],
      financialDetails: this.fb.group({
        isPaidByApplicant: [!!fd.isPaidByApplicant],
        payment: this.fb.group({
          valueNumber: [
            p.valueNumber ?? null,
            this.ruleValidators(
              'internationalResearchEvaluation.*.financialDetails.payment.valueNumber',
            ),
          ],
          valueWords: [p.valueWords || ''],
          currency: [p.currency || 'EGP'],
          date: [toDateInputValue(p.date)],
          name: [p.name || ''],
          receiptNumber: [p.receiptNumber || ''],
          method: [p.method || 'نقدي'],
        }),
      }),
    });

    // ✅ validator على مستوى الـentry (pageRange)
    group.setValidators(this.pageRangeValidator());

    return group;
  }

  getEntrySummary(i: number): string {
    const g = this.getEntryGroup(i);
    const title = (g.get('researchTitle')?.value || '').trim();
    const journal = (g.get('journalTitle')?.value || '').trim();
    if (title && journal) return `${title} — ${journal}`;
    if (title) return title;
    if (journal) return journal;
    return 'لم يتم إدخال بيانات البحث بعد';
  }

  // ============================================================
  // Validators (مطابقة للـBackend)
  // ============================================================

  /** ✅ Optional URL — نفس قاعدة الباك: الفراغ مسموح، لكن وجود قيمة يستلزم http/https */
  private optionalHttpUrlValidator() {
    return (control: AbstractControl): { [key: string]: any } | null => {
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

  /** ✅ نطاق الصفحات — نفس قاعدة الباك isInvalidPageRange */
  private pageRangeValidator() {
    return (group: AbstractControl): { [key: string]: any } | null => {
      const from = String(group.get('pageCountFrom')?.value ?? '').trim();
      const to = String(group.get('pageCountTo')?.value ?? '').trim();

      const bothDigits = DIGITS_ONLY.test(from) && DIGITS_ONLY.test(to);

      if (bothDigits && Number(from) > Number(to)) {
        return { invalidPageRange: true };
      }
      return null;
    };
  }

  /** ✅ منع تكرار المؤلفين — نفس قاعدة الباك */
  private uniqueAuthorsValidator() {
    return (arr: AbstractControl): { [key: string]: any } | null => {
      const values = (Array.isArray(arr.value) ? arr.value : [])
        .map((v) => String(v ?? '').trim())
        .filter((v) => v.length > 0);

      return new Set(values).size !== values.length
        ? { duplicateAuthors: true }
        : null;
    };
  }

  // ============================================================
  // حالة البحث + سبب الرفض
  // ============================================================
  getEntryStatus(i: number): string | null {
    return this.getEntryGroup(i).get('status')?.value ?? null;
  }

  getEntryStatusLabel(i: number): string {
    const status = this.getEntryStatus(i);
    return status ? (this.ENTRY_STATUS_LABELS[status] ?? status) : '';
  }

  getEntryStatusColor(i: number): string {
    const status = this.getEntryStatus(i);
    return status ? (this.ENTRY_STATUS_COLORS[status] ?? 'gray') : 'gray';
  }

  getEntryRejectionReason(i: number): string | null {
    if (this.getEntryStatus(i) !== 'rejected') return null;
    const reason = this.getEntryGroup(i).get('rejectionReason')?.value;
    return String(reason ?? '').trim() || null;
  }

  // ============================================================
  // طيّ / فتح كروت الأبحاث
  // ============================================================
  isEntryOpen(i: number): boolean {
    return this.openEntries.has(i);
  }

  toggleEntry(i: number): void {
    if (this.openEntries.has(i)) this.openEntries.delete(i);
    else this.openEntries.add(i);
  }

  openEntry(i: number): void {
    this.openEntries.add(i);
  }

  openAllEntries(): void {
    this.entries.controls.forEach((_, i) => this.openEntries.add(i));
  }

  collapseAllEntries(): void {
    this.openEntries.clear();
  }

  get allEntriesOpen(): boolean {
    return (
      this.entries.length > 0 && this.openEntries.size === this.entries.length
    );
  }

  focusEntry(i: number): void {
    this.currentStep = 2;
    this.openEntry(i);
    this.scrollToTop();
    setTimeout(() => this.scrollToAnchor(`entry-card-${i}`), 80);
  }

  private scrollToAnchor(anchor: string): HTMLElement | null {
    const el = document.getElementById(anchor);
    if (!el) return null;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el.classList.add('flash-highlight');
    setTimeout(() => el.classList.remove('flash-highlight'), 1600);
    return el;
  }

  // ====== Getters ======
  get personalDataGroup(): FormGroup {
    return this.form.get('personalData') as FormGroup;
  }

  get entries(): FormArray {
    return this.form.get('entries') as FormArray;
  }

  getEntryGroup(i: number): FormGroup {
    return this.entries.at(i) as FormGroup;
  }

  getAuthorsArray(i: number): FormArray {
    return this.getEntryGroup(i).get('researchAuthors') as FormArray;
  }

  isPaidByApplicant(i: number): boolean {
    return !!this.getEntryGroup(i).get('financialDetails.isPaidByApplicant')
      ?.value;
  }

  // ============================================================
  // Financial attachments helpers
  // ============================================================
  isDeclarationRequired(entryIdx: number): boolean {
    return !this.isPaidByApplicant(entryIdx);
  }

  isFinancialCategoryRequired(
    entryIdx: number,
    cat: FinancialCategory,
  ): boolean {
    if (cat === 'invoiceFile' || cat === 'confirmationFile') return true;
    return this.isDeclarationRequired(entryIdx);
  }

  hasFieldControl(key: string): boolean {
    if (key === 'awardId') return !!this.form.get('awardId');

    if (key.startsWith('personal-')) {
      return !!this.personalDataGroup.get(key.slice('personal-'.length));
    }

    const entry = /^entry-(\d+)-(.+)$/.exec(key);
    if (!entry) return false;

    const [, index, control] = entry;
    return !!this.entries.at(Number(index))?.get(control);
  }

  hasFinancialFile(entryIdx: number, cat: FinancialCategory): boolean {
    return !!this.filePreviews[entryIdx]?.[cat];
  }

  getFinancialFilePreview(entryIdx: number, cat: FinancialCategory) {
    return this.filePreviews[entryIdx]?.[cat] || null;
  }

  onFinancialFileSelected(
    event: Event,
    entryIdx: number,
    cat: FinancialCategory,
  ): void {
    this.onFileSelected(event, entryIdx, cat);
  }

  removeFinancialFile(entryIdx: number, cat: FinancialCategory): void {
    this.removeFile(entryIdx, cat);
  }

  viewFinancialFile(entryIdx: number, cat: FinancialCategory): void {
    const preview = this.filePreviews[entryIdx]?.[cat];
    if (!preview) return;

    if (preview.url.startsWith('blob:')) {
      this.previewService.openUrl(
        preview.url,
        preview.name || preview.url.split('/').pop() || 'attachment',
      );
      return;
    }

    const fileName = preview.url.split('/').pop() || '';

    this.fileService
      .fetchAttachmentViewBlob({ url: preview.url })
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (blob) => {
          this.previewService.open(blob, fileName);
        },
        error: async (err) => {
          const msg = await this.fileService.parseBlobError(err);
          if (!isErrorPresentedGlobally(err)) {
            this.errorMessage = 'فشل عرض الملف: ' + msg;
          }
        },
      });
  }

  downloadDeclarationTemplate(): void {
    const link = document.createElement('a');
    link.href = this.DECLARATION_TEMPLATE_URL;
    link.download = 'قرار_عدم_السداد.pdf';
    document.body.appendChild(link);
    link.click();
    link.remove();
  }

  // ============================================================
  // Stepper
  // ============================================================

  /**
   * ✅ الانتقال بين الخطوات:
   * - وضع المعاينة: تنقل حر بلا تحقق.
   * - الانتقال للأمام عبر الـstepper: يجب أن تكون الخطوات السابقة صحيحة.
   * - «التالي»: يتحقق من الخطوة الحالية فقط.
   * - «السابق»: مسموح دائمًا.
   */
  goToStep(step: number): void {
    if (step < 1 || step > this.TOTAL_STEPS) return;

    if (this.previewMode) {
      this.moveToStep(step);
      return;
    }

    if (step > this.currentStep) {
      for (let s = 1; s < step; s++) {
        if (this.validateStepForNavigation(s)) return;
      }
    }

    this.moveToStep(step);
  }

  nextStep(): void {
    if (this.currentStep >= this.TOTAL_STEPS) return;

    // «التالي» يتحقق من الخطوة الحالية فقط.
    if (!this.previewMode && this.validateStepForNavigation(this.currentStep)) {
      return;
    }

    this.moveToStep(this.currentStep + 1);
  }

  prevStep(): void {
    if (this.currentStep > 1) this.moveToStep(this.currentStep - 1);
  }

  private moveToStep(step: number): void {
    this.currentStep = step;
    this.dismissError();
    this.scrollToTop();
  }

  /** يتحقق من خطوة واحدة عند التنقل ويعرض رسائلها فقط. */
  private validateStepForNavigation(step: number): boolean {
    // لا نُظهر الأخطاء إلا إذا كانت الخطوة بها خطأ فعلي.
    if (this.collectMissing(step).length) {
      this.submitAttempted = true;
    }
    return this.showMissingFields([step]);
  }

  /* ============================================================
     تقرير البيانات الناقصة
  ============================================================ */
  private showMissingFields(steps: number[]): boolean {
    const report: { key: string; label: string; inline: string }[] = [];
    const labels = new Map<string, string>();
    const bannerLabels = new Map<string, string>();
    const summary: FormFieldError[] = [];
    // خريطة: مفتاح الخطأ → رقم الخطوة (كي ينقل الضغط في الملخص إلى الخطوة الصحيحة)
    const stepByKey = new Map<string, number>();

    for (const step of steps) {
      for (const item of this.collectMissing(step)) {
        labels.set(item.key, item.inline);
        const bannerLabel =
          steps.length > 1 ? `الخطوة ${step} — ${item.label}` : item.label;
        bannerLabels.set(item.key, bannerLabel);
        report.push({ ...item, label: bannerLabel });
        summary.push({
          key: item.key,
          path: item.key,
          label: item.label,
          message: item.inline,
          hint: '',
        });
        stepByKey.set(item.key, step);
      }
    }

    this.missingFields = report.map((i) => i.label);
    this.missingLinks = report.map((i) => ({ key: i.key, text: i.label }));
    this.missingLabels = labels;
    this.missingFieldLabels = bannerLabels;
    this.unmappedLabels = [];
    this.summaryErrors = summary;
    this.errorStepByKey = stepByKey;

    if (!report.length) return false;

    // ✅ بعد «التالي» أو «تقديم»: تُعلَّم الحقول التي فيها خطأ كـtouched
    // كي يظل الخطأ ظاهرًا دون لمس خطوات أخرى.
    for (const step of steps) this.markStepTouched(step);

    // الانتقال ل أول خطوة فيها أخطاء
    const firstStep =
      steps.find((s) => this.collectMissing(s).length) ?? steps[0];
    this.currentStep = firstStep;
    this.errorMessage = '';
    this.scrollToTop();
    setTimeout(() => this.focusFirstError(), 80);
    return true;
  }

  /** يعلّم كل حقول خطوة معيّنة كـtouched (للتحقق عند «التالي»). */
  private markStepTouched(step: number): void {
    if (step === 1) {
      this.personalDataGroup.markAllAsTouched();
      return;
    }
    if (step === 2) {
      this.entries.controls.forEach((control) => control.markAllAsTouched());
    }
  }

  /** مسار الـcontrol داخل كارت البحث من اسم الحقل في مفتاح الخطأ. */
  private entryControlPath(control: string): string {
    const map: Record<string, string> = {
      wosQuartile: 'wosClassification.wosQuartile',
      scopusQuartile: 'scopusClassification.scopusQuartile',
      isPaidByApplicant: 'financialDetails.isPaidByApplicant',
      valueNumber: 'financialDetails.payment.valueNumber',
      valueWords: 'financialDetails.payment.valueWords',
      currency: 'financialDetails.payment.currency',
      paymentDate: 'financialDetails.payment.date',
      payerName: 'financialDetails.payment.name',
      receiptNumber: 'financialDetails.payment.receiptNumber',
      paymentMethod: 'financialDetails.payment.method',
    };
    return map[control] || control;
  }

  /** يرجّع الـcontrol المسؤول عن مفتاح خطأ (لو موجود). */
  private controlForErrorKey(key: string): AbstractControl | null {
    const personal = /^personal-(.+)$/.exec(key);
    if (personal) return this.personalDataGroup.get(personal[1]);

    if (key === 'awardId' || key === 'status') return this.form.get(key);

    const entry = /^entry-(\d+)-(.+)$/.exec(key);
    if (entry) {
      const group = this.getEntryGroup(Number(entry[1]));
      if (!group) return null;
      return group.get(this.entryControlPath(entry[2]));
    }

    return this.form.get(key);
  }

  /** ✅ الخطأ ظاهر بعد أن يضغط المستخدم «تقديم» أو «حفظ» فقط (submitAttempted). */
  private isErrorVisible(key: string): boolean {
    return this.submitAttempted;
  }

  /** رسالة الخطأ الحالية للحقل من قواعد الباك (لو الحقل ظاهر). */
  private inlineError(key: string): string {
    const step = key.startsWith('entry-') ? 2 : 1;
    return this.collectMissing(step).find((item) => item.key === key)?.inline || '';
  }

  private get(source: any, path: string): any {
    return path
      .split('.')
      .reduce((acc, key) => (acc == null ? acc : acc[key]), source);
  }

  private collectMissing(
    step: number,
  ): { key: string; label: string; inline: string; message: string; hint: string }[] {
    const out: {
      key: string;
      label: string;
      inline: string;
      message: string;
      hint: string;
    }[] = [];
    const add = (
      key: string,
      label: string,
      inline: string,
      message = inline,
      hint = '',
    ) => out.push({ key, label, inline, message, hint });

    // الحالة لا يختارها المتقدم من الفورم؛ تُحدَّد برمجيًا عند الحفظ/الإرسال.
    // لذلك لا نعرض خطأ "حالة الطلب مطلوبة" قبل أن يصل submitApplication
    // إلى تحديد pending أو grievance.
    const errors = this.formRules
      .validateForm('scientificPublishing', this.form, {
        internationalResearchEvaluation: 'entries',
      })
      .filter((error) => error.path !== 'status');

    const isEntryPath = (path: string) =>
      path.startsWith('internationalResearchEvaluation');

    for (const error of errors) {
      const inEntries = isEntryPath(error.path);
      if (step === 1 && inEntries) continue;
      if (step === 2 && !inEntries) continue;

      const mapped = this.toEntryKey(error.path);
      const key = mapped?.key || error.path;
      const label = error.label;
      const inline = error.hint
        ? `${error.message} — ${error.hint}`
        : error.message;
      add(key, label, inline, error.message, error.hint);
    }

    if (step === 2) {
      const journals: any[] = this.entries.value || [];
      journals.forEach((j, i) => {
        const prefix = journals.length > 1 ? `البحث رقم ${i + 1}: ` : '';
        const addRule = (path: string, control: string) => {
          const label = this.formRules.label('scientificPublishing', path);
          const hint = this.formRules.hint('scientificPublishing', path);
          const required = this.formRules.message(
            'scientificPublishing',
            path,
            'required',
          );
          add(
            `entry-${i}-${control}`,
            `${prefix}${label}`,
            hint ? `${required} — ${hint}` : required,
            required,
            hint,
          );
        };

        if (
          j?.isDrafted &&
          j?.wosClassification?.active &&
          !String(j.wosClassification.wosQuartile ?? '').trim()
        ) {
          addRule(
            'internationalResearchEvaluation.*.wosClassification.wosQuartile',
            'wosQuartile',
          );
        }
        if (
          j?.isDrafted &&
          j?.scopusClassification?.active &&
          !String(j.scopusClassification.scopusQuartile ?? '').trim()
        ) {
          addRule(
            'internationalResearchEvaluation.*.scopusClassification.scopusQuartile',
            'scopusQuartile',
          );
        }

        if (j?.financialDetails?.isPaidByApplicant) {
          const payment = j.financialDetails.payment || {};
          const required: Array<[string, string, string]> = [
            ['valueNumber', 'valueNumber', 'valueNumber'],
            ['valueWords', 'valueWords', 'valueWords'],
            ['currency', 'currency', 'currency'],
            ['date', 'paymentDate', 'date'],
            ['name', 'payerName', 'name'],
            ['receiptNumber', 'receiptNumber', 'receiptNumber'],
            ['method', 'paymentMethod', 'method'],
          ];
          for (const [key, control, api] of required) {
            const value = payment[key];
            if (value === null || value === undefined || String(value).trim() === '') {
              addRule(
                `internationalResearchEvaluation.*.financialDetails.payment.${api}`,
                control,
              );
            }
          }
        }

        FINANCIAL_CATEGORIES.forEach((cat) => {
          if (
            this.isFinancialCategoryRequired(i, cat) &&
            !this.hasFinancialFile(i, cat)
          ) {
            const path = `internationalResearchEvaluation.*.attachments.${cat}`;
            const label = this.formRules.label('scientificPublishing', path);
            const hint = this.formRules.hint('scientificPublishing', path);
            const required = this.formRules.message(
              'scientificPublishing',
              path,
              'required',
            );
            add(
              `entry-${i}-${cat}`,
              `${prefix}${label}`,
              hint ? `${required} — ${hint}` : required,
              required,
              hint,
            );
          }
        });
      });
    }

    return out;
  }

  errorFor(key: string): string {
    // ✅ في المعاينة لا توجد أخطاء حمراء، وفي الوضع العادي يظهر الخطأ
    // بعد الخروج من الحقل أو «التالي» أو «تقديم».
    if (this.previewMode || this.isReadOnly) return '';
    if (!this.isErrorVisible(key)) return '';
    return this.inlineError(key) || this.missingLabels.get(key) || '';
  }

  /** ✅ رسالة الخطأ من Angular validators — النصوص كلها من قواعد الباك */
  private angularValidatorMessage(
    control: AbstractControl | null,
    path: string,
  ): string {
    if (!this.submitAttempted || !control || !control.errors) return '';

    const errors = control.errors;

    if (errors['invalidPageRange']) {
      return this.formRules.errorMessage(
        'scientificPublishing',
        path,
        'invalidPageRange',
      );
    }
    if (errors['duplicateAuthors']) {
      return this.formRules.errorMessage(
        'scientificPublishing',
        path,
        'duplicateAuthors',
      );
    }
    if (errors['invalidHttpUrl']) {
      return this.formRules.errorMessage(
        'scientificPublishing',
        path,
        'invalidHttpUrl',
      );
    }

    for (const errorKey of Object.keys(errors)) {
      const message = this.formRules.errorMessage(
        'scientificPublishing',
        path,
        errorKey,
        errors[errorKey],
      );
      if (message) return message;
    }

    return '';
  }

  /** ✅ عرض أخطاء Angular (مثل URL/pageRange/duplicates) */
  errorForAngular(i: number, controlName: string): string {
    if (this.previewMode || this.isReadOnly) return '';
    const group = this.getEntryGroup(i);
    if (!group) return '';

    const path = `internationalResearchEvaluation.*.${controlName}`;

    // ✅ pageRange على مستوى الـgroup
    if (controlName === 'pageCountFrom' || controlName === 'pageCountTo') {
      if (this.submitAttempted && group.errors?.['invalidPageRange']) {
        return this.formRules.errorMessage(
          'scientificPublishing',
          'internationalResearchEvaluation.*.pageCountTo',
          'invalidPageRange',
        );
      }
      return '';
    }

    // ✅ duplicates على مستوى الـFormArray
    if (controlName === 'researchAuthors') {
      const authors = this.getAuthorsArray(i);
      return this.angularValidatorMessage(authors, path);
    }

    // ✅ control-level (URL, min, maxlength)
    const control = group.get(controlName);
    return this.angularValidatorMessage(control, path);
  }

  /** ✅ هينت الحقل من الباك (يتعرض تحت الحقل) */
  hintFor(i: number, controlName: string): string {
    return this.formRules.hint(
      'scientificPublishing',
      this.entryRulePath(controlName),
    );
  }

  /** ✅ تسمية الحقل من الباك */
  labelFor(controlName: string): string {
    return this.formRules.label(
      'scientificPublishing',
      this.entryRulePath(controlName),
    );
  }

  /**
   * مسار قاعدة الباك لاسم الـcontrol في كارت البحث.
   * بعض الحقول متداخلة جوّه مجموعات (financialDetails / wosClassification).
   */
  private entryRulePath(controlName: string): string {
    const map: Record<string, string> = {
      isPaidByApplicant:
        'internationalResearchEvaluation.*.financialDetails.isPaidByApplicant',
      valueNumber:
        'internationalResearchEvaluation.*.financialDetails.payment.valueNumber',
      valueWords:
        'internationalResearchEvaluation.*.financialDetails.payment.valueWords',
      currency:
        'internationalResearchEvaluation.*.financialDetails.payment.currency',
      paymentDate:
        'internationalResearchEvaluation.*.financialDetails.payment.date',
      payerName:
        'internationalResearchEvaluation.*.financialDetails.payment.name',
      receiptNumber:
        'internationalResearchEvaluation.*.financialDetails.payment.receiptNumber',
      paymentMethod:
        'internationalResearchEvaluation.*.financialDetails.payment.method',
      wosQuartile:
        'internationalResearchEvaluation.*.wosClassification.wosQuartile',
      scopusQuartile:
        'internationalResearchEvaluation.*.scopusClassification.scopusQuartile',
    };
    return (
      map[controlName] ??
      `internationalResearchEvaluation.*.${controlName}`
    );
  }

  clearFieldError(key: string): void {
    if (!this.missingLabels.has(key)) return;

    this.missingLabels.delete(key);
    this.missingFieldLabels.delete(key);
    this.missingFields = [
      ...this.unmappedLabels,
      ...this.missingFieldLabels.values(),
    ];
    this.missingLinks = [
      ...this.unmappedLabels.map((text) => ({ key: '', text })),
      ...Array.from(this.missingFieldLabels.entries()).map(([key, text]) => ({
        key,
        text,
      })),
    ];

    if (!this.missingFields.length) {
      this.errorMessage = '';
      return;
    }

    this.errorMessage =
      this.missingFields.length === 1
        ? 'في بيان واحد ناقص، اتحدد بالأحمر:'
        : `في ${this.missingFields.length} بيانات ناقصة، اتحددوا بالأحمر:`;
  }

  clearEntryError(i: number, control: string): void {
    this.clearFieldError(`entry-${i}-${control}`);
  }

  dismissError(): void {
    this.errorMessage = '';
    this.missingFields = [];
    this.missingLinks = [];
    this.missingLabels.clear();
    this.missingFieldLabels.clear();
    this.unmappedLabels = [];
  }

  // ====== مساعدات صفحة المراجعة ======
  getEntryAuthors(i: number): string[] {
    const arr = (this.getAuthorsArray(i).value || []) as string[];
    return arr
      .map((a) => this.authorNameById(a))
      .filter((a) => !!String(a || '').trim());
  }

  getEntryValue(i: number, path: string): any {
    return this.getEntryGroup(i).get(path)?.value;
  }

  getEntryAttachmentsCount(i: number): number {
    return Object.values(this.filePreviews[i] || {}).filter((p: any) => !!p)
      .length;
  }

  // ============================================================
  // Load Award
  // ============================================================
  private loadAward(): void {
    this.awardService
      .getAwards()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res: any) => {
          const list =
            res?.data?.awards ||
            res?.data ||
            res?.awards ||
            (Array.isArray(res) ? res : []);

          const sameType = list.filter((a: any) => {
            return isScientificPublishingTitle(a?.title || a?.name);
          });

          const activeOnes = sameType.filter((a: any) => {
            const status = (a.status || '').toLowerCase();
            return (
              a.isActive !== false &&
              status !== 'closed' &&
              status !== 'finished'
            );
          });

          const pool = activeOnes.length > 0 ? activeOnes : sameType;

          const sorted = [...pool].sort((a: any, b: any) => {
            const da = new Date(a.createdAt || 0).getTime();
            const db = new Date(b.createdAt || 0).getTime();
            return db - da;
          });

          const matched = sorted[0];

          if (matched) {
            this.currentAward = {
              _id: matched._id,
              title:
                matched.title ||
                matched.name ||
                'جائزة مساهمة تكليف النشر العلمى',
            };

            if (!this.isEditMode) {
              this.form.patchValue(
                { awardId: matched._id },
                { emitEvent: false },
              );
            }

            if (this.pendingAwardId) {
              this.form.patchValue(
                { awardId: this.pendingAwardId },
                { emitEvent: false },
              );
              this.pendingAwardId = null;
            }
          } else {
            this.errorMessage =
              'لم يتم العثور على جائزة مساهمة تكليف النشر العلمى. تواصل مع الإدارة.';
          }

          this.awardsLoaded = true;
        },
        error: (err) => {
          this.awardsLoaded = true;
          this.errorMessage = getComponentErrorMessage(
            err,
            'فشل تحميل بيانات الجائزة.',
          );
        },
      });
  }

  private applyAwardId(awardId: string): void {
    if (this.awardsLoaded) {
      this.form.patchValue({ awardId }, { emitEvent: false });
    } else {
      this.pendingAwardId = awardId;
    }
    this.clearFieldError('awardId');
  }

  // ============================================================
  // Load Authors
  // ============================================================
  private loadAuthors(owner?: string): void {
    const key = owner || '__me__';
    if (this.authorsRequestedFor === key) return;

    this.authorsRequestedFor = key;
    this.authorsOwner = owner ?? null;
    const token = ++this.authorsToken;
    this.authorsList = [];
    this.authorsLoading = true;

    const LIMIT = 100;
    const MAX_PAGES = 10;
    this.authorService
      .getAuthors({ limit: LIMIT, page: 1, owner })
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
              error: () => {},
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

  authorNameById(id: string): string {
    return displayAuthorLabel(id, this.authorsList);
  }

  isKnownAuthor(id: string): boolean {
    const v = String(id || '').trim();
    if (!v) return false;
    return this.authorsList.some((a) => a._id === v);
  }

  private loadApplication(id: string): void {
    this.loading = true;
    this.service
      .getApplication(id)
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => (this.loading = false)),
      )
      .subscribe({
        next: (app) => this.patchApplication(app),
        error: (err) =>
          (this.errorMessage = getComponentErrorMessage(
            err,
            'فشل تحميل الطلب',
          )),
      });
  }

  private patchApplication(app: Application): void {
    this.revokeAllPreviews();
    this.filePreviews = {};

    this.currentStatus = app.status ?? APPLICATION_STATUS.DRAFT;
    this.currentApplication = app;

    this.form.patchValue({ awardId: app.awardId });

    const applicant: any = (app as any).applicantId || (app as any).applicant;
    if (applicant && typeof applicant === 'object') {
      this.applicantAuthorId = String(applicant._id || '') || null;
      this.personalDataGroup.patchValue({
        fullName: applicant.fullName || '',
        email: applicant.email || '',
        NID: applicant.NID || '',
        phoneNumber: applicant.phoneNumber || '',
        college: academicTitle(applicant.college),
        department: academicTitle(applicant.department),
      });
    }

    // هل المستخدم الحالي هو صاحب الطلب؟ (المحكّم ممكن يكون متقدمًا أيضًا)
    const ownerRef = applicant?._id ?? applicant;
    const currentUserId = this.authService.getCurrentUser()?.id;
    this.isOwnApplication =
      !!currentUserId && String(ownerRef ?? '') === String(currentUserId);

    if (this.roleArea === 'judge') {
      const ownerId =
        applicant && typeof applicant === 'object'
          ? String(applicant._id || '')
          : applicant
            ? String(applicant)
            : '';
      this.loadAuthors(ownerId || undefined);
    }

    const evalData: any = app.internationalResearchEvaluation;
    const journals: JournalEntry[] = Array.isArray(evalData)
      ? evalData
      : evalData?.journals || [];

    this.entries.clear();
    journals.forEach((j: JournalEntry) =>
      this.entries.push(this.createEntryGroup(j)),
    );
    if (this.entries.length === 0) this.entries.push(this.createEntryGroup());

    this.buildPreviewsFromAttachments(app.attachments || []);
    this.applyFormLock();

    // ✅ خزّن لقطة من البيانات الأصلية بعد ما الفورم اتملى
    setTimeout(() => {
      this.originalDataSnapshot = JSON.stringify({
        personalData: this.personalDataGroup.value,
        entries: this.entries.value,
      });
    }, 100);
  }

  private applyFormLock(): void {
    if (this.isReadOnly) {
      this.form.disable({ emitEvent: false });
    } else if (this.form.disabled) {
      this.form.enable({ emitEvent: false });
    }
  }

  private notifyLocked(): void {
    this.errorMessage =
      `لا يمكن التعديل على الطلب في حالة "${this.currentStatusLabel}". ` +
      `الطلب متاح للتعديل فقط في حالت "مسودة" أو "معلّق" أو "تظلم".`;
  }

  private guardEditable(): boolean {
    if (!this.isReadOnly) return true;
    this.notifyLocked();
    return false;
  }

  private buildPreviewsFromAttachments(attachments: any[]): void {
    attachments.forEach((att) => {
      const idx = att.entryIndex ?? 0;
      this.filePreviews[idx] = this.filePreviews[idx] || {};
      this.filePreviews[idx][att.category] = {
        url: att.url,
        name: att.originalName || att.category,
      };
    });
  }

  // ============================================================
  // Entries
  // ============================================================
  addEntry(): void {
    if (!this.guardEditable()) return;
    if (this.entries.length >= this.MAX_JOURNAL_ENTRIES) {
      this.errorMessage = `لا يمكن إضافة أكثر من ${this.MAX_JOURNAL_ENTRIES} أبحاث`;
      this.scrollToTop();
      return;
    }
    this.entries.push(this.createEntryGroup());
    const newIdx = this.entries.length - 1;
    this.openEntries.clear();
    this.openEntries.add(newIdx);
    this.errorMessage = '';
    setTimeout(() => this.scrollToAnchor(`entry-card-${newIdx}`), 80);
  }

  async removeEntry(index: number): Promise<void> {
    if (!this.guardEditable()) return;
    if (this.entries.length <= 1) {
      this.errorMessage =
        'لا يمكن حذف آخر بحث في الطلب — يجب أن يبقى بحث واحد على الأقل.';
      this.scrollToTop();
      return;
    }
    const confirmed = await this.confirmationService.confirm(
      `هل أنت متأكد من حذف البحث رقم ${index + 1}؟ سيُحذف كل بياناته ومرفقاته.`,
      {
        title: 'تأكيد حذف البحث',
        confirmText: 'نعم، احذف',
        tone: 'danger',
      },
    );
    if (!confirmed) return;
    this.revokeEntryPreviews(index);
    this.entries.removeAt(index);
    this.reindexAfterRemoval(index);
    this.errorMessage = '';
    this.openEntries.clear();
    if (this.entries.length)
      this.openEntries.add(Math.min(index, this.entries.length - 1));
  }

  addAuthor(entryIdx: number): void {
    if (!this.guardEditable()) return;
    this.getAuthorsArray(entryIdx).push(this.fb.control(''));
  }

  removeAuthor(entryIdx: number, authorIdx: number): void {
    if (!this.guardEditable()) return;
    const arr = this.getAuthorsArray(entryIdx);
    if (arr.length <= 1) {
      this.errorMessage =
        'يجب بقاء مؤلف واحد على الأقل — أضف مؤلفًا آخر أو احذف البحث كله';
      return;
    }
    arr.removeAt(authorIdx);
  }

  private revokeEntryPreviews(index: number): void {
    const previews = this.filePreviews[index];
    if (previews) {
      Object.values(previews).forEach((p) => {
        if (p.url.startsWith('blob:')) URL.revokeObjectURL(p.url);
      });
    }
    delete this.filePreviews[index];
  }

  private reindexAfterRemoval(removedIdx: number): void {
    const reindexObj = <T>(obj: Record<number, T>): Record<number, T> => {
      const out: Record<number, T> = {};
      Object.keys(obj).forEach((k) => {
        const i = Number(k);
        if (i < removedIdx) out[i] = obj[i];
        else if (i > removedIdx) out[i - 1] = obj[i];
      });
      return out;
    };

    const newPreviews: typeof this.filePreviews = {};
    Object.keys(this.filePreviews).forEach((k) => {
      const i = Number(k);
      if (i === removedIdx) return;
      newPreviews[i > removedIdx ? i - 1 : i] = this.filePreviews[i];
    });

    this.newFiles = reindexObj(this.newFiles);
    this.removedAttachments = reindexObj(this.removedAttachments);
    this.filePreviews = newPreviews;
  }

  // ============================================================
  // Files — Journal attachments
  // ============================================================
  onFileSelected(event: Event, entryIdx: number, category: string): void {
    if (!this.guardEditable()) {
      (event.target as HTMLInputElement).value = '';
      return;
    }
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    const result = this.formRules.validateFile(file);
    if (!result.valid) {
      this.errorMessage = result.error || 'ملف غير صالح';
      input.value = '';
      this.scrollToTop();
      return;
    }

    const existing = this.filePreviews[entryIdx]?.[category];
    if (existing && !existing.url.startsWith('blob:')) {
      this.removedAttachments[entryIdx] =
        this.removedAttachments[entryIdx] || [];
      if (!this.removedAttachments[entryIdx].includes(category)) {
        this.removedAttachments[entryIdx].push(category);
      }
    }
    if (existing?.url.startsWith('blob:')) URL.revokeObjectURL(existing.url);

    this.newFiles[entryIdx] = this.newFiles[entryIdx] || {};
    this.newFiles[entryIdx][category] = file;

    this.filePreviews[entryIdx] = this.filePreviews[entryIdx] || {};
    this.filePreviews[entryIdx][category] = {
      url: URL.createObjectURL(file),
      name: file.name,
    };

    input.value = '';
    this.errorMessage = '';
  }

  removeFile(entryIdx: number, category: string): void {
    if (!this.guardEditable()) return;
    const existing = this.filePreviews[entryIdx]?.[category];
    if (!existing) return;

    if (existing.url.startsWith('blob:')) {
      URL.revokeObjectURL(existing.url);
      if (this.newFiles[entryIdx]) {
        delete this.newFiles[entryIdx][category];
        if (Object.keys(this.newFiles[entryIdx]).length === 0)
          delete this.newFiles[entryIdx];
      }
    } else {
      this.removedAttachments[entryIdx] =
        this.removedAttachments[entryIdx] || [];
      if (!this.removedAttachments[entryIdx].includes(category)) {
        this.removedAttachments[entryIdx].push(category);
      }
    }

    delete this.filePreviews[entryIdx][category];
    if (Object.keys(this.filePreviews[entryIdx]).length === 0)
      delete this.filePreviews[entryIdx];
  }

  hasFile(entryIdx: number, category: string): boolean {
    return !!this.filePreviews[entryIdx]?.[category];
  }

  getFilePreview(entryIdx: number, category: string) {
    return this.filePreviews[entryIdx]?.[category] || null;
  }

  // ============================================================
  // Build Application
  // ============================================================
  private buildApplicationFromForm(): Application {
    const base = createBlankApplication();
    const raw = this.form.getRawValue();

    const journals: JournalEntry[] = (raw.entries || []).map((e: any) => {
      const fdRaw = e.financialDetails || {};
      const pRaw = fdRaw.payment || {};

      return {
        _id: e._id || undefined,
        journalTitle: e.journalTitle || '',
        journalUrl: e.journalUrl || '',
        isDrafted: !!e.isDrafted,
        wosClassification: {
          active: !!e.wosClassification?.active,
          wosQuartile: e.wosClassification?.active
            ? e.wosClassification?.wosQuartile
            : null,
        },
        scopusClassification: {
          active: !!e.scopusClassification?.active,
          scopusQuartile: e.scopusClassification?.active
            ? e.scopusClassification?.scopusQuartile
            : null,
        },
        journalRole: e.journalRole || '',
        impactFactor: e.impactFactor ?? null,
        researchTitle: e.researchTitle || '',
        researchUrl: e.researchUrl || '',
        researchAuthors: (e.researchAuthors || []).filter(
          (a: string) => !!a?.trim() && !this.isApplicantAuthor(a),
        ),
        publishDate: e.publishDate || null,
        journal_ISSN: e.journal_ISSN || '',
        pageCountFrom: e.pageCountFrom ?? '',
        pageCountTo: e.pageCountTo ?? '',
        DOIFactor: e.DOIFactor || '',
        financialDetails: {
          isPaidByApplicant: !!fdRaw.isPaidByApplicant,
          payment: {
            valueNumber: pRaw.valueNumber ?? null,
            valueWords: pRaw.valueWords || '',
            currency: pRaw.currency || 'EGP',
            date: pRaw.date || null,
            name: pRaw.name || '',
            receiptNumber: pRaw.receiptNumber || '',
            method: pRaw.method || 'نقدي',
          },
        },
      };
    });

    return {
      ...base,
      awardId: raw.awardId,
      internationalResearchEvaluation: journals,
    };
  }

  // ============================================================
  // Save / Submit
  // ============================================================
  /**
   * ✅ زر "حفظ تعديلات التظلم" (البطاقة):
   * يخزّن التعديلات ويترك الحالة كما هي (grievance_editing) كي
   * يكمل المتقدم تعديله لاحقًا — دون إنهاء مرحلة التعديل.
   */
  saveDraft(): void {
    if (!this.guardEditable()) return;

    // ✅ حفظ المسودة لا يتحقق من الصحة: نمسح أي رسائل ظاهرة دون لمس الـvalidators.
    this.submitAttempted = false;
    this.form.markAsUntouched();

    // المحكّم المعيَّن: الحفظ يحافظ على حالة الطلب كما هي
    const targetStatus =
      this.isJudgeExternalEdit && this.currentStatus
        ? this.currentStatus
        : this.isGrievance
          ? APPLICATION_STATUS.GRIEVANCE_EDITING
          : APPLICATION_STATUS.DRAFT;

    this.save(targetStatus, { navigateAway: !this.isGrievance });
  }

  async submitApplication(): Promise<void> {
    if (this.submitting || this.saving) return;
    if (!this.guardEditable()) return;

    // المحكّم المعيَّن لا يقدّم الطلب — حفظ التعديلات فقط يحافظ على الحالة
    if (this.isJudgeExternalEdit) {
      this.saveDraft();
      return;
    }

    this.validationErrors = {};

    // في وضع المعاينة التقديم النهائي متعطّل
    if (this.previewMode) {
      this.errorMessage = 'وضع المعاينة مفعّل — ارجع للتعديل قبل التقديم.';
      this.scrollToTop();
      return;
    }

    // ✅ التحقق الكامل (الأحمر) يظهر من هنا فقط
    this.submitAttempted = true;
    this.form.markAllAsTouched();

    if (this.showMissingFields([1, 2])) {
      this.notificationService.showError('يرجى استكمال الحقول المطلوبة');
      return;
    }

    const ruleErrors = this.collectRuleErrors();
    if (Object.keys(ruleErrors).length > 0) {
      this.applyLocalValidationErrors(ruleErrors);
      this.focusFirstError();
      this.scrollToTop();
      this.notificationService.showError('يرجى استكمال الحقول المطلوبة');
      return;
    }

    // ✅ رسالة تأكيد حسب الحالة (من ملف الإعدادات المركزي)
    const confirmed = this.isGrievance
      ? await this.confirmationService.confirmAction('submitGrievance')
      : await this.confirmationService.confirmAction('submitApplication');
    if (!confirmed) return;

    this.submitting = true;

    // ✅ الإرسال: إذا وُجد تظلم نبعث status = "grievance" لكي ينهي الباك
    // مرحلة "السماح بالتعديل"، وإلا نبعث "معلّق"
    const targetStatus = this.isGrievance
      ? APPLICATION_STATUS.GRIEVANCE
      : APPLICATION_STATUS.PENDING;

    this.save(targetStatus);
  }

  // ============================================================
  // Backend validation errors
  // ============================================================
  private applyBackendValidationErrors(err: unknown): void {
    const fieldErrors = extractBackendFieldErrors(err);

    if (!fieldErrors.length) {
      this.errorMessage = getComponentErrorMessage(
        err,
        'حدث خطأ أثناء الحفظ، حاول مرة أخرى',
      );
      this.missingFields = [];
      this.missingLinks = [];
      this.missingLabels.clear();
      this.missingFieldLabels.clear();
      this.unmappedLabels = [];
      this.summaryErrors = [];
      return;
    }

    const labels: string[] = [];
    const links: { key: string; text: string }[] = [];
    const mapped: Record<string, string> = {};
    const bannerByKey = new Map<string, string>();
    const unmapped: string[] = [];
    const summary: FormFieldError[] = [];

    for (const { path, message, hint } of fieldErrors) {
      const base = humanizeValidationMessage(message);
      const hintText = hint ? humanizeValidationMessage(hint) : '';
      const human =
        hintText && hintText !== base ? `${base} ${hintText}` : base;

      const entry = this.toEntryKey(path);
      if (!entry) {
        labels.push(human);
        links.push({ key: '', text: human });
        unmapped.push(human);
        summary.push({ key: '', path, label: path, message: base, hint: hintText });
        continue;
      }

      const ruleLabel = this.formRules.label(
        'scientificPublishing',
        path.replace(/\.\d+\./, '.*.'),
      );
      const banner = formatValidationMessage(ruleLabel || entry.label, human);
      labels.push(banner);
      links.push({ key: entry.key, text: banner });
      bannerByKey.set(entry.key, banner);

      if (!mapped[entry.key]) mapped[entry.key] = human;

      summary.push({
        key: entry.key,
        path,
        label: ruleLabel || entry.label,
        message: base,
        hint: hintText,
      });
    }

    this.validationErrors = mapped;
    this.missingFields = labels;
    this.missingLinks = links;
    this.missingLabels.clear();
    for (const [key, message] of Object.entries(mapped)) {
      this.missingLabels.set(key, message);
    }
    this.missingFieldLabels = bannerByKey;
    this.unmappedLabels = unmapped;
    this.summaryErrors = summary;
    this.errorMessage = '';
  }

  private collectRuleErrors(
    mode: 'draft' | 'submit' = 'submit',
  ): Record<string, string> {
    const out: Record<string, string> = {};
    const errors = this.formRules.validateForm(
      'scientificPublishing',
      this.form,
      { internationalResearchEvaluation: 'entries' },
      mode,
    );

    for (const error of errors) {
      // الحالة ليست control في الواجهة؛ save() يضيفها إلى الحمولة النهائية.
      if (error.path === 'status') continue;
      const mapped = this.toEntryKey(error.path);
      const key = mapped?.key || error.path;
      out[key] = error.hint ? `${error.message} — ${error.hint}` : error.message;
    }
    return out;
  }

  /** يركّز على أول حقل فيه خطأ (ويفتح البحث إذا كان الخطأ بداخله). */
  focusFirstError(): void {
    const first = this.missingLinks[0];
    if (first) this.focusField(first.key);
  }

  focusField(key: string): void {
    // لو الخطأ في خطوة تانية → ننتقل لها الأول (مهم للملخص: كل خطأ بيروح لمكانه)
    const step = this.errorStepByKey.get(key);
    if (step && step !== this.currentStep) {
      this.currentStep = step;
    }

    const match = /^entry-(\d+)-(.+)$/.exec(key);
    if (match) {
      const index = Number(match[1]);
      const control = match[2];
      this.openEntries.add(index);
      setTimeout(() => {
        const card = document.getElementById(`entry-card-${index}`);
        card?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        const el = card?.querySelector(
          `[formcontrolname="${control}"]`,
        ) as HTMLElement | null;
        el?.focus();
      }, 60);
      return;
    }
    const byName = document.querySelector(
      `[formcontrolname="${key.replace(/^personal-/, '')}"]`,
    ) as HTMLElement | null;
    if (byName) {
      byName.scrollIntoView({ behavior: 'smooth', block: 'center' });
      byName.focus();
      return;
    }
    this.scrollToTop();
  }

  private applyLocalValidationErrors(errors: Record<string, string>): void {
    const known = new Set<string>();
    for (const key of Object.keys(errors)) {
      if (this.hasFieldControl(key)) known.add(key);
    }

    const bannerByKey = new Map<string, string>();
    const unmapped: string[] = [];

    for (const [key, message] of Object.entries(errors)) {
      if (known.has(key)) {
        bannerByKey.set(key, message);
      } else {
        unmapped.push(message);
      }
    }

    this.validationErrors = errors;
    this.missingLabels.clear();
    this.missingFieldLabels = bannerByKey;
    this.unmappedLabels = unmapped;
    for (const [key, message] of Object.entries(errors)) {
      if (known.has(key)) this.missingLabels.set(key, message);
    }

    this.missingFields = [...unmapped, ...bannerByKey.values()];
    this.missingLinks = [
      ...unmapped.map((text) => ({ key: '', text })),
      ...Array.from(bannerByKey.entries()).map(([key, text]) => ({ key, text })),
    ];
    this.errorMessage =
      this.missingFields.length > 1
        ? `في ${this.missingFields.length} بيانات محتاجة تصحيح — اتحدّدوا بالأحمر:`
        : 'في بيان واحد محتاج تصحيح — اتحدّد بالأحمر:';
  }

  private toEntryKey(path: string): { key: string; label: string } | null {
    const parts = path.split('.').filter(Boolean);

    const TOP_LEVEL: Record<string, { key: string; label: string }> = {
      awardId: { key: 'awardId', label: 'الجائزة المختارة' },
      status: { key: 'status', label: 'حالة الطلب' },
    };
    const top = TOP_LEVEL[path];
    if (top) return top;

    if (parts[0] !== 'internationalResearchEvaluation') return null;

    const index = parts[1];
    if (index === undefined || !/^\d+$/.test(index)) return null;

    const rest = parts.slice(2);
    if (!rest.length) return null;

    const prefix = `البحث رقم ${Number(index) + 1} — `;
    const key = `entry-${index}-`;

    const FIELD_MAP: Record<string, { control: string; label: string }> = {
      impactFactor: { control: 'impactFactor', label: 'معامل التأثير' },
      journalTitle: { control: 'journalTitle', label: 'عنوان المجلة' },
      journalUrl: { control: 'journalUrl', label: 'رابط المجلة' },
      journalRole: { control: 'journalRole', label: 'دور الباحث' },
      researchTitle: { control: 'researchTitle', label: 'عنوان البحث' },
      researchUrl: { control: 'researchUrl', label: 'رابط البحث' },
      researchAuthors: { control: 'researchAuthors', label: 'المؤلفون' },
      publishDate: { control: 'publishDate', label: 'تاريخ النشر' },
      journal_ISSN: { control: 'journal_ISSN', label: 'journal_ISSN' },
      pageCountFrom: { control: 'pageCountFrom', label: 'عدد الصفحات من' },
      pageCountTo: { control: 'pageCountTo', label: 'عدد الصفحات إلى' },
      DOIFactor: { control: 'DOIFactor', label: 'DOI Factor' },

      'wosClassification.wosQuartile': {
        control: 'wosQuartile',
        label: 'WOS Quartile',
      },
      'scopusClassification.scopusQuartile': {
        control: 'scopusQuartile',
        label: 'Scopus Quartile',
      },

      'financialDetails.isPaidByApplicant': {
        control: 'isPaidByApplicant',
        label: 'الجهة المتحملة لرسوم النشر',
      },

      'attachments.invoiceFile': { control: 'invoiceFile', label: 'الفاتورة' },
      'attachments.confirmationFile': {
        control: 'confirmationFile',
        label: 'تأكيد الفاتورة',
      },
      'attachments.declarationFile': {
        control: 'declarationFile',
        label: 'الإقرار',
      },

      'financialDetails.payment.valueNumber': {
        control: 'valueNumber',
        label: 'المبلغ (رقم)',
      },
      'financialDetails.payment.valueWords': {
        control: 'valueWords',
        label: 'المبلغ (كتابة)',
      },
      'financialDetails.payment.currency': {
        control: 'currency',
        label: 'العملة',
      },
      'financialDetails.payment.date': {
        control: 'paymentDate',
        label: 'تاريخ الدفع',
      },
      'financialDetails.payment.name': {
        control: 'payerName',
        label: 'اسم المستلم',
      },
      'financialDetails.payment.receiptNumber': {
        control: 'receiptNumber',
        label: 'رقم الإيصال',
      },
      'financialDetails.payment.method': {
        control: 'paymentMethod',
        label: 'طريقة الدفع',
      },
    };

    const joined = rest.join('.');
    const last = rest[rest.length - 1];
    const matched =
      FIELD_MAP[joined] ??
      (rest[0] === 'researchAuthors'
        ? FIELD_MAP['researchAuthors']
        : undefined) ??
      FIELD_MAP[last];

    if (!matched) return null;

    return {
      key: `${key}${matched.control}`,
      label: `${prefix}${matched.label}`,
    };
  }

  // ============================================================
  // Save implementation
  // ============================================================
  private save(
    status: Application['status'],
    { navigateAway = true }: { navigateAway?: boolean } = {},
  ): void {
    this.dismissError();
    this.successMessage = '';
    this.saving = true;

    const application = this.buildApplicationFromForm();

    // ✅ الحالة التي نبعثها كما هي هي التي حددها الزر الذي ضغط عليه:
    //    الحفظ = نفس الحالة، الإرسال = "تظلم" (ينهي مرحلة التعديل في الباك)
    const finalStatus = status;

    application.status = finalStatus;

    // ✅ إذا كان الطلب في حالة تظلم والمستخدم عدّل، بلّغ الباك
    if (this.isGrievance && this.hasUnsavedEdits) {
      (application as any).editedAfterGrievance = true;
      (application as any).editedAfterGrievanceAt = new Date().toISOString();
    }

    const request$ =
      this.isEditMode && this.applicationId
        ? this.service.updateApplication({
            id: this.applicationId,
            application,
            newFiles: this.newFiles,
            removedAttachments: this.removedAttachments,
          })
        : this.service.createApplication({
            application,
            newFiles: this.newFiles,
          });

    request$
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.saving = false;
          this.submitting = false;
        }),
      )
      .subscribe({
        next: (result) => {
          // ✅ رسالة مناسبة حسب الحالة
          if (this.isGrievance) {
            this.successMessage =
              result.message ||
              (finalStatus === APPLICATION_STATUS.GRIEVANCE
                ? 'تم إرسال تعديلات التظلم للمراجعة'
                : 'تم حفظ تعديلات التظلم — يمكنكم إكمال التعديل لاحقًا');
          } else {
            this.successMessage =
              result.message ||
              (finalStatus === APPLICATION_STATUS.PENDING
                ? 'تم تقديم الطلب بنجاح'
                : 'تم حفظ المسودة بنجاح');
          }

          // ✅ حدّث اللقطة بعد الحفظ
          if (result?.application?._id) {
            this.applicationId = result.application._id;
            this.isEditMode = true;
          }

          this.originalDataSnapshot = JSON.stringify({
            personalData: this.personalDataGroup.value,
            entries: this.entries.value,
          });

          this.newFiles = {};
          this.removedAttachments = {};
          this.scrollToTop();

          // ✅ الحفظ العادي في التظلم يبقي المستخدم على الصفحة كي يكمل
          if (navigateAway) {
            setTimeout(() => {
              this.router.navigate([`/${this.roleArea}/my-applications`]);
            }, 1500);
          }
        },
        error: (err) => {
          this.applyBackendValidationErrors(err);
          this.scrollToTop();
        },
      });
  }

  goSelectAward(): void {
    this.router.navigate([`/${this.roleArea}/select-award`]);
  }

  async cancel(): Promise<void> {
    const confirmed = await this.confirmationService.confirm(
      'هل تريد إلغاء التعديلات والعودة لصفحة طلباتي؟',
      {
        title: 'إلغاء التعديلات',
        confirmText: 'العودة',
        tone: 'warning',
      },
    );
    if (!confirmed) return;

    this.revokeAllPreviews();
    this.router.navigate([`/${this.roleArea}/my-applications`]);
  }

  // ============================================================
  // Helpers
  // ============================================================
  get journalsCount(): number {
    return this.entries.value.length;
  }

  private revokeAllPreviews(): void {
    Object.values(this.filePreviews).forEach((previews) => {
      Object.values(previews).forEach((p) => {
        if (p.url.startsWith('blob:')) URL.revokeObjectURL(p.url);
      });
    });
  }

  private scrollToTop(): void {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  trackByIndex(index: number): number {
    return index;
  }

  trackByKey(_: number, item: any): string {
    return item.key;
  }
}
