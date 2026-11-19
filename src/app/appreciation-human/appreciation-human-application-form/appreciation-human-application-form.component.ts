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
import { HumanAppreciationService } from '../services/appreciation-human.service';
import { NotificationService } from '../../core/services/notification.service';
import { ConfirmationService } from '../../core/services/confirmation.service';
import {
  HumanAppreciationApplication,
  HumanAppreciationStatus,
  HumanQuartile,
  HumanResearcherRole,
  HumanCouncilRatingBand,
  HUMAN_RESEARCHER_ROLES,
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
import { awardKind } from '../../core/award-form/award-kinds.config';
import { researchEntriesErrors } from '../../core/award-form/research-requirements';
import { appendResearchEntries } from '../../core/award-form/research-form-data';
import { AwardDraftService } from '../../core/award-form/award-draft.service';

const AWARD_ID_STORAGE_KEY = 'active_award_id';
const OBJECT_ID_RE = /^[a-f0-9]{24}$/i;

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
  private readonly formRules = inject(FormRulesService);
  readonly rules = this.formRules;
  private readonly draftService = inject(AwardDraftService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly destroy$ = new Subject<void>();

  awardTitle = 'جائزة الجامعة التقديرية';
  sectorName = 'العلوم الإنسانية والتربوية والتجارية';

  readonly kind = awardKind('appreciationHuman');

  readonly councilResearchSectionTitle = this.kind.research.council.title;
  readonly internationalResearchSectionTitle = this.kind.research.international.title;

  readonly stepPublishingTitle = 'النشر العلمي الدولي';
  readonly stepScientificTitle = 'الأنشطة العلمية والمجتمعية';
  readonly stepAdministrativeTitle = 'الأنشطة الإدارية والمجتمعية';
  readonly stepReviewTitle = this.kind.steps[this.kind.steps.length - 1].title;

  isEditMode = false;
  applicationId: string | null = null;
  loading = false;
  saving = false;
  errorMessage = '';
  currentStep = 1;

  readonly STEPS = (() => {
    const s = this.kind.steps;
    const last = s[s.length - 1];
    return [
      { num: 1, label: s[0].title, icon: s[0].icon },
      { num: 2, label: this.stepPublishingTitle, icon: s[2].icon },
      { num: 3, label: this.stepScientificTitle, icon: s[3].icon },
      { num: 4, label: this.stepAdministrativeTitle, icon: s[3].icon },
      { num: 5, label: last.title, icon: last.icon },
    ];
  })();
  readonly TOTAL_STEPS = this.STEPS.length;

  readonly PUBLISHING_SUB_STEPS = [
    { num: 1, label: this.councilResearchSectionTitle, icon: this.kind.steps[1].icon },
    { num: 2, label: this.internationalResearchSectionTitle, icon: this.kind.steps[2].icon },
  ];
  publishingSubStep = 1;

  readonly enforceStepValidation = true;
  private attemptedGroups = new Set<string>();

  get MIN_ENTRIES(): number {
    return 0;
  }

  get MAX_ENTRIES(): number {
    return 100;
  }

  readonly researcherRoles: HumanResearcherRole[] = [...HUMAN_RESEARCHER_ROLES];

  readonly quartiles: HumanQuartile[] = ['q1', 'q2', 'q3', 'q4'];

  readonly publicationScopes: Array<'international' | 'local' | 'chapter' | 'review'> = [
    'international',
    'local',
    'chapter',
    'review',
  ];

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

  currentUser: User | null = null;
  applicantAuthor: { _id?: string; nameAr?: string; nameEn?: string } | null = null;
  readonly roleArea: HumanRoleArea = this.resolveRoleArea();

  get isManagerEdit(): boolean {
    return this.roleArea === 'supervisor' || this.roleArea === 'admin';
  }

  /** وضع التعديل على طلب تم تقديمه (معلّق) — الحفظ يحافظ على الحالة ولا يُرجّعه لمسودة. */
  get isSubmittedEdit(): boolean {
    return this.isEditMode && this.currentStatus !== 'draft';
  }

  /** هل المستخدم الحالي هو صاحب الطلب المحمّل؟ (يُحدَّد عند التحميل — المحكّم ممكن يكون متقدمًا أيضًا) */
  private isOwnApplication = true;

  /** المحكّم المعيَّن يعدّل طلب متقدم آخر — الحفظ يحافظ على الحالة ولا يُقدّم الطلب. */
  get isJudgeExternalEdit(): boolean {
    return this.roleArea === 'judge' && this.isEditMode && !this.isOwnApplication;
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
    this.attemptedGroups.clear();
    this.summaryErrors = [];
    this.completionErrors = [];
    this.errorMessage = '';
    this.cdr.markForCheck();
  }

  exitPreviewMode(): void {
    this.previewMode = false;
    this.submitAttempted = false;
    this.attemptedGroups.clear();
    this.summaryErrors = [];
    this.completionErrors = [];
    this.errorMessage = '';
    this.cdr.markForCheck();
  }

  get hasAwardId(): boolean {
    return !!this.normalizeAwardId(this.form.get('awardId')?.value);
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

    this.route.queryParamMap.pipe(takeUntil(this.destroy$)).subscribe((qp) => {
      if (this.isEditMode) return;
      const awardId = qp.get('awardId');
      if (awardId && !this.hasAwardId) {
        const normalized = this.normalizeAwardId(awardId);
        if (normalized) {
          this.form.patchValue({ awardId: normalized }, { emitEvent: false });
          this.persistAwardId(normalized);
          this.cdr.markForCheck();
        }
      }
    });

    this.route.paramMap.pipe(takeUntil(this.destroy$)).subscribe((params) => {
      const id = params.get('id');
      if (id) {
        this.applicationId = id;
        this.isEditMode = true;
        this.loadApplication(id);
      }
    });

    this.resolveAwardId();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  /* ============================================================
     awardId resolution (إصلاح VALIDATION_ERROR)
     ============================================================ */
  private resolveAwardId(): void {
    if (this.isEditMode) return;

    const sources = {
      query: this.route.snapshot.queryParamMap.get('awardId'),
      route: this.route.snapshot.paramMap.get('awardId'),
      data: this.route.snapshot.data?.['awardId'] as string | undefined,
      history:
        typeof history !== 'undefined'
          ? (history.state?.awardId as string | undefined)
          : undefined,
      storage: this.readStoredAwardId(),
    };

    const candidate =
      sources.query || sources.route || sources.data || sources.history || sources.storage || null;
    const normalized = this.normalizeAwardId(candidate);

    if (normalized) {
      this.form.patchValue({ awardId: normalized }, { emitEvent: false });
      this.persistAwardId(normalized);
    } else {
      console.warn('[awardId] لا يوجد معرّف صالح. المصادر:', sources);
    }
  }

  private normalizeAwardId(value: unknown): string | null {
    if (value == null) return null;
    const str = String(value).trim();
    if (!str) return null;
    // ObjectId = 24 hex
    return OBJECT_ID_RE.test(str) ? str.toLowerCase() : null;
  }

  private readStoredAwardId(): string | null {
    try {
      if (typeof sessionStorage !== 'undefined') {
        const v = sessionStorage.getItem(AWARD_ID_STORAGE_KEY);
        if (v) return v;
      }
      if (typeof localStorage !== 'undefined') {
        const v = localStorage.getItem(AWARD_ID_STORAGE_KEY);
        if (v) return v;
      }
    } catch {
      /* ignore */
    }
    return null;
  }

  private persistAwardId(id: string): void {
    try {
      if (typeof sessionStorage !== 'undefined') sessionStorage.setItem(AWARD_ID_STORAGE_KEY, id);
    } catch {
      /* ignore */
    }
  }

  private clearStoredAwardId(): void {
    try {
      if (typeof sessionStorage !== 'undefined') sessionStorage.removeItem(AWARD_ID_STORAGE_KEY);
      if (typeof localStorage !== 'undefined') localStorage.removeItem(AWARD_ID_STORAGE_KEY);
    } catch {
      /* ignore */
    }
  }

  /* ============================================================
     buildForm
     ============================================================ */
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

    if (this.entries.length === 0) this.addEntry();
    if (this.councilEntries.length === 0) this.addCouncilEntry();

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
  private createCommunityActivityGroup(value: any = {}): FormGroup {
    return this.fb.group({
      title: [this.firstValue(value.title)],
      administrativePosition: [value.administrativePosition || ''],
      count: [value.count ?? 1],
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
      this.shiftProofRows('communityActivities', index);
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
      this.publishedWorks.removeAt(i);
      this.shiftProofRows('publishedWorks', i);
      this.cdr.markForCheck();
    }
  }

  publicationScopeLabel(value: unknown): string {
    return this.publicationScopeLabels[String(value || '')] || '—';
  }

  /* ============================================================
     Translation works
     ------------------------------------------------------------
     العدد لم يعد ظاهراً للمستخدم؛ القيمة ثابتة (1) لكل ترجمة
     ويتم إرسالها للباك إند كما هي للحفاظ على التوافق.
     ============================================================ */
  get translationWorks(): FormArray {
    return this.scientificActivityGroup.get('translationWorks') as FormArray;
  }

  private createTranslationWorkGroup(t: any = {}): FormGroup {
    return this.fb.group({
      _id: [t._id || null],
      title: [t.title || ''],
      url: [t.url || ''],
      count: [1],
    });
  }

  addTranslationWork(): void {
    this.translationWorks.push(this.createTranslationWorkGroup());
    this.cdr.markForCheck();
  }

  removeTranslationWork(i: number): void {
    if (i >= 0 && i < this.translationWorks.length) {
      this.translationWorks.removeAt(i);
      this.shiftProofRows('translationWorks', i);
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
    return (
      this.councilEntries.length > 0 && this.openCouncilEntries.size === this.councilEntries.length
    );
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

  private static readonly ENTRY_REQUIRED_FIELDS = ['researchTitle', 'journalTitle', 'publishDate'];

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
      case 'complete':
        return 'مكتمل';
      case 'partial':
        return 'غير مكتمل';
      default:
        return 'فارغ';
    }
  }
  getCouncilEntryStatusLabel(i: number): string {
    switch (this.getCouncilEntryStatus(i)) {
      case 'complete':
        return 'مكتمل';
      case 'partial':
        return 'غير مكتمل';
      default:
        return 'فارغ';
    }
  }
  getEntryStatusColor(i: number): string {
    switch (this.getEntryStatus(i)) {
      case 'complete':
        return 'green';
      case 'partial':
        return 'yellow';
      default:
        return 'gray';
    }
  }
  getCouncilEntryStatusColor(i: number): string {
    switch (this.getCouncilEntryStatus(i)) {
      case 'complete':
        return 'green';
      case 'partial':
        return 'yellow';
      default:
        return 'gray';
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

  /* ============================================================
     التنقل + التحقق
     ============================================================ */
  private get stepValidationActive(): boolean {
    return this.enforceStepValidation && !this.previewMode && !this.isManagerEdit;
  }

  private groupForPath(path: string): string {
    const p = String(path || '');
    if (p.startsWith('councilApprovedResearch')) return 'council';
    if (p.startsWith('internationalResearchEvaluation')) return 'international';
    if (p.startsWith('scientificActivity.communityActivities')) return 'administrative';
    if (p.startsWith('scientificActivity')) return 'scientific';
    return 'personal';
  }

  private markAttempted(errors: FormFieldError[]): void {
    errors.forEach((e) => this.attemptedGroups.add(this.groupForPath(e.path)));
  }

  showGroupErrors(group: string): boolean {
    return !this.previewMode && (this.submitAttempted || this.attemptedGroups.has(group));
  }

  get showErrorSummary(): boolean {
    return (
      !this.loading &&
      !this.previewMode &&
      this.summaryErrors.length > 0 &&
      (this.submitAttempted || this.attemptedGroups.size > 0)
    );
  }

  /**
   * الأخطاء المانعة للتقدّم:
   * - awardId يُفحص عند الحفظ/التقديم فقط.
   * - أبحاث المجلس + الأبحاث الدولية: كلاهما عليه تحقق (تم إرجاعه).
   * - الأنشطة: عليها تحقق.
   */
  private blockingErrors(): FormFieldError[] {
    return [...this.validateHumanForm('submit'), ...this.activityValidationErrors].filter(
      (e) => e.path !== 'awardId',
    );
  }

  private firstInvalidStep(): number | null {
    const steps = this.blockingErrors().map((e) => this.stepForPath(e.path) ?? 1);
    return steps.length ? Math.min(...steps) : null;
  }

  get maxReachableStep(): number {
    if (!this.stepValidationActive) return this.TOTAL_STEPS;
    return this.firstInvalidStep() ?? this.TOTAL_STEPS;
  }

  get maxReachableSubStep(): number {
    if (!this.stepValidationActive) return 2;
    // الانتقال من sub-step 1 (مجلس) لـ sub-step 2 (دولية) يتحقق من أخطاء المجلس فقط
    return this.blockingErrors().some((e) => this.groupForPath(e.path) === 'council') ? 1 : 2;
  }

  private reportErrors(errors: FormFieldError[]): void {
    this.markAttempted(errors);
    this.applyRuleErrors(errors);
  }

  goToSubStep(n: number): void {
    if (n !== 1 && n !== 2) return;
    // لو بنتقدّم من 1 لـ 2، نتحقق من أخطاء المجلس فقط (الدولية رجع لها التحقق لكن
    // المستخدم مش هيشوفها إلا لو حاول يخرج من الخطوة 2 كاملة)
    if (n > this.publishingSubStep && this.stepValidationActive) {
      const councilErrs = this.blockingErrors().filter((e) => this.groupForPath(e.path) === 'council');
      if (councilErrs.length) {
        this.reportErrors(councilErrs);
        return;
      }
    }
    this.publishingSubStep = n;
    if (!this.submitAttempted) this.summaryErrors = [];
    this.scrollToTop();
    this.cdr.markForCheck();
  }

  goToStep(step: number): void {
    if (step < 1 || step > this.TOTAL_STEPS) return;

    if (step > this.currentStep && this.stepValidationActive) {
      const bad = this.firstInvalidStep();
      if (bad !== null && step > bad) {
        this.reportErrors(
          this.blockingErrors().filter((e) => (this.stepForPath(e.path) ?? 1) === bad),
        );
        return;
      }
    }

    if (step === 2 && this.currentStep !== 2) {
      this.publishingSubStep = step > this.currentStep ? 1 : 2;
    }
    if (!this.submitAttempted) this.summaryErrors = [];
    this.currentStep = step;
    this.scrollToTop();
    this.cdr.markForCheck();
  }

  nextStep(): void {
    if (this.currentStep === 2 && this.publishingSubStep === 1) {
      this.goToSubStep(2);
      return;
    }
    if (this.currentStep < this.TOTAL_STEPS) this.goToStep(this.currentStep + 1);
  }

  prevStep(): void {
    if (this.currentStep === 2 && this.publishingSubStep === 2) {
      this.goToSubStep(1);
      return;
    }
    if (this.currentStep > 1) this.goToStep(this.currentStep - 1);
  }

  /**
   * تحقق الـform:
   * - awardId مطلوب عند submit
   * - أبحاث المجلس: تحقق كامل
   * - الأبحاث الدولية: تحقق كامل (تم إرجاعه)
   */
  private validateHumanForm(mode: 'draft' | 'submit'): FormFieldError[] {
    const errors: FormFieldError[] = [];
    const requireRequired = mode === 'submit';

    const push = (path: string, label: string, message: string, hint = ''): void => {
      errors.push({ key: path, path, label, message, hint });
    };

    if (requireRequired && !this.hasAwardId) {
      push('awardId', 'الجائزة', 'الجائزة مطلوبة');
    }

    if (!requireRequired) return errors;

    const councilErrors = researchEntriesErrors(this.councilEntries, this.kind.research.council);
    const internationalErrors = researchEntriesErrors(this.entries, this.kind.research.international);

    errors.push(...councilErrors, ...internationalErrors);

    return errors;
  }

  private controlForPath(path: string): AbstractControl | null {
    return this.form.get(path);
  }

  private isErrorVisible(path: string): boolean {
    return (
      this.submitAttempted ||
      this.attemptedGroups.has(this.groupForPath(path)) ||
      !!this.controlForPath(path)?.touched
    );
  }

  private ruleErrorFor(path: string): FormFieldError | undefined {
    return this.validateHumanForm('submit').find((err) => err.path === path);
  }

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
          this.errorMessage = getComponentErrorMessage(err, 'فشل تحميل الطلب للتعديل');
          this.cdr.markForCheck();
          return of(null);
        }),
      )
      .subscribe((app: HumanAppreciationApplication | null) => {
        if (!app) return;
        this.patchApplication(app);
      });
  }

  private patchApplication(app: HumanAppreciationApplication): void {
    this.currentStatus = app.status;

    // هل المستخدم الحالي هو صاحب الطلب؟ (المحكّم ممكن يكون متقدمًا أيضًا)
    const applicantRef = (app as unknown as { applicantId?: unknown }).applicantId;
    const applicantId =
      typeof applicantRef === 'string'
        ? applicantRef
        : (applicantRef as { _id?: string } | null | undefined)?._id;
    const userId = this.authService.getCurrentUser()?.id;
    this.isOwnApplication = !!userId && String(applicantId) === String(userId);

    const loadedAwardId =
      typeof app.awardId === 'object' && app.awardId !== null
        ? (app.awardId as any)._id
        : app.awardId;

    this.form.patchValue(
      {
        awardId: this.normalizeAwardId(loadedAwardId) ?? null,
        status: app.status,
      },
      { emitEvent: false },
    );

    const applicant = app.applicantId;
    if (applicant && typeof applicant === 'object') {
      this.applicantAuthor = {
        _id: applicant._id,
        nameAr: applicant.fullName,
        nameEn: applicant.fullName,
      };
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

    const ip = app.internationalPublishing || {};
    this.publishingGroup.patchValue(
      { hIndex: ip.hIndex ?? 0, citations: ip.citations ?? 0 },
      { emitEvent: false },
    );

    this.councilEntries.clear();
    const councilEntries = (app.councilApprovedResearch || []).slice(0, this.MAX_ENTRIES);
    councilEntries.forEach((entry) => {
      this.councilEntries.push(this.buildCouncilEntryGroupFromModel(entry));
    });
    if (this.councilEntries.length === 0) this.councilEntries.push(this.createCouncilEntryGroup());
    this.openCouncilEntries = new Set<number>([0]);

    this.entries.clear();
    const researchEntries = (app.internationalResearchEvaluation || []).slice(0, this.MAX_ENTRIES);
    researchEntries.forEach((entry) => {
      this.entries.push(this.buildEntryGroupFromModel(entry));
    });
    if (this.entries.length === 0) this.entries.push(this.createEntryGroup());
    this.openEntries = new Set<number>([0]);

    this.patchScientificActivity(app.scientificActivity || {});
    this.cdr.markForCheck();
  }

  /** validators مشتركة لأبحاث المجلس والأبحاث الدولية (رجعت للدولية). */
  private entryValidators(field: string) {
    return this.formRules.validators('superiorityHuman', `internationalResearchEvaluation.*.${field}`);
  }

  private councilEntryValidators(field: string) {
    return this.formRules.validators('superiorityHuman', `councilApprovedResearch.*.${field}`);
  }

  isEntryRequired(field: string): boolean {
    const rule = this.formRules.field(
      'superiorityHuman',
      `internationalResearchEvaluation.*.${field}`,
    );
    return !!(rule?.required || rule?.requiredOnSubmit || rule?.minItemsOnSubmit);
  }

  isCouncilEntryRequired(field: string): boolean {
    const rule = this.formRules.field('superiorityHuman', `councilApprovedResearch.*.${field}`);
    return !!(rule?.required || rule?.requiredOnSubmit || rule?.minItemsOnSubmit);
  }

  private isApplicantAuthorValue(author: any): boolean {
    if (author && typeof author === 'object' && author.isApplicant === true) return true;
    const authorId = String(typeof author === 'string' ? author : author?._id || '').trim();
    const applicantId = String(this.applicantAuthor?._id || '').trim();
    return !!authorId && !!applicantId && authorId === applicantId;
  }

  /**
   * @param validatorsFor 'council' | 'international' | 'none'
   *   - council: نستخدم councilEntryValidators
   *   - international: نستخدم entryValidators
   *   - none: بدون validators
   */
  private buildEntryBaseControls(
    entry: any,
    options: {
      conditionalAuthors?: boolean;
      validatorsFor?: 'council' | 'international' | 'none';
    } = {},
  ): Record<string, AbstractControl> {
    const { conditionalAuthors = false, validatorsFor = 'international' } = options;

    const authors = Array.isArray(entry.researchAuthors)
      ? entry.researchAuthors
          .filter((a: any) => !this.isApplicantAuthorValue(a))
          .map((a: any) => (typeof a === 'string' ? a : a._id || ''))
      : [];

    const v = (field: string) => {
      if (validatorsFor === 'none') return undefined;
      return validatorsFor === 'council'
        ? this.councilEntryValidators(field)
        : this.entryValidators(field);
    };

    return {
      _id: this.fb.control(entry._id || null),
      researchTitle: this.fb.control(entry.researchTitle || '', v('researchTitle')),
      researchUrl: this.fb.control(entry.researchUrl || '', v('researchUrl')),
      journalTitle: this.fb.control(entry.journalTitle || '', v('journalTitle')),
      journalUrl: this.fb.control(entry.journalUrl || '', v('journalUrl')),
      journal_ISSN: this.fb.control(entry.journal_ISSN || '', v('journal_ISSN')),
      impactFactor: this.fb.control(entry.impactFactor ?? null, v('impactFactor')),
      pageCountFrom: this.fb.control(entry.pageCountFrom || '', v('pageCountFrom')),
      pageCountTo: this.fb.control(entry.pageCountTo || '', v('pageCountTo')),
      DOIFactor: this.fb.control(entry.DOIFactor || '', v('DOIFactor')),
      publishDate: this.fb.control(toDateInputValue(entry.publishDate), v('publishDate')),
      researchAuthors: this.fb.control(
        authors,
        validatorsFor === 'none'
          ? undefined
          : conditionalAuthors
            ? (control: AbstractControl) => {
                const role = control.parent?.get('researcherRole')?.value;
                const val = control.value;
                if ((role === 'مراسل' || role === 'مشارك') && (!Array.isArray(val) || val.length === 0)) {
                  return { required: true };
                }
                return null;
              }
            : undefined,
      ),
      isSpecialized: this.fb.control(entry.isSpecialized === true),
      isScopusIndexed: this.fb.control(entry.isScopusIndexed === true),
      journalRole: this.fb.control(entry.journalRole || ''),
    };
  }

  /** أبحاث المجلس — عليها validators (council) */
  private buildCouncilEntryGroupFromModel(entry: any): FormGroup {
    return this.fb.group({
      ...this.buildEntryBaseControls(entry, {
        conditionalAuthors: false,
        validatorsFor: 'council',
      }),
      councilRatingBand: this.fb.control(
        (entry.councilRatingBand || '7') as HumanCouncilRatingBand,
        Validators.required,
      ),
    });
  }

  /** الأبحاث الدولية — رجع لها الفاليديشن بالكامل (validatorsFor: international) */
  private buildEntryGroupFromModel(entry: any): FormGroup {
    const researcherRole: HumanResearcherRole =
      (entry.researcherRole as HumanResearcherRole) || 'وحيد';
    // الربع يظهر فقط عند تفعيل «مفهرسة في Scopus»
    const quartile: HumanQuartile | null =
      entry.isScopusIndexed === true
        ? (entry.quartile as HumanQuartile) || 'q1'
        : null;

    const group = this.fb.group({
      ...this.buildEntryBaseControls(entry, {
        conditionalAuthors: true,
        validatorsFor: 'international',
      }),
      quartile: this.fb.control(
        quartile,
        // مطلوب فقط عندما تكون المجلة مفهرسة في Scopus
        (control: AbstractControl) =>
          control.parent?.get('isScopusIndexed')?.value === true && !control.value
            ? { required: true }
            : null,
      ),
      researcherRole: this.fb.control(researcherRole, Validators.required),
      researcherRoles: this.fb.control(
        Array.isArray(entry.researcherRoles) ? [...entry.researcherRoles] : [],
      ),
    });

    // conditional validation: researchAuthors required only for مراسل/مشارك
    const roleCtrl = group.get('researcherRole');
    const authorsCtrl = group.get('researchAuthors');
    roleCtrl?.valueChanges.subscribe(() => {
      authorsCtrl?.updateValueAndValidity({ emitEvent: false });
    });
    authorsCtrl?.updateValueAndValidity({ emitEvent: false });

    // عند إيقاف «مفهرسة في Scopus» يُمسح الربع ويُخفى الحقل
    const scopusCtrl = group.get('isScopusIndexed');
    const quartileCtrl = group.get('quartile');
    scopusCtrl?.valueChanges.subscribe((indexed) => {
      if (indexed !== true) {
        quartileCtrl?.setValue(null, { emitEvent: false });
      }
      quartileCtrl?.updateValueAndValidity({ emitEvent: false });
      this.cdr.markForCheck();
    });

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
    const confirmed = await this.confirmationService.confirm('هل أنت متأكد من حذف هذا البحث؟', {
      title: 'حذف البحث',
      confirmText: 'نعم، احذف',
      cancelText: 'إلغاء',
      tone: 'danger',
    });
    if (!confirmed) return;

    this.entries.removeAt(index);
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
    const confirmed = await this.confirmationService.confirm('هل أنت متأكد من حذف هذا البحث؟', {
      title: 'حذف البحث',
      confirmText: 'نعم، احذف',
      cancelText: 'إلغاء',
      tone: 'danger',
    });
    if (!confirmed) return;

    this.councilEntries.removeAt(index);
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
    setGroup(
      ['awardsGrantsPatents', 'isRegional', 'award', 'active'],
      !!agp.isRegional?.award?.active,
    );
    setGroup(
      ['awardsGrantsPatents', 'isRegional', 'award', 'count'],
      agp.isRegional?.award?.count ?? 0,
    );
    setGroup(
      ['awardsGrantsPatents', 'isRegional', 'grants', 'active'],
      !!agp.isRegional?.grants?.active,
    );
    setGroup(
      ['awardsGrantsPatents', 'isRegional', 'grants', 'count'],
      agp.isRegional?.grants?.count ?? 0,
    );

    setGroup(['awardsGrantsPatents', 'isLocal', 'active'], !!agp.isLocal?.active);
    setGroup(['awardsGrantsPatents', 'isLocal', 'award', 'active'], !!agp.isLocal?.award?.active);
    setGroup(['awardsGrantsPatents', 'isLocal', 'award', 'count'], agp.isLocal?.award?.count ?? 0);

    const sbm = sa.scientificBodyMembership || {};
    setGroup(
      ['scientificBodyMembership', 'isInternational', 'active'],
      !!sbm.isInternational?.active,
    );
    setGroup(['scientificBodyMembership', 'isInternational', 'count'], sbm.isInternational?.count ?? 0);
    setGroup(['scientificBodyMembership', 'isSpecial', 'active'], !!sbm.isSpecial?.active);
    setGroup(['scientificBodyMembership', 'isSpecial', 'count'], sbm.isSpecial?.count ?? 0);
    setGroup(['scientificBodyMembership', 'isLocal', 'active'], !!sbm.isLocal?.active);
    setGroup(['scientificBodyMembership', 'isLocal', 'count'], sbm.isLocal?.count ?? 0);

    const cp = sa.conferenceParticipation || {};
    setGroup(
      ['conferenceParticipation', 'isInternationalConference', 'active'],
      !!cp.isInternationalConference?.active,
    );
    setGroup(
      ['conferenceParticipation', 'isInternationalConference', 'count'],
      cp.isInternationalConference?.count ?? 0,
    );
    setGroup(['conferenceParticipation', 'isLocalConference', 'active'], !!cp.isLocalConference?.active);
    setGroup(
      ['conferenceParticipation', 'isLocalConference', 'count'],
      cp.isLocalConference?.count ?? 0,
    );
    setGroup(
      ['conferenceParticipation', 'isParticipatingConference', 'active'],
      !!cp.isParticipatingConference?.active,
    );
    setGroup(
      ['conferenceParticipation', 'isParticipatingConference', 'count'],
      cp.isParticipatingConference?.count ?? 0,
    );
    setGroup(
      ['conferenceParticipation', 'isInternationalArtsExhibition', 'active'],
      !!cp.isInternationalArtsExhibition?.active,
    );
    setGroup(
      ['conferenceParticipation', 'isInternationalArtsExhibition', 'count'],
      cp.isInternationalArtsExhibition?.count ?? 0,
    );
    setGroup(
      ['conferenceParticipation', 'isLocalArtsExhibition', 'active'],
      !!cp.isLocalArtsExhibition?.active,
    );
    setGroup(
      ['conferenceParticipation', 'isLocalArtsExhibition', 'count'],
      cp.isLocalArtsExhibition?.count ?? 0,
    );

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
        this.communityActivities.push(this.createCommunityActivityGroup(act));
      });
    }

    this.communityActivities.controls.forEach((ctrl) => {
      ctrl.get('title')?.enable({ emitEvent: false });
      ctrl.get('administrativePosition')?.enable({ emitEvent: false });
    });

    this.syncActivityDisabledStates();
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
    if (active.value === true) {
      if (count.disabled) count.enable({ emitEvent: false });
    } else if (!count.disabled) {
      count.disable({ emitEvent: false });
    }
  }

  private wireActivityToggles(): void {
    const visit = (control: AbstractControl): void => {
      if (control instanceof FormGroup) {
        const active = control.get('active');
        const count = control.get('count');
        if (active && count) {
          this.applyActivityCountState(control);
          active.valueChanges.pipe(takeUntil(this.destroy$)).subscribe((isOn) => {
            this.applyActivityCountState(control);
            if (isOn === true && !(Number(count.value) >= 1)) {
              count.setValue(1, { emitEvent: false });
            }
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

          if (!Number.isInteger(countValue) || countValue < 1) {
            errors.push({
              key: countPath,
              path: countPath,
              label: this.formRules.label('superiorityHuman', countPath) || 'عدد النشاط',
              message:
                this.formRules.errorMessage('superiorityHuman', countPath, 'required') ||
                'العدد مطلوب ويجب أن يكون رقمًا صحيحًا أكبر من صفر',
              hint: this.formRules.hint('superiorityHuman', countPath),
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

    this.communityActivities.controls.forEach((ctrl, idx) => {
      const countPath = `scientificActivity.communityActivities.${idx}.count`;
      const countValue = Number(ctrl.get('count')?.value);
      if (!Number.isInteger(countValue) || countValue < 1) {
        errors.push({
          key: countPath,
          path: countPath,
          label: 'عدد الأنشطة المجتمعية',
          message: 'العدد مطلوب ويجب أن يكون رقمًا صحيحًا أكبر من صفر',
          hint: '',
        });
      }
    });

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
    });

    return errors;
  }

  get scientificActivityErrors(): FormFieldError[] {
    return this.activityValidationErrors.filter(
      (e) => !e.path.startsWith('scientificActivity.communityActivities'),
    );
  }

  get administrativeActivityErrors(): FormFieldError[] {
    return this.activityValidationErrors.filter((e) =>
      e.path.startsWith('scientificActivity.communityActivities'),
    );
  }

  activityError(path: string): string {
    if (this.previewMode) return '';
    if (!this.submitAttempted && !this.attemptedGroups.has(this.groupForPath(path))) {
      const ctrl = this.form.get(path);
      if (!ctrl || !(ctrl.touched || ctrl.dirty)) return '';
    }
    return this.activityValidationErrors.find((error) => error.path === path)?.message || '';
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
      this.publishingSubStep = stepPaths.some((p) => p.startsWith('councilApprovedResearch')) ? 1 : 2;
      stepPaths.forEach((p) => {
        const idx = Number(p.split('.')[1]);
        if (!Number.isInteger(idx)) return;
        if (p.startsWith('councilApprovedResearch')) this.openCouncilEntries.add(idx);
        if (p.startsWith('internationalResearchEvaluation')) this.openEntries.add(idx);
      });
    }

    this.cdr.markForCheck();
    this.cdr.detectChanges();
    this.revealFirstField(stepPaths);
  }

  private revealFirstField(paths: string[], attempt = 0): void {
    setTimeout(
      () => {
        const found = paths.map((p) => this.findFieldElement(p)).filter((el): el is HTMLElement => !!el);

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
      },
      attempt === 0 ? 0 : 60,
    );
  }

  private findFieldElement(path: string): HTMLElement | null {
    const parts = path.split('.');
    const last = parts[parts.length - 1];
    const byId = (id: string) => document.getElementById(id);
    const q = (sel: string) => document.querySelector<HTMLElement>(sel);

    if (parts[0] === 'internationalResearchEvaluation') {
      const idx = Number(parts[1]);
      if (!Number.isInteger(idx)) return q('.journals-section');
      const card = byId(`entry-card-${idx}`);
      if (!card) return null;
      return (
        card.querySelector<HTMLElement>(`[formcontrolname="${last}"]`) ??
        card.querySelector<HTMLElement>('.research-card-head') ??
        card
      );
    }

    if (parts[0] === 'councilApprovedResearch') {
      const idx = Number(parts[1]);
      if (!Number.isInteger(idx)) return q('.journals-section');
      const card = byId(`council-card-${idx}`);
      if (!card) return null;
      return (
        card.querySelector<HTMLElement>(`[formcontrolname="${last}"]`) ??
        card.querySelector<HTMLElement>('.research-card-head') ??
        card
      );
    }

    if (parts[0] === 'internationalPublishing') {
      return q(`[formcontrolname="${last}"]`);
    }

    if (parts[0] === 'scientificActivity') {
      if (parts[1] === 'communityActivities') {
        const idx = Number(parts[2]);
        if (Number.isInteger(idx)) {
          if (last === 'administrativePosition') return byId(`adminPos-${idx}`);
          const record = document.querySelectorAll<HTMLElement>('.sa-record')[idx];
          if (record) return record.querySelector<HTMLElement>(`[formcontrolname="${last}"]`);
        }
        return q('.sa-group.full-width');
      }

      if (last === 'count') {
        return q('input[formcontrolname="count"].is-invalid') ?? q('input[formcontrolname="count"]');
      }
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

  /* ============================================================
     saveDraft / submit — معالجة awardId مفقود قبل الاتصال بالباك إند
     ============================================================ */
  async saveDraft(): Promise<void> {
    if (this.saving) return;
    this.dismissError();

    // المدير أو تعديل طلب تم تقديمه (معلّق): حفظ يحافظ على الحالة
    if (this.isManagerEdit || this.isSubmittedEdit) {
      await this.saveManagerEdit();
      return;
    }

    if (!this.hasAwardId) {
      this.errorMessage =
        'لم يتم تحديد الجائزة. افتح الطلب من صفحة الجوائز بالضغط على «تقديم» في الجائزة المتاحة.';
      this.currentStep = 1;
      this.scrollToTop();
      this.cdr.markForCheck();
      return;
    }

    const confirmed = await this.confirmationService.confirmAction('saveDraft');
    if (!confirmed) return;

    this.saving = true;
    this.cdr.markForCheck();
    this.form.patchValue({ status: 'draft' });

    let formData: FormData;
    try {
      formData = this.buildFormData();
    } catch (e: any) {
      this.saving = false;
      this.errorMessage = this.buildFormDataErrorMessage(e);
      this.currentStep = 1;
      this.scrollToTop();
      this.cdr.markForCheck();
      return;
    }

    this.draftService
      .saveDraft(this.kind, this.applicationId, formData)
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.saving = false;
          this.cdr.markForCheck();
        }),
        catchError((err) => {
          this.handleSubmitError(err);
          return of(null);
        }),
      )
      .subscribe((res) => {
        if (!res) return;
        this.applicationId = res.id;
        this.isEditMode = true;
        this.commitProofs();
        this.notificationService.showSuccess('تم حفظ المسودة', 'تم بنجاح');
        this.cdr.markForCheck();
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

    // فحص صريح لمعرّف الجائزة قبل أي تحقق آخر — يمنع وصول طلب بلا awardId للباك إند
    if (!this.hasAwardId) {
      this.errorMessage =
        'لم يتم تحديد الجائزة. افتح الطلب من صفحة الجوائز بالضغط على «تقديم» في الجائزة المتاحة.';
      this.currentStep = 1;
      this.scrollToTop();
      this.cdr.markForCheck();
      return;
    }

    const ruleErrors = [...this.validateHumanForm('submit'), ...this.activityValidationErrors];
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

    let formData: FormData;
    try {
      formData = this.buildFormData();
    } catch (e: any) {
      this.saving = false;
      this.errorMessage = this.buildFormDataErrorMessage(e);
      this.currentStep = 1;
      this.scrollToTop();
      this.cdr.markForCheck();
      return;
    }

    const req =
      this.isEditMode && this.applicationId
        ? this.service.updateApplication({ id: this.applicationId, formData })
        : this.service.createApplication({ formData });

    req
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.saving = false;
          this.cdr.markForCheck();
        }),
        catchError((err) => {
          this.handleSubmitError(err);
          return of(null);
        }),
      )
      .subscribe((res) => {
        if (!res) return;
        this.notificationService.showSuccess('تم تقديم طلب التقديرية بنجاح', 'تم بنجاح');

        // بعد التقديم الناجح، نمسح الجائزة المخزّنة حتى لا تُستخدم لطلب جديد بالخطأ
        this.clearStoredAwardId();

        if (this.isEditMode && this.applicationId) {
          this.router.navigateByUrl(humanDetailsRoute(this.roleArea, this.applicationId));
        } else {
          this.router.navigateByUrl(humanListRoute(this.roleArea));
        }
      });
  }

  private buildFormDataErrorMessage(e: any): string {
    if (e?.message === 'AWARD_ID_MISSING') {
      return 'معرّف الجائزة مفقود. أعد فتح الطلب من صفحة الجوائز.';
    }
    if (e?.message === 'AWARD_ID_INVALID') {
      return 'معرّف الجائزة غير صالح. أعد فتح الطلب من صفحة الجوائز.';
    }
    return 'فشل تجهيز بيانات الطلب، حاول مرة أخرى.';
  }

  private async saveManagerEdit(): Promise<void> {
    if (!this.applicationId) return;

    this.submitAttempted = true;
    const ruleErrors = [...this.validateHumanForm('submit'), ...this.activityValidationErrors];
    if (ruleErrors.length) {
      this.form.markAllAsTouched();
      this.applyRuleErrors(ruleErrors);
      return;
    }

    const confirmed = await this.confirmationService.confirm(
      'سيتم حفظ التعديلات التي أجريتها على هذا الطلب. حالة الطلب لن تتغير.',
      {
        title: 'تأكيد حفظ التعديلات',
        confirmText: 'نعم، احفظ التعديلات',
        cancelText: 'إلغاء',
        tone: 'primary',
      },
    );
    if (!confirmed) return;

    this.saving = true;
    this.cdr.markForCheck();
    this.form.patchValue({ status: this.currentStatus });

    let formData: FormData;
    try {
      formData = this.buildFormData();
    } catch (e: any) {
      this.saving = false;
      this.errorMessage = this.buildFormDataErrorMessage(e);
      this.cdr.markForCheck();
      return;
    }

    this.service
      .updateApplication({ id: this.applicationId, formData })
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.saving = false;
          this.cdr.markForCheck();
        }),
        catchError((err) => {
          this.handleSubmitError(err);
          return of(null);
        }),
      )
      .subscribe((res) => {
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
    if (p.startsWith('councilApprovedResearch') || p.startsWith('internationalResearchEvaluation')) {
      return 2;
    }
    if (p.startsWith('scientificActivity.communityActivities')) return 4;
    if (p.startsWith('scientificActivity')) return 3;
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
     buildFormData — نرمي خطأ لو awardId مفقود/غير صالح بدل ما نبعت ''
     ============================================================ */
  private buildFormData(): FormData {
    const fd = new FormData();
    const raw = this.form.getRawValue();
    const rawAwardId = raw.awardId;
    if (rawAwardId == null || String(rawAwardId).trim() === '') {
      throw new Error('AWARD_ID_MISSING');
    }
    const awardId = this.normalizeAwardId(rawAwardId);
    if (!awardId) {
      throw new Error('AWARD_ID_INVALID');
    }
    fd.append('awardId', awardId);

    fd.append('status', raw.status);

    const skipAuthor = (author: unknown): boolean => this.isApplicantAuthorValue(author);
    appendResearchEntries(fd, this.kind.research.council, this.councilEntries, { skipAuthor });
    appendResearchEntries(fd, this.kind.research.international, this.entries, { skipAuthor });

    this.appendScientificActivityFormData(fd, raw.scientificActivity || {});
    // ⚠️ ملفات الإثبات تُلحق بالـ payload (multipart) — لازم تتضاف بعد باقي الحقول
    this.appendProofFiles(fd);

    return fd;
  }

  private appendScientificActivityFormData(fd: FormData, sa: any): void {
    const base = 'scientificActivity';
    const setBool = (path: string, value: boolean): void => fd.append(path, String(!!value));
    const readPath = (path: string): unknown => {
      const segments = path
        .replace(`${base}`, '')
        .replace(/^\[/, '')
        .replace(/\]$/, '')
        .split('][');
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
    setBool(
      `${base}[scientificBodyMembership][isInternational][active]`,
      sbm.isInternational?.active,
    );
    setNum(
      `${base}[scientificBodyMembership][isInternational][count]`,
      sbm.isInternational?.count ?? 0,
    );
    setBool(`${base}[scientificBodyMembership][isSpecial][active]`, sbm.isSpecial?.active);
    setNum(`${base}[scientificBodyMembership][isSpecial][count]`, sbm.isSpecial?.count ?? 0);
    setBool(`${base}[scientificBodyMembership][isLocal][active]`, sbm.isLocal?.active);
    setNum(`${base}[scientificBodyMembership][isLocal][count]`, sbm.isLocal?.count ?? 0);

    const cp = sa.conferenceParticipation || {};
    setBool(
      `${base}[conferenceParticipation][isInternationalConference][active]`,
      cp.isInternationalConference?.active,
    );
    setNum(
      `${base}[conferenceParticipation][isInternationalConference][count]`,
      cp.isInternationalConference?.count ?? 0,
    );
    setBool(
      `${base}[conferenceParticipation][isLocalConference][active]`,
      cp.isLocalConference?.active,
    );
    setNum(
      `${base}[conferenceParticipation][isLocalConference][count]`,
      cp.isLocalConference?.count ?? 0,
    );
    setBool(
      `${base}[conferenceParticipation][isParticipatingConference][active]`,
      cp.isParticipatingConference?.active,
    );
    setNum(
      `${base}[conferenceParticipation][isParticipatingConference][count]`,
      cp.isParticipatingConference?.count ?? 0,
    );
    setBool(
      `${base}[conferenceParticipation][isInternationalArtsExhibition][active]`,
      cp.isInternationalArtsExhibition?.active,
    );
    setNum(
      `${base}[conferenceParticipation][isInternationalArtsExhibition][count]`,
      cp.isInternationalArtsExhibition?.count ?? 0,
    );
    setBool(
      `${base}[conferenceParticipation][isLocalArtsExhibition][active]`,
      cp.isLocalArtsExhibition?.active,
    );
    setNum(
      `${base}[conferenceParticipation][isLocalArtsExhibition][count]`,
      cp.isLocalArtsExhibition?.count ?? 0,
    );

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

    const publishedWorks = Array.isArray(sa.publishedWorks) ? sa.publishedWorks : [];
    publishedWorks.forEach((w: any, idx: number) => {
      const p = `${base}[publishedWorks][${idx}]`;
      if (w._id) fd.append(`${p}[_id]`, w._id);
      fd.append(`${p}[scope]`, w.scope || '');
      fd.append(`${p}[link]`, w.link || '');
      fd.append(`${p}[publishingHousesName]`, w.publishingHousesName || '');
      fd.append(`${p}[publisherName]`, w.publisherName || '');
      if (w.publishYear !== null && w.publishYear !== undefined && w.publishYear !== '') {
        fd.append(`${p}[publishYear]`, String(w.publishYear));
      }
    });

    // العدد غير ظاهر في الترجمة — دايماً 1 ويُرسل كما هو للباك إند
    const translationWorks = Array.isArray(sa.translationWorks) ? sa.translationWorks : [];
    translationWorks.forEach((t: any, idx: number) => {
      const p = `${base}[translationWorks][${idx}]`;
      if (t._id) fd.append(`${p}[_id]`, t._id);
      fd.append(`${p}[title]`, t.title || '');
      fd.append(`${p}[url]`, t.url || '');
      fd.append(`${p}[count]`, '1');
    });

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

      fd.append(`${p}[count]`, String(row?.count ?? 1));
    });
  }

  /* ============================================================
     ملفات الإثبات
     ------------------------------------------------------------
     - كل ملف يُرسل داخل الـ payload (multipart/form-data) تحت الاسم:
       scientificActivity[<path>][proof]
       مثال: scientificActivity[publishedWorks][0][proof]
     - على الباك إند استخدم multer.any() (أو fields مطابقة) علشان يقبل الأسماء دي.
     - يتم التحقق من النوع والحجم، ومنع تكرار نفس الملف.
     ============================================================ */
  readonly proofAccept = '.pdf,.jpg,.jpeg,.png';
  private readonly MAX_PROOF_SIZE = 10 * 1024 * 1024;
  private readonly ALLOWED_PROOF_EXT = ['pdf', 'jpg', 'jpeg', 'png'];
  private readonly ALLOWED_PROOF_MIME = ['application/pdf', 'image/jpeg', 'image/png'];
  private proofFiles = new Map<string, File[]>();
  private savedProofs = new Map<string, string[]>();

  proofFilesOf(key: string): File[] {
    return this.proofFiles.get(key) ?? [];
  }
  savedProofsOf(key: string): string[] {
    return this.savedProofs.get(key) ?? [];
  }

  private isAllowedProof(file: File): boolean {
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    const extOk = this.ALLOWED_PROOF_EXT.includes(ext);
    const mimeOk = !file.type || this.ALLOWED_PROOF_MIME.includes(file.type);
    return extOk && mimeOk;
  }

  private sameFile(a: File, b: File): boolean {
    return a.name === b.name && a.size === b.size && a.lastModified === b.lastModified;
  }

  onProofSelected(key: string, event: Event): void {
    const input = event.target as HTMLInputElement;
    const picked = Array.from(input.files ?? []);
    input.value = '';
    if (!picked.length) return;

    const wrongType = picked.filter((f) => !this.isAllowedProof(f));
    const typed = picked.filter((f) => this.isAllowedProof(f));
    const tooBig = typed.filter((f) => f.size > this.MAX_PROOF_SIZE);
    const sized = typed.filter((f) => f.size <= this.MAX_PROOF_SIZE);

    const existing = this.proofFilesOf(key);
    const fresh = sized.filter((f) => !existing.some((e) => this.sameFile(e, f)));

    if (wrongType.length) {
      this.errorMessage = `الملف «${wrongType[0].name}» غير مدعوم. المسموح: PDF أو JPG أو PNG.`;
    } else if (tooBig.length) {
      this.errorMessage = `الملف «${tooBig[0].name}» أكبر من 10 ميجابايت.`;
    } else {
      this.errorMessage = '';
    }

    if (fresh.length) this.proofFiles.set(key, [...existing, ...fresh]);
    this.cdr.markForCheck();
  }

  removeProof(key: string, index: number): void {
    const next = this.proofFilesOf(key).filter((_, i) => i !== index);
    if (next.length) this.proofFiles.set(key, next);
    else this.proofFiles.delete(key);
    this.cdr.markForCheck();
  }

  private shiftProofRows(prefix: string, removed: number): void {
    const re = new RegExp(`^${prefix}\\.(\\d+)$`);

    const shift = <T>(map: Map<string, T>): Map<string, T> => {
      const next = new Map<string, T>();
      map.forEach((value, key) => {
        const m = key.match(re);
        if (!m) {
          next.set(key, value);
          return;
        }
        const idx = Number(m[1]);
        if (idx === removed) return;
        next.set(idx > removed ? `${prefix}.${idx - 1}` : key, value);
      });
      return next;
    };

    this.proofFiles = shift(this.proofFiles);
    this.savedProofs = shift(this.savedProofs);
  }

  private commitProofs(): void {
    this.proofFiles.forEach((files, key) => {
      this.savedProofs.set(key, [...this.savedProofsOf(key), ...files.map((f) => f.name)]);
    });
    this.proofFiles.clear();
    this.cdr.markForCheck();
  }

  private proofFieldName(key: string): string {
    return `scientificActivity${key.split('.').map((s) => `[${s}]`).join('')}[proof]`;
  }

  /** هل هذا الـ key لا يزال موجود فعلياً في الفورم (صف لسه موجود / نشاط لسه مفعّل)؟ */
  private isProofKeyLive(key: string): boolean {
    const row = key.match(/^(publishedWorks|translationWorks|communityActivities)\.(\d+)$/);
    if (row) {
      const arr = this.scientificActivityGroup.get(row[1]) as FormArray | null;
      return !!arr && Number(row[2]) < arr.length;
    }
    return this.getSA(`${key}.active`) === true;
  }

  private appendProofFiles(fd: FormData): void {
    this.proofFiles.forEach((files, key) => {
      if (!this.isProofKeyLive(key)) return;
      const field = this.proofFieldName(key);
      files.forEach((file) => {
        if (!this.isAllowedProof(file) || file.size > this.MAX_PROOF_SIZE) return;
        fd.append(field, file, file.name);
      });
    });
  }

  trackByIndex(_: number, item: any): string {
    return item._id || String(_);
  }
}