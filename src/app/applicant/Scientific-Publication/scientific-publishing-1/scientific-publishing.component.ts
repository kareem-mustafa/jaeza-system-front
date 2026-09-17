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

import {
  Application,
  JournalEntry,
  NewFilesMap,
  RemovedAttachmentsMap,
  GeneralAttachments,
  APPLICATION_STATUS,
  CURRENCIES,
  PAYMENT_METHODS,
  ALLOWED_CATEGORIES,
  CATEGORY_LABELS,
  JOURNAL_ROLES,
  WOS_QUARTILES,
  SCOPUS_QUARTILES,
  MAX_JOURNAL_ENTRIES,
  GENERAL_ATTACHMENTS_META,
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

  readonly TOTAL_STEPS = 4;
  readonly STEPS = [
    { num: 1, label: 'بيانات المتقدم',      icon: 'fa-solid fa-user' },
    { num: 2, label: 'الأقسام التخصصية',    icon: 'fa-solid fa-book-open' },
    { num: 3, label: 'المستندات',           icon: 'fa-solid fa-file-arrow-up' },
    { num: 4, label: 'المراجعة والإرسال',   icon: 'fa-solid fa-paper-plane' },
  ];

  // ====== Constants ======
  readonly MAX_JOURNAL_ENTRIES = MAX_JOURNAL_ENTRIES;
  readonly CURRENCIES = CURRENCIES;
  readonly PAYMENT_METHODS = PAYMENT_METHODS;
  readonly ALLOWED_CATEGORIES = ALLOWED_CATEGORIES;
  readonly CATEGORY_LABELS = CATEGORY_LABELS;
  readonly JOURNAL_ROLES = JOURNAL_ROLES;
  readonly WOS_QUARTILES = WOS_QUARTILES;
  readonly SCOPUS_QUARTILES = SCOPUS_QUARTILES;
  readonly GENERAL_ATTACHMENTS_META = GENERAL_ATTACHMENTS_META;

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

  generalFiles: Partial<Record<keyof GeneralAttachments, File | null>> = {};
  generalFilePreviews: Partial<
    Record<keyof GeneralAttachments, { url: string; name: string }>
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
            nationalId: user.nationalId || '',
            phoneNumber: user.phoneNumber || '',
            college: user.college || '',
            department: user.department || '',
            academicRank: user.academicRank || '',
            specialization: user.specialization || '',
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
        nationalId: ['', Validators.required],
        phoneNumber: ['', Validators.required],
        college: [''],
        department: [''],
        academicRank: [''],
        specialization: [''],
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
  // ✅ Financial attachments helpers
  // ============================================================

  /** هل الإقرار مطلوب لهذا البحث؟ (لو المتقدم لم يدفع) */
  isDeclarationRequired(entryIdx: number): boolean {
    return !this.isPaidByApplicant(entryIdx);
  }

  /** هل هذا المرفق المالي مطلوب؟ */
  isFinancialCategoryRequired(
    entryIdx: number,
    cat: FinancialCategory
  ): boolean {
    if (cat === 'declarationFile') return this.isDeclarationRequired(entryIdx);
    return true;
  }

  /** هل المرفق المالي موجود؟ */
  hasFinancialFile(entryIdx: number, cat: FinancialCategory): boolean {
    return !!this.filePreviews[entryIdx]?.[cat];
  }

  getFinancialFilePreview(entryIdx: number, cat: FinancialCategory) {
    return this.filePreviews[entryIdx]?.[cat] || null;
  }

  /** رفع ملف مالي */
  onFinancialFileSelected(
    event: Event,
    entryIdx: number,
    cat: FinancialCategory
  ): void {
    this.onFileSelected(event, entryIdx, cat);
  }

  /** حذف ملف مالي */
  removeFinancialFile(entryIdx: number, cat: FinancialCategory): void {
    this.removeFile(entryIdx, cat);
  }

  /** تحميل نموذج الإقرار الفارغ */
  downloadDeclarationTemplate(): void {
    const link = document.createElement('a');
    link.href = this.DECLARATION_TEMPLATE_URL;
    link.download = '/src/assets/قرار_عدم_السداد.pdf';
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
        !!pd.get('nationalId')?.value &&
        !!pd.get('phoneNumber')?.value
      );
    }

    // ✅ الخطوة 2: بيانات الأبحاث + المرفقات المالية
    if (step === 2) {
      const journals = this.entries.value || [];

      const dataValid = journals.every(
        (j: any) => !!j.journalTitle && !!j.researchTitle
      );
      if (!dataValid) return false;

      for (let i = 0; i < journals.length; i++) {
        // الفاتورة إجبارية دائمًا
        if (!this.hasFinancialFile(i, 'invoiceFile')) return false;
        // التأكيد إجباري دائمًا
        if (!this.hasFinancialFile(i, 'confirmationFile')) return false;
        // الإقرار إجباري فقط لو المتقدم مش دافع
        if (
          this.isDeclarationRequired(i) &&
          !this.hasFinancialFile(i, 'declarationFile')
        ) {
          return false;
        }
      }
      return true;
    }

    // الخطوة 3: المستندات العامة
    if (step === 3) {
      return (
        (!!this.generalFiles.cv || !!this.generalFilePreviews.cv) &&
        (!!this.generalFiles.nationalIdPhoto ||
          !!this.generalFilePreviews.nationalIdPhoto)
      );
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
      error: () => {
        this.awardsLoaded = true;
        this.errorMessage = 'فشل تحميل بيانات الجائزة.';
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
          (this.errorMessage = err?.error?.message || 'فشل تحميل الطلب'),
      });
  }

  private patchApplication(app: Application): void {
    this.revokeAllPreviews();
    this.filePreviews = {};
    this.generalFilePreviews = {};

    this.form.patchValue({ awardId: app.awardId });

    if (app.personalData) {
      this.personalDataGroup.patchValue(app.personalData);
    }

    const journals = app.internationalResearchEvaluation?.journals || [];
    this.entries.clear();
    journals.forEach((j) => this.entries.push(this.createEntryGroup(j)));
    if (this.entries.length === 0) this.entries.push(this.createEntryGroup());

    this.buildPreviewsFromAttachments(app.attachments || []);
  }

  private buildPreviewsFromAttachments(attachments: any[]): void {
    const generalKeys: string[] = [
      'cv',
      'nationalIdPhoto',
      'publicationsList',
      'departmentLetter',
    ];

    attachments.forEach((att) => {
      if (generalKeys.includes(att.category)) {
        this.generalFilePreviews[att.category as keyof GeneralAttachments] = {
          url: att.url,
          name: att.originalName || att.category,
        };
        return;
      }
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
    if (this.entries.length >= MAX_JOURNAL_ENTRIES) {
      this.errorMessage = `لا يمكن إضافة أكثر من ${MAX_JOURNAL_ENTRIES} أبحاث`;
      return;
    }
    this.entries.push(this.createEntryGroup());
  }

  removeEntry(index: number): void {
    if (this.entries.length <= 1) {
      this.errorMessage = 'يجب أن يحتوي الطلب على بحث واحد على الأقل';
      return;
    }
    if (!confirm('هل أنت متأكد من حذف هذا البحث؟')) return;
    this.revokeEntryPreviews(index);
    this.entries.removeAt(index);
    this.reindexAfterRemoval(index);
  }

  addAuthor(entryIdx: number): void {
    this.getAuthorsArray(entryIdx).push(this.fb.control(''));
  }

  removeAuthor(entryIdx: number, authorIdx: number): void {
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
  // Files — Journal attachments (generic)
  // ============================================================
  onFileSelected(event: Event, entryIdx: number, category: string): void {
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
  // Files — General attachments
  // ============================================================
  onGeneralFileSelected(event: Event, key: keyof GeneralAttachments): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    const result = validateFile(file);
    if (!result.valid) {
      this.errorMessage = result.error || 'ملف غير صالح';
      input.value = '';
      return;
    }

    const existing = this.generalFilePreviews[key];
    if (existing?.url.startsWith('blob:')) URL.revokeObjectURL(existing.url);

    this.generalFiles[key] = file;
    this.generalFilePreviews[key] = {
      url: URL.createObjectURL(file),
      name: file.name,
    };

    input.value = '';
    this.errorMessage = '';
  }

  removeGeneralFile(key: keyof GeneralAttachments): void {
    const existing = this.generalFilePreviews[key];
    if (existing?.url.startsWith('blob:')) URL.revokeObjectURL(existing.url);
    delete this.generalFiles[key];
    delete this.generalFilePreviews[key];
  }

  hasGeneralFile(key: keyof GeneralAttachments): boolean {
    return !!this.generalFilePreviews[key];
  }

  getGeneralFilePreview(key: keyof GeneralAttachments) {
    return this.generalFilePreviews[key] || null;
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
      personalData: raw.personalData,
      internationalResearchEvaluation: { journals },
    };
  }

  // ============================================================
  // Save / Submit
  // ============================================================
  saveDraft(): void {
    this.save(APPLICATION_STATUS.DRAFT);
  }

  submitApplication(): void {
    if (this.submitting || this.saving) return;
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

    if (
      !confirm(
        'هل أنت متأكد من تقديم الطلب؟ لن تتمكن من التعديل بعد التقديم.'
      )
    )
      return;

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
            generalFiles: this.generalFiles,
            removedAttachments: this.removedAttachments,
          })
        : this.service.createApplication({
            application,
            newFiles: this.newFiles,
            generalFiles: this.generalFiles,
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
          this.generalFiles = {};

          setTimeout(
            () =>
              this.router.navigate(['/applicant/scientific-publishing']),
            1200
          );
        },
        error: (err) => {
          this.errorMessage =
            err?.error?.message || 'حدث خطأ أثناء الحفظ، حاول مرة أخرى';
          this.scrollToTop();
        },
      });
  }

  cancel(): void {
    if (confirm('هل تريد إلغاء التعديلات والعودة؟')) {
      this.router.navigate(['/applicant/scientific-publishing']);
    }
  }

  // ============================================================
  // Helpers
  // ============================================================
  get personalData(): any {
    return this.form.get('personalData')?.value || {};
  }

  get enabledGeneralCount(): number {
    return GENERAL_ATTACHMENTS_META.filter(
      (a) => !!this.generalFilePreviews[a.key]
    ).length;
  }

  get journalsCount(): number {
    return this.entries.value.length;
  }

  private revokeAllPreviews(): void {
    Object.values(this.filePreviews).forEach((previews) => {
      Object.values(previews).forEach((p) => {
        if (p.url.startsWith('blob:')) URL.revokeObjectURL(p.url);
      });
    });
    Object.values(this.generalFilePreviews).forEach((p) => {
      if (p?.url?.startsWith('blob:')) URL.revokeObjectURL(p.url);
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
