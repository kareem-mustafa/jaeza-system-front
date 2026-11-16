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
import { Subject, takeUntil, finalize, of, from } from 'rxjs';
import { catchError, switchMap } from 'rxjs/operators';

import { AuthService } from '../../core/services/auth.service';
import { HumanAppreciationService } from '../services/appreciation-human.service';
import { NotificationService } from '../../core/services/notification.service';
import { ConfirmationService } from '../../core/services/confirmation.service';
import { FileService } from '../../core/services/attachment.service';
import { AttachmentPreviewService } from '../../core/services/attachment-preview.service';
import {
  HumanAppreciationApplication,
  HumanAppreciationStatus,
  HumanQuartile,
  HumanResearcherRole,
  HumanCouncilRatingBand,
  HUMAN_RESEARCHER_ROLES,
  HUMAN_JOURNAL_ROLES,
  createBlankHumanCouncilEntry,
  createBlankHumanInternationalEntry,
  HUMAN_STATUS_LABELS,
} from '../models/appreciation-human.models';
import { FormRulesService } from '../../core/services/form-rules.service';
import { getComponentErrorMessage } from '../../core/utils/error-presentation';
import { parseFieldErrors } from '../../core/utils/field-errors';
import { humanizeValidationMessage } from '../../core/utils/backend-validation-errors';
import { User } from '../../core/models/auth';
import {
  humanDetailsRoute,
  humanListRoute,
  HumanRoleArea,
} from '../utils/appreciation-human-routes';
import { FormFieldError } from '../../core/services/form-rules.service';
import { toDateInputValue } from '../../core/utils/date-input';
import {
  COUNCIL_RESEARCH_SECTION_TITLE,
  INTERNATIONAL_RESEARCH_SECTION_TITLE,
  RESEARCH_SECTIONS_HINT,
  EVALUATION_STEP_TITLES,
} from '../../core/constants/evaluation-form.config';

@Component({
  selector: 'app-appreciation-human-application-form',
  templateUrl: './appreciation-human-application-form.component.html',
  styleUrls: ['./appreciation-human-application-form.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HumanAppreciationApplicationFormComponent implements OnInit, OnDestroy {
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly authService = inject(AuthService);
  private readonly service = inject(HumanAppreciationService);
  private readonly notificationService = inject(NotificationService);
  private readonly confirmationService = inject(ConfirmationService);
  private readonly fileService = inject(FileService);
  private readonly previewService = inject(AttachmentPreviewService);
  private readonly formRules = inject(FormRulesService);
  readonly rules = this.formRules;
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly destroy$ = new Subject<void>();

  awardTitle = 'جائزة الجامعة التقديرية';
  sectorName = 'العلوم الإنسانية والتربوية والتجارية';

  /** أسماء أقسام الأبحاث الرسمية (استمارة Z2) */
  readonly councilResearchSectionTitle = COUNCIL_RESEARCH_SECTION_TITLE;
  readonly internationalResearchSectionTitle = INTERNATIONAL_RESEARCH_SECTION_TITLE;
  readonly researchSectionsHint = RESEARCH_SECTIONS_HINT;
  readonly stepResearchTitle = EVALUATION_STEP_TITLES.research;
  readonly stepInternationalResearchTitle = EVALUATION_STEP_TITLES.internationalResearch;
  readonly stepScientificActivityTitle = EVALUATION_STEP_TITLES.scientificActivity;

  isEditMode = false;
  applicationId: string | null = null;
  loading = false;
  saving = false;
  errorMessage = '';
  currentStep = 1;

  readonly TOTAL_STEPS = 4;

  get MIN_ENTRIES(): number {
    return 0;
  }

  get MAX_ENTRIES(): number {
    // حدود الباك لجائزتي التقديرية/التشجيعية (القطاع الإنساني) = 5 أبحاث
    return 5;
  }

  get MAX_FILE_SIZE_MB(): number {
    return this.formRules.maxFileSizeMb;
  }

  get ALLOWED_MIME_TYPES(): string[] {
    return this.formRules.allowedMimeTypes;
  }

  /** ✅ القيم الرسمية في الخلفية */
  readonly researcherRoles: HumanResearcherRole[] = [...HUMAN_RESEARCHER_ROLES];
  /** legacy */
  readonly journalRoles = [...HUMAN_JOURNAL_ROLES];

  readonly quartiles: HumanQuartile[] = ['q1', 'q2', 'q3', 'q4'];

  /** أنواع المؤلفات العلمية — مطابقة لموديل الـbackend (`publishedWorks.scope`). */
  readonly publicationScopes: Array<'international' | 'local' | 'chapter' | 'review'> = [
    'international',
    'local',
    'chapter',
    'review',
  ];

  /** تسميات أنواع المؤلفات العلمية. */
  readonly publicationScopeLabels: Record<string, string> = {
    international: 'كتاب منشور دولي',
    local: 'كتاب منشور محلي',
    chapter: 'فصل في كتاب',
    review: 'بحث مرجعي (Review)',
  };

  readonly MAX_PUBLISHED_WORKS = 100;

  readonly councilRatingBands: { value: HumanCouncilRatingBand; label: string }[] = [
    { value: '7', label: '7' },
    { value: '5-6', label: '5-6' },
    { value: '3-4', label: '3-4' },
    { value: '1-2', label: '1-2' },
  ];

  readonly STEPS = [
    { num: 1, label: 'البيانات الشخصية', icon: 'fa-solid fa-user' },
    { num: 2, label: EVALUATION_STEP_TITLES.research, icon: 'fa-solid fa-book-open' },
    { num: 3, label: EVALUATION_STEP_TITLES.scientificActivity, icon: 'fa-solid fa-flask' },
    { num: 4, label: 'المراجعة والتقديم', icon: 'fa-solid fa-clipboard-check' },
  ];

  readonly communityActivityOptions: string[] = [];

  get communityActivitiesOptions(): string[] {
    return this.formRules.communityActivityTitles;
  }

  get administrativePositionOptions(): string[] {
    return this.formRules.administrativePositions;
  }

  needsAdministrativePosition(title: string | null | undefined): boolean {
    const parent = this.formRules.administrativePositionParent;
    if (!parent) return false;
    return title === parent;
  }

  private firstValue(value: unknown): string {
    if (Array.isArray(value)) return String(value[0] ?? '');
    return value == null ? '' : String(value);
  }

  form!: FormGroup;
  newFiles: Record<number, Record<string, File>> = {};
  removedAttachments: Record<number, string[]> = {};
  filePreviews: Record<number, Record<string, { url: string; name: string }>> = {};

  councilNewFiles: Record<number, Record<string, File>> = {};
  councilRemovedAttachments: Record<number, string[]> = {};
  councilFilePreviews: Record<number, Record<string, { url: string; name: string }>> = {};

  saNewFiles: Record<string, File> = {};
  saExistingFiles: Record<string, string> = {};

  currentUser: User | null = null;
  /** مقدّم الطلب يظهر كـchip ثابت أول المؤلفين (وليس ضمن قيمة الـcontrol) */
  applicantAuthor: { _id?: string; nameAr?: string; nameEn?: string } | null = null;
  readonly roleArea: HumanRoleArea = this.resolveRoleArea();

  get isManagerEdit(): boolean {
    return this.roleArea === 'supervisor' || this.roleArea === 'admin';
  }

  private currentStatus: string = 'draft';

  backendErrors: Record<string, string> = {};
  backendHints: Record<string, string> = {};
  completionErrors: string[] = [];
  completionFields: Record<string, string> = {};

  submitAttempted = false;
  previewMode = false;

  get previewDescription(): string {
    return this.formRules.validationModes?.['draft']?.description || '';
  }

  togglePreviewMode(): void {
    this.previewMode = !this.previewMode;
    this.submitAttempted = false;
    this.summaryErrors = [];
    this.completionErrors = [];
    this.errorMessage = '';
    this.cdr.markForCheck();
  }

  exitPreviewMode(): void {
    this.previewMode = false;
    this.submitAttempted = false;
    this.summaryErrors = [];
    this.completionErrors = [];
    this.errorMessage = '';
    this.cdr.markForCheck();
  }

  get canSubmitFinal(): boolean {
    return !this.previewMode && !this.saving;
  }

  summaryErrors: FormFieldError[] = [];

  private resolveRoleArea(): HumanRoleArea {
    const area = this.route.snapshot.data?.['roleArea'];
    if (area === 'judge' || area === 'supervisor' || area === 'admin' || area === 'applicant') {
      return area;
    }
    const role = this.authService.getCurrentUser()?.role;
    if (role === 'judge' || role === 'supervisor' || role === 'admin') {
      return role;
    }
    return 'applicant';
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
    this.revokeAllCouncilPreviews();
  }

  private buildForm(): void {
    this.form = this.fb.group({
      awardId: [null, this.formRules.validators('superiorityHuman', 'awardId')],
      status: ['draft', this.formRules.validators('superiorityHuman', 'status')],

      personalData: this.fb.group({
        fullName: [''],
        email: [''],
        scientificDegree: [''],
        phoneNumber: [''],
        university: [''],
        college: [''],
        department: [''],
      }),


      councilApprovedResearch: this.fb.array([]),

      internationalResearchEvaluation: this.fb.array([]),

      internationalPublishing: this.fb.group({
        hIndex: [0],
        citations: [0],
      }),

      scientificActivity: this.buildScientificActivityGroup(),
    });

    if (this.entries.length === 0) {
      this.addEntry();
    }
    if (this.councilEntries.length === 0) {
      this.addCouncilEntry();
    }

    this.wireActivityToggles();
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
      publishedWorks: this.fb.array([]),
      translationWorks: this.fb.array([]),
      communityActivities: this.fb.array([]),
    });
  }

  /* ============================================================
     Community activities
     ============================================================ */

  private createCommunityActivityGroup(): FormGroup {
    return this.fb.group({
      title: [''],
      administrativePosition: [''],
    });
  }

  get communityActivities(): FormArray {
    return this.form.get('scientificActivity.communityActivities') as FormArray;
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

  /* ============================================================
     Published works
     ============================================================ */

  get publishedWorks(): FormArray {
    return this.scientificActivityGroup.get('publishedWorks') as FormArray;
  }

  private createPublishedWorkGroup(w: any = {}): FormGroup {
    return this.fb.group({
      _id: [w._id || null],
      scope: [w.scope || ''],
      link: [w.link || w.url || ''],
      publishingHousesName: [w.publishingHousesName || w.publisher || ''],
      publisherName: [w.publisherName || ''],
      publishYear: [w.publishYear ?? w.year ?? null],
    });
  }

  addPublishedWork(): void {
    if (this.publishedWorks.length >= this.MAX_PUBLISHED_WORKS) return;
    this.publishedWorks.push(this.createPublishedWorkGroup());
    this.cdr.markForCheck();
  }

  removePublishedWork(i: number): void {
    if (i >= 0 && i < this.publishedWorks.length) {
      this.clearSAFile(`scientificActivity.publishedWorks.${i}`);
      this.publishedWorks.removeAt(i);
      this.reindexArrayFiles('publishedWorks', i);
      this.cdr.markForCheck();
    }
  }

  publicationScopeLabel(value: unknown): string {
    return this.publicationScopeLabels[String(value || '')] || '—';
  }

  /* ============================================================
     Translation works
     ============================================================ */

  get translationWorks(): FormArray {
    return this.scientificActivityGroup.get('translationWorks') as FormArray;
  }

  private createTranslationWorkGroup(t: any = {}): FormGroup {
    return this.fb.group({
      _id: [t._id || null],
      title: [t.title || ''],
      url: [t.url || ''],
      count: [t.count ?? 1],
    });
  }

  addTranslationWork(): void {
    this.translationWorks.push(this.createTranslationWorkGroup({ count: 1 }));
    this.cdr.markForCheck();
  }

  removeTranslationWork(i: number): void {
    if (i >= 0 && i < this.translationWorks.length) {
      this.translationWorks.removeAt(i);
      this.cdr.markForCheck();
    }
  }

  hasAnyActivity(): boolean {
    const sa = this.scientificActivityGroup.value;
    if (this.communityActivities.length > 0) return true;
    if (this.publishedWorks.length > 0) return true;
    if (this.translationWorks.length > 0) return true;

    if (sa.awardsGrantsPatents?.isGlobal?.active) return true;
    if (sa.awardsGrantsPatents?.isRegional?.active) return true;
    if (sa.awardsGrantsPatents?.isLocal?.active) return true;
    if (sa.scientificBodyMembership?.isInternational?.active) return true;
    if (sa.conferenceParticipation?.isInternationalConference?.active) return true;
    if (sa.thesisSupervision?.isSupervised?.active) return true;
    if (sa.reviewActivities?.isInternational?.active) return true;
    if (sa.fundedResearch?.isMain?.active) return true;

    return false;
  }

  /* ============================================================
     Research entries
     ============================================================ */

  get entries(): FormArray {
    return this.form.get('internationalResearchEvaluation') as FormArray;
  }

  get councilEntries(): FormArray {
    return this.form.get('councilApprovedResearch') as FormArray;
  }

  getEntryGroup(index: number): FormGroup {
    return this.entries.at(index) as FormGroup;
  }

  getCouncilEntryGroup(index: number): FormGroup {
    return this.councilEntries.at(index) as FormGroup;
  }

  private openEntries = new Set<number>([0]);

  isEntryOpen(i: number): boolean {
    return this.openEntries.has(i);
  }

  toggleEntry(i: number): void {
    if (this.openEntries.has(i)) this.openEntries.delete(i);
    else this.openEntries.add(i);
    this.cdr.markForCheck();
  }

  openAllEntries(): void {
    this.entries.controls.forEach((_, i) => this.openEntries.add(i));
    this.cdr.markForCheck();
  }

  collapseAllEntries(): void {
    this.openEntries.clear();
    this.cdr.markForCheck();
  }

  get allEntriesOpen(): boolean {
    return this.entries.length > 0 && this.openEntries.size === this.entries.length;
  }

  private openCouncilEntries = new Set<number>([0]);

  isCouncilOpen(i: number): boolean {
    return this.openCouncilEntries.has(i);
  }

  toggleCouncilEntry(i: number): void {
    if (this.openCouncilEntries.has(i)) this.openCouncilEntries.delete(i);
    else this.openCouncilEntries.add(i);
    this.cdr.markForCheck();
  }

  openAllCouncil(): void {
    this.councilEntries.controls.forEach((_, i) => this.openCouncilEntries.add(i));
    this.cdr.markForCheck();
  }

  collapseAllCouncil(): void {
    this.openCouncilEntries.clear();
    this.cdr.markForCheck();
  }

  get allCouncilOpen(): boolean {
    return this.councilEntries.length > 0 && this.openCouncilEntries.size === this.councilEntries.length;
  }

  private entrySummaryOf(g: FormGroup): string {
    const title = String(g.get('researchTitle')?.value || '').trim();
    const journal = String(g.get('journalTitle')?.value || '').trim();
    if (title && journal) return `${title} — ${journal}`;
    if (title) return title;
    if (journal) return journal;
    return 'لم يتم إدخال بيانات البحث بعد';
  }

  getEntrySummary(i: number): string {
    return this.entrySummaryOf(this.getEntryGroup(i));
  }

  getCouncilEntrySummary(i: number): string {
    return this.entrySummaryOf(this.getCouncilEntryGroup(i));
  }

  private static readonly ENTRY_REQUIRED_FIELDS = [
    'researchTitle',
    'journalTitle',
    'publishDate',
  ];

  private entryStatusOf(g: FormGroup): 'empty' | 'partial' | 'complete' {
    const filled = HumanAppreciationApplicationFormComponent.ENTRY_REQUIRED_FIELDS.filter((name) => {
      const v = g.get(name)?.value;
      return v !== null && v !== undefined && String(v).trim() !== '';
    }).length;
    if (filled === 0) return 'empty';
    return filled === HumanAppreciationApplicationFormComponent.ENTRY_REQUIRED_FIELDS.length
      ? 'complete'
      : 'partial';
  }

  getEntryStatus(i: number): 'empty' | 'partial' | 'complete' {
    return this.entryStatusOf(this.getEntryGroup(i));
  }

  getCouncilEntryStatus(i: number): 'empty' | 'partial' | 'complete' {
    return this.entryStatusOf(this.getCouncilEntryGroup(i));
  }

  getEntryStatusLabel(i: number): string {
    switch (this.getEntryStatus(i)) {
      case 'complete': return 'مكتمل';
      case 'partial': return 'غير مكتمل';
      default: return 'فارغ';
    }
  }

  getCouncilEntryStatusLabel(i: number): string {
    switch (this.getCouncilEntryStatus(i)) {
      case 'complete': return 'مكتمل';
      case 'partial': return 'غير مكتمل';
      default: return 'فارغ';
    }
  }

  getEntryStatusColor(i: number): string {
    switch (this.getEntryStatus(i)) {
      case 'complete': return 'green';
      case 'partial': return 'yellow';
      default: return 'gray';
    }
  }

  getCouncilEntryStatusColor(i: number): string {
    switch (this.getCouncilEntryStatus(i)) {
      case 'complete': return 'green';
      case 'partial': return 'yellow';
      default: return 'gray';
    }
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

  private loadCurrentUser(): void {
    this.currentUser = this.authService.getCurrentUser();
    if (this.currentUser) {
      this.applicantAuthor = {
        _id: this.currentUser.id,
        nameAr: this.currentUser.fullName,
        nameEn: this.currentUser.fullName,
      };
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

  goToStep(step: number): void {
    if (step < 1 || step > this.TOTAL_STEPS) return;

    if (this.previewMode) {
      this.currentStep = step;
      this.scrollToTop();
      this.cdr.markForCheck();
      return;
    }

    // التنقل بين الخطوات حر دائمًا — لا تحقق إلا عند التقديم النهائي.
    this.currentStep = step;
    this.scrollToTop();
    this.cdr.markForCheck();
  }

  nextStep(): void {
    if (this.currentStep < this.TOTAL_STEPS) this.goToStep(this.currentStep + 1);
  }

  prevStep(): void {
    if (this.currentStep > 1) this.goToStep(this.currentStep - 1);
  }

  private validateStep(step: number): boolean {
    const errors = this.validateHumanForm('submit').filter(
      (err) => this.stepForPath(err.path) === step,
    );

    if (step === 3) {
      errors.push(...this.activityValidationErrors);
    }

    if (!errors.length) return true;

    this.markStepTouched(step);
    this.applyRuleErrors(errors);
    return false;
  }

  private validateHumanForm(mode: 'draft' | 'submit'): FormFieldError[] {
    const errors: FormFieldError[] = [];
    const requireRequired = mode === 'submit';

    const push = (path: string, label: string, message: string, hint = ''): void => {
      errors.push({ key: path, path, label, message, hint });
    };

    if (requireRequired && !this.form.get('awardId')?.value) {
      push('awardId', 'الجائزة', 'الجائزة مطلوبة');
    }

    const checkArray = (
      root: 'internationalResearchEvaluation' | 'councilApprovedResearch',
      arr: FormArray,
    ): void => {
      arr.controls.forEach((control, idx) => {
        const g = control as FormGroup;
        const require = (field: string, label: string, hint = ''): void => {
          const v = g.get(field)?.value;
          const empty = v === null || v === undefined || String(v).trim() === '';
          if (requireRequired && empty) {
            push(`${root}.${idx}.${field}`, label, `${label} مطلوب`, hint);
          }
        };

        require('researchTitle', 'عنوان البحث');
        require('journalTitle', 'عنوان المجلة');
        require('publishDate', 'تاريخ النشر');

        if (root === 'internationalResearchEvaluation') {
          require(
            'researcherRole',
            'دور الباحث',
            'اختر دورك: وحيد / مراسل / مشارك.',
          );
          require('quartile', 'الربع (Quartile)', 'اختر الربع من q1-q4.');

          const role = g.get('researcherRole')?.value;
          const authors = g.get('researchAuthors')?.value;
          if (
            (role === 'مراسل' || role === 'مشارك') &&
            (!Array.isArray(authors) || authors.length === 0)
          ) {
            push(
              `${root}.${idx}.researchAuthors`,
              'المؤلفون',
              'أضف مؤلفًا واحدًا على الأقل إن كان دورك «مراسل» أو «مشارك»، أو اترك القائمة فارغة إن كنت «وحيد»',
              'أضف مؤلفًا واحدًا على الأقل إن كان دورك «مراسل» أو «مشارك»، أو اترك القائمة فارغة إن كنت «وحيد»',
            );
          }
        }

        const from = Number(g.get('pageCountFrom')?.value);
        const to = Number(g.get('pageCountTo')?.value);
        if (
          String(g.get('pageCountFrom')?.value || '').trim() &&
          String(g.get('pageCountTo')?.value || '').trim() &&
          Number.isFinite(from) &&
          Number.isFinite(to) &&
          from > to
        ) {
          push(
            `${root}.${idx}.pageCountTo`,
            'رقم الصفحة النهائية',
            'رقم الصفحة الابتدائية يجب أن يكون أصغر من أو يساوي رقم الصفحة النهائية',
          );
        }
      });
    };

    checkArray('internationalResearchEvaluation', this.entries);
    checkArray('councilApprovedResearch', this.councilEntries);

    return errors;
  }

  private markStepTouched(step: number): void {
    switch (step) {
      case 1:
        this.personalDataGroup.markAllAsTouched();
        this.form.get('awardId')?.markAsTouched();
        this.form.get('status')?.markAsTouched();
        break;
      case 2:
        this.entries.controls.forEach((control) => control.markAllAsTouched());
        this.councilEntries.controls.forEach((control) => control.markAllAsTouched());
        break;
      case 3:
        this.scientificActivityGroup.markAllAsTouched();
        break;
      default:
        break;
    }
  }

  private controlForPath(path: string): AbstractControl | null {
    return this.form.get(path);
  }

  private isErrorVisible(path: string): boolean {
    return this.submitAttempted || !!this.controlForPath(path)?.touched;
  }

  private ruleErrorFor(path: string): FormFieldError | undefined {
    return this.validateHumanForm('submit').find((err) => err.path === path);
  }

  private loadApplication(id: string): void {
    this.loading = true;
    this.errorMessage = '';

    this.service.getApplication(id).pipe(
      takeUntil(this.destroy$),
      finalize(() => { this.loading = false; this.cdr.markForCheck(); }),
      catchError((err) => {
        this.errorMessage = getComponentErrorMessage(err, 'فشل تحميل الطلب للتعديل');
        this.cdr.markForCheck();
        return of(null);
      }),
    ).subscribe((app: HumanAppreciationApplication | null) => {
      if (!app) return;
      this.patchApplication(app);
    });
  }

  private patchApplication(app: HumanAppreciationApplication): void {
    this.currentStatus = app.status;

    this.form.patchValue({
      awardId: typeof app.awardId === 'object' && app.awardId !== null ? app.awardId._id : app.awardId,
      status: app.status,
    }, { emitEvent: false });

    const applicant = app.applicantId;
    if (applicant && typeof applicant === 'object') {
      this.applicantAuthor = {
        _id: applicant._id,
        nameAr: applicant.fullName,
        nameEn: applicant.fullName,
      };
      this.personalDataGroup.patchValue({
        fullName: applicant.fullName || '',
        email: applicant.email || '',
        scientificDegree: applicant.scientificDegree || '',
        phoneNumber: applicant.phoneNumber || '',
        university: applicant.university?.title || '',
        college: applicant.college?.title || '',
        department: applicant.department?.title || '',
      }, { emitEvent: false });
    }

    const ip = app.internationalPublishing || {};
    this.publishingGroup.patchValue({ hIndex: ip.hIndex ?? 0, citations: ip.citations ?? 0 }, { emitEvent: false });
    if (typeof ip.image === 'string' && ip.image) this.saExistingFiles['internationalPublishing'] = ip.image;

    // ✅ أبحاث المجلس
    this.councilEntries.clear();
    this.councilFilePreviews = {};
    const councilEntries = (app.councilApprovedResearch || []).slice(0, this.MAX_ENTRIES);
    councilEntries.forEach((entry, idx) => {
      this.councilEntries.push(this.buildCouncilEntryGroupFromModel(entry));
      if (entry.attachments && typeof entry.attachments === 'object') {
        Object.entries(entry.attachments).forEach(([cat, url]) => {
          if (typeof url === 'string' && url) {
            this.councilFilePreviews[idx] = this.councilFilePreviews[idx] || {};
            this.councilFilePreviews[idx][cat] = { url, name: cat };
          }
        });
      }
    });
    if (this.councilEntries.length === 0) this.councilEntries.push(this.createCouncilEntryGroup());
    this.openCouncilEntries = new Set<number>([0]);

    // ✅ الأبحاث الدولية
    this.entries.clear();
    this.filePreviews = {};
    const researchEntries = (app.internationalResearchEvaluation || []).slice(0, this.MAX_ENTRIES);
    researchEntries.forEach((entry, idx) => {
      this.entries.push(this.buildEntryGroupFromModel(entry));
      if (entry.attachments && typeof entry.attachments === 'object') {
        Object.entries(entry.attachments).forEach(([cat, url]) => {
          if (typeof url === 'string' && url) {
            this.filePreviews[idx] = this.filePreviews[idx] || {};
            this.filePreviews[idx][cat] = { url, name: cat };
          }
        });
      }
    });
    if (this.entries.length === 0) this.entries.push(this.createEntryGroup());
    this.openEntries = new Set<number>([0]);

    this.patchScientificActivity(app.scientificActivity || {});
    this.cdr.markForCheck();
  }

  private entryValidators(field: string) {
    return this.formRules.validators('superiorityHuman', `internationalResearchEvaluation.*.${field}`);
  }

  isEntryRequired(field: string): boolean {
    const rule = this.formRules.field('superiorityHuman', `internationalResearchEvaluation.*.${field}`);
    return !!(rule?.required || rule?.requiredOnSubmit || rule?.minItemsOnSubmit);
  }

  /** هل دور الباحث (باحث اول / باحث مراسل / غير ذلك) محدد لهذا البحث؟ */
  isEntryRoleChecked(idx: number, role: string): boolean {
    const roles = this.getEntryGroup(idx)?.get('researcherRoles')?.value as string[] | undefined;
    return Array.isArray(roles) && roles.includes(role);
  }

  /** تبديل تحديد أحد أدوار الباحث داخل بطاقة البحث الدولية. */
  toggleEntryRole(idx: number, role: string, checked: boolean): void {
    const ctrl = this.getEntryGroup(idx)?.get('researcherRoles');
    if (!ctrl) return;
    const roles: string[] = Array.isArray(ctrl.value) ? [...ctrl.value] : [];
    const has = roles.includes(role);
    if (checked && !has) roles.push(role);
    if (!checked && has) roles.splice(roles.indexOf(role), 1);
    ctrl.setValue(roles, { emitEvent: false });
    this.cdr.markForCheck();
  }

  /** هل القيمة هي صف مقدّم الطلب (isApplicant أو نفس User id)؟ */
  private isApplicantAuthorValue(author: any): boolean {
    if (author && typeof author === 'object' && author.isApplicant === true) {
      return true;
    }
    const authorId = String(
      typeof author === 'string' ? author : author?._id || '',
    ).trim();
    const applicantId = String(this.applicantAuthor?._id || '').trim();
    return !!authorId && !!applicantId && authorId === applicantId;
  }

  private buildEntryBaseControls(entry: any, conditionalAuthors = false): Record<string, AbstractControl> {
    // مقدّم الطلب يُعرض كـchip ثابت ولا يدخل في قيمة الـcontrol (وبالتالي لا يُرسل).
    const authors = Array.isArray(entry.researchAuthors)
      ? entry.researchAuthors
          .filter((a: any) => !this.isApplicantAuthorValue(a))
          .map((a: any) => (typeof a === 'string' ? a : a._id || ''))
      : [];

    return {
      _id: this.fb.control(entry._id || null),
      researchTitle: this.fb.control(entry.researchTitle || '', this.entryValidators('researchTitle')),
      researchUrl: this.fb.control(entry.researchUrl || '', this.entryValidators('researchUrl')),
      journalTitle: this.fb.control(entry.journalTitle || '', this.entryValidators('journalTitle')),
      journalUrl: this.fb.control(entry.journalUrl || '', this.entryValidators('journalUrl')),
      journal_ISSN: this.fb.control(entry.journal_ISSN || '', this.entryValidators('journal_ISSN')),
      impactFactor: this.fb.control(entry.impactFactor ?? null, this.entryValidators('impactFactor')),
      pageCountFrom: this.fb.control(entry.pageCountFrom || '', this.entryValidators('pageCountFrom')),
      pageCountTo: this.fb.control(entry.pageCountTo || '', this.entryValidators('pageCountTo')),
      DOIFactor: this.fb.control(entry.DOIFactor || '', this.entryValidators('DOIFactor')),
      publishDate: this.fb.control(toDateInputValue(entry.publishDate), this.entryValidators('publishDate')),
      researchAuthors: this.fb.control(authors, conditionalAuthors
        ? (control: AbstractControl) => {
            const role = control.parent?.get('researcherRole')?.value;
            const val = control.value;
            if (
              (role === 'مراسل' || role === 'مشارك') &&
              (!Array.isArray(val) || val.length === 0)
            ) {
              return { required: true };
            }
            return null;
          }
        : undefined),
      isSpecialized: this.fb.control(entry.isSpecialized === true),
      isScopusIndexed: this.fb.control(entry.isScopusIndexed === true),
      journalRole: this.fb.control(entry.journalRole || ''),
    };
  }

  /** ✅ أبحاث المجلس */
  private buildCouncilEntryGroupFromModel(entry: any): FormGroup {
    return this.fb.group({
      ...this.buildEntryBaseControls(entry, false),
      councilRatingBand: this.fb.control(
        (entry.councilRatingBand || '7') as HumanCouncilRatingBand,
        Validators.required,
      ),
    });
  }

  /** ✅ الأبحاث الدولية — researcherRole + quartile مطلوبين */
  private buildEntryGroupFromModel(entry: any): FormGroup {
    // ✅ القيم الافتراضية لأن الخلفية تطلبها (required)
    const researcherRole: HumanResearcherRole =
      (entry.researcherRole as HumanResearcherRole) || 'وحيد';
    const quartile: HumanQuartile =
      (entry.quartile as HumanQuartile) || 'q1';

    const group = this.fb.group({
      ...this.buildEntryBaseControls(entry, true),
      quartile: this.fb.control(quartile, Validators.required),
      researcherRole: this.fb.control(researcherRole, Validators.required),
      // أدوار الباحث لقسم «دور الباحث» في التقييم العلمي (باحث اول / باحث مراسل / غير ذلك)
      researcherRoles: this.fb.control(
        Array.isArray(entry.researcherRoles)
          ? [...entry.researcherRoles]
          : [],
      ),
    });

    // conditional validation: researchAuthors required only for مراسل/مشارك
    const roleCtrl = group.get('researcherRole');
    const authorsCtrl = group.get('researchAuthors');
    roleCtrl?.valueChanges.subscribe(() => {
      authorsCtrl?.updateValueAndValidity({ emitEvent: false });
    });
    authorsCtrl?.updateValueAndValidity({ emitEvent: false });

    return group;
  }

  private createEntryGroup(): FormGroup {
    return this.buildEntryGroupFromModel(createBlankHumanInternationalEntry());
  }

  private createCouncilEntryGroup(): FormGroup {
    return this.buildCouncilEntryGroupFromModel(createBlankHumanCouncilEntry());
  }

  addEntry(): void {
    if (this.entries.length >= this.MAX_ENTRIES) return;
    this.entries.push(this.createEntryGroup());
    this.openEntries.add(this.entries.length - 1);
    this.errorMessage = '';
    this.cdr.markForCheck();
  }

  addCouncilEntry(): void {
    if (this.councilEntries.length >= this.MAX_ENTRIES) return;
    this.councilEntries.push(this.createCouncilEntryGroup());
    this.openCouncilEntries.add(this.councilEntries.length - 1);
    this.errorMessage = '';
    this.cdr.markForCheck();
  }

  async removeEntry(index: number): Promise<void> {
    if (this.entries.length <= this.MIN_ENTRIES) return;

    const confirmed = await this.confirmationService.confirm(
      'هل أنت متأكد من حذف هذا البحث وكل مرفقاته؟',
      { title: 'حذف البحث', confirmText: 'نعم، احذف', cancelText: 'إلغاء', tone: 'danger' },
    );
    if (!confirmed) return;

    this.revokeEntryPreviews(index);
    this.entries.removeAt(index);
    this.reindexPreviews(index);

    const newOpen = new Set<number>();
    this.openEntries.forEach((idx) => {
      if (idx === index) return;
      newOpen.add(idx > index ? idx - 1 : idx);
    });
    this.openEntries = newOpen;

    this.errorMessage = '';
    this.cdr.markForCheck();
  }

  async removeCouncilEntry(index: number): Promise<void> {
    if (this.councilEntries.length <= this.MIN_ENTRIES) return;

    const confirmed = await this.confirmationService.confirm(
      'هل أنت متأكد من حذف هذا البحث وكل مرفقاته؟',
      { title: 'حذف البحث', confirmText: 'نعم، احذف', cancelText: 'إلغاء', tone: 'danger' },
    );
    if (!confirmed) return;

    this.revokeCouncilPreviews(index);
    this.councilEntries.removeAt(index);
    this.reindexCouncilPreviews(index);

    const newOpen = new Set<number>();
    this.openCouncilEntries.forEach((idx) => {
      if (idx === index) return;
      newOpen.add(idx > index ? idx - 1 : idx);
    });
    this.openCouncilEntries = newOpen;

    this.errorMessage = '';
    this.cdr.markForCheck();
  }

  private patchScientificActivity(sa: any): void {
    if (!sa || typeof sa !== 'object') return;

    const setGroup = (path: string[], value: any): void => {
      let ctrl: AbstractControl | null = this.scientificActivityGroup;
      for (const p of path) { ctrl = ctrl ? ctrl.get(p) : null; }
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

    this.publishedWorks.clear();
    if (Array.isArray(sa.publishedWorks)) {
      sa.publishedWorks.forEach((w: any) => this.publishedWorks.push(this.createPublishedWorkGroup(w)));
    }

    this.translationWorks.clear();
    if (Array.isArray(sa.translationWorks)) {
      sa.translationWorks.forEach((t: any) => this.translationWorks.push(this.createTranslationWorkGroup(t)));
    }

    this.communityActivities.clear();
    if (Array.isArray(sa.communityActivities)) {
      sa.communityActivities.forEach((act: any) => {
        const group = this.createCommunityActivityGroup();
        group.patchValue({
          title: this.firstValue(act.title),
          administrativePosition: this.firstValue(act.administrativePosition),
        });
        this.communityActivities.push(group);
      });
    }

    this.communityActivities.controls.forEach(ctrl => {
      ctrl.get('title')?.enable({ emitEvent: false });
      ctrl.get('administrativePosition')?.enable({ emitEvent: false });
    });

    this.harvestSaFiles(sa, 'scientificActivity');
    this.syncActivityDisabledStates();
  }

  private harvestSaFiles(node: any, path: string): void {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      node.forEach((item, idx) => this.harvestSaFiles(item, `${path}.${idx}`));
      return;
    }
    const pdf = (node as any).pdf;
    const image = (node as any).image;
    if (typeof pdf === 'string' && pdf) this.saExistingFiles[path] = pdf;
    else if (typeof image === 'string' && image) this.saExistingFiles[path] = image;

    for (const [key, value] of Object.entries(node)) {
      if (key === '_id' || key === 'pdf' || key === 'image') continue;
      if (value && typeof value === 'object') this.harvestSaFiles(value, `${path}.${key}`);
    }
  }

  onSAFileSelected(path: string, event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;

    const result = this.validateFile(file);
    if (!result.valid) {
      this.notificationService.showError(result.error || 'ملف غير صالح');
      return;
    }

    this.saNewFiles[path] = file;
    this.saExistingFiles[path] = URL.createObjectURL(file);
    this.cdr.markForCheck();
  }

  clearSAFile(path: string): void {
    if (this.saNewFiles[path]) delete this.saNewFiles[path];
    if (this.saExistingFiles[path]) {
      if (this.saExistingFiles[path].startsWith('blob:')) URL.revokeObjectURL(this.saExistingFiles[path]);
      delete this.saExistingFiles[path];
    }
    this.cdr.markForCheck();
  }

  /** بعد حذف عنصر من مصفوفة: نُعيد ترقيم ملفاته حتى تبقى مرتبطة بالعنصر الصحيح. */
  private reindexArrayFiles(arrayKey: string, removedIdx: number): void {
    const prefix = `scientificActivity.${arrayKey}.`;
    const move = (bucket: Record<string, any>): void => {
      const updates: Record<string, any> = {};
      Object.keys(bucket).forEach((path) => {
        if (!path.startsWith(prefix)) return;
        const rest = path.slice(prefix.length);
        const dot = rest.indexOf('.');
        const head = dot === -1 ? rest : rest.slice(0, dot);
        const idx = Number(head);
        if (!Number.isInteger(idx) || idx <= removedIdx) return;
        const suffix = dot === -1 ? '' : rest.slice(dot);
        updates[`${prefix}${idx - 1}${suffix}`] = bucket[path];
        delete bucket[path];
      });
      Object.assign(bucket, updates);
    };
    move(this.saNewFiles);
    move(this.saExistingFiles);
    this.cdr.markForCheck();
  }

  saFileName(path: string): string {
    return this.saNewFiles[path]?.name || '';
  }

  saExistingFile(path: string): string {
    return this.saExistingFiles[path] || '';
  }

  saIsImage(path: string): boolean {
    const file = this.saNewFiles[path];
    if (file) return file.type.startsWith('image/');
    const url = this.saExistingFiles[path];
    if (!url) return false;
    return /\.(jpe?g|png|gif|webp)$/i.test(url);
  }

  saFileDisabled(path: string): boolean {
    if (path === 'internationalPublishing') return false;
    const rel = path.replace(/^scientificActivity\./, '');
    if (rel.startsWith('communityActivities.')) return false;
    if (rel.startsWith('publishedWorks.')) return false;
    if (rel.startsWith('translationWorks.')) return false;
    return !this.getSA(`${rel}.active`);
  }

  private syncActivityDisabledStates(): void {
    const visit = (control: AbstractControl): void => {
      if (control instanceof FormGroup) {
        this.applyActivityCountState(control);
        Object.values(control.controls).forEach(visit);
      } else if (control instanceof FormArray) {
        control.controls.forEach(visit);
      }
    };
    visit(this.scientificActivityGroup);
  }

  private applyActivityCountState(group: FormGroup): void {
    const active = group.get('active');
    const count = group.get('count');
    if (!active || !count) return;
    if (active.value === true) { if (count.disabled) count.enable({ emitEvent: false }); }
    else if (!count.disabled) { count.disable({ emitEvent: false }); }
  }

  private wireActivityToggles(): void {
    const visit = (control: AbstractControl): void => {
      if (control instanceof FormGroup) {
        const active = control.get('active');
        const count = control.get('count');
        if (active && count) {
          this.applyActivityCountState(control);
          active.valueChanges.pipe(takeUntil(this.destroy$)).subscribe(() => {
            this.applyActivityCountState(control);
            this.cdr.markForCheck();
          });
        }
        Object.values(control.controls).forEach(visit);
      } else if (control instanceof FormArray) {
        control.controls.forEach(visit);
      }
    };
    visit(this.scientificActivityGroup);
  }

  get activityValidationErrors(): FormFieldError[] {
    const errors: FormFieldError[] = [];

    const visit = (control: AbstractControl, path: string[]): void => {
      if (control instanceof FormGroup) {
        const active = control.get('active');
        const count = control.get('count');

        if (active?.value === true && count) {
          const apiPath = ['scientificActivity', ...path].join('.');
          const countPath = `${apiPath}.count`;
          const countValue = Number(count.value);

          if (!Number.isFinite(countValue) || countValue <= 0) {
            errors.push({
              key: countPath,
              path: countPath,
              label: this.formRules.label('superiorityHuman', countPath) || 'عدد النشاط',
              message: this.formRules.errorMessage('superiorityHuman', countPath, 'required') || 'العدد مطلوب ويجب أن يكون أكبر من صفر',
              hint: this.formRules.hint('superiorityHuman', countPath),
            });
          }

          if (!this.activityHasEvidence(apiPath)) {
            const filePath = `${apiPath}.pdf`;
            errors.push({
              key: filePath,
              path: filePath,
              label: this.formRules.label('superiorityHuman', filePath) || 'ملف الإثبات',
              message: this.formRules.errorMessage('superiorityHuman', filePath, 'required') || 'ملف الإثبات مطلوب',
              hint: this.formRules.hint('superiorityHuman', filePath),
            });
          }
        }

        for (const [key, child] of Object.entries(control.controls)) {
          if (key === 'active' || key === 'count') continue;
          visit(child, [...path, key]);
        }
        return;
      }

      if (control instanceof FormArray) {
        control.controls.forEach((child, index) => visit(child, [...path, String(index)]));
      }
    };

    visit(this.scientificActivityGroup, []);

    // مؤلفات علمية تم نشرها: النوع + ملف الإثبات مطلوبان لكل مؤلف مضاف
    this.publishedWorks.controls.forEach((ctrl, idx) => {
      const base = `scientificActivity.publishedWorks.${idx}`;
      const scope = String(ctrl.get('scope')?.value || '').trim();

      if (!scope) {
        errors.push({
          key: `${base}.scope`,
          path: `${base}.scope`,
          label: 'نوع المؤلف العلمي',
          message: 'نوع المؤلف العلمي مطلوب',
          hint: '',
        });
      }

      if (!this.activityHasEvidence(base)) {
        errors.push({
          key: `${base}.pdf`,
          path: `${base}.pdf`,
          label: 'ملف الإثبات',
          message: 'ملف إثبات المؤلف العلمي مطلوب',
          hint: '',
        });
      }
    });

    return errors;
  }

  activityError(path: string): string {
    return this.activityValidationErrors.find((error) => error.path === path)?.message || '';
  }

  private activityHasEvidence(path: string): boolean {
    return !!(this.saNewFiles[path] || this.saExistingFiles[path]);
  }

  scrollToTop(): void {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  getStatusLabel(status: HumanAppreciationStatus): string {
    return HUMAN_STATUS_LABELS[status];
  }

  onFormFocusout(): void {
    if (!this.previewMode) this.cdr.markForCheck();
  }

  dismissError(): void {
    this.errorMessage = '';
    this.backendErrors = {};
    this.backendHints = {};
    this.completionErrors = [];
    this.completionFields = {};
    this.summaryErrors = [];
  }

  backendError(path: string): string {
    if (this.previewMode || !this.isErrorVisible(path)) return '';

    const message = this.backendErrors[path];
    if (message) {
      const hint = this.backendHints[path];
      return hint && hint !== message ? `${message} - ${hint}` : message;
    }

    return this.ruleErrorFor(path)?.message || '';
  }

  neutralHint(path: string): string {
    if (!this.previewMode) return '';
    return this.backendHints[path] || '';
  }

  focusError(path: string): void {
    if (!path) return;
    this.focusFirstError({ [path]: '' });
  }

  private focusFirstError(fields: Record<string, string>): void {
    const paths = Object.keys(fields);
    if (!paths.length) return;

    const stepOf = (p: string) => this.stepForPath(p) ?? 1;
    const firstStep = Math.min(...paths.map(stepOf));
    const stepPaths = paths.filter((p) => stepOf(p) === firstStep);

    this.currentStep = firstStep;

    if (firstStep === 2) {
      stepPaths.forEach((p) => {
        const idx = Number(p.split('.')[1]);
        if (Number.isInteger(idx)) {
          if (p.startsWith('councilApprovedResearch')) this.openCouncilEntries.add(idx);
          else this.openEntries.add(idx);
        }
      });
    }

    this.cdr.markForCheck();
    this.cdr.detectChanges();
    this.revealFirstField(stepPaths);
  }

  private revealFirstField(paths: string[], attempt = 0): void {
    setTimeout(() => {
      const found = paths
        .map((p) => this.findFieldElement(p))
        .filter((el): el is HTMLElement => !!el);

      if (!found.length) {
        if (attempt < 4) this.revealFirstField(paths, attempt + 1);
        else this.scrollToTop();
        return;
      }

      found.sort((a, b) =>
        a === b ? 0 : a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1,
      );
      const target = found[0];

      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      const focusable = target.matches('input, select, textarea, button')
        ? target
        : target.querySelector<HTMLElement>('input, select, textarea, button');
      focusable?.focus?.({ preventScroll: true });

      target.classList.add('focus-flash');
      setTimeout(() => target.classList.remove('focus-flash'), 2000);
    }, attempt === 0 ? 0 : 60);
  }

  private findFieldElement(path: string): HTMLElement | null {
    const parts = path.split('.');
    const last = parts[parts.length - 1];
    const byId = (id: string) => document.getElementById(id);
    const q = (sel: string) => document.querySelector<HTMLElement>(sel);

    const fileTarget = (base: string): HTMLElement | null =>
      q(`label[for="file-${base}"]`) ??
      byId(`replace-file-${base}`)?.closest<HTMLElement>('.file-preview-box') ??
      null;

    if (parts[0] === 'internationalResearchEvaluation') {
      const idx = Number(parts[1]);
      if (!Number.isInteger(idx)) return q('.journals-section');
      const card = byId(`entry-card-${idx}`);
      if (!card) return null;
      return card.querySelector<HTMLElement>(`[formcontrolname="${last}"]`) ??
        card.querySelector<HTMLElement>('.research-card-head') ?? card;
    }

    if (parts[0] === 'councilApprovedResearch') {
      const idx = Number(parts[1]);
      if (!Number.isInteger(idx)) return q('.journals-section');
      const card = byId(`council-card-${idx}`);
      if (!card) return null;
      return card.querySelector<HTMLElement>(`[formcontrolname="${last}"]`) ??
        card.querySelector<HTMLElement>('.research-card-head') ?? card;
    }

    if (parts[0] === 'internationalPublishing') {
      if (parts.length === 1 || /^(pdf|image)$/.test(last)) {
        return fileTarget('internationalPublishing') ?? q('.proof-block');
      }
      return q(`[formcontrolname="${last}"]`);
    }

    if (parts[0] === 'scientificActivity') {
      if (parts[1] === 'communityActivities') {
        const idx = Number(parts[2]);
        if (Number.isInteger(idx)) {
          if (last === 'administrativePosition') return byId(`adminPos-${idx}`);
          if (last === 'title') {
            return document.querySelectorAll<HTMLElement>('.sa-record')[idx]
              ?.querySelector<HTMLElement>('[formcontrolname="title"]') ?? null;
          }
          return fileTarget(`scientificActivity.communityActivities.${idx}`);
        }
        return q('.sa-group.full-width');
      }

      if (parts[1] === 'publishedWorks' || parts[1] === 'translationWorks') {
        const idx = Number(parts[2]);
        const base = `scientificActivity.${parts[1]}.${idx}`;
        return fileTarget(base) ?? q(`[formcontrolname="${last}"]`);
      }

      const base = parts.slice(0, -1).join('.');
      if (last === 'count') {
        const anchor = byId(`file-${base}`) ?? byId(`replace-file-${base}`);
        return anchor?.closest('.sa-row-bottom')?.querySelector<HTMLElement>('input[formcontrolname="count"]') ??
          fileTarget(base);
      }
      if (last === 'pdf' || last === 'image') return fileTarget(base);
    }


    return q(`[formcontrolname="${last}"]`);
  }

  getSA(path: string): boolean | number {
    const sa = this.scientificActivityGroup;
    const parts = path.split('.');
    let ctrl: any = sa;
    for (const p of parts) ctrl = ctrl?.get(p);
    return ctrl?.value;
  }

  async saveDraft(): Promise<void> {
    if (this.saving) return;
    this.dismissError();

    if (this.isManagerEdit) {
      await this.saveManagerEdit();
      return;
    }

    const confirmed = await this.confirmationService.confirmAction('saveDraft');
    if (!confirmed) return;

    this.saving = true;
    this.cdr.markForCheck();
    this.form.patchValue({ status: 'draft' });
    const formData = this.buildFormData();

    const req = this.isEditMode && this.applicationId
      ? this.service.updateApplication({ id: this.applicationId, formData })
      : this.service.createApplication({ formData });

    req.pipe(
      takeUntil(this.destroy$),
      finalize(() => { this.saving = false; this.cdr.markForCheck(); }),
      catchError((err) => { this.handleSubmitError(err); return of(null); }),
    ).subscribe((res) => {
      if (!res) return;
      this.notificationService.showSuccess('تم حفظ طلب التقديرية كمسودة بنجاح', 'تم بنجاح');

      if (this.isEditMode && this.applicationId) {
        this.router.navigateByUrl(humanDetailsRoute(this.roleArea, this.applicationId));
      } else {
        this.router.navigateByUrl(humanListRoute(this.roleArea));
      }
    });
  }

  async submit(): Promise<void> {
    if (this.saving) return;
    this.dismissError();

    if (this.isManagerEdit) {
      await this.saveManagerEdit();
      return;
    }

    if (this.previewMode) {
      this.errorMessage = 'وضع المعاينة مفعّل — ارجع للتعديل قبل التقديم.';
      this.cdr.markForCheck();
      return;
    }

    this.submitAttempted = true;

    const ruleErrors = [
      ...this.validateHumanForm('submit'),
      ...this.activityValidationErrors,
    ];
    if (ruleErrors.length) {
      this.form.markAllAsTouched();
      this.applyRuleErrors(ruleErrors);
      return;
    }

    const confirmed = await this.confirmationService.confirmAction('submitApplication');
    if (!confirmed) return;

    this.saving = true;
    this.cdr.markForCheck();
    this.form.patchValue({ status: 'pending' });
    const formData = this.buildFormData();

    const req = this.isEditMode && this.applicationId
      ? this.service.updateApplication({ id: this.applicationId, formData })
      : this.service.createApplication({ formData });

    req.pipe(
      takeUntil(this.destroy$),
      finalize(() => { this.saving = false; this.cdr.markForCheck(); }),
      catchError((err) => { this.handleSubmitError(err); return of(null); }),
    ).subscribe((res) => {
      if (!res) return;
      this.notificationService.showSuccess('تم تقديم طلب التقديرية بنجاح', 'تم بنجاح');

      if (this.isEditMode && this.applicationId) {
        this.router.navigateByUrl(humanDetailsRoute(this.roleArea, this.applicationId));
      } else {
        this.router.navigateByUrl(humanListRoute(this.roleArea));
      }
    });
  }

  private async saveManagerEdit(): Promise<void> {
    if (!this.applicationId) return;

    this.submitAttempted = true;
    const ruleErrors = [
      ...this.validateHumanForm('submit'),
      ...this.activityValidationErrors,
    ];
    if (ruleErrors.length) {
      this.form.markAllAsTouched();
      this.applyRuleErrors(ruleErrors);
      return;
    }

    const confirmed = await this.confirmationService.confirm(
      'سيتم حفظ التعديلات التي أجريتها على هذا الطلب. حالة الطلب لن تتغير.',
      { title: 'تأكيد حفظ التعديلات', confirmText: 'نعم، احفظ التعديلات', cancelText: 'إلغاء', tone: 'primary' },
    );
    if (!confirmed) return;

    this.saving = true;
    this.cdr.markForCheck();
    this.form.patchValue({ status: this.currentStatus });
    const formData = this.buildFormData();

    this.service.updateApplication({ id: this.applicationId, formData }).pipe(
      takeUntil(this.destroy$),
      finalize(() => { this.saving = false; this.cdr.markForCheck(); }),
      catchError((err) => { this.handleSubmitError(err); return of(null); }),
    ).subscribe((res) => {
      if (!res) return;
      this.notificationService.showSuccess('تم حفظ التعديلات بنجاح', 'تم بنجاح');
      this.router.navigateByUrl(humanDetailsRoute(this.roleArea, this.applicationId!));
    });
  }

  private applyRuleErrors(errors: FormFieldError[]): void {
    const sorted = [...errors].sort(
      (a, b) => (this.stepForPath(a.path) ?? 1) - (this.stepForPath(b.path) ?? 1),
    );

    this.backendErrors = {};
    this.backendHints = {};
    this.completionErrors = [];
    const fields: Record<string, string> = {};
    const focusFields: Record<string, string> = {};

    for (const err of sorted) {
      fields[err.key] = err.message;
      focusFields[err.path] = err.message;
      this.completionErrors.push(
        err.hint && err.hint !== err.message ? `${err.message} — ${err.hint}` : err.message,
      );
    }

    this.completionFields = fields;
    this.summaryErrors = sorted;
    this.errorMessage = '';

    const firstStep = this.firstErrorStep(focusFields);
    if (firstStep !== null) this.currentStep = firstStep;

    this.focusFirstError(focusFields);
    this.cdr.markForCheck();
  }

  private firstErrorStep(fields: Record<string, string>): number | null {
    const paths = Object.keys(fields);
    if (!paths.length) return null;
    return Math.min(...paths.map((p) => this.stepForPath(p) ?? 1));
  }

  private stepForPath(path: string): number | null {
    const p = String(path || '');
    if (p.startsWith('internationalResearchEvaluation')) return 2;
    if (p.startsWith('councilApprovedResearch')) return 2;
    if (p.startsWith('scientificActivity')) return 3;
    if (p.startsWith('awardId') || p.startsWith('status')) return 1;
    return 1;
  }

  private handleSubmitError(err: any): void {
    const errorData = err?.error || {};
    const parsed = parseFieldErrors(err);
    const hasFields = Object.keys(parsed.fields).length > 0;
    const isIncomplete = errorData.code === 'INCOMPLETE_PENDING';

    this.backendErrors = parsed.fields;
    this.backendHints = parsed.hints;

    const allErrors = parsed.list.length
      ? parsed.list.map((item) => {
          const message = humanizeValidationMessage(item.message);
          const hint = item.hint ? humanizeValidationMessage(item.hint) : '';
          return hint && hint !== message ? `${message} — ${hint}` : message;
        })
      : [];

    this.summaryErrors = parsed.list.map((item) => ({
      key: item.field,
      path: item.field,
      label: this.formRules.label('superiorityHuman', item.field) || item.field,
      message: humanizeValidationMessage(item.message),
      hint: item.hint ? humanizeValidationMessage(item.hint) : '',
      code: item.code,
    }));

    if (isIncomplete) {
      this.completionErrors = allErrors.length
        ? allErrors
        : (errorData.errors || []).map((item: any) =>
            typeof item === 'string' ? item : item?.message || '',
          );
      this.completionFields = parsed.fields;
      this.form.patchValue({ status: 'draft' });
      this.errorMessage = '';
      this.scrollToTop();
    } else if (hasFields || errorData.code === 'VALIDATION_ERROR') {
      this.completionErrors = allErrors;
      this.errorMessage = '';
      this.focusFirstError(parsed.fields);
    } else {
      this.summaryErrors = [];
      this.errorMessage = getComponentErrorMessage(err, 'فشل حفظ الطلب، حاول مرة أخرى.');
      this.scrollToTop();
    }
    this.cdr.markForCheck();
  }

  /* ============================================================
     مرفقات الأبحاث الدولية
     ============================================================ */
  onFileSelected(event: Event, entryIdx: number, category: string): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    const result = this.validateFile(file);
    if (!result.valid) {
      this.notificationService.showError(result.error || 'ملف غير صالح');
      input.value = '';
      return;
    }
    const existing = this.filePreviews[entryIdx]?.[category];
    if (existing && !existing.url.startsWith('blob:')) {
      this.removedAttachments[entryIdx] = this.removedAttachments[entryIdx] || [];
      if (!this.removedAttachments[entryIdx].includes(category)) this.removedAttachments[entryIdx].push(category);
    }
    if (existing?.url.startsWith('blob:')) URL.revokeObjectURL(existing.url);

    this.newFiles[entryIdx] = this.newFiles[entryIdx] || {};
    this.newFiles[entryIdx][category] = file;
    this.filePreviews[entryIdx] = this.filePreviews[entryIdx] || {};
    this.filePreviews[entryIdx][category] = { url: URL.createObjectURL(file), name: file.name };
    input.value = '';
    this.cdr.markForCheck();
  }

  removeFile(entryIdx: number, category: string): void {
    const existing = this.filePreviews[entryIdx]?.[category];
    if (!existing) return;
    if (existing.url.startsWith('blob:')) {
      URL.revokeObjectURL(existing.url);
      if (this.newFiles[entryIdx]) {
        delete this.newFiles[entryIdx][category];
        if (Object.keys(this.newFiles[entryIdx]).length === 0) delete this.newFiles[entryIdx];
      }
    } else {
      this.removedAttachments[entryIdx] = this.removedAttachments[entryIdx] || [];
      if (!this.removedAttachments[entryIdx].includes(category)) this.removedAttachments[entryIdx].push(category);
    }
    delete this.filePreviews[entryIdx]?.[category];
    if (Object.keys(this.filePreviews[entryIdx] || {}).length === 0) delete this.filePreviews[entryIdx];
    this.cdr.markForCheck();
  }

  getFilePreview(entryIdx: number, category: string): { url: string; name: string } | null {
    return this.filePreviews[entryIdx]?.[category] || null;
  }

  /* ============================================================
     مرفقات أبحاث المجلس الأعلى
     ============================================================ */
  onCouncilFileSelected(event: Event, entryIdx: number, category: string): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    const result = this.validateFile(file);
    if (!result.valid) {
      this.notificationService.showError(result.error || 'ملف غير صالح');
      input.value = '';
      return;
    }
    const existing = this.councilFilePreviews[entryIdx]?.[category];
    if (existing && !existing.url.startsWith('blob:')) {
      this.councilRemovedAttachments[entryIdx] = this.councilRemovedAttachments[entryIdx] || [];
      if (!this.councilRemovedAttachments[entryIdx].includes(category)) {
        this.councilRemovedAttachments[entryIdx].push(category);
      }
    }
    if (existing?.url.startsWith('blob:')) URL.revokeObjectURL(existing.url);

    this.councilNewFiles[entryIdx] = this.councilNewFiles[entryIdx] || {};
    this.councilNewFiles[entryIdx][category] = file;
    this.councilFilePreviews[entryIdx] = this.councilFilePreviews[entryIdx] || {};
    this.councilFilePreviews[entryIdx][category] = { url: URL.createObjectURL(file), name: file.name };
    input.value = '';
    this.cdr.markForCheck();
  }

  removeCouncilFile(entryIdx: number, category: string): void {
    const existing = this.councilFilePreviews[entryIdx]?.[category];
    if (!existing) return;
    if (existing.url.startsWith('blob:')) {
      URL.revokeObjectURL(existing.url);
      if (this.councilNewFiles[entryIdx]) {
        delete this.councilNewFiles[entryIdx][category];
        if (Object.keys(this.councilNewFiles[entryIdx]).length === 0) delete this.councilNewFiles[entryIdx];
      }
    } else {
      this.councilRemovedAttachments[entryIdx] = this.councilRemovedAttachments[entryIdx] || [];
      if (!this.councilRemovedAttachments[entryIdx].includes(category)) {
        this.councilRemovedAttachments[entryIdx].push(category);
      }
    }
    delete this.councilFilePreviews[entryIdx]?.[category];
    if (Object.keys(this.councilFilePreviews[entryIdx] || {}).length === 0) delete this.councilFilePreviews[entryIdx];
    this.cdr.markForCheck();
  }

  getCouncilFilePreview(entryIdx: number, category: string): { url: string; name: string } | null {
    return this.councilFilePreviews[entryIdx]?.[category] || null;
  }

  getCouncilAttachmentCategories(entryIndex: number): string[] {
    return Object.keys(this.councilFilePreviews[entryIndex] || {});
  }

  private revokeCouncilPreviews(index: number): void {
    const previews = this.councilFilePreviews[index];
    if (previews) {
      Object.values(previews).forEach((p) => {
        if (p.url.startsWith('blob:')) URL.revokeObjectURL(p.url);
      });
    }
    delete this.councilFilePreviews[index];
  }

  private revokeAllCouncilPreviews(): void {
    Object.keys(this.councilFilePreviews).forEach((k) => this.revokeCouncilPreviews(Number(k)));
  }

  private reindexCouncilPreviews(removedIdx: number): void {
    const newPreviews: Record<number, Record<string, { url: string; name: string }>> = {};
    Object.keys(this.councilFilePreviews).forEach((k) => {
      const i = Number(k);
      if (i === removedIdx) return;
      newPreviews[i > removedIdx ? i - 1 : i] = this.councilFilePreviews[i];
    });
    this.councilFilePreviews = newPreviews;

    const newFiles: Record<number, Record<string, File>> = {};
    Object.keys(this.councilNewFiles).forEach((k) => {
      const i = Number(k);
      if (i === removedIdx) return;
      newFiles[i > removedIdx ? i - 1 : i] = this.councilNewFiles[i];
    });
    this.councilNewFiles = newFiles;

    const removed: Record<number, string[]> = {};
    Object.keys(this.councilRemovedAttachments).forEach((k) => {
      const i = Number(k);
      if (i === removedIdx) return;
      removed[i > removedIdx ? i - 1 : i] = this.councilRemovedAttachments[i];
    });
    this.councilRemovedAttachments = removed;
  }

  /* ============================================================
     Helpers
     ============================================================ */
  private validateFile(file: File): { valid: boolean; error?: string } {
    return this.formRules.validateFile(file);
  }

  private revokeEntryPreviews(index: number): void {
    const previews = this.filePreviews[index];
    if (previews) {
      Object.values(previews).forEach((p) => { if (p.url.startsWith('blob:')) URL.revokeObjectURL(p.url); });
    }
    delete this.filePreviews[index];
  }

  private revokeAllPreviews(): void {
    Object.keys(this.filePreviews).forEach((k) => this.revokeEntryPreviews(Number(k)));
    Object.keys(this.saExistingFiles).forEach((k) => {
      const url = this.saExistingFiles[k];
      if (url && url.startsWith('blob:')) URL.revokeObjectURL(url);
    });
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

  viewFile(arg1: number | string, arg2: string): void {
    let url: string | undefined;
    let name: string | undefined;

    if (typeof arg1 === 'number') {
      const preview = this.filePreviews[arg1]?.[arg2];
      if (preview) { url = preview.url; name = preview.name; }
    } else {
      url = arg1;
      name = arg2;
    }

    if (!url) return;

    if (url.toLowerCase().endsWith('.pdf') && !url.startsWith('blob:')) {
      window.open(url, '_blank', 'noopener,noreferrer');
      return;
    }

    if (url.startsWith('blob:')) {
      from(fetch(url)).pipe(switchMap(res => res.blob())).subscribe({
        next: (blob) => this.previewService.open(blob, name || 'ملف'),
        error: () => this.notificationService.showError('تعذر فتح الملف'),
      });
      return;
    }

    this.fileService.fetchAttachmentViewBlob({ url }).pipe(takeUntil(this.destroy$)).subscribe({
      next: (blob) => this.previewService.open(blob, name || 'ملف'),
      error: async (err) => {
        const message = await this.fileService.parseBlobError(err);
        this.notificationService.showError(message || 'تعذر فتح الملف');
      },
    });
  }

  /* ============================================================
     buildFormData — مطابق للـ Backend + Debug (متوافق مع TS)
     ============================================================ */
  private buildFormData(): FormData {
    const fd = new FormData();
    const raw = this.form.getRawValue();

    fd.append('awardId', String(raw.awardId || ''));
    fd.append('status', raw.status);

    // ========== أبحاث المجلس ==========
    const councilEntries = raw.councilApprovedResearch || [];
    councilEntries.forEach((entry: any, idx: number) => {
      const prefix = `councilApprovedResearch[${idx}]`;
      if (entry._id) fd.append(`${prefix}[_id]`, entry._id);
      fd.append(`${prefix}[researchTitle]`, entry.researchTitle || '');
      fd.append(`${prefix}[researchUrl]`, entry.researchUrl || '');
      fd.append(`${prefix}[journalTitle]`, entry.journalTitle || '');
      fd.append(`${prefix}[journalUrl]`, entry.journalUrl || '');
      fd.append(`${prefix}[journal_ISSN]`, entry.journal_ISSN || '');
      fd.append(`${prefix}[impactFactor]`, String(entry.impactFactor ?? 0));
      fd.append(`${prefix}[pageCountFrom]`, String(entry.pageCountFrom || ''));
      fd.append(`${prefix}[pageCountTo]`, String(entry.pageCountTo || ''));
      fd.append(`${prefix}[DOIFactor]`, entry.DOIFactor || '');
      fd.append(`${prefix}[publishDate]`, entry.publishDate || '');
      fd.append(`${prefix}[isSpecialized]`, entry.isSpecialized === true ? 'true' : 'false');
      fd.append(`${prefix}[isScopusIndexed]`, entry.isScopusIndexed === true ? 'true' : 'false');
      fd.append(`${prefix}[councilRatingBand]`, entry.councilRatingBand || '7');
      if (entry.journalRole) fd.append(`${prefix}[journalRole]`, entry.journalRole);

      const authors: string[] = Array.isArray(entry.researchAuthors)
        ? entry.researchAuthors
            .filter((a: any) => !this.isApplicantAuthorValue(a))
            .map((a: any) => (typeof a === 'string' ? a : a._id || ''))
        : [];
      authors.forEach((authorId, aIdx) => {
        fd.append(`${prefix}[researchAuthors][${aIdx}]`, authorId);
      });
    });

    // ========== الأبحاث الدولية ==========
    const entries = raw.internationalResearchEvaluation || [];

    // 🔍 DEBUG — شوف القيم الفعلية قبل ما تتبعت
    console.log('🔍 [buildFormData] entries:', JSON.stringify(
      entries.map((e: any) => ({
        _id: e._id,
        researchTitle: e.researchTitle,
        researcherRole: e.researcherRole,
        quartile: e.quartile,
        isSpecialized: e.isSpecialized,
      })),
      null, 2,
    ));

    entries.forEach((entry: any, idx: number) => {
      const prefix = `internationalResearchEvaluation[${idx}]`;
      if (entry._id) fd.append(`${prefix}[_id]`, entry._id);
      fd.append(`${prefix}[researchTitle]`, entry.researchTitle || '');
      fd.append(`${prefix}[researchUrl]`, entry.researchUrl || '');
      fd.append(`${prefix}[journalTitle]`, entry.journalTitle || '');
      fd.append(`${prefix}[journalUrl]`, entry.journalUrl || '');
      fd.append(`${prefix}[journal_ISSN]`, entry.journal_ISSN || '');
      fd.append(`${prefix}[impactFactor]`, String(entry.impactFactor ?? 0));
      fd.append(`${prefix}[pageCountFrom]`, String(entry.pageCountFrom || ''));
      fd.append(`${prefix}[pageCountTo]`, String(entry.pageCountTo || ''));
      fd.append(`${prefix}[DOIFactor]`, entry.DOIFactor || '');
      fd.append(`${prefix}[publishDate]`, entry.publishDate || '');

      // ✅ isSpecialized — boolean صريح
      fd.append(`${prefix}[isSpecialized]`, entry.isSpecialized === true ? 'true' : 'false');

      // ✅ researcherRole — مع default 'وحيد'
      const role = entry.researcherRole || 'وحيد';
      fd.append(`${prefix}[researcherRole]`, role);

      // ✅ أدوار الباحث (باحث اول / باحث مراسل / غير ذلك) — للتقييم العلمي
      if (Array.isArray(entry.researcherRoles) && entry.researcherRoles.length > 0) {
        entry.researcherRoles.forEach((r: string, rIdx: number) => {
          fd.append(`${prefix}[researcherRoles][${rIdx}]`, r);
        });
      }

      // ✅ quartile — lowercase مع default 'q1'
      const quartile = String(entry.quartile || 'q1').toLowerCase();
      fd.append(`${prefix}[quartile]`, quartile);

      const authors: string[] = Array.isArray(entry.researchAuthors)
        ? entry.researchAuthors
            .filter((a: any) => !this.isApplicantAuthorValue(a))
            .map((a: any) => (typeof a === 'string' ? a : a._id || ''))
        : [];
      authors.forEach((authorId, aIdx) => {
        fd.append(`${prefix}[researchAuthors][${aIdx}]`, authorId);
      });
    });

    this.appendScientificActivityFormData(fd, raw.scientificActivity || {});

    // مرفقات الأبحاث الدولية
    Object.keys(this.newFiles).forEach((entryIdx) => {
      const eIdx = Number(entryIdx);
      const cats = this.newFiles[eIdx];
      Object.keys(cats).forEach((cat) => {
        fd.append(`internationalResearchEvaluation[${eIdx}][attachments][${cat}]`, cats[cat]);
      });
    });

    // مرفقات أبحاث المجلس
    Object.keys(this.councilNewFiles).forEach((entryIdx) => {
      const eIdx = Number(entryIdx);
      const cats = this.councilNewFiles[eIdx];
      if (!cats) return;
      Object.keys(cats).forEach((cat) => {
        fd.append(`councilApprovedResearch[${eIdx}][attachments][${cat}]`, cats[cat]);
      });
    });

    // مرفقات الأنشطة
    Object.entries(this.saNewFiles).forEach(([path, file]) => {
      const prefix = file.type.startsWith('image/') ? 'image__' : 'pdf__';
      fd.append(`${prefix}${path}`, file, file.name);
    });

    // 🔍 DEBUG — بديل متوافق مع TS (بدون fd.keys())
    const debugKeys: string[] = [];
    fd.forEach((value, key) => {
      if (
        key.includes('researcherRole') ||
        key.includes('quartile') ||
        key.includes('isSpecialized')
      ) {
        const displayValue = typeof value === 'string' ? value : '[File]';
        debugKeys.push(`${key} = ${displayValue}`);
      }
    });
    console.log('🔍 [buildFormData] critical keys:', debugKeys);

    return fd;
  }

  private appendScientificActivityFormData(fd: FormData, sa: any): void {
    const base = 'scientificActivity';
    const setBool = (path: string, value: boolean): void => fd.append(path, String(!!value));
    const readPath = (path: string): unknown => {
      const segments = path.replace(`${base}`, '').replace(/^\[/, '').replace(/\]$/, '').split('][');
      return segments.reduce<unknown>((node, key) => {
        if (!node || typeof node !== 'object') return undefined;
        return (node as Record<string, unknown>)[key];
      }, sa);
    };
    const setNum = (path: string, value: number): void => {
      const activePath = path.replace(/\[count\]$/, '[active]');
      if (!readPath(activePath)) return;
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

    // ✅ مؤلفات علمية تم نشرها في دور نشر دولية
    const publishedWorks = Array.isArray(sa.publishedWorks) ? sa.publishedWorks : [];
    publishedWorks.forEach((w: any, idx: number) => {
      const p = `${base}[publishedWorks][${idx}]`;
      if (w._id) fd.append(`${p}[_id]`, w._id);
      fd.append(`${p}[scope]`, w.scope || '');
      fd.append(`${p}[link]`, w.link || '');
      fd.append(`${p}[publishingHousesName]`, w.publishingHousesName || '');
      fd.append(`${p}[publisherName]`, w.publisherName || '');
      if (
        w.publishYear !== null &&
        w.publishYear !== undefined &&
        w.publishYear !== ''
      ) {
        fd.append(`${p}[publishYear]`, String(w.publishYear));
      }
    });

    // ✅ translationWorks
    const translationWorks = Array.isArray(sa.translationWorks) ? sa.translationWorks : [];
    translationWorks.forEach((t: any, idx: number) => {
      const p = `${base}[translationWorks][${idx}]`;
      if (t._id) fd.append(`${p}[_id]`, t._id);
      fd.append(`${p}[title]`, t.title || '');
      fd.append(`${p}[url]`, t.url || '');
      fd.append(`${p}[count]`, String(t.count ?? 1));
    });

    // communityActivities
    const community = Array.isArray(sa.communityActivities) ? sa.communityActivities : [];
    community.forEach((row: any, idx: number) => {
      const p = `${base}[communityActivities][${idx}]`;
      if (row._id) fd.append(`${p}[_id]`, row._id);

      const title = this.firstValue(row?.title);
      if (title) fd.append(`${p}[title][0]`, title);

      const adminPos = this.firstValue(row?.administrativePosition);
      if (adminPos && this.needsAdministrativePosition(title)) {
        fd.append(`${p}[administrativePosition]`, adminPos);
      }
    });
  }

  trackByIndex(_: number, item: any): string {
    return item._id || String(_);
  }

  getAttachmentCategories(entryIndex: number): string[] {
    return Object.keys(this.filePreviews[entryIndex] || {});
  }
}
