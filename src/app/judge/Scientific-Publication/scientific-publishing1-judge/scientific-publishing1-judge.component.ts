// scientific-publishing1-judge.component.ts
import { Component, OnInit, OnDestroy, inject } from '@angular/core';
import {
  AbstractControl,
  FormBuilder,
  FormGroup,
  FormArray,
  Validators,
} from '@angular/forms';
import { Router, ActivatedRoute } from '@angular/router';
import { Subject, takeUntil, finalize, filter, take, forkJoin } from 'rxjs';

import { ScientificPublishingService } from '../../../core/services/scientific-publishing.service';
import { AwardService } from '../../../core/services/award.service';
import { AuthService } from '../../../core/services/auth.service';
import { AuthorService } from '../../../core/services/author.service';
import { Author } from '../../../core/models/author';
import { ConfirmationService } from '../../../core/services/confirmation.service';
import { getComponentErrorMessage } from '../../../core/utils/error-presentation';
import { ServerFieldErrorState } from '../../../core/utils/server-field-error-state';
import { academicTitle } from '../../../core/models/college-department';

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
  // ✅ المرفقات المالية
  FINANCIAL_CATEGORIES,
  FINANCIAL_CATEGORY_LABELS,
  FINANCIAL_CATEGORY_ICONS,
  FinancialCategory,
  DECLARATION_TEMPLATE_URL,
  // الدوال
  createBlankApplication,
  createBlankJournalEntry,
  createBlankFinancialDetails,
  createBlankPayment,
  validateApplication,
  validateFile,
  canEdit,
  getStatusLabel,
} from '../../../core/models/scientificPublishingFiles';

/**
 * الباك بيرجّع أخطاء البحث تحت المسار ده:
 *   `internationalResearchEvaluation.<index>.<field>`
 *
 * والفورم عندنا formArray جواه formGroups متداخلة، فأسماء الـcontrols
 * في نسخة الـjudge مطابقة لأسماء الباك حرفيًا — فباقي بنستخدم نفس
 * الـsuffix كمسار جوّه الـentry group.
 *
 * المفتاح `attachments.declarationFile` (وأي مرفق تاني) مالوش
 * formControl لأن المرفات بتتحفظ خارج الفورم، فبيروح للـbanner.
 */
const ENTRY_PATH_PREFIX = 'internationalResearchEvaluation';

/** أسماء عربية للـbanner — الباك بيرجّع الرسالة بنفسه، دي للتجميع. */
const ENTRY_FIELD_LABELS: Record<string, string> = {
  journalTitle: 'عنوان المجلة',
  researchTitle: 'عنوان البحث',
  'financialDetails.isPaidByApplicant': 'بيان الجهة المتحملة لرسوم النشر',
  'attachments.declarationFile': 'ملف الإقرار',
  'financialDetails.payment.valueNumber': 'قيمة الدفع (رقم)',
  'financialDetails.payment.valueWords': 'قيمة الدفع بالحروف',
  'financialDetails.payment.currency': 'العملة',
  'financialDetails.payment.method': 'طريقة الدفع',
  'financialDetails.payment.date': 'تاريخ الدفع',
  'financialDetails.payment.name': 'اسم المستلم',
  'financialDetails.payment.receiptNumber': 'رقم الإيصال',
};

@Component({
  selector: 'app-scientific-publishing1-judge',
  templateUrl: './scientific-publishing1-judge.component.html',
  styleUrls: ['./scientific-publishing1-judge.component.css'],
})
export class ScientificPublishing1JudgeComponent implements OnInit, OnDestroy {
  private fb = inject(FormBuilder);
  private service = inject(ScientificPublishingService);
  private awardService = inject(AwardService);
  private authService = inject(AuthService);
  private authorService = inject(AuthorService);
  private confirmationService = inject(ConfirmationService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private destroy$ = new Subject<void>();

  // ====== State ======
  form!: FormGroup;
  applicationId: string | null = null;
  isEditMode = false;
  loading = false;
  saving = false;
  submitting = false;
  errorMessage = '';
  successMessage = '';

  currentStep = 1;

  /**
   * تقرير البيانات الناقصة:
   * - missingFields: أسماء الحقول الناقصة في الـ banner
   * - missingLabels : رسالة كل حقل ناقص (بتظهر جنب الفيلد نفسه)
   */
  missingFields: string[] = [];
  private missingLabels = new Map<string, string>();

  /**
   * أخطاء الحقول اللي رجعت من الباك.
   * دي بتتشغّل قبل `missingLabels` لأن الأخص: رسالة الباك هي الأصح،
   * ورسائل `collectMissing` محلية وتقدر تكون ناقصة.
   */
  readonly serverErrors = new ServerFieldErrorState();

  // ====== طيّ/فتح كروت الأبحاث ======
  /** فهارس الكروت المفتوحة — أول بحث مفتوح تلقائياً */
  private openEntries = new Set<number>([0]);

  // ====== Read-only lock ======
  /** حالة الطلب المحمّل — null لو طلب جديد */
  currentStatus: Application['status'] | null = null;

  // ====== قائمة المؤلفين (لـ dropdown) ======
  /** مؤلفات المحكّم الحالية — بتتحمّل من /api/authors */
  authorsList: Author[] = [];
  authorsLoading = false;

  /** الطلب مقفول للعرض فقط (مش DRAFT / PENDING) */
  get isReadOnly(): boolean {
    if (!this.isEditMode || !this.currentStatus) return false;
    return !canEdit({ status: this.currentStatus } as Application);
  }

  /** اسم الحالة بالعربي للعرض في رسالة القفل */
  get currentStatusLabel(): string {
    return this.currentStatus ? getStatusLabel(this.currentStatus) : '';
  }

  readonly TOTAL_STEPS = 3;
  readonly STEPS = [
    { num: 1, label: 'بيانات المتقدم', icon: 'fa-solid fa-user' },
    { num: 2, label: 'الأقسام التخصصية', icon: 'fa-solid fa-book-open' },
    { num: 3, label: 'المراجعة والإرسال', icon: 'fa-solid fa-paper-plane' },
  ];

  // ====== Constants ======
  readonly MAX_JOURNAL_ENTRIES = MAX_JOURNAL_ENTRIES;
  /** الحد الأقصى الحقيقي للملف — مربوط بـ validateFile عشان الـ hint يبقى صح دايماً */
  readonly MAX_FILE_SIZE_MB = Math.round(MAX_FILE_SIZE / 1024 / 1024);
  readonly CURRENCIES = CURRENCIES;
  readonly PAYMENT_METHODS = PAYMENT_METHODS;
  readonly JOURNAL_ROLES = JOURNAL_ROLES;
  readonly WOS_QUARTILES = WOS_QUARTILES;
  readonly SCOPUS_QUARTILES = SCOPUS_QUARTILES;

  // ✅ المرفقات المالية
  readonly FINANCIAL_CATEGORIES = FINANCIAL_CATEGORIES;
  readonly FINANCIAL_CATEGORY_LABELS = FINANCIAL_CATEGORY_LABELS;
  readonly FINANCIAL_CATEGORY_ICONS = FINANCIAL_CATEGORY_ICONS;
  readonly DECLARATION_TEMPLATE_URL = DECLARATION_TEMPLATE_URL;

  // ✅ حالة البحث (بيحددها المراجع/الأدمن على السيرفر — قراءة بس هنا)
  readonly ENTRY_STATUS_LABELS: Record<string, string> = {
    pending: 'معلّق',
    approved: 'مقبول',
    rejected: 'مرفوض',
  };

  /** نفس ألوان `.entry-status-*` في الـCSS */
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
      .pipe(
        filter((u) => !!u),
        take(1),
        takeUntil(this.destroy$),
      )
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

    return this.fb.group({
      _id: [e._id || null],
      //    buildApplicationFromForm لأنها بتبني الـpayload حقل حقل.
      status: [(e as any).status ?? null],
      rejectionReason: [(e as any).rejectionReason ?? null],
      journalTitle: [e.journalTitle || '', Validators.required],
      journalUrl: [e.journalUrl || ''],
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
      impactFactor: [e.impactFactor ?? null],
      researchTitle: [e.researchTitle || '', Validators.required],
      researchUrl: [e.researchUrl || ''],
      researchAuthors: this.fb.array(
        (e.researchAuthors?.length ? e.researchAuthors : ['']).map((a) => {
          // الباك بيبعت أحياناً objects معبّأة (populate) بدل الـid
          const val =
            a && typeof a === 'object' ? String((a as any)._id || '') : a;
          return this.fb.control(val || '');
        }),
      ),
      publishDate: [e.publishDate || null],
      journalId: [e.journalId || ''],
      pageCountFrom: [e.pageCountFrom || ''],
      pageCountTo: [e.pageCountTo || ''],
      DOIFactor: [e.DOIFactor || ''],
      financialDetails: this.fb.group({
        isPaidByApplicant: [!!fd.isPaidByApplicant],
        payment: this.fb.group({
          valueNumber: [p.valueNumber ?? null],
          valueWords: [p.valueWords || ''],
          currency: [p.currency || 'EGP'],
          date: [p.date || null],
          name: [p.name || ''],
          receiptNumber: [p.receiptNumber || ''],
          method: [p.method || 'نقدي'],
        }),
      }),
    });
  }

  /**
   * ✅ ملخص قصير للبحث يعرض في هيدر الكارت
   */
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
  // حالة البحث + سبب الرفض
  // ============================================================

  /** حالة البحث — null للبحث الجديد اللي لسه ما اتحفظش */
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

  /** سبب الرفض — بيرجع قيمة بس لو البحث مرفوض وفيه سبب فعلاً */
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

  /** فتح كل الكروت */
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
    if (cat === 'declarationFile') return this.isDeclarationRequired(entryIdx);
    return true;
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
   * الانتقال بين الخطوات:
   * - رجوع لورا → مفيش تحقق
   * - قدام → يتحقق، ولو في ناقص: يروح للخطوة الناقصة، يفتح الكارت،
   *          ويعرض رسالة فيها عدد البنود الناقصة
   */
  goToStep(step: number): void {
    if (step < 1 || step > this.TOTAL_STEPS) return;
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
     تقرير البيانات الناقصة — رسالة واضحة بأسماء الحقول الناقصة
     بدل رسالة عامة زي "يرجى إكمال بيانات الخطوة"
  ============================================================ */

  /**
   * يجمع الناقص من الخطوات المطلوبة.
   * لو طلع فاضي = كله تمام، طير true.
   * لو في ناقص: بيقفز لأول خطوة فيها ناقص، بيحدد الحقول بالأحمر،
   * وبيملا الـ banner بأسماء الحقول الناقصة.
   */
  private showMissingFields(steps: number[]): boolean {
    const report: { key: string; label: string; inline: string }[] = [];
    const labels = new Map<string, string>();

    for (const step of steps) {
      for (const item of this.collectMissing(step)) {
        labels.set(item.key, item.inline);
        report.push(
          steps.length > 1
            ? { ...item, label: `الخطوة ${step} — ${item.label}` }
            : item,
        );
      }
    }

    this.missingFields = report.map((i) => i.label);
    this.missingLabels = labels;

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

  /**
   * أسماء الحقول الناقصة (للبانر) + الرسالة الصغيرة جنب كل فيلد.
   * inline: الرسالة اللي بتظهر جنب الفيلد نفسه.
   */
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

        if (!String(j?.researchTitle ?? '').trim()) {
          add(
            `entry-${i}-researchTitle`,
            `${prefix}عنوان البحث`,
            'مطلوب: عنوان البحث',
          );
        }
        if (!String(j?.journalTitle ?? '').trim()) {
          add(
            `entry-${i}-journalTitle`,
            `${prefix}عنوان المجلة`,
            'مطلوب: عنوان المجلة',
          );
        }
        if (!this.getEntryAuthors(i).length) {
          add(
            `entry-${i}-researchAuthors`,
            `${prefix}اسم مؤلف واحد على الأقل`,
            'لازم تدخل اسم مؤلف واحد على الأقل',
          );
        }

        (['invoiceFile', 'confirmationFile'] as FinancialCategory[]).forEach(
          (cat) => {
            if (!this.hasFinancialFile(i, cat)) {
              add(
                `entry-${i}-${cat}`,
                `${prefix}${FINANCIAL_CATEGORY_LABELS[cat]}`,
                `مطلوب: ${FINANCIAL_CATEGORY_LABELS[cat]}`,
              );
            }
          },
        );

        if (
          this.isDeclarationRequired(i) &&
          !this.hasFinancialFile(i, 'declarationFile')
        ) {
          add(
            `entry-${i}-declarationFile`,
            `${prefix}${FINANCIAL_CATEGORY_LABELS['declarationFile']}`,
            `مطلوب: ${FINANCIAL_CATEGORY_LABELS['declarationFile']}`,
          );
        }
      });
    }

    return out;
  }

  /**
   * رسالة الخطأ اللي بتتعرض جنب الفيلد نفسه.
   * بترجع فاضي قبل أول محاولة إرسال، وبتختفي أوتوماتيك لحظة ما الفيلد يبقى صحيح.
   */
  errorFor(key: string): string {
    if (!this.missingLabels.has(key)) return '';
    const step = key.startsWith('entry-') ? 2 : 1;
    const current = this.collectMissing(step).find((i) => i.key === key);
    return current ? current.inline : '';
  }

  // ============================================================
  //   أخطاء الحقول اللي رجعت من الباك
  // ============================================================

  /** مسار الباك الكامل لحقل جوه البحث رقم `index` */
  private entryErrorPath(index: number, controlPath: string): string {
    return `${ENTRY_PATH_PREFIX}.${index}.${controlPath}`;
  }

  /**
   * الـcontrol اللي بيقابل مسار خطأ من الباك.
   *
   * بيرجّع `null` لو المسار مالوش input في الفورم (المرفات مثلًا) أو
   * الـcontrol مقفول — والحالات دي بتتعرض في الـbanner مش inline.
   */
  private controlForServerPath(path: string): AbstractControl | null {
    if (!path.startsWith(ENTRY_PATH_PREFIX + '.')) return null;

    const rest = path.slice(ENTRY_PATH_PREFIX.length + 1);
    const dot = rest.indexOf('.');
    if (dot === -1) return null;

    const index = Number(rest.slice(0, dot));
    if (!Number.isInteger(index)) return null;

    const control = (this.getEntryGroup(index) as FormGroup | null)?.get(
      rest.slice(dot + 1),
    );
    return control && control.enabled ? control : null;
  }

  /**
   * رسالة الخطأ اللي بتتعرض جنب الفيلد جوه البحث رقم `index`.
   *
   * الأولوية: خطأ الباك → رسالة الفحص المحلي المخصّص (`collectMissing`)
   * → رسالة عامة من الـvalidators اللي على الـcontrol نفسه.
   */
  entryError(index: number, controlPath: string, clientKey?: string): string {
    const server = this.serverErrors.message(
      this.entryErrorPath(index, controlPath),
    );
    if (server) return server;

    if (clientKey) {
      const key = `entry-${index}-${clientKey}`;
      if (this.missingLabels.has(key)) {
        const hit = this.collectMissing(2).find((item) => item.key === key);
        if (hit) return hit.inline;
      }
    }

    const control = this.getEntryGroup(index)?.get(controlPath);
    if (!control || !control.touched || !control.errors) return '';
    if (control.errors['required']) return 'هذا الحقل مطلوب';
    return control.invalid ? 'القيمة المدخلة غير صحيحة' : '';
  }

  /** هل للحقل خطأ يتعرض؟ (للـclass `is-invalid`) */
  hasEntryError(
    index: number,
    controlPath: string,
    clientKey?: string,
  ): boolean {
    return !!this.entryError(index, controlPath, clientKey);
  }

  /**
   * أول ما المستخدم يعدّل الحقل، الخطأ اللي-specialized عليه الباك
   * يقعد عايز إعادة محاولة — فنمسحه عشان يبقى bentukه نضيف تاني.
   */
  onEntryFieldInput(index: number, controlPath: string): void {
    this.serverErrors.clear(this.entryErrorPath(index, controlPath));
  }

  /** خطأ مرفق (مالوش formControl) — بيتعرض في كارت المرفق نفسه */
  attachmentError(index: number, category: string): string {
    return this.serverErrors.message(
      this.entryErrorPath(index, `attachments.${category}`),
    );
  }

  /**
   * أخطاء الباك اللي مالها input في الفورم (المرفات غالبًا).
   * مفيش مكان نعرضها inline، فبنبعتها للـbanner عشان ماتضيعش.
   */
  private unmappedServerErrorMessages(): string[] {
    return Object.entries(this.serverErrors.snapshot())
      .filter(([path]) => !this.controlForServerPath(path))
      .map(([, message]) => message);
  }

  /** نلمس الفيلدات اللي عليها أخطاء عشان رسايل الـclient تظهر */
  private markServerErrorsTouched(): void {
    Object.keys(this.serverErrors.snapshot()).forEach((path) => {
      const control = this.controlForServerPath(path);
      control?.markAsTouched();
    });
  }

  /**
   * يوزّع أخطاء الحفظ على الحقول.
   *
   * كل خطأ معروف بيتربط بحقله (أحمر + رسالة جنبه)، وما مالوش حقل
   * بيتجمّع في الـbanner. لو مفيش أي خطأ حقل، بن fallback على الرسالة
   * العامة زي الأول.
   */
  private handleSaveValidationError(err: unknown): void {
    const banner = this.serverErrors.apply(
      err,
      'حدث خطأ أثناء الحفظ، حاول مرة أخرى',
    );
    const unmapped = this.unmappedServerErrorMessages();
    const bannerMessage = [banner, ...unmapped].filter(Boolean).join('، ');

    if (!this.serverErrors.hasAny) {
      this.errorMessage = bannerMessage;
      this.missingFields = [];
      this.missingLabels.clear();
      this.scrollToTop();
      return;
    }

    // قائمة مختصرة في الـbanner: "البحث رقم 2 — قيمة الدفع مطلوب"
    const summary: string[] = Object.entries(this.serverErrors.snapshot()).map(
      ([path, message]) => {
        const rest = path.startsWith(ENTRY_PATH_PREFIX + '.')
          ? path.slice(ENTRY_PATH_PREFIX.length + 1)
          : path;
        const dot = rest.indexOf('.');
        const index = dot === -1 ? '' : rest.slice(0, dot);
        const field = dot === -1 ? rest : rest.slice(dot + 1);
        const label = ENTRY_FIELD_LABELS[field] || field;
        return index === ''
          ? `${label}: ${message}`
          : `البحث رقم ${Number(index) + 1} — ${label}: ${message}`;
      },
    );

    this.missingFields = summary;
    this.errorMessage =
      summary.length > 1
        ? `في ${summary.length} بيانات محتاجة تصحيح — اتحدّدوا بالأحمر:`
        : 'في بيان واحد محتاج تصحيح — اتحدّد بالأحمر:';

    this.markServerErrorsTouched();
    this.scrollToTop();
  }

  /** إغلاق رسالة الخطأ مع مسح تحديد الحقول */
  dismissError(): void {
    this.errorMessage = '';
    this.missingFields = [];
    this.missingLabels.clear();
    this.serverErrors.clearAll();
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
            const typeId = typeof a.type === 'object' ? a.type?._id : a.type;
            return String(typeId) === this.SCIENTIFIC_PUBLISHING_TYPE_ID;
          });

          const activeOnes = sameType.filter((a: any) => {
            const status = (a.status || '').toLowerCase();
            return (
              a.isActive !== false &&
              status !== 'closed' &&
              status !== 'completed'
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
  }

  // ============================================================
  // Load Authors (dropdown بتاع المؤلفين)
  // ============================================================
  private loadAuthors(): void {
    this.authorsLoading = true;
    // الباك بيحد الـlimit بـ100 — نجيب كل الصفحات لحد 1000 مؤلف
    const LIMIT = 100;
    const MAX_PAGES = 10;
    this.authorService
      .getAuthors({ limit: LIMIT, page: 1 })
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          const first = Array.isArray(res?.data) ? res.data : [];
          const totalPages = Math.min(
            res?.pagination?.pages || 1,
            MAX_PAGES,
          );
          this.authorsList = first;

          if (totalPages <= 1) {
            this.authorsLoading = false;
            return;
          }

          const rest$ = Array.from({ length: totalPages - 1 }, (_, k) =>
            this.authorService.getAuthors({ limit: LIMIT, page: k + 2 }),
          );
          forkJoin(rest$)
            .pipe(
              takeUntil(this.destroy$),
              finalize(() => (this.authorsLoading = false)),
            )
            .subscribe({
              next: (pages) => {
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
          // فشل التحميل مش بيقف الفورم — المستخدم يقدر يفتح صفحة إدارة المؤلفين
          this.authorsList = [];
          this.authorsLoading = false;
        },
      });
  }

  /** اسم المؤلف للمراجعة — من الـid اللي في الـform */
  authorNameById(id: string): string {
    const v = String(id || '').trim();
    if (!v) return '';
    const found = this.authorsList.find((a) => a._id === v);
    return found ? found.nameAr || found.nameEn || v : v;
  }

  /** هل القيمة المختارة موجودة فعلاً في قائمة المؤلفين؟ */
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

    // ✅ حالة الطلب بتتحكم في القفل
    this.currentStatus = app.status ?? APPLICATION_STATUS.DRAFT;

    this.form.patchValue({ awardId: app.awardId });

    // ✅ الباك بيرجع applicant (populated) — نستخدمه لملء الـ personalData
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

    // ✅ internationalResearchEvaluation array مباشر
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
  }

  /**
   * ✅ قفل/فتح الفورم حسب حالة الطلب.
   * DRAFT / PENDING  →  قابل للتعديل.
   * أي حالة أخرى    →  عرض فقط + كل الحقول disabled.
   */
  private applyFormLock(): void {
    if (this.isReadOnly) {
      this.form.disable({ emitEvent: false });
    } else if (this.form.disabled) {
      this.form.enable({ emitEvent: false });
    }
  }

  /**
   * ✅ رسالة القفل
   */
  private notifyLocked(): void {
    this.errorMessage =
      `لا يمكن التعديل على الطلب في حالة "${this.currentStatusLabel}". ` +
      `الطلب متاح للتعديل فقط في حالتي "مسودة" أو "معلّق".`;
  }

  /**
   * ✅ حارس عام — يرجع false ويعرض رسالة لو الطلب مقفول.
   */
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
      return;
    }
    this.entries.push(this.createEntryGroup());
    // ✅ افتح البحث الجديد واطي الباقي، وامسح حالة الخطأ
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
        'لازم يفضل في بحث واحد على الأقل — مش ممكن تحذف آخر بحث';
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
    // ✅ صلح حالة الطيّ بعد الحذف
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
        journalId: e.journalId || '',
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

    // ✅ الباك بيتوقع internationalResearchEvaluation كـ array مباشر
    return {
      ...base,
      awardId: raw.awardId,
      internationalResearchEvaluation: journals,
    };
  }

  // ============================================================
  // Save / Submit
  // ============================================================
  saveDraft(): void {
    if (!this.guardEditable()) return;
    this.save(APPLICATION_STATUS.DRAFT);
  }

  async submitApplication(): Promise<void> {
    if (this.submitting || this.saving) return;
    if (!this.guardEditable()) return;
    this.validationErrors = {};

    // رسالة واضحة بأسماء الحقول الناقصة + تحديدها بالأحمر
    if (this.showMissingFields([1, 2])) return;

    const app = this.buildApplicationFromForm();
    const { valid, errors } = validateApplication(app, {
      requireComplete: true,
    });

    if (!valid) {
      this.validationErrors = errors;
      this.errorMessage =
        'فيه بيانات ناقصة أو غير مكتملة — راجع الحقول المعلَّمة بالأحمر وبعدها أعد المحاولة.';
      this.scrollToTop();
      return;
    }

    const confirmed = await this.confirmationService.confirm(
      'هل أنت متأكد من تقديم الطلب؟ لن تتمكن من التعديل بعد التقديم.',
      {
        title: 'تأكيد تقديم الطلب',
        confirmText: 'تقديم الطلب',
        tone: 'primary',
      },
    );
    if (!confirmed) return;

    this.submitting = true;
    this.save(APPLICATION_STATUS.PENDING);
  }

  private save(status: Application['status']): void {
    this.dismissError();
    this.successMessage = '';
    this.saving = true;

    const application = this.buildApplicationFromForm();
    application.status = status;

    // ✅ Service signature: بدون generalFiles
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
          this.successMessage =
            result.message ||
            (status === APPLICATION_STATUS.PENDING
              ? 'تم تقديم الطلب بنجاح'
              : 'تم حفظ المسودة بنجاح');

          this.newFiles = {};
          this.removedAttachments = {};
          this.scrollToTop(); // عشان الرسالة تبان لو الصفحة منزلة لتحت

          // يستنى الرسالة تظهر وبعدها ينقل
          setTimeout(() => {
            this.router.navigate(['/judge/my-applications']);
          }, 1500);
        },
        error: (err) => {
          this.handleSaveValidationError(err);
        },
      });
  }

  /** الرجوع لاختيار الجائزة (لما الطلب اتفتح من غير جائزة) */
  goSelectAward(): void {
    const qp = this.route.snapshot.queryParamMap;
    this.router.navigate(['/judge/select-award'], {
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
    this.router.navigate(['/judge/my-applications']);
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
