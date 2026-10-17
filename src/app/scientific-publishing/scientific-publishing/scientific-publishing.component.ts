// scientific-publishing/scientific-publishing.component.ts
import { Component, OnInit, OnDestroy, inject } from '@angular/core';
import {
  FormBuilder,
  FormGroup,
  FormArray,
  AbstractControl,
  Validators,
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
import { awardTypeIdOf } from '../../core/utils/award-scope';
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
  MAX_JOURNAL_ENTRIES,
  MAX_FILE_SIZE,
  FINANCIAL_CATEGORIES,
  FINANCIAL_CATEGORY_LABELS,
  FINANCIAL_CATEGORY_ICONS,
  FinancialCategory,
  DECLARATION_TEMPLATE_URL,
  createBlankApplication,
  createBlankJournalEntry,
  createBlankFinancialDetails,
  createBlankPayment,
  validateApplication,
  validateFile,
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
  private missingLabels = new Map<string, string>();
  private missingFieldLabels = new Map<string, string>();
  private unmappedLabels: string[] = [];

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

  /** الطلب مقفول للعرض فقط */
  get isReadOnly(): boolean {
    if (!this.isEditMode || !this.currentStatus) return false;
    return !canEdit({ status: this.currentStatus } as Application);
  }

  /** اسم الحالة بالعربي */
  get currentStatusLabel(): string {
    return this.currentStatus ? getStatusLabel(this.currentStatus) : '';
  }

  /**
   * ✅ هل فيه تظلم مفتوح على الطلب؟
   * (الحالة بتفضل زي ما هي — تقديم التظلم مبيحوّلهاش لـ "قيد تظلم")
   */
  get isGrievance(): boolean {
    return (
      this.currentStatus === APPLICATION_STATUS.GRIEVANCE ||
      !!(this.currentApplication as any)?.grievanceAt
    );
  }

  /** ✅ هل فيه اختلاف بين حالة الطلب وحالة التظلم؟ */
  get isEditingGrievance(): boolean {
    return this.isEditMode && this.isGrievance && !this.isReadOnly;
  }

  /**
   * ✅ هل المستخدم عدّل حاجة دلوقتي (لسه محفوظتش)؟
   * بيشتغل فقط في حالة التظلم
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
   * لو فيه تعديلات غير محفوظة → true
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

  // ====== Constants ======
  readonly MAX_JOURNAL_ENTRIES = MAX_JOURNAL_ENTRIES;
  readonly MAX_FILE_SIZE_MB = Math.round(MAX_FILE_SIZE / 1024 / 1024);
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
  private readonly SCIENTIFIC_PUBLISHING_TYPE_ID = '6aa204e7e33a70ce12fe093e';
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
      awardId: [null, Validators.required],
      personalData: this.fb.group({
        fullName: ['', Validators.required],
        email: ['', [Validators.required, Validators.email]],
        NID: ['', Validators.required],
        phoneNumber: ['', Validators.required],
        college: [''],
        department: [''],
      }),
      entries: this.fb.array([this.createEntryGroup()]),
    });
  }

  private createEntryGroup(entry?: JournalEntry): FormGroup {
    const e = entry || createBlankJournalEntry();
    const fd = e.financialDetails || createBlankFinancialDetails();
    const p = fd.payment || createBlankPayment();

    const group = this.fb.group({
      _id: [e._id || null],
      status: [getEffectiveStatus(e as any) ?? null],
      rejectionReason: [getEffectiveRejectionReason(e as any)],

      // ✅ الحقول بدون required — الباك بيفرضها عند التقديم فقط
      journalTitle: [e.journalTitle || ''],
      journalUrl: [e.journalUrl || '', [this.optionalHttpUrlValidator()]],
      isDrafted: [!!e.isDrafted],
      wosClassification: this.fb.group({
        active: [!!e.wosClassification?.active],
        wosQuartile: [e.wosClassification?.wosQuartile || null],
      }),
      scopusClassification: this.fb.group({
        active: [!!e.scopusClassification?.active],
        scopusQuartile: [e.scopusClassification?.scopusQuartile || null],
      }),
      journalRole: [e.journalRole || ''],
      impactFactor: [e.impactFactor ?? null, [Validators.min(0)]],
      researchTitle: [e.researchTitle || ''],
      researchUrl: [e.researchUrl || '', [this.optionalHttpUrlValidator()]],
      researchAuthors: this.fb.array(
        (e.researchAuthors?.length ? e.researchAuthors : ['']).map((a) => {
          const val =
            a && typeof a === 'object' ? String((a as any)._id || '') : a;
          return this.fb.control(val || '');
        }),
        [this.uniqueAuthorsValidator()],
      ),
      publishDate: [e.publishDate || null],
      journal_ISSN: [e.journal_ISSN || ''],
      pageCountFrom: [e.pageCountFrom || ''],
      pageCountTo: [e.pageCountTo || ''],
      DOIFactor: [e.DOIFactor || ''],
      financialDetails: this.fb.group({
        isPaidByApplicant: [!!fd.isPaidByApplicant],
        payment: this.fb.group({
          valueNumber: [p.valueNumber ?? null, [Validators.min(0)]],
          valueWords: [p.valueWords || ''],
          currency: [p.currency || 'EGP'],
          date: [p.date || null],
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

  /** ✅ Optional URL — نفس قاعدة الباك: فراغ مسموح، لكن لو فيه قيمة لازم http/https */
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
   * - **وضع العرض (read-only)**: يسمح بالتنقل بدون تحقق
   * - **وضع التعديل**:
   *   - رجوع لورا → مفيش تحقق
   *   - قدام → يتحقق، ولو في ناقص يوقف ويحدد الحقول
   */
  goToStep(step: number): void {
    if (step < 1 || step > this.TOTAL_STEPS) return;

    // ✅ في وضع العرض: تنقل حر بدون validation
    if (this.isReadOnly) {
      this.currentStep = step;
      this.scrollToTop();
      return;
    }

    // الوضع العادي: تحقق قبل المتابعة
    if (step > this.currentStep) {
      for (let s = this.currentStep; s < step; s++) {
        if (!this.validateStep(s)) {
          this.currentStep = s;
          this.scrollToTop();
          return;
        }
      }
    }

    this.currentStep = step;
    this.dismissError();
    this.scrollToTop();
  }

  nextStep(): void {
    if (this.currentStep < this.TOTAL_STEPS)
      this.goToStep(this.currentStep + 1);
  }

  prevStep(): void {
    if (this.currentStep > 1) this.goToStep(this.currentStep - 1);
  }

  private validateStep(step: number): boolean {
    return !this.showMissingFields([step]);
  }

  /* ============================================================
     تقرير البيانات الناقصة
  ============================================================ */
  private showMissingFields(steps: number[]): boolean {
    const report: { key: string; label: string; inline: string }[] = [];
    const labels = new Map<string, string>();
    const bannerLabels = new Map<string, string>();

    for (const step of steps) {
      for (const item of this.collectMissing(step)) {
        labels.set(item.key, item.inline);
        const bannerLabel =
          steps.length > 1 ? `الخطوة ${step} — ${item.label}` : item.label;
        bannerLabels.set(item.key, bannerLabel);
        report.push({ ...item, label: bannerLabel });
      }
    }

    this.missingFields = report.map((i) => i.label);
    this.missingLabels = labels;
    this.missingFieldLabels = bannerLabels;
    this.unmappedLabels = [];

    if (!report.length) return false;

    const firstStep =
      steps.find((s) => this.collectMissing(s).length) ?? steps[0];
    this.currentStep = firstStep;
    this.errorMessage =
      report.length === 1
        ? 'في بيان واحد ناقص، اتحدد بالأحمر:'
        : `في ${report.length} بيانات ناقصة، اتحددوا بالأحمر:`;
    this.scrollToTop();
    return true;
  }

  private get(source: any, path: string): any {
    return path
      .split('.')
      .reduce((acc, key) => (acc == null ? acc : acc[key]), source);
  }

  private collectMissing(
    step: number,
  ): { key: string; label: string; inline: string }[] {
    const out: { key: string; label: string; inline: string }[] = [];
    const add = (key: string, label: string, inline: string) =>
      out.push({ key, label, inline });

    if (step === 1) {
      const pd = this.personalDataGroup;
      const text = (ctrl: string) => String(pd.get(ctrl)?.value ?? '').trim();
      const invalid = (ctrl: string) => !!pd.get(ctrl)?.invalid;

      if (!this.form.get('awardId')?.value) {
        add('awardId', 'الجائزة المختارة', 'مطلوب: تحديد الجائزة');
      }
      if (invalid('fullName')) {
        add('personal-fullName', 'الاسم الكامل', 'مطلوب: الاسم الكامل');
      }
      if (invalid('email')) {
        add(
          'personal-email',
          text('email')
            ? 'البريد الإلكتروني (صيغته غير صحيحة)'
            : 'البريد الإلكتروني',
          text('email')
            ? 'صيغة البريد الإلكتروني غير صحيحة'
            : 'مطلوب: البريد الإلكتروني',
        );
      }
      if (invalid('NID'))
        add('personal-NID', 'الرقم القومي', 'مطلوب: الرقم القومي');
      if (invalid('phoneNumber')) {
        add('personal-phoneNumber', 'رقم الهاتف', 'مطلوب: رقم الهاتف');
      }
      return out;
    }

    if (step === 2) {
      const journals: any[] = this.entries.value || [];

      journals.forEach((j, i) => {
        const prefix = journals.length > 1 ? `البحث رقم ${i + 1}: ` : '';
        const text = (v: unknown) => String(v ?? '').trim();
        const empty = (v: unknown) => v === null || v === undefined || v === '';

        const requireText = (ctrl: string, label: string, key = ctrl) => {
          if (!text(this.get(j, ctrl))) {
            add(`entry-${i}-${key}`, `${prefix}${label}`, `مطلوب: ${label}`);
          }
        };

        // 1) بيانات البحث الأساسية
        requireText('researchTitle', 'عنوان البحث');
        requireText('researchUrl', 'رابط البحث');
        requireText('publishDate', 'تاريخ النشر');
        requireText('DOIFactor', 'DOI');
        requireText('pageCountFrom', 'رقم الصفحة الابتدائية');
        requireText('pageCountTo', 'رقم الصفحة النهائية');

        // ⚠️ نطاق الصفحات — مطابق للباك isInvalidPageRange
        const pageFrom = String(j?.pageCountFrom ?? '').trim();
        const pageTo = String(j?.pageCountTo ?? '').trim();
        if (
          DIGITS_ONLY.test(pageFrom) &&
          DIGITS_ONLY.test(pageTo) &&
          Number(pageFrom) > Number(pageTo)
        ) {
          add(
            `entry-${i}-pageCountTo`,
            `${prefix}رقم الصفحة النهائية`,
            'رقم الصفحة الابتدائية يجب أن يكون أصغر من أو يساوي رقم الصفحة النهائية',
          );
        }

        // ✅ المؤلفون
        const authors = this.getEntryAuthors(i);
        if (!authors.length || !authors.some((a) => a.trim())) {
          add(
            `entry-${i}-researchAuthors`,
            `${prefix}مؤلف واحد على الأقل`,
            'لازم تدخل اسم مؤلف واحد على الأقل',
          );
        } else {
          authors.forEach((a, aIdx) => {
            if (!a.trim()) {
              add(
                `entry-${i}-researchAuthors`,
                `${prefix}اسم المؤلف رقم ${aIdx + 1}`,
                `مطلوب: اسم المؤلف رقم ${aIdx + 1}`,
              );
            }
          });
        }

        // ✅ تكرار المؤلفين
        const authorsArr = (this.getAuthorsArray(i).value || []) as string[];
        const filteredAuthors = authorsArr
          .map((a) => String(a ?? '').trim())
          .filter((a) => a.length > 0);
        if (new Set(filteredAuthors).size !== filteredAuthors.length) {
          add(
            `entry-${i}-researchAuthors`,
            `${prefix}المؤلفون`,
            'قائمة المؤلفين فيها تكرار — كل مؤلف يتكتب مرة واحدة',
          );
        }

        // 2) بيانات المجلة
        requireText('journalTitle', 'عنوان المجلة');
        requireText('journalUrl', 'رابط المجلة');
        requireText('journal_ISSN', 'رقم المجلة');
        requireText('journalRole', 'دور الباحث');
        if (empty(j?.impactFactor)) {
          add(
            `entry-${i}-impactFactor`,
            `${prefix}معامل التأثير`,
            'مطلوب: معامل التأثير',
          );
        } else {
          const impact = Number(j?.impactFactor);
          if (Number.isFinite(impact) && impact < 0) {
            add(
              `entry-${i}-impactFactor`,
              `${prefix}معامل التأثير`,
              'معامل التأثير لا يمكن أن يكون سالباً',
            );
          }
        }

        if (j?.isDrafted && j?.wosClassification?.active) {
          requireText(
            'wosClassification.wosQuartile',
            'تصنيف WOS',
            'wosQuartile',
          );
        }
        if (j?.isDrafted && j?.scopusClassification?.active) {
          requireText(
            'scopusClassification.scopusQuartile',
            'تصنيف Scopus',
            'scopusQuartile',
          );
        }

        // 3) بيانات الدفع
        {
          const payment = j?.financialDetails?.payment || {};
          if (empty(payment.valueNumber)) {
            add(
              `entry-${i}-valueNumber`,
              `${prefix}قيمة الدفع`,
              'مطلوب: قيمة الدفع',
            );
          }
          const requirePay = (ctrl: string, label: string, key: string) => {
            if (!text(payment[ctrl])) {
              add(`entry-${i}-${key}`, `${prefix}${label}`, `مطلوب: ${label}`);
            }
          };
          requirePay('valueWords', 'قيمة الدفع بالحروف', 'valueWords');
          requirePay('currency', 'العملة', 'currency');
          requirePay('date', 'تاريخ الدفع', 'paymentDate');
          requirePay('name', 'اسم المستلم', 'payerName');
          requirePay('receiptNumber', 'رقم الإيصال', 'receiptNumber');
          requirePay('method', 'طريقة الدفع', 'paymentMethod');
        }

        // 4) المرفقات
        FINANCIAL_CATEGORIES.forEach((cat) => {
          if (
            this.isFinancialCategoryRequired(i, cat) &&
            !this.hasFinancialFile(i, cat)
          ) {
            add(
              `entry-${i}-${cat}`,
              `${prefix}${FINANCIAL_CATEGORY_LABELS[cat]}`,
              `مطلوب: ${FINANCIAL_CATEGORY_LABELS[cat]}`,
            );
          }
        });
      });
    }

    return out;
  }

  errorFor(key: string): string {
    return this.missingLabels.get(key) || '';
  }

  /** ✅ رسالة الخطأ من Angular validators */
  private angularValidatorMessage(
    control: AbstractControl | null,
  ): string {
    if (!control || !control.errors || !control.touched) return '';

    const errors = control.errors;

    if (errors['required']) return 'هذا الحقل مطلوب';
    if (errors['min']) return 'القيمة لا يمكن أن تكون سالبة';
    if (errors['invalidHttpUrl']) {
      return 'يجب أن يكون رابطاً كاملاً يبدأ بـ http:// أو https://';
    }
    if (errors['invalidPageRange']) {
      return 'رقم الصفحة الابتدائية يجب أن يكون أصغر من أو يساوي رقم الصفحة النهائية';
    }
    if (errors['duplicateAuthors']) {
      return 'قائمة المؤلفين فيها تكرار — كل مؤلف يتكتب مرة واحدة';
    }
    if (errors['maxlength']) {
      return `الحد الأقصى ${errors['maxlength'].requiredLength} حرف`;
    }

    return '';
  }

  /** ✅ عرض أخطاء Angular (مثل URL/pageRange/duplicates) */
  errorForAngular(i: number, controlName: string): string {
    const group = this.getEntryGroup(i);
    if (!group) return '';

    // ✅ pageRange على مستوى الـgroup
    if (controlName === 'pageCountFrom' || controlName === 'pageCountTo') {
      if (group.errors?.['invalidPageRange'] && group.touched) {
        return 'رقم الصفحة الابتدائية يجب أن يكون أصغر من أو يساوي رقم الصفحة النهائية';
      }
      return '';
    }

    // ✅ duplicates على مستوى الـFormArray
    if (controlName === 'researchAuthors') {
      const authors = this.getAuthorsArray(i);
      return this.angularValidatorMessage(authors);
    }

    // ✅ control-level (URL, min, maxlength)
    const control = group.get(controlName);
    return this.angularValidatorMessage(control);
  }

  clearFieldError(key: string): void {
    if (!this.missingLabels.has(key)) return;

    this.missingLabels.delete(key);
    this.missingFieldLabels.delete(key);
    this.missingFields = [
      ...this.unmappedLabels,
      ...this.missingFieldLabels.values(),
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
            return (
              awardTypeIdOf(a) === this.SCIENTIFIC_PUBLISHING_TYPE_ID
            );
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
      this.personalDataGroup.patchValue({
        fullName: applicant.fullName || '',
        email: applicant.email || '',
        NID: applicant.NID || '',
        phoneNumber: applicant.phoneNumber || '',
        college: academicTitle(applicant.college),
        department: academicTitle(applicant.department),
      });
    }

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
      `الطلب متاح للتعديل فقط في حالتي "مسودة" أو "معلّق" أو "تظلم".`;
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
    if (this.entries.length >= MAX_JOURNAL_ENTRIES) {
      this.errorMessage = `لا يمكن إضافة أكثر من ${MAX_JOURNAL_ENTRIES} أبحاث`;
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
        'مش ممكن تشيل آخر بحث في الطلب - لازم يفضل في بحث واحد على الأقل.';
      this.scrollToTop();
      return;
    }
    const confirmed = await this.confirmationService.confirm(
      `هل أنت متأكد من حذف البحث رقم ${index + 1}؟ هيتمسح كل بياناته ومرفقاته.`,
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
        'لازم يفضل في مؤلف واحد على الأقل — ضيف مؤلف تاني أو امسح البحث كله';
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

    const result = validateFile(file);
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
          (a: string) => !!a?.trim(),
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
   * ✅ زرار "حفظ تعديلات التظلم" (البطاقة):
   * بيخزّن التعديلات ويسيب الحالة زي ما هي (grievance_editing) عشان
   * المتقدم يكمّل تعديله بعدين — من غير ما ينهي مرحلة التعديل.
   */
  saveDraft(): void {
    if (!this.guardEditable()) return;

    const targetStatus = this.isGrievance
      ? APPLICATION_STATUS.GRIEVANCE_EDITING
      : APPLICATION_STATUS.DRAFT;

    this.save(targetStatus, { navigateAway: !this.isGrievance });
  }

  async submitApplication(): Promise<void> {
    if (this.submitting || this.saving) return;
    if (!this.guardEditable()) return;
    this.validationErrors = {};

    if (this.showMissingFields([1, 2])) return;

    const app = this.buildApplicationFromForm();
    const { valid, errors } = validateApplication(app, {
      requireComplete: true,
    });

    if (!valid) {
      this.applyLocalValidationErrors(errors);
      this.scrollToTop();
      return;
    }

    // ✅ رسالة تأكيد حسب الحالة
    const confirmMessage = this.isGrievance
      ? 'هل أنت متأكد من إرسال تعديلات التظلم؟ هيتم حفظ التعديلات وإنهاء مرحلة التعديل وإعادة التظلم للمراجعة.'
      : 'هل أنت متأكد من تقديم الطلب؟ لن تتمكن من التعديل بعد التقديم.';

    const confirmTitle = this.isGrievance
      ? 'إرسال تعديلات التظلم'
      : 'تأكيد تقديم الطلب';

    const confirmText = this.isGrievance ? 'إرسال التعديلات' : 'تقديم الطلب';

    const confirmed = await this.confirmationService.confirm(confirmMessage, {
      title: confirmTitle,
      confirmText: confirmText,
      tone: 'primary',
    });
    if (!confirmed) return;

    this.submitting = true;

    // ✅ الإرسال: لو في تظلم بنبعث status = "grievance" عشان الباك ينهي
    // مرحلة "السماح بالتعديل"، وإلا بنبعث "معلّق"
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
      this.missingLabels.clear();
      this.missingFieldLabels.clear();
      this.unmappedLabels = [];
      return;
    }

    const labels: string[] = [];
    const mapped: Record<string, string> = {};
    const bannerByKey = new Map<string, string>();
    const unmapped: string[] = [];

    for (const { path, message } of fieldErrors) {
      const human = humanizeValidationMessage(message);

      const entry = this.toEntryKey(path);
      if (!entry) {
        labels.push(human);
        unmapped.push(human);
        continue;
      }

      const banner = formatValidationMessage(entry.label, message);
      labels.push(banner);
      bannerByKey.set(entry.key, banner);

      if (!mapped[entry.key]) mapped[entry.key] = human;
    }

    this.validationErrors = mapped;
    this.missingFields = labels;
    this.missingLabels.clear();
    for (const [key, message] of Object.entries(mapped)) {
      this.missingLabels.set(key, message);
    }
    this.missingFieldLabels = bannerByKey;
    this.unmappedLabels = unmapped;
    this.errorMessage =
      labels.length > 1
        ? `في ${labels.length} بيانات محتاجة تصحيح — اتحدّدوا بالأحمر:`
        : 'في بيان واحد محتاج تصحيح — اتحدّد بالأحمر:';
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

    // ✅ الحالة اللي بنبعتها زي ما هي اللي حددها الزرار اللي اضغط عليه:
    //    الحفظ = نفس الحالة، الإرسال = "تظلم" (بينهي مرحلة التعديل في الباك)
    const finalStatus = status;

    application.status = finalStatus;

    // ✅ لو الطلب في حالة تظلم والمستخدم عدّل، بلّغ الباك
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
                : 'تم حفظ تعديلات التظلم — تقدر تكمّل تعديلك بعدين');
          } else {
            this.successMessage =
              result.message ||
              (finalStatus === APPLICATION_STATUS.PENDING
                ? 'تم تقديم الطلب بنجاح'
                : 'تم حفظ المسودة بنجاح');
          }

          // ✅ حدّث اللقطة بعد الحفظ
          this.originalDataSnapshot = JSON.stringify({
            personalData: this.personalDataGroup.value,
            entries: this.entries.value,
          });

          this.newFiles = {};
          this.removedAttachments = {};
          this.scrollToTop();

          // ✅ الحفظ العادي في التظلم يسيب المستخدم على الصفحة عشان يكمّل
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
    const qp = this.route.snapshot.queryParamMap;
    this.router.navigate([`/${this.roleArea}/select-award`], {
      queryParams: {
        prizeId: qp.get('prizeId') || undefined,
        categoryId: qp.get('categoryId') || undefined,
      },
    });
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