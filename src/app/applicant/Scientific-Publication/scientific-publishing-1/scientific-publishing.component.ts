// scientific-publishing.component.ts
import { Component, OnInit, OnDestroy, inject } from '@angular/core';
import {
  FormBuilder,
  FormGroup,
  FormArray,
  Validators,
} from '@angular/forms';
import { Router, ActivatedRoute } from '@angular/router';
import { Subject, takeUntil, finalize, filter, take } from 'rxjs';

import { ScientificPublishingService } from '../../../core/services/scientific-publishing.service';
import { AwardService } from '../../../core/services/award.service';
import { AuthService } from '../../../core/services/auth.service';
import { FileService } from '../../../core/services/attachment.service';
import { ConfirmationService } from '../../../core/services/confirmation.service';
import {
  getComponentErrorMessage,
  isErrorPresentedGlobally,
} from '../../../core/utils/error-presentation';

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

@Component({
  selector: 'app-scientific-publishing',
  templateUrl: './scientific-publishing.component.html',
  styleUrls: ['./scientific-publishing.component.css'],
})
export class ScientificPublishingComponent implements OnInit, OnDestroy {
  private fb = inject(FormBuilder);
  private service = inject(ScientificPublishingService);
  private awardService = inject(AwardService);
  private authService = inject(AuthService);
  private fileService = inject(FileService);  // ✅ لعرض المرفقات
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

  // ====== Read-only lock ======
  /** حالة الطلب المحمّل — null لو طلب جديد */
  currentStatus: Application['status'] | null = null;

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
    { num: 1, label: 'بيانات المتقدم',      icon: 'fa-solid fa-user' },
    { num: 2, label: 'الأقسام التخصصية',    icon: 'fa-solid fa-book-open' },
    { num: 3, label: 'المراجعة والإرسال',   icon: 'fa-solid fa-paper-plane' },
  ];

  // ====== Constants ======
  readonly MAX_JOURNAL_ENTRIES = MAX_JOURNAL_ENTRIES;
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

  // ====== Award ======
  private readonly SCIENTIFIC_PUBLISHING_TYPE_ID = '6aa204e7e33a70ce12fe093e';
  currentAward: { _id: string; title: string } | null = null;
  private pendingAwardId: string | null = null;
  private awardsLoaded = false;

  // ====== Files ======
  newFiles: NewFilesMap = {};
  removedAttachments: RemovedAttachmentsMap = {};
  filePreviews: Record<
    number,
    Record<string, { url: string; name: string }>
  > = {};

  validationErrors: Record<string, string> = {};

  // ============================================================
  // Lifecycle
  // ============================================================
  ngOnInit(): void {
    this.buildForm();
    this.loadAward();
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
            fullName: user.fullName || user.userName || '',
            email: user.email || '',
            NID: user.NID || '',
            phoneNumber: user.phoneNumber || '',
            college: user.college || '',
            department: user.department || '',
          },
          { emitEvent: false }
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
        (e.researchAuthors?.length ? e.researchAuthors : ['']).map((a) =>
          this.fb.control(a || '')
        )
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
    cat: FinancialCategory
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
    cat: FinancialCategory
  ): void {
    this.onFileSelected(event, entryIdx, cat);
  }

  removeFinancialFile(entryIdx: number, cat: FinancialCategory): void {
    this.removeFile(entryIdx, cat);
  }

  /**
   * ✅ عرض المرفق المالي في نافذة جديدة
   *    - لو الملف مرفوع محليًا (blob) → اعرضه مباشرة
   *    - لو محفوظ على السيرفر → اجيبه بـ FileService مع التوكن
   */
  viewFinancialFile(entryIdx: number, cat: FinancialCategory): void {
    const preview = this.filePreviews[entryIdx]?.[cat];
    if (!preview) return;

    // ✅ 1) ملف محلي (قبل الرفع)
    if (preview.url.startsWith('blob:')) {
      window.open(preview.url, '_blank');
      return;
    }

    // ✅ 2) ملف من السيرفر — نستخدم FileService
    // نستخرج الـ filename من الـ url
    const fileName = preview.url.split('/').pop() || '';

    const newWindow = window.open('', '_blank');

    // ⚠️ ملاحظة: نستخدم fetchAttachmentViewBlob لأن ده مرفق مش تقرير
    //    لو الباك بيرجع روابط مباشرة بدون توكن، ممكن تستخدم window.open(preview.url)
    this.fileService
      .fetchAttachmentViewBlob({ url: preview.url })
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (blob) => {
          const objectUrl = URL.createObjectURL(blob);
          if (newWindow) {
            newWindow.location.href = objectUrl;
          } else {
            window.open(objectUrl, '_blank');
          }
          setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
        },
        error: async (err) => {
          if (newWindow) newWindow.close();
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
  goToStep(step: number): void {
    if (step < 1 || step > this.TOTAL_STEPS) return;
    if (step > this.currentStep) {
      for (let s = this.currentStep; s < step; s++) {
        if (!this.validateStep(s)) {
          this.errorMessage = `يرجى إكمال بيانات الخطوة ${s}`;
          this.currentStep = s;
          this.scrollToTop();
          return;
        }
      }
    }
    this.currentStep = step;
    this.errorMessage = '';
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
    if (step === 1) {
      const pd = this.personalDataGroup;
      return (
        !!pd.get('fullName')?.value &&
        !!pd.get('email')?.value &&
        !!pd.get('NID')?.value &&
        !!pd.get('phoneNumber')?.value
      );
    }

    if (step === 2) {
      const journals = this.entries.value || [];

      const dataValid = journals.every(
        (j: any) => !!j.journalTitle && !!j.researchTitle
      );
      if (!dataValid) return false;

      for (let i = 0; i < journals.length; i++) {
        if (!this.hasFinancialFile(i, 'invoiceFile')) return false;
        if (!this.hasFinancialFile(i, 'confirmationFile')) return false;
        if (
          this.isDeclarationRequired(i) &&
          !this.hasFinancialFile(i, 'declarationFile')
        ) {
          return false;
        }
      }
      return true;
    }

    return true;
  }

  // ============================================================
  // Load Award
  // ============================================================
  private loadAward(): void {
    this.awardService.getAwards().pipe(takeUntil(this.destroy$)).subscribe({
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
              { emitEvent: false }
            );
          }

          if (this.pendingAwardId) {
            this.form.patchValue(
              { awardId: this.pendingAwardId },
              { emitEvent: false }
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
          'فشل تحميل بيانات الجائزة.'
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

  private loadApplication(id: string): void {
    this.loading = true;
    this.service
      .getApplication(id)
      .pipe(takeUntil(this.destroy$), finalize(() => (this.loading = false)))
      .subscribe({
        next: (app) => this.patchApplication(app),
        error: (err) =>
          (this.errorMessage = getComponentErrorMessage(err, 'فشل تحميل الطلب')),
      });
  }

  private patchApplication(app: Application): void {
    this.revokeAllPreviews();
    this.filePreviews = {};

    // ✅ حالة الطلب بتتحكم في القفل
    this.currentStatus = app.status ?? APPLICATION_STATUS.DRAFT;

    this.form.patchValue({ awardId: app.awardId });

    // ✅ الباك بيرجع applicantId (populated) بدل personalData
    const applicant: any = (app as any).applicantId || (app as any).applicant;
    if (applicant && typeof applicant === 'object') {
      this.personalDataGroup.patchValue({
        fullName: applicant.fullName || '',
        email: applicant.email || '',
        NID: applicant.NID || '',
        phoneNumber: applicant.phoneNumber || '',
        college: applicant.college || '',
        department: applicant.department || '',
      });
    }

    // ✅ internationalResearchEvaluation array مباشر
    const evalData: any = app.internationalResearchEvaluation;
    const journals: JournalEntry[] = Array.isArray(evalData)
      ? evalData
      : (evalData?.journals || []);

    this.entries.clear();
    journals.forEach((j: JournalEntry) =>
      this.entries.push(this.createEntryGroup(j))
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
   * ✅ رسالة القفل — بتظهر كـ Toast مركزي واحد (نفس نظام الأخطاء).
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
  }

  async removeEntry(index: number): Promise<void> {
    if (!this.guardEditable()) return;
    if (this.entries.length <= 1) {
      this.errorMessage = 'يجب أن يحتوي الطلب على بحث واحد على الأقل';
      return;
    }
    const confirmed = await this.confirmationService.confirm(
      'هل أنت متأكد من حذف هذا البحث؟',
      {
        title: 'تأكيد حذف البحث',
        confirmText: 'حذف',
        tone: 'danger',
      }
    );
    if (!confirmed) return;
    this.revokeEntryPreviews(index);
    this.entries.removeAt(index);
    this.reindexAfterRemoval(index);
  }

  addAuthor(entryIdx: number): void {
    if (!this.guardEditable()) return;
    this.getAuthorsArray(entryIdx).push(this.fb.control(''));
  }

  removeAuthor(entryIdx: number, authorIdx: number): void {
    if (!this.guardEditable()) return;
    const arr = this.getAuthorsArray(entryIdx);
    if (arr.length <= 1) {
      this.errorMessage = 'يجب وجود مؤلف واحد على الأقل';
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
          (a: string) => !!a?.trim()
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
    const app = this.buildApplicationFromForm();
    const { valid, errors } = validateApplication(app, {
      requireComplete: true,
    });

    if (!valid) {
      this.validationErrors = errors;
      this.errorMessage = 'يرجى تصحيح الأخطاء قبل التقديم';
      this.scrollToTop();
      return;
    }

    const confirmed = await this.confirmationService.confirm(
      'هل أنت متأكد من تقديم الطلب؟ لن تتمكن من التعديل بعد التقديم.',
      {
        title: 'تأكيد تقديم الطلب',
        confirmText: 'تقديم الطلب',
        tone: 'primary',
      }
    );
    if (!confirmed) return;

    this.submitting = true;
    this.save(APPLICATION_STATUS.PENDING);
  }

  private save(status: Application['status']): void {
    this.errorMessage = '';
    this.successMessage = '';
    this.saving = true;

    const application = this.buildApplicationFromForm();
    application.status = status;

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
        })
      )
      .subscribe({
        next: (saved) => {
          this.successMessage =
            status === APPLICATION_STATUS.PENDING
              ? 'تم تقديم الطلب بنجاح'
              : 'تم حفظ المسودة بنجاح';

          const wasCreate = !this.isEditMode;
          if (wasCreate && saved._id) {
            this.applicationId = saved._id;
            this.isEditMode = true;
            this.router.navigate(
              ['/applicant/scientific-publishing', saved._id, 'edit'],
              { replaceUrl: true }
            );
          }

          this.patchApplication(saved);
          this.newFiles = {};
          this.removedAttachments = {};

          setTimeout(
            () =>
              this.router.navigate(['/applicant/scientific-publishing']),
            1200
          );
        },
        error: (err) => {
          this.errorMessage =
            getComponentErrorMessage(err, 'حدث خطأ أثناء الحفظ، حاول مرة أخرى');
          this.scrollToTop();
        },
      });
  }

  async cancel(): Promise<void> {
    const confirmed = await this.confirmationService.confirm(
      'هل تريد إلغاء التعديلات والعودة؟',
      {
        title: 'إلغاء التعديلات',
        confirmText: 'العودة',
        tone: 'warning',
      }
    );
    if (confirmed) {
      this.router.navigate(['/applicant/scientific-publishing']);
    }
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
