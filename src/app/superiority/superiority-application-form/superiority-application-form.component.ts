import {
  Component,
  OnInit,
  OnDestroy,
  inject,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
} from '@angular/core';
import {
  FormBuilder,
  FormGroup,
  FormArray,
  AbstractControl,
  Validators,
} from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Subject, takeUntil, finalize, of } from 'rxjs';
import { catchError } from 'rxjs/operators';

import { AuthService } from '../../core/services/auth.service';
import { SuperiorityService } from '../services/superiority.service';
import { NotificationService } from '../../core/services/notification.service';
import { ConfirmationService } from '../../core/services/confirmation.service';
import {
  SuperiorityApplication,
  SuperiorityStatus,
  SuperiorityJournalRole,
  SuperiorityQuartile,
  createBlankClassification,
  createBlankJournalEntry,
  createBlankInternationalPublishing,
  createBlankScientificActivity,
  createBlankCountedItem,
  createBlankAwardGrantPatentGroup,
  MAX_SUPERIORITY_RESEARCH_ENTRIES,
  MAX_FILE_SIZE,
  ALLOWED_FILE_MIME_TYPES,
  SUPERIORITY_STATUS_LABELS,
  SUPERIORITY_STATUS_COLORS,
  SUPERIORITY_JOURNAL_ROLES,
  SUPERIORITY_QUARTILES,
} from '../models/superiority.models';
import { getComponentErrorMessage } from '../../core/utils/error-presentation';
import { User } from '../../core/models/auth';
import { superiorityDetailsRoute } from '../utils/superiority-routes';

@Component({
  selector: 'app-superiority-application-form',
  templateUrl: './superiority-application-form.component.html',
  styleUrls: ['./superiority-application-form.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SuperiorityApplicationFormComponent implements OnInit, OnDestroy {
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly authService = inject(AuthService);
  private readonly service = inject(SuperiorityService);
  private readonly notificationService = inject(NotificationService);
  private readonly confirmationService = inject(ConfirmationService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly destroy$ = new Subject<void>();

  isEditMode = false;
  applicationId: string | null = null;
  loading = false;
  saving = false;
  errorMessage = '';
  currentStep = 1;

  /**
   * ✅ 6 خطوات — مطابقة لترتيب أقسام الفورم.
   *
   * ⚠️ كان فيه خلل حقيقي هنا: `STEPS` كان فيه 5 عناصر و
   *    `TOTAL_STEPS = 5`، لكن القالب كان بيعرض الأقسام عند
   *    `currentStep === 3 / 4 / 5 / 6`. النتيجة:
   *    - الضغط على خطوتين (الأبحاث / المراجعة) في الـstepper
   *      كان بيطلع **صفحة فاضية** (مافيش قسم مطابق).
   *    - الضغط على "التالي" من الخطوة الأولى كان بيودي لصفحة فاضية.
   *    - قسم المراجعة والإرسال كان **مش قابل للوصول** أصلاً
   *      لأن `goToStep` بيمنع أكبر من `TOTAL_STEPS`.
   *    ده كان سبب ظهور الحقول في أقسام غلط.
   *
   * الترتيب الآن مطابق للباك:
   *   1 بيانات المتقدم      → (من الـJWT، مش في الـpayload)
   *   2 الأبحاث العلمية      → `internationalResearchEvaluation[]`
   *   3 النشر الدولي         → `internationalPublishing`
   *   4 النشاط العلمي        → `scientificActivity.*`
   *   5 المراجعة والمراسلات  → `scientificActivity.reviewActivities`
   *   6 المراجعة والإرسال    → ملخص + submit
   */
  readonly TOTAL_STEPS = 6;
  readonly MAX_ENTRIES = MAX_SUPERIORITY_RESEARCH_ENTRIES;
  readonly MAX_FILE_SIZE_MB = Math.round(MAX_FILE_SIZE / 1024 / 1024);
  readonly ALLOWED_MIME_TYPES = ALLOWED_FILE_MIME_TYPES;
  readonly journalRoles: SuperiorityJournalRole[] = [
    'باحث اول',
    'باحث مراسل',
    'غير ذلك',
  ];
  readonly quartiles: SuperiorityQuartile[] = ['q1', 'q2', 'q3', 'q4', 'other'];
  readonly statusOptions: SuperiorityStatus[] = ['draft', 'pending'];

  /**
   * ✅ ترتيب الأقسام — كل رقم هنا لازم يطابق `currentStep === N`
   *    في القالب. أي اختلاف بينهم = قسم بايطلع فاضي.
   */
  readonly STEPS = [
    { num: 1, label: 'بيانات المتقدم', icon: 'fa-solid fa-user' },
    { num: 2, label: 'الأبحاث العلمية', icon: 'fa-solid fa-book-open' },
    { num: 3, label: 'النشر الدولي', icon: 'fa-solid fa-chart-line' },
    { num: 4, label: 'النشاط العلمي', icon: 'fa-solid fa-flask' },
    { num: 5, label: 'المراجعة والمراسلات', icon: 'fa-solid fa-envelope-open-text' },
    { num: 6, label: 'المراجعة والإرسال', icon: 'fa-solid fa-clipboard-check' },
  ];

  form!: FormGroup;
  newFiles: Record<number, Record<string, File>> = {};
  removedAttachments: Record<number, string[]> = {};
  filePreviews: Record<number, Record<string, { url: string; name: string }>> =
    {};

  // Current user profile (for Step 1 prefill)
  currentUser: User | null = null;

  readonly roleArea: 'applicant' = 'applicant';

  get isReadOnly(): boolean {
    return false;
  }

  constructor() {
    this.buildForm();
  }

  ngOnInit(): void {
    this.loadCurrentUser();

    this.route.paramMap.subscribe((params) => {
      const id = params.get('id');
      if (id) {
        this.applicationId = id;
        this.isEditMode = true;
        this.loadApplication(id);
      }
    });

    // Handle query params for award pre-selection (comes from SelectAward page)
    this.route.queryParamMap.subscribe((qp) => {
      const awardId = qp.get('awardId');
      if (awardId && !this.isEditMode) {
        this.form.patchValue({ awardId }, { emitEvent: false });
      }
    });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
    this.revokeAllPreviews();
  }

  /* ============================================================
     Form
     ============================================================ */
  private buildForm(): void {
    this.form = this.fb.group({
      awardId: [null, Validators.required],
      status: ['draft', Validators.required],

      // Step 1: Personal Information
      personalData: this.fb.group({
        fullName: ['', Validators.required],
        email: ['', [Validators.required, Validators.email]],
        scientificDegree: [''],
        phoneNumber: ['', Validators.required],
        university: [''],
        college: [''],
        department: [''],
      }),

      // Step 2: International Research Evaluation
      internationalResearchEvaluation: this.fb.array([]),

      // Step 3: International Publishing  → internationalPublishing
      internationalPublishing: this.fb.group({
        hIndex: [0],
        citations: [0],
        image: [null],
      }),

      // Steps 4 + 5: Scientific Activity + Review activities
      scientificActivity: this.buildScientificActivityGroup(),
    });

    // Ensure at least one research entry
    if (this.entries.length === 0) {
      this.addEntry();
    }
  }

  private buildScientificActivityGroup(): FormGroup {
    return this.fb.group({
      awardsGrantsPatents: this.fb.group({
        isGlobal: this.fb.group({
          active: [false],
          award: this.fb.group({ active: [false], count: [0] }),
          grants: this.fb.group({ active: [false], count: [0] }),
          patents: this.fb.group({ active: [false], count: [0] }),
        }),
        isRegional: this.fb.group({
          active: [false],
          award: this.fb.group({ active: [false], count: [0] }),
          grants: this.fb.group({ active: [false], count: [0] }),
        }),
        isLocal: this.fb.group({
          active: [false],
          award: this.fb.group({ active: [false], count: [0] }),
        }),
      }),
      scientificBodyMembership: this.fb.group({
        isInternational: this.fb.group({ active: [false], count: [0] }),
        isSpecial: this.fb.group({ active: [false], count: [0] }),
        isLocal: this.fb.group({ active: [false], count: [0] }),
      }),
      conferenceParticipation: this.fb.group({
        isInternationalConference: this.fb.group({ active: [false], count: [0] }),
        isLocalConference: this.fb.group({ active: [false], count: [0] }),
        isParticipatingConference: this.fb.group({ active: [false], count: [0] }),
        isInternationalArtsExhibition: this.fb.group({ active: [false], count: [0] }),
        isLocalArtsExhibition: this.fb.group({ active: [false], count: [0] }),
      }),
      thesisSupervision: this.fb.group({
        isSupervised: this.fb.group({ active: [false], count: [0] }),
      }),
      reviewActivities: this.fb.group({
        isInternational: this.fb.group({ active: [false], count: [0] }),
        isThesis: this.fb.group({ active: [false], count: [0] }),
        isBook: this.fb.group({ active: [false], count: [0] }),
      }),
      fundedResearch: this.fb.group({
        isMain: this.fb.group({ active: [false], count: [0] }),
        isParticipant: this.fb.group({ active: [false], count: [0] }),
        isCenterOrLab: this.fb.group({ active: [false], count: [0] }),
        isUni: this.fb.group({ active: [false], count: [0] }),
      }),
      academicActivities: this.fb.group({
        thesisSupervision: this.fb.group({
          isSupervised: this.fb.group({ active: [false], count: [0] }),
        }),
        reviewActivities: this.fb.group({
          isInternational: this.fb.group({ active: [false], count: [0] }),
          isThesis: this.fb.group({ active: [false], count: [0] }),
          isBook: this.fb.group({ active: [false], count: [0] }),
        }),
        bookTranslation: this.fb.group({ active: [false], count: [0] }),
      }),

      /**
       * ⚠️ الـ3 arrays دي موجودة في عقد الباك
       * (`scientificActivitySchema`) وفي الـmodel، لكنها كانت
       * **ناقصة من الـFormGroup** — يعني أي UI ليها كان هيقع،
       * وأي بيانات ليها كانت مش هتتقدّم.
       * الـscope enum مطابق للباك: international | local | chapter | review.
       */
      publishedWorks: this.fb.array([]),
      communityActivities: this.fb.array([]),
      administrativePositions: this.fb.array([]),
    });
  }

  /** ✅ group واحد لسجل المؤلفات (نوع + رابط + دار نشر + سنة) */
  private createPublishedWorkGroup(): FormGroup {
    return this.fb.group({
      scope: [''],
      link: [''],
      publishingHousesName: [''],
      publisherName: [''],
      publishYear: [null as number | null],
    });
  }

  /** ✅ group واحد لسجل نشاط مجتمعي */
  private createCommunityActivityGroup(): FormGroup {
    return this.fb.group({
      title: [''],
      count: [null as number | null],
    });
  }

  /** ✅ group واحد لمنصب إداري */
  private createAdministrativePositionGroup(): FormGroup {
    return this.fb.group({
      title: [''],
    });
  }

  get publishedWorks(): FormArray {
    return this.form.get('scientificActivity.publishedWorks') as FormArray;
  }

  get communityActivities(): FormArray {
    return this.form.get('scientificActivity.communityActivities') as FormArray;
  }

  get administrativePositions(): FormArray {
    return this.form.get(
      'scientificActivity.administrativePositions'
    ) as FormArray;
  }

  addPublishedWork(): void {
    this.publishedWorks.push(this.createPublishedWorkGroup());
    this.cdr.markForCheck();
  }

  removePublishedWork(index: number): void {
    if (index >= 0 && index < this.publishedWorks.length) {
      this.publishedWorks.removeAt(index);
      this.cdr.markForCheck();
    }
  }

  addCommunityActivity(): void {
    this.communityActivities.push(this.createCommunityActivityGroup());
    this.cdr.markForCheck();
  }

  removeCommunityActivity(index: number): void {
    if (index >= 0 && index < this.communityActivities.length) {
      this.communityActivities.removeAt(index);
      this.cdr.markForCheck();
    }
  }

  addAdministrativePosition(): void {
    this.administrativePositions.push(
      this.createAdministrativePositionGroup()
    );
    this.cdr.markForCheck();
  }

  removeAdministrativePosition(index: number): void {
    if (index >= 0 && index < this.administrativePositions.length) {
      this.administrativePositions.removeAt(index);
      this.cdr.markForCheck();
    }
  }

  /** ✅ خيارات `scope` — مطابقة للـenum في الباك بالظبط */
  readonly publishedWorkScopes: Array<{ value: string; label: string }> = [
    { value: 'international', label: 'دولي' },
    { value: 'local', label: 'محلي' },
    { value: 'chapter', label: 'فصل في كتاب' },
    { value: 'review', label: 'مراجعة' },
  ];

  get entries(): FormArray {
    return this.form.get('internationalResearchEvaluation') as FormArray;
  }

  getEntryGroup(index: number): FormGroup {
    return this.entries.at(index) as FormGroup;
  }

  get personalDataGroup(): FormGroup {
    return this.form.get('personalData') as FormGroup;
  }

  get publishingGroup(): FormGroup {
    return this.form.get('internationalPublishing') as FormGroup;
  }

  get scientificActivityGroup(): FormGroup {
    return this.form.get('scientificActivity') as FormGroup;
  }

  /* ============================================================
     Current User / Personal Data (Step 1)
     ============================================================ */
  private loadCurrentUser(): void {
    this.currentUser = this.authService.getCurrentUser();
    if (this.currentUser) {
      this.prefillPersonalData();
    }
  }

  private prefillPersonalData(): void {
    const u = this.currentUser!;
    this.personalDataGroup.patchValue(
      {
        fullName: u.fullName || '',
        email: u.email || '',
        scientificDegree: u.scientificDegree || '',
        phoneNumber: u.phoneNumber || '',
        university: u.university?.title || '',
        college: u.college?.title || '',
        department: u.department?.title || '',
      },
      { emitEvent: false },
    );
  }

  /* ============================================================
     Step navigation
     ============================================================ */
  goToStep(step: number): void {
    if (step < 1 || step > this.TOTAL_STEPS) return;

    // Validate current step before moving forward
    if (step > this.currentStep) {
      if (!this.validateStep(this.currentStep)) return;
    }

    this.currentStep = step;
    this.scrollToTop();
    this.cdr.markForCheck();
  }

  nextStep(): void {
    if (this.currentStep < this.TOTAL_STEPS) {
      this.goToStep(this.currentStep + 1);
    }
  }

  prevStep(): void {
    if (this.currentStep > 1) this.goToStep(this.currentStep - 1);
  }

  private validateStep(step: number): boolean {
    switch (step) {
      case 1:
        return this.validatePersonalData();
      case 2:
        return this.validateResearchEntries();
      case 3:
        return true; // International publishing is optional
      case 4:
        return true; // Scientific activity is optional
      default:
        return true;
    }
  }

  private validatePersonalData(): boolean {
    const pd = this.personalDataGroup;
    const controls: string[] = ['fullName', 'email', 'phoneNumber'];
    let valid = true;

    controls.forEach((c) => {
      const ctrl = pd.get(c);
      if (ctrl && (!ctrl.value || ctrl.invalid)) {
        ctrl.markAsTouched();
        valid = false;
      }
    });

    if (!valid) {
      this.errorMessage = 'يرجى استكمال بيانات المتقدم المطلوبة.';
      this.scrollToTop();
    }
    return valid;
  }

  private validateResearchEntries(): boolean {
    if (this.entries.length === 0) {
      this.errorMessage = 'يجب إضافة بحث واحد على الأقل.';
      this.scrollToTop();
      return false;
    }

    for (let i = 0; i < this.entries.length; i++) {
      const g = this.getEntryGroup(i);
      const required: string[] = [
        'researchTitle',
        'researchUrl',
        'journalTitle',
        'journalUrl',
        'journal_ISSN',
        'journalRole',
        'impactFactor',
        'pageCountFrom',
        'pageCountTo',
        'DOIFactor',
        'publishDate',
      ];

      for (const ctrl of required) {
        const c = g.get(ctrl);
        if (c && (!c.value || c.invalid)) {
          c.markAsTouched();
          this.errorMessage = `يرجى استكمال جميع الحقول في البحث رقم ${i + 1}.`;
          this.scrollToTop();
          return false;
        }
      }
    }
    return true;
  }

  /* ============================================================
     Load Application (edit)
     ============================================================ */
  private loadApplication(id: string): void {
    this.loading = true;
    this.errorMessage = '';

    this.service
      .getApplication(id)
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.loading = false;
          this.cdr.markForCheck();
        }),
        catchError((err) => {
          this.errorMessage = getComponentErrorMessage(
            err,
            'فشل تحميل الطلب للتعديل',
          );
          this.cdr.markForCheck();
          return of(null);
        }),
      )
      .subscribe((app: SuperiorityApplication | null) => {
        if (!app) return;
        this.patchApplication(app);
      });
  }

  private patchApplication(app: SuperiorityApplication): void {
    this.form.patchValue(
      {
        awardId:
          typeof app.awardId === 'object' && app.awardId !== null
            ? app.awardId._id
            : app.awardId,
        status: app.status,
      },
      { emitEvent: false },
    );

    // Step 1: Personal data from applicant
    const applicant = app.applicantId;
    if (applicant && typeof applicant === 'object') {
      this.personalDataGroup.patchValue(
        {
          fullName: applicant.fullName || '',
          email: applicant.email || '',
          scientificDegree: applicant.scientificDegree || '',
          phoneNumber: applicant.phoneNumber || '',
          university: applicant.university?.title || '',
          college: applicant.college?.title || '',
          department: applicant.department?.title || '',
        },
        { emitEvent: false },
      );
    }

    // Step 3: International Publishing  → internationalPublishing
    const ip = app.internationalPublishing || {};
    this.publishingGroup.patchValue(
      {
        hIndex: ip.hIndex ?? 0,
        citations: ip.citations ?? 0,
      },
      { emitEvent: false },
    );

    // Step 3: Research entries
    this.entries.clear();
    (app.internationalResearchEvaluation || []).forEach((entry) => {
      this.entries.push(this.buildEntryGroupFromModel(entry));
    });
    if (this.entries.length === 0) this.entries.push(this.createEntryGroup());

    // Step 4: Scientific activity
    this.patchScientificActivity(app.scientificActivity || {});

    this.cdr.markForCheck();
  }

  private buildEntryGroupFromModel(entry: any): FormGroup {
    const wos = entry.wosClassification || createBlankClassification();
    const authors = Array.isArray(entry.researchAuthors)
      ? entry.researchAuthors.map((a: any) =>
          typeof a === 'string' ? a : a._id || '',
        )
      : [];

    return this.fb.group({
      _id: [entry._id || null],
      researchTitle: [entry.researchTitle || ''],
      researchUrl: [entry.researchUrl || ''],
      journalTitle: [entry.journalTitle || ''],
      journalUrl: [entry.journalUrl || ''],
      journal_ISSN: [entry.journal_ISSN || ''],
      journalRole: [entry.journalRole || ''],
      impactFactor: [entry.impactFactor ?? null],
      pageCountFrom: [entry.pageCountFrom || ''],
      pageCountTo: [entry.pageCountTo || ''],
      DOIFactor: [entry.DOIFactor || ''],
      publishDate: [entry.publishDate || null],
      isDrafted: [!!entry.isDrafted],
      researchAuthors: this.fb.control(authors),
      wosClassification: this.fb.group({
        active: [!!wos.active],
        // ⚠️ `wos.wosQuartile` — اسم الحقل في الباك، مش `quartile`
        wosQuartile: [(wos as any).wosQuartile ?? null],
      }),
      // ⚠️ مافيش `scopusClassification` — الباك استثناه لقطاع التفوق
      //    (`journalEntrySchema.clone().omit(["scopusClassification"])`).
    });
  }

  private createEntryGroup(): FormGroup {
    return this.buildEntryGroupFromModel(createBlankJournalEntry());
  }

  addEntry(): void {
    if (this.entries.length >= this.MAX_ENTRIES) {
      this.errorMessage = `لا يمكن إضافة أكثر من ${this.MAX_ENTRIES} أبحاث`;
      return;
    }
    this.entries.push(this.createEntryGroup());
    this.errorMessage = '';
    this.cdr.markForCheck();
  }

  removeEntry(index: number): void {
    if (this.entries.length <= 1) {
      this.errorMessage = 'يجب أن يحتوي الطلب على بحث واحد على الأقل.';
      return;
    }
    this.revokeEntryPreviews(index);
    this.entries.removeAt(index);
    this.reindexPreviews(index);
    this.errorMessage = '';
    this.cdr.markForCheck();
  }

  /* ============================================================
     Scientific Activity patch
     ============================================================ */
  private patchScientificActivity(sa: any): void {
    if (!sa || typeof sa !== 'object') return;

    const setGroup = (path: string[], value: any): void => {
      let ctrl: AbstractControl | null = this.scientificActivityGroup;
      for (const p of path) {
        ctrl = ctrl ? ctrl.get(p) : null;
      }
      if (ctrl) ctrl.patchValue(value, { emitEvent: false });
    };

    const agp = sa.awardsGrantsPatents || {};
    setGroup(['awardsGrantsPatents', 'isGlobal', 'active'], !!agp.isGlobal?.active);
    setGroup(['awardsGrantsPatents', 'isGlobal', 'award', 'active'], !!agp.isGlobal?.award?.active);
    setGroup(['awardsGrantsPatents', 'isGlobal', 'award', 'count'], agp.isGlobal?.award?.count ?? 0);
    setGroup(['awardsGrantsPatents', 'isGlobal', 'grants', 'active'], !!agp.isGlobal?.grants?.active);
    setGroup(['awardsGrantsPatents', 'isGlobal', 'grants', 'count'], agp.isGlobal?.grants?.count ?? 0);
    setGroup(['awardsGrantsPatents', 'isGlobal', 'patents', 'active'], !!agp.isGlobal?.patents?.active);
    setGroup(['awardsGrantsPatents', 'isGlobal', 'patents', 'count'], agp.isGlobal?.patents?.count ?? 0);

    setGroup(['awardsGrantsPatents', 'isRegional', 'active'], !!agp.isRegional?.active);
    setGroup(['awardsGrantsPatents', 'isRegional', 'award', 'active'], !!agp.isRegional?.award?.active);
    setGroup(['awardsGrantsPatents', 'isRegional', 'award', 'count'], agp.isRegional?.award?.count ?? 0);
    setGroup(['awardsGrantsPatents', 'isRegional', 'grants', 'active'], !!agp.isRegional?.grants?.active);
    setGroup(['awardsGrantsPatents', 'isRegional', 'grants', 'count'], agp.isRegional?.grants?.count ?? 0);

    setGroup(['awardsGrantsPatents', 'isLocal', 'active'], !!agp.isLocal?.active);
    setGroup(['awardsGrantsPatents', 'isLocal', 'award', 'active'], !!agp.isLocal?.award?.active);
    setGroup(['awardsGrantsPatents', 'isLocal', 'award', 'count'], agp.isLocal?.award?.count ?? 0);

    const sbm = sa.scientificBodyMembership || {};
    setGroup(['scientificBodyMembership', 'isInternational', 'active'], !!sbm.isInternational?.active);
    setGroup(['scientificBodyMembership', 'isInternational', 'count'], sbm.isInternational?.count ?? 0);
    setGroup(['scientificBodyMembership', 'isSpecial', 'active'], !!sbm.isSpecial?.active);
    setGroup(['scientificBodyMembership', 'isSpecial', 'count'], sbm.isSpecial?.count ?? 0);
    setGroup(['scientificBodyMembership', 'isLocal', 'active'], !!sbm.isLocal?.active);
    setGroup(['scientificBodyMembership', 'isLocal', 'count'], sbm.isLocal?.count ?? 0);

    const cp = sa.conferenceParticipation || {};
    setGroup(['conferenceParticipation', 'isInternationalConference', 'active'], !!cp.isInternationalConference?.active);
    setGroup(['conferenceParticipation', 'isInternationalConference', 'count'], cp.isInternationalConference?.count ?? 0);
    setGroup(['conferenceParticipation', 'isLocalConference', 'active'], !!cp.isLocalConference?.active);
    setGroup(['conferenceParticipation', 'isLocalConference', 'count'], cp.isLocalConference?.count ?? 0);
    setGroup(['conferenceParticipation', 'isParticipatingConference', 'active'], !!cp.isParticipatingConference?.active);
    setGroup(['conferenceParticipation', 'isParticipatingConference', 'count'], cp.isParticipatingConference?.count ?? 0);
    setGroup(['conferenceParticipation', 'isInternationalArtsExhibition', 'active'], !!cp.isInternationalArtsExhibition?.active);
    setGroup(['conferenceParticipation', 'isInternationalArtsExhibition', 'count'], cp.isInternationalArtsExhibition?.count ?? 0);
    setGroup(['conferenceParticipation', 'isLocalArtsExhibition', 'active'], !!cp.isLocalArtsExhibition?.active);
    setGroup(['conferenceParticipation', 'isLocalArtsExhibition', 'count'], cp.isLocalArtsExhibition?.count ?? 0);

    const ts = sa.thesisSupervision || {};
    setGroup(['thesisSupervision', 'isSupervised', 'active'], !!ts.isSupervised?.active);
    setGroup(['thesisSupervision', 'isSupervised', 'count'], ts.isSupervised?.count ?? 0);

    const ra = sa.reviewActivities || {};
    setGroup(['reviewActivities', 'isInternational', 'active'], !!ra.isInternational?.active);
    setGroup(['reviewActivities', 'isInternational', 'count'], ra.isInternational?.count ?? 0);
    setGroup(['reviewActivities', 'isThesis', 'active'], !!ra.isThesis?.active);
    setGroup(['reviewActivities', 'isThesis', 'count'], ra.isThesis?.count ?? 0);
    setGroup(['reviewActivities', 'isBook', 'active'], !!ra.isBook?.active);
    setGroup(['reviewActivities', 'isBook', 'count'], ra.isBook?.count ?? 0);

    const fr = sa.fundedResearch || {};
    setGroup(['fundedResearch', 'isMain', 'active'], !!fr.isMain?.active);
    setGroup(['fundedResearch', 'isMain', 'count'], fr.isMain?.count ?? 0);
    setGroup(['fundedResearch', 'isParticipant', 'active'], !!fr.isParticipant?.active);
    setGroup(['fundedResearch', 'isParticipant', 'count'], fr.isParticipant?.count ?? 0);
    setGroup(['fundedResearch', 'isCenterOrLab', 'active'], !!fr.isCenterOrLab?.active);
    setGroup(['fundedResearch', 'isCenterOrLab', 'count'], fr.isCenterOrLab?.count ?? 0);
    setGroup(['fundedResearch', 'isUni', 'active'], !!fr.isUni?.active);
    setGroup(['fundedResearch', 'isUni', 'count'], fr.isUni?.count ?? 0);

    const aa = sa.academicActivities || {};
    setGroup(['academicActivities', 'thesisSupervision', 'isSupervised', 'active'], !!aa.thesisSupervision?.isSupervised?.active);
    setGroup(['academicActivities', 'thesisSupervision', 'isSupervised', 'count'], aa.thesisSupervision?.isSupervised?.count ?? 0);
    setGroup(['academicActivities', 'reviewActivities', 'isInternational', 'active'], !!aa.reviewActivities?.isInternational?.active);
    setGroup(['academicActivities', 'reviewActivities', 'isInternational', 'count'], aa.reviewActivities?.isInternational?.count ?? 0);
    setGroup(['academicActivities', 'reviewActivities', 'isThesis', 'active'], !!aa.reviewActivities?.isThesis?.active);
    setGroup(['academicActivities', 'reviewActivities', 'isThesis', 'count'], aa.reviewActivities?.isThesis?.count ?? 0);
    setGroup(['academicActivities', 'reviewActivities', 'isBook', 'active'], !!aa.reviewActivities?.isBook?.active);
    setGroup(['academicActivities', 'reviewActivities', 'isBook', 'count'], aa.reviewActivities?.isBook?.count ?? 0);
    setGroup(['academicActivities', 'bookTranslation', 'active'], !!aa.bookTranslation?.active);
    setGroup(['academicActivities', 'bookTranslation', 'count'], aa.bookTranslation?.count ?? 0);
  }

  /* ============================================================
     Form Helpers
     ============================================================ */
  goBack(): void {
    this.router.navigate(['/applicant/superiority-applications']);
  }

  getControl(entryIndex: number, controlName: string): AbstractControl | null {
    return this.getEntryGroup(entryIndex).get(controlName);
  }

  scrollToTop(): void {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  getStatusLabel(status: SuperiorityStatus): string {
    return SUPERIORITY_STATUS_LABELS[status];
  }

  dismissError(): void {
    this.errorMessage = '';
  }

  /** يقرأ قيمة nested من scientificActivity للتحكم في إظهار الحقول الفرعية */
  getSA(path: string): boolean | number {
    const sa = this.scientificActivityGroup;
    const parts = path.split('.');
    let ctrl: any = sa;
    for (const p of parts) {
      ctrl = ctrl?.get(p);
    }
    return ctrl?.value;
  }

  /* ============================================================
     Save Draft
     ============================================================ */
  async saveDraft(): Promise<void> {
    if (this.saving) return;
    this.errorMessage = '';

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.errorMessage = 'يرجى استكمال البيانات المطلوبة (موسومة بالأحمر).';
      this.scrollToTop();
      this.cdr.markForCheck();
      return;
    }

    const confirmed = await this.confirmationService.confirm(
      'هل أنت متأكد من حفظ طلب التفوق كمسودة؟',
      {
        title: 'حفظ كمسودة',
        confirmText: 'نعم، احفظ',
        cancelText: 'إلغاء',
        tone: 'primary',
      },
    );
    if (!confirmed) return;

    this.saving = true;
    this.cdr.markForCheck();
    const formData = this.buildFormData();

    this.service
      .createApplication({ formData })
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.saving = false;
          this.cdr.markForCheck();
        }),
        catchError((err) => {
          this.errorMessage = getComponentErrorMessage(err, 'فشل حفظ المسودة، حاول مرة أخرى');
          this.cdr.markForCheck();
          return of(null);
        }),
      )
      .subscribe((res) => {
        if (!res) return;
        this.notificationService.showSuccess(
          'تم حفظ طلب التفوق كمسودة بنجاح',
          'تم بنجاح',
        );
        this.router.navigateByUrl(superiorityDetailsRoute('applicant', res._id));
      });
  }

  /* ============================================================
     Files
     ============================================================ */
  onFileSelected(event: Event, entryIdx: number, category: string): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    const result = this.validateFile(file);
    if (!result.valid) {
      this.errorMessage = result.error || 'ملف غير صالح';
      input.value = '';
      this.cdr.markForCheck();
      return;
    }

    const existing = this.filePreviews[entryIdx]?.[category];
    if (existing && !existing.url.startsWith('blob:')) {
      this.removedAttachments[entryIdx] = this.removedAttachments[entryIdx] || [];
      if (!this.removedAttachments[entryIdx].includes(category)) {
        this.removedAttachments[entryIdx].push(category);
      }
    }
    if (existing?.url.startsWith('blob:')) {
      URL.revokeObjectURL(existing.url);
    }

    this.newFiles[entryIdx] = this.newFiles[entryIdx] || {};
    this.newFiles[entryIdx][category] = file;
    this.filePreviews[entryIdx] = this.filePreviews[entryIdx] || {};
    this.filePreviews[entryIdx][category] = {
      url: URL.createObjectURL(file),
      name: file.name,
    };
    input.value = '';
    this.errorMessage = '';
    this.cdr.markForCheck();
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
      this.removedAttachments[entryIdx] = this.removedAttachments[entryIdx] || [];
      if (!this.removedAttachments[entryIdx].includes(category)) {
        this.removedAttachments[entryIdx].push(category);
      }
    }
    delete this.filePreviews[entryIdx]?.[category];
    if (Object.keys(this.filePreviews[entryIdx] || {}).length === 0)
      delete this.filePreviews[entryIdx];
    this.cdr.markForCheck();
  }

  hasFile(entryIdx: number, category: string): boolean {
    return !!this.filePreviews[entryIdx]?.[category];
  }

  getFilePreview(entryIdx: number, category: string) {
    return this.filePreviews[entryIdx]?.[category] || null;
  }

  private validateFile(file: File): { valid: boolean; error?: string } {
    if (file.size > MAX_FILE_SIZE) {
      return {
        valid: false,
        error: `حجم الملف أكبر من ${this.MAX_FILE_SIZE_MB} ميجابايت`,
      };
    }
    if (!ALLOWED_FILE_MIME_TYPES.includes(file.type)) {
      return { valid: false, error: 'نوع الملف غير مدعوم (PDF، صور، Word)' };
    }
    return { valid: true };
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

  private revokeEntryPreviews(index: number): void {
    const previews = this.filePreviews[index];
    if (previews) {
      Object.values(previews).forEach((p) => {
        if (p.url.startsWith('blob:')) URL.revokeObjectURL(p.url);
      });
    }
    delete this.filePreviews[index];
  }

  private revokeAllPreviews(): void {
    Object.keys(this.filePreviews).forEach((k) => this.revokeEntryPreviews(Number(k)));
  }

  private reindexPreviews(removedIdx: number): void {
    const newPreviews: Record<number, Record<string, { url: string; name: string }>> = {};
    Object.keys(this.filePreviews).forEach((k) => {
      const i = Number(k);
      if (i === removedIdx) return;
      newPreviews[i > removedIdx ? i - 1 : i] = this.filePreviews[i];
    });
    this.filePreviews = newPreviews;

    const newFiles: Record<number, Record<string, File>> = {};
    Object.keys(this.newFiles).forEach((k) => {
      const i = Number(k);
      if (i === removedIdx) return;
      newFiles[i > removedIdx ? i - 1 : i] = this.newFiles[i];
    });
    this.newFiles = newFiles;

    const removed: Record<number, string[]> = {};
    Object.keys(this.removedAttachments).forEach((k) => {
      const i = Number(k);
      if (i === removedIdx) return;
      removed[i > removedIdx ? i - 1 : i] = this.removedAttachments[i];
    });
    this.removedAttachments = removed;
  }

  /* ============================================================
     Submit (Create / Update)
     ============================================================ */
  async submit(): Promise<void> {
    if (this.saving) return;
    this.errorMessage = '';

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.errorMessage = 'يرجى استكمال البيانات المطلوبة (موسومة بالأحمر).';
      this.scrollToTop();
      this.cdr.markForCheck();
      return;
    }

    const confirmed = await this.confirmationService.confirm(
      this.isEditMode
        ? 'هل أنت متأكد من حفظ التعديلات على طلب التفوق؟'
        : 'هل أنت متأكد من إرسال طلب التفوق؟',
      {
        title: this.isEditMode ? 'تأكيد الحفظ' : 'تأكيد الإرسال',
        confirmText: this.isEditMode ? 'نعم، احفظ' : 'نعم، أرسل',
        cancelText: 'إلغاء',
        tone: 'primary',
      },
    );
    if (!confirmed) return;

    this.saving = true;
    this.cdr.markForCheck();
    const formData = this.buildFormData();

    const req = this.isEditMode && this.applicationId
      ? this.service.updateApplication({ id: this.applicationId, formData })
      : this.service.createApplication({ formData });

    req.pipe(
      takeUntil(this.destroy$),
      finalize(() => {
        this.saving = false;
        this.cdr.markForCheck();
      }),
      catchError((err) => {
        this.errorMessage = getComponentErrorMessage(err, 'فشل حفظ الطلب، حاول مرة أخرى');
        this.cdr.markForCheck();
        return of(null);
      }),
    ).subscribe((res) => {
      if (!res) return;
      this.notificationService.showSuccess(
        this.isEditMode ? 'تم تحديث طلب التفوق بنجاح' : 'تم إرسال طلب التفوق بنجاح',
        'تم بنجاح',
      );
      this.router.navigateByUrl(superiorityDetailsRoute('applicant', res._id));
    });
  }

  /* ============================================================
     Build FormData (multipart) — يطابق وثيقة Apidog بدقة
     ============================================================ */
  private buildFormData(): FormData {
    const fd = new FormData();
    const raw = this.form.getRawValue();

    fd.append('awardId', String(raw.awardId || ''));
    fd.append('status', raw.status);

    // Step 1: Personal data — not sent to backend (handled by auth context)
    // The backend derives applicantId from the authenticated user

    // Step 3: International Publishing  → internationalPublishing
    const ip = raw.internationalPublishing || {};
    fd.append('internationalPublishing[hIndex]', String(ip.hIndex ?? 0));
    fd.append('internationalPublishing[citations]', String(ip.citations ?? 0));

    // Step 2: International Research Evaluation entries → الأبحاث
    const entries = raw.internationalResearchEvaluation || [];
    entries.forEach((entry: any, idx: number) => {
      const prefix = `internationalResearchEvaluation[${idx}]`;
      fd.append(`${prefix}[researchTitle]`, entry.researchTitle || '');
      fd.append(`${prefix}[researchUrl]`, entry.researchUrl || '');
      fd.append(`${prefix}[journalTitle]`, entry.journalTitle || '');
      fd.append(`${prefix}[journalUrl]`, entry.journalUrl || '');
      fd.append(`${prefix}[journal_ISSN]`, entry.journal_ISSN || '');
      fd.append(`${prefix}[journalRole]`, entry.journalRole || '');
      fd.append(`${prefix}[impactFactor]`, String(entry.impactFactor ?? 0));
      fd.append(`${prefix}[pageCountFrom]`, String(entry.pageCountFrom || ''));
      fd.append(`${prefix}[pageCountTo]`, String(entry.pageCountTo || ''));
      fd.append(`${prefix}[DOIFactor]`, entry.DOIFactor || '');
      fd.append(`${prefix}[publishDate]`, entry.publishDate || '');
      fd.append(`${prefix}[isDrafted]`, String(!!entry.isDrafted));

      const authors: string[] = Array.isArray(entry.researchAuthors)
        ? entry.researchAuthors.map((a: any) =>
            typeof a === 'string' ? a : a._id || '',
          )
        : [];
      authors.forEach((authorId, aIdx) => {
        fd.append(`${prefix}[researchAuthors][${aIdx}]`, authorId);
      });

      fd.append(
        `${prefix}[wosClassification][active]`,
        String(!!entry.wosClassification?.active),
      );
      fd.append(
        `${prefix}[wosClassification][wosQuartile]`,
        entry.wosClassification?.wosQuartile || '',
      );
      // (scopusClassification removed - backend omits it for the general sector)
    });

    /**
     * ⚠️ Steps 4 + 5: Scientific Activity + Review activities.
     *
     * ⚠️⚠️ كان السطر ده **مفقود** من `buildFormData` — يعني كل
     * `scientificActivity` كان بيتسلّم **فاضي** للباك مهما عدّل
     * المستخدم (الجوائز/المنح/المؤلفات/التحكيم/الأنشطة...).
     * ات erasing بالغلط أثناء تنضيف حقل Scopus.
     */
    this.appendScientificActivityFormData(fd, raw.scientificActivity || {});

    // New files
    Object.keys(this.newFiles).forEach((entryIdx) => {
      const eIdx = Number(entryIdx);
      const cats = this.newFiles[eIdx];
      Object.keys(cats).forEach((cat) => {
        fd.append(`internationalResearchEvaluation[${eIdx}][attachments][${cat}]`, cats[cat]);
      });
    });

    return fd;
  }

  private appendScientificActivityFormData(fd: FormData, sa: any): void {
    const base = 'scientificActivity';

    const setBool = (path: string, value: boolean): void => {
      fd.append(path, String(!!value));
    };
    const setNum = (path: string, value: number): void => {
      fd.append(path, String(value ?? 0));
    };

    const agp = sa.awardsGrantsPatents || {};
    const isGlobal = agp.isGlobal || {};
    setBool(`${base}[awardsGrantsPatents][isGlobal][active]`, isGlobal.active);
    setNum(`${base}[awardsGrantsPatents][isGlobal][award][count]`, isGlobal.award?.count ?? 0);
    setBool(`${base}[awardsGrantsPatents][isGlobal][award][active]`, isGlobal.award?.active);
    setNum(`${base}[awardsGrantsPatents][isGlobal][grants][count]`, isGlobal.grants?.count ?? 0);
    setBool(`${base}[awardsGrantsPatents][isGlobal][grants][active]`, isGlobal.grants?.active);
    setNum(`${base}[awardsGrantsPatents][isGlobal][patents][count]`, isGlobal.patents?.count ?? 0);
    setBool(`${base}[awardsGrantsPatents][isGlobal][patents][active]`, isGlobal.patents?.active);

    const isRegional = agp.isRegional || {};
    setBool(`${base}[awardsGrantsPatents][isRegional][active]`, isRegional.active);
    setNum(`${base}[awardsGrantsPatents][isRegional][award][count]`, isRegional.award?.count ?? 0);
    setBool(`${base}[awardsGrantsPatents][isRegional][award][active]`, isRegional.award?.active);
    setNum(`${base}[awardsGrantsPatents][isRegional][grants][count]`, isRegional.grants?.count ?? 0);
    setBool(`${base}[awardsGrantsPatents][isRegional][grants][active]`, isRegional.grants?.active);

    const isLocal = agp.isLocal || {};
    setBool(`${base}[awardsGrantsPatents][isLocal][active]`, isLocal.active);
    setNum(`${base}[awardsGrantsPatents][isLocal][award][count]`, isLocal.award?.count ?? 0);
    setBool(`${base}[awardsGrantsPatents][isLocal][award][active]`, isLocal.award?.active);

    const sbm = sa.scientificBodyMembership || {};
    setBool(`${base}[scientificBodyMembership][isInternational][active]`, sbm.isInternational?.active);
    setNum(`${base}[scientificBodyMembership][isInternational][count]`, sbm.isInternational?.count ?? 0);
    setBool(`${base}[scientificBodyMembership][isSpecial][active]`, sbm.isSpecial?.active);
    setNum(`${base}[scientificBodyMembership][isSpecial][count]`, sbm.isSpecial?.count ?? 0);
    setBool(`${base}[scientificBodyMembership][isLocal][active]`, sbm.isLocal?.active);
    setNum(`${base}[scientificBodyMembership][isLocal][count]`, sbm.isLocal?.count ?? 0);

    const cp = sa.conferenceParticipation || {};
    setBool(`${base}[conferenceParticipation][isInternationalConference][active]`, cp.isInternationalConference?.active);
    setNum(`${base}[conferenceParticipation][isInternationalConference][count]`, cp.isInternationalConference?.count ?? 0);
    setBool(`${base}[conferenceParticipation][isLocalConference][active]`, cp.isLocalConference?.active);
    setNum(`${base}[conferenceParticipation][isLocalConference][count]`, cp.isLocalConference?.count ?? 0);
    setBool(`${base}[conferenceParticipation][isParticipatingConference][active]`, cp.isParticipatingConference?.active);
    setNum(`${base}[conferenceParticipation][isParticipatingConference][count]`, cp.isParticipatingConference?.count ?? 0);
    setBool(`${base}[conferenceParticipation][isInternationalArtsExhibition][active]`, cp.isInternationalArtsExhibition?.active);
    setNum(`${base}[conferenceParticipation][isInternationalArtsExhibition][count]`, cp.isInternationalArtsExhibition?.count ?? 0);
    setBool(`${base}[conferenceParticipation][isLocalArtsExhibition][active]`, cp.isLocalArtsExhibition?.active);
    setNum(`${base}[conferenceParticipation][isLocalArtsExhibition][count]`, cp.isLocalArtsExhibition?.count ?? 0);

    const ts = sa.thesisSupervision || {};
    setBool(`${base}[thesisSupervision][isSupervised][active]`, ts.isSupervised?.active);
    setNum(`${base}[thesisSupervision][isSupervised][count]`, ts.isSupervised?.count ?? 0);

    const ra = sa.reviewActivities || {};
    setBool(`${base}[reviewActivities][isInternational][active]`, ra.isInternational?.active);
    setNum(`${base}[reviewActivities][isInternational][count]`, ra.isInternational?.count ?? 0);
    setBool(`${base}[reviewActivities][isThesis][active]`, ra.isThesis?.active);
    setNum(`${base}[reviewActivities][isThesis][count]`, ra.isThesis?.count ?? 0);
    setBool(`${base}[reviewActivities][isBook][active]`, ra.isBook?.active);
    setNum(`${base}[reviewActivities][isBook][count]`, ra.isBook?.count ?? 0);

    const fr = sa.fundedResearch || {};
    setBool(`${base}[fundedResearch][isMain][active]`, fr.isMain?.active);
    setNum(`${base}[fundedResearch][isMain][count]`, fr.isMain?.count ?? 0);
    setBool(`${base}[fundedResearch][isParticipant][active]`, fr.isParticipant?.active);
    setNum(`${base}[fundedResearch][isParticipant][count]`, fr.isParticipant?.count ?? 0);
    setBool(`${base}[fundedResearch][isCenterOrLab][active]`, fr.isCenterOrLab?.active);
    setNum(`${base}[fundedResearch][isCenterOrLab][count]`, fr.isCenterOrLab?.count ?? 0);
    setBool(`${base}[fundedResearch][isUni][active]`, fr.isUni?.active);
    setNum(`${base}[fundedResearch][isUni][count]`, fr.isUni?.count ?? 0);

    const aa = sa.academicActivities || {};
    setBool(`${base}[academicActivities][thesisSupervision][isSupervised][active]`, aa.thesisSupervision?.isSupervised?.active);
    setNum(`${base}[academicActivities][thesisSupervision][isSupervised][count]`, aa.thesisSupervision?.isSupervised?.count ?? 0);
    setBool(`${base}[academicActivities][reviewActivities][isInternational][active]`, aa.reviewActivities?.isInternational?.active);
    setNum(`${base}[academicActivities][reviewActivities][isInternational][count]`, aa.reviewActivities?.isInternational?.count ?? 0);
    setBool(`${base}[academicActivities][reviewActivities][isThesis][active]`, aa.reviewActivities?.isThesis?.active);
    setNum(`${base}[academicActivities][reviewActivities][isThesis][count]`, aa.reviewActivities?.isThesis?.count ?? 0);
    setBool(`${base}[academicActivities][reviewActivities][isBook][active]`, aa.reviewActivities?.isBook?.active);
    setNum(`${base}[academicActivities][reviewActivities][isBook][count]`, aa.reviewActivities?.isBook?.count ?? 0);
    setBool(`${base}[academicActivities][bookTranslation][active]`, aa.bookTranslation?.active);
    setNum(`${base}[academicActivities][bookTranslation][count]`, aa.bookTranslation?.count ?? 0);

    /**
     * ✅ الـ3 arrays اللي كانت موجودة في عقد الباك والـmodel
     * بس ناقصة من الـFormGroup **ومن الـpayload**.
     * الأسماء مطابقة لـ`scientificActivitySchema` في الباك:
     *   publishedWorks[]        → scope | link | publishingHousesName
     *                               | publisherName | publishYear
     *   communityActivities[]   → title[] | count
     *   administrativePositions[] → title[]
     */
    const appendArr = (
      arrayName: string,
      rows: any[] | undefined,
      fields: string[],
    ): void => {
      (Array.isArray(rows) ? rows : []).forEach((row, idx) => {
        fields.forEach((f) => {
          const v = row?.[f];
          if (v === null || v === undefined) return;
          if (Array.isArray(v)) {
            // `title` في الباك array — بنبعته indexed
            v.forEach((item, vIdx) => {
              if (item === null || item === undefined || item === '') return;
              fd.append(
                `${base}[${arrayName}][${idx}][${f}][${vIdx}]`,
                String(item),
              );
            });
            return;
          }
          if (v === '') return;
          fd.append(`${base}[${arrayName}][${idx}][${f}]`, String(v));
        });
      });
    };

    appendArr('publishedWorks', sa.publishedWorks, [
      'scope',
      'link',
      'publishingHousesName',
      'publisherName',
      'publishYear',
    ]);
    appendArr('communityActivities', sa.communityActivities, [
      'title',
      'count',
    ]);
    appendArr('administrativePositions', sa.administrativePositions, [
      'title',
    ]);
  }

  /* ============================================================
     Template helpers
     ============================================================ */
  trackByIndex(_: number, item: any): string {
    return item._id || String(_);
  }

  getAttachmentCategories(entryIndex: number): string[] {
    return Object.keys(this.filePreviews[entryIndex] || {});
  }

  isPersonalDataComplete(): boolean {
    const pd = this.personalDataGroup;
    return !!(
      pd.get('fullName')?.value &&
      pd.get('email')?.value &&
      pd.get('phoneNumber')?.value
    );
  }
}
