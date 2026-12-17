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
  FormControl,
  AbstractControl,
} from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Subject, takeUntil, finalize, of, from } from 'rxjs';
import { catchError, switchMap } from 'rxjs/operators';

import { AuthService } from '../../core/services/auth.service';
import { SuperiorityService } from '../services/superiority.service';
import { NotificationService } from '../../core/services/notification.service';
import { ConfirmationService } from '../../core/services/confirmation.service';
import { FileService } from '../../core/services/attachment.service';
import { AttachmentPreviewService } from '../../core/services/attachment-preview.service';
import {
  SuperiorityApplication,
  SuperiorityStatus,
  SuperiorityResearcherRole,
  SuperiorityQuartile,
  createBlankJournalEntry,
  SUPERIORITY_STATUS_LABELS,
  SUPERIORITY_ADMINISTRATIVE_POSITION_PARENT,
} from '../models/superiority.models';
import { FormRulesService } from '../../core/services/form-rules.service';
import { getComponentErrorMessage } from '../../core/utils/error-presentation';
import { parseFieldErrors, errorFieldLabel, dedupeErrorList } from '../../core/utils/field-errors';
import { researchEntriesErrors } from '../../core/award-form/research-requirements';
import { awardKind } from '../../core/award-form/award-kinds.config';
import { AwardKindKey } from '../../core/award-form/award-kinds.config';
import { AwardFieldHints, ScoreHint, awardFieldHints, proofScoreHint } from '../../core/award-form/award-field-hints.config';
import { humanizeValidationMessage } from '../../core/utils/backend-validation-errors';
import { User } from '../../core/models/auth';
import {
  superiorityDetailsRoute, // ✅ أُضيفت للعودة إلى صفحة التفاصيل
  superiorityListRoute,
  SuperiorityRoleArea,
} from '../utils/superiority-routes';
import { FormFieldError } from '../../core/services/form-rules.service';
import { toDateInputValue } from '../../core/utils/date-input';

/** نماذج عرض المراجعة الموحّدة مع القطاع الإنساني (أقسام + بطاقات أبحاث + بلاطات أنشطة). */
interface ReviewIdentityVm {
  name: string;
  initial: string;
  college: string;
  department: string;
  degree: string;
  university: string;
  email: string;
  phone: string;
}

interface ReviewSectionVm {
  id: string;
  formPath: string;
  title: string;
  icon: string;
  count: number;
  step: number;
  subStep: number | null;
  kind: 'research' | 'fields' | 'activities' | 'classification';
}

interface ReviewFieldVm {
  key: string;
  label: string;
  value: string;
  chipText: string;
  ltr: boolean;
  tone: 'gold' | 'plain';
  order: number;
  href: string;
}

interface ReviewPaperVm {
  title: string;
  meta: string[];
  chips: ReviewFieldVm[];
  fields: ReviewFieldVm[];
}

interface ReviewActivityTileVm {
  id: string;
  title: string;
  count: number;
  entries: Array<{ label: string; detail: string; ltr: boolean }>;
}

interface ReviewDetailRow {
  label: string;
  value: string;
  ltr?: boolean;
  missing?: boolean;
}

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
  private readonly fileService = inject(FileService);
  private readonly previewService = inject(AttachmentPreviewService);
  private readonly formRules = inject(FormRulesService);
  /** متاح للـtemplate (تلميحات الحقول). */
  readonly rules = this.formRules;
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly destroy$ = new Subject<void>();

  isEditMode = false;
  applicationId: string | null = null;
  loading = false;
  saving = false;
  errorMessage = '';
  currentStep = 1;

  readonly TOTAL_STEPS = 5;

  get MIN_ENTRIES(): number {
    return this.formRules.minEntries('superiority', 'internationalResearchEvaluation');
  }

  get MAX_ENTRIES(): number {
    return this.formRules.maxEntries('superiority');
  }

  get MAX_FILE_SIZE_MB(): number {
    return this.formRules.maxFileSizeMb;
  }

  get ALLOWED_MIME_TYPES(): string[] {
    return this.formRules.allowedMimeTypes;
  }

  readonly researcherRoles: Array<{ value: SuperiorityResearcherRole; label: string }> = [
    { value: 'first_author', label: 'باحث وحيد' },
    { value: 'corresponding_author', label: 'باحث مراسل' },
    { value: 'other', label: 'باحث مشارك' },
  ];
  readonly quartiles: SuperiorityQuartile[] = ['q1', 'q2', 'q3', 'q4'];

  /** أنواع المؤلفات العلمية — مطابقة لموديل الـbackend (`publishedWorks.scope`). */
  readonly publicationScopes: Array<'international' | 'local' | 'chapter' | 'review'> = [
    'international',
    'local',
    'chapter',
    'review',
  ];

  /** تسميات أنواع المؤلفات العلمية (كتاب دولي / محلي / فصل / مراجعة). */
  readonly publicationScopeLabels: Record<string, string> = {
    international: 'كتاب منشور دولي',
    local: 'كتاب منشور محلي',
    chapter: 'فصل في كتاب',
    review: 'بحث مرجعي (Review)',
  };

  readonly MAX_PUBLISHED_WORKS = 100;

  readonly STEPS = [
    { num: 1, label: 'البيانات الشخصية', icon: 'fa-solid fa-user' },
    { num: 2, label: 'الأبحاث العلمية', icon: 'fa-solid fa-book-open' },
    { num: 3, label: 'النشر الدولي', icon: 'fa-solid fa-chart-line' },
    { num: 4, label: 'النشاط العلمي', icon: 'fa-solid fa-flask' },
    { num: 5, label: 'المراجعة والتقديم', icon: 'fa-solid fa-clipboard-check' },
  ];

  readonly communityActivityOptions: string[] = [];

  /**
   * قائمة الأنشطة المجتمعية للتفوق-عام (ب-6): القائمة المعيارية من الباك
   * (مطابقة لاستمارات التقييم في الصور) بدون النشاط الأب «مناصب إدارية» وبدون
   * أي تكرار — مع تحويل الأسماء القديمة لصيغتها المعيارية.
   */
  get communityActivitiesOptions(): string[] {
    const parent = this.formRules.administrativePositionParent;
    const seen = new Set<string>();
    return this.formRules.communityActivityTitles
      .filter((title) => {
        if (!title || title === parent || title === SUPERIORITY_ADMINISTRATIVE_POSITION_PARENT || seen.has(title)) return false;
        seen.add(title);
        return true;
      });
  }

  get administrativePositionOptions(): string[] {
    return this.formRules.administrativePositions;
  }

  /** أول قيمة نصية: بيتعامل مع النص العادي ومع المصفوفة (طلبات قديمة) من غير ما يقطع النص لحرف واحد. */
  private firstValue(value: unknown): string {
    if (Array.isArray(value)) return String(value[0] ?? '');
    return value == null ? '' : String(value);
  }

  form!: FormGroup;
  newFiles: Record<number, Record<string, File>> = {};
  removedAttachments: Record<number, string[]> = {};
  filePreviews: Record<number, Record<string, { url: string; name: string }>> = {};

  saNewFiles: Record<string, File> = {};
  saExistingFiles: Record<string, string> = {};

  currentUser: User | null = null;
  /** مقدّم الطلب يظهر كـchip ثابت أول المؤلفين (وليس ضمن قيمة الـcontrol) */
  applicantAuthor: { _id?: string; nameAr?: string; nameEn?: string } | null = null;
  readonly roleArea: SuperiorityRoleArea = this.resolveRoleArea();

  get isManagerEdit(): boolean {
    return (
      this.roleArea === 'supervisor' ||
      this.roleArea === 'admin'
    );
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

  /** إقرار المتقدم بصحة البيانات قبل التقديم النهائي. */
  declarationAccepted = false;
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

  /** أخطاء مسار «حفظ التعديلات» نفسه (saveManagerEdit) — بدون أخطاء الإرسال الإضافية. */
  private saveEditErrors(): FormFieldError[] {
    return [...this.formRules.validateForm('superiority', this.form), ...this.activityValidationErrors];
  }

  /** زر «حفظ التعديلات»: يتفعّل فقط عندما يقبل مسار الحفظ نفس التحقق (+ الإقرار للمتقدم). */
  get canSaveEdit(): boolean {
    if (this.previewMode || this.saving) return false;
    if (!this.isManagerEdit && !this.declarationAccepted) return false;
    return this.saveEditErrors().length === 0;
  }

  /**
   * زر «حفظ المسودة/الحفظ»: لا يتفعّل إلا باستكمال جميع البيانات المطلوبة
   * (نفس تحقق التقديم كاملاً) + تفعيل إقرار المتقدم بصحة البيانات.
   */
  get canSaveDraft(): boolean {
    return !this.previewMode && !this.saving && this.hasAwardId;
  }

  get canSubmitFinal(): boolean {
    if (this.previewMode || this.saving) return false;
    if (!this.isManagerEdit && !this.declarationAccepted) return false;
    if (this.researchExtraErrors().length > 0) return false;
    return this.saveEditErrors().length === 0;
  }

  summaryErrors: FormFieldError[] = [];

  private resolveRoleArea(): SuperiorityRoleArea {
    const area = this.route.snapshot.data?.['roleArea'];
    if (
      area === 'judge' ||
      area === 'supervisor' ||
      area === 'admin' ||
      area === 'applicant'
    ) {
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
    // أي تعديل على بيانات الطلب بعد تفعيل إقرار صفحة المراجعة يُبطل الإقرار، فيلزم إعادة التأكيد على البيانات المعدّلة.
    this.form.valueChanges.subscribe(() => {
      this.declarationAccepted = false;
    });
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
  }

  private buildForm(): void {
    this.form = this.fb.group({
      awardId: [null, this.formRules.validators('superiority', 'awardId')],
      status: ['draft', this.formRules.validators('superiority', 'status')],

      personalData: this.fb.group({
        fullName: [''],
        email: [''],
        scientificDegree: [''],
        phoneNumber: [''],
        university: [''],
        college: [''],
        department: [''],
      }),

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
        isOrganizing: this.fb.group({ active: [false], count: [0] }),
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
      }),
      publishedWorks: this.fb.array([]),
      communityActivities: this.fb.array([]),
      administrativePositions: this.fb.array([]),
    });
  }

  private createCommunityActivityGroup(): FormGroup {
    return this.fb.group({
      title: [''],
      count: [1],
    });
  }

  private createAdministrativePositionGroup(value: any = {}): FormGroup {
    const title = this.firstValue(value.title);
    return this.fb.group({
      title: [title],
    });
  }

  get communityActivities(): FormArray {
    return this.form.get('scientificActivity.communityActivities') as FormArray;
  }

  get administrativePositions(): FormArray {
    return this.form.get('scientificActivity.administrativePositions') as FormArray;
  }

  addCommunityActivity(): void {
    this.communityActivities.push(this.createCommunityActivityGroup());
    this.cdr.markForCheck();
  }

  addAdministrativePosition(): void {
    this.administrativePositions.push(this.createAdministrativePositionGroup());
    this.cdr.markForCheck();
  }

  removeAdministrativePosition(index: number): void {
    if (index < 0 || index >= this.administrativePositions.length) return;
    this.administrativePositions.removeAt(index);
    this.cdr.markForCheck();
  }

  removeCommunityActivity(index: number): void {
    if (index >= 0 && index < this.communityActivities.length) {
      this.communityActivities.removeAt(index);
      this.cdr.markForCheck();
    }
  }

  // ── المؤلفات العلمية (publishedWorks) ──────────────────────────────
  get publishedWorks(): FormArray {
    return this.form.get('scientificActivity.publishedWorks') as FormArray;
  }

  private createPublishedWorkGroup(work?: any): FormGroup {
    return this.fb.group({
      _id: [work?._id || null],
      scope: [work?.scope || ''],
      link: [work?.link || ''],
      publishingHousesName: [work?.publishingHousesName || ''],
      publisherName: [work?.publisherName || ''],
      publishYear: [work?.publishYear ?? null],
    });
  }

  addPublishedWork(): void {
    if (this.publishedWorks.length >= this.MAX_PUBLISHED_WORKS) return;
    this.publishedWorks.push(this.createPublishedWorkGroup());
    this.cdr.markForCheck();
  }

  async removePublishedWork(index: number): Promise<void> {
    if (index < 0 || index >= this.publishedWorks.length) return;

    const confirmed = await this.confirmationService.confirm(
      'هل تريد حذف هذا المؤلف العلمي؟',
      {
        title: 'حذف مؤلف علمي',
        confirmText: 'نعم، احذف',
        cancelText: 'إلغاء',
        tone: 'danger',
      },
    );
    if (!confirmed) return;

    this.clearSAFile(`scientificActivity.publishedWorks.${index}`);
    this.publishedWorks.removeAt(index);
    this.cdr.markForCheck();
  }

  publicationScopeLabel(value: unknown): string {
    const scope = String(value || '');
    return this.publicationScopeLabels[scope] || '—';
  }

  hasAnyActivity(): boolean {
    const sa = this.scientificActivityGroup.value;
    if (this.communityActivities.length > 0) return true;
    if (this.publishedWorks.length > 0) return true;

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

  get entries(): FormArray {
    return this.form.get('internationalResearchEvaluation') as FormArray;
  }

  getEntryGroup(index: number): FormGroup {
    return this.entries.at(index) as FormGroup;
  }

  // ====== طيّ/فتح كروت الأبحاث ======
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
    return (
      this.entries.length > 0 && this.openEntries.size === this.entries.length
    );
  }

  getEntrySummary(i: number): string {
    const g = this.getEntryGroup(i);
    const title = String(g.get('researchTitle')?.value || '').trim();
    const journal = String(g.get('journalTitle')?.value || '').trim();
    if (title && journal) return `${title} — ${journal}`;
    if (title) return title;
    if (journal) return journal;
    return 'لم يتم إدخال بيانات البحث بعد';
  }

  private static readonly ENTRY_REQUIRED_FIELDS = [
    'researchTitle',
    'researchUrl',
    'journalTitle',
    'journalUrl',
    'journal_ISSN',
    'quartile',
    'researcherRole',
    'publishDate',
    'DOIFactor',
    'impactFactor',
    'pageCountFrom',
    'pageCountTo',
  ];

  getEntryStatus(i: number): 'empty' | 'partial' | 'complete' {
    const g = this.getEntryGroup(i);
    const filled = SuperiorityApplicationFormComponent.ENTRY_REQUIRED_FIELDS.filter(
      (name) => {
        const v = g.get(name)?.value;
        return v !== null && v !== undefined && String(v).trim() !== '';
      },
    ).length;
    if (filled === 0) return 'empty';
    return filled === SuperiorityApplicationFormComponent.ENTRY_REQUIRED_FIELDS.length
      ? 'complete'
      : 'partial';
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

  // ═══════ طبقة توافق: أسماء يقرأها القالب المشترك ═══════

  /** عناصر نشاط علمي بسيطة (مفتاح/عدد) بنفس شكل استمارة الجائزة. */
  readonly awardKindKey: AwardKindKey = 'superiority';
  readonly fieldHints: AwardFieldHints = awardFieldHints(this.awardKindKey);

  /** إرشاد درجات كاتيجوري نشاط (يُعرض بجانب عنوان الكاتيجوري وكل بند). */
  catHint(key: string): ScoreHint | undefined {
    return this.fieldHints.byCategory[key];
  }

  /** إرشاد زر رفع الإثبات حسب مفتاح ملفه في الاستمارة. */
  proofHint(key: string): ScoreHint {
    return proofScoreHint(this.awardKindKey, key);
  }

  readonly activityGroups: Array<{
    key: string;
    icon: string;
    title: string;
    items: Array<{ path: string; label: string }>;
  }> = [
    {
      key: 'scientificBodyMembership',
      icon: 'fa-solid fa-id-badge',
      title: 'الانضمام لهيئات النشر العلمية أو عضوية الجمعيات العلمية الدولية المتخصصة',
      items: [
        { path: 'scientificBodyMembership.isInternational', label: 'هيئة نشر دولية' },
        { path: 'scientificBodyMembership.isSpecial', label: 'جمعية علمية متخصصة' },
        { path: 'scientificBodyMembership.isLocal', label: 'هيئة نشر محلية' },
      ],
    },
    {
      key: 'conferenceParticipation',
      icon: 'fa-solid fa-users',
      title: 'المشاركة في المؤتمرات الدولية أو ورش العمل',
      items: [
        { path: 'conferenceParticipation.isInternationalConference', label: 'مؤتمر دولي' },
        { path: 'conferenceParticipation.isLocalConference', label: 'مؤتمر محلي' },
        { path: 'conferenceParticipation.isOrganizing', label: 'تنظيم مؤتمر أو ورشة أو رئاسة جلسات' },
      ],
    },
    {
      key: 'thesisSupervision',
      icon: 'fa-solid fa-graduation-cap',
      title: 'الإشراف على الرسائل العلمية',
      items: [
        { path: 'thesisSupervision.isSupervised', label: 'الإشراف على رسائل علمية' },
      ],
    },
    {
      key: 'reviewActivities',
      icon: 'fa-solid fa-scale-balanced',
      title: 'أعمال التحكيم العلمي',
      items: [
        { path: 'reviewActivities.isInternational', label: 'التحكيم في مجلات علمية' },
        { path: 'reviewActivities.isThesis', label: 'التحكيم في رسائل علمية' },
        { path: 'reviewActivities.isBook', label: 'التحكيم في كتب' },
      ],
    },
    {
      key: 'fundedResearch',
      icon: 'fa-solid fa-sack-dollar',
      title: 'المشروعات البحثية الممولة',
      items: [
        { path: 'fundedResearch.isMain', label: 'باحث رئيسي' },
        { path: 'fundedResearch.isParticipant', label: 'باحث مشارك' },
        { path: 'fundedResearch.isCenterOrLab', label: 'إنشاء مركز أو معمل بحثي' },
      ],
    },
  ];

  /** نطاقات الجوائز والمنح والبراءات. */
  readonly awardScopes: Array<{
    key: string;
    label: string;
    items: Array<{ key: string; label: string }>;
  }> = [
    {
      key: 'isGlobal',
      label: 'دولية',
      items: [
        { key: 'award', label: 'جوائز' },
        { key: 'grants', label: 'منح' },
        { key: 'patents', label: 'براءات اختراع' },
      ],
    },
    {
      key: 'isRegional',
      label: 'إقليمية',
      items: [
        { key: 'award', label: 'جوائز' },
        { key: 'grants', label: 'منح' },
      ],
    },
    {
      key: 'isLocal',
      label: 'محلية',
      items: [{ key: 'award', label: 'جوائز' }],
    },
  ];

  /** لا يوجد رفع مرفقات للأبحاث في استمارة التفوق. */
  readonly researchFileCategories: string[] = [];
  readonly researchFileLabels: Record<string, string> = {};

  /** عنصر تحكم داخل scientificActivity بالمسار. */
  saCtl(path: string): FormControl {
    return this.controlForPath('scientificActivity.' + path) as FormControl;
  }

  /** عنصر تحكم مباشر (للاستخدام مع formControlName عبر saCtl). */
  saControl(path: string): FormControl | null {
    return this.controlForPath('scientificActivity.' + path) as FormControl | null;
  }

  // ── صفحة الجوائز والإنجازات: بحث وفلترة وحالة البنود (نفس شكل باقي الاستمارات) ──

  awardSearch = '';
  awardFilter: 'all' | 'missing' | 'active' = 'all';
  private catOverrides = new Map<string, boolean>();

  /** سجل بنود النشاط القابلة للتفعيل: المسار النسبي + الاسم + الكاتيجوري. */
  private readonly awardRows: { rel: string; label: string; cat: string }[] = [
    ...this.awardScopes.flatMap((s) =>
      s.items.map((i) => ({
        rel: `awardsGrantsPatents.${s.key}.${i.key}`,
        label: i.label,
        cat: 'awardsGrantsPatents',
      })),
    ),
    ...this.activityGroups.flatMap((g) =>
      g.items.map((i) => ({ rel: i.path, label: i.label, cat: g.key })),
    ),
  ];

  private hasEvidence(path: string): boolean {
    return !!(this.saNewFiles[path] || this.saExistingFiles[path]);
  }

  /** حالة البند: معطّل / ناقص إثبات / مكتمل. */
  rowState(rel: string): 'off' | 'missing' | 'completed' {
    if (this.getSA(`${rel}.active`) !== true) return 'off';
    return this.hasEvidence(`scientificActivity.${rel}`) ? 'completed' : 'missing';
  }

  rowsOfCat(cat: string): { rel: string; label: string }[] {
    return this.awardRows.filter((r) => r.cat === cat);
  }

  allCatKeys(): string[] {
    return ['awardsGrantsPatents', ...this.activityGroups.map((g) => g.key)];
  }

  catTitle(key: string): string {
    if (key === 'awardsGrantsPatents') return 'الجوائز والمنح وبراءات الاختراع';
    return this.activityGroups.find((g) => g.key === key)?.title || '';
  }

  scopeRowRel(scope: { key: string }, item: { key: string }): string {
    return `awardsGrantsPatents.${scope.key}.${item.key}`;
  }

  rowMatches(rel: string, label: string, catTitle: string): boolean {
    const q = this.awardSearch.trim();
    if (q && !label.includes(q) && !catTitle.includes(q)) return false;
    const state = this.rowState(rel);
    if (this.awardFilter === 'missing') return state === 'missing';
    if (this.awardFilter === 'active') return state !== 'off';
    return true;
  }

  scopeHasMatch(scope: { key: string; items: { key: string; label: string }[] }): boolean {
    const title = this.catTitle('awardsGrantsPatents');
    return scope.items.some((item) =>
      this.rowMatches(this.scopeRowRel(scope, item), item.label, title),
    );
  }

  catMatches(key: string): boolean {
    const title = this.catTitle(key);
    return this.rowsOfCat(key).some((r) => this.rowMatches(r.rel, r.label, title));
  }

  anyCatMatches(): boolean {
    return this.allCatKeys().some((key) => this.catMatches(key));
  }

  get awardSearchActive(): boolean {
    return this.awardSearch.trim().length > 0 || this.awardFilter !== 'all';
  }

  onAwardSearch(event: Event): void {
    this.awardSearch = (event.target as HTMLInputElement).value;
    this.cdr.markForCheck();
  }

  setAwardFilter(filter: 'all' | 'missing' | 'active'): void {
    this.awardFilter = filter;
    this.cdr.markForCheck();
  }

  /** عدد البنود المطابقة لفلتر معيّن (لعدّاد الـpills). */
  filterCount(filter: 'all' | 'missing' | 'active'): number {
    if (filter === 'all') return this.awardStats().total;
    let count = 0;
    for (const row of this.awardRows) {
      const state = this.rowState(row.rel);
      if (filter === 'missing' && state === 'missing') count++;
      if (filter === 'active' && state !== 'off') count++;
    }
    return count;
  }

  catActiveCount(key: string): number {
    return this.rowsOfCat(key).filter((r) => this.rowState(r.rel) !== 'off').length;
  }

  catMissingCount(key: string): number {
    return this.rowsOfCat(key).filter((r) => this.rowState(r.rel) === 'missing').length;
  }

  catRowsTotal(key: string): number {
    return this.rowsOfCat(key).length;
  }

  catStatusLabel(key: string): string {
    if (this.catActiveCount(key) === 0) return 'لا شيء مفعّل';
    const missing = this.catMissingCount(key);
    return missing > 0 ? `${missing} ناقص` : 'مكتملة';
  }

  catStatusClass(key: string): string {
    if (this.catActiveCount(key) === 0) return 'is-gray';
    return this.catMissingCount(key) > 0 ? 'is-amber' : 'is-green';
  }

  catHasActive(key: string): boolean {
    return this.catActiveCount(key) > 0;
  }

  /** الكاتيجوري: مفتوحة افتراضيًا لو فيها بند مفعّل، أو دايمًا أثناء البحث/الفلترة. */
  isCatExpanded(key: string): boolean {
    if (this.awardSearchActive) return true;
    if (this.catOverrides.has(key)) return this.catOverrides.get(key) === true;
    return this.catHasActive(key);
  }

  toggleCat(key: string): void {
    this.catOverrides.set(key, !this.isCatExpanded(key));
    this.cdr.markForCheck();
  }

  /** ملخص تعبئة بنود النشاط العلمي: المفعّل ناقص الإثبات = missing. */
  awardStats(): { active: number; total: number; completed: number; missing: number } {
    let active = 0;
    let completed = 0;
    let total = 0;

    for (const row of this.awardRows) {
      total++;
      const state = this.rowState(row.rel);
      if (state !== 'off') active++;
      if (state === 'completed') completed++;
    }

    const arrayEntries: [number, (i: number) => string][] = [
      [this.publishedWorks.length, (i) => `scientificActivity.publishedWorks.${i}`],
      [this.communityActivities.length, (i) => `scientificActivity.communityActivities.${i}`],
      [this.administrativePositions.length, (i) => `scientificActivity.administrativePositions.${i}`],
    ];
    for (const [length, pathOf] of arrayEntries) {
      for (let i = 0; i < length; i++) {
        total++;
        active++;
        if (this.hasEvidence(pathOf(i))) completed++;
      }
    }

    return { active, total, completed, missing: active - completed };
  }

  private allActivityFields(): Array<{ path: string }> {
    return this.awardRows.map((r) => ({ path: `${r.rel}.active` }));
  }

  /** بادج نوع المرفق: PDF أو IMG. */
  proofBadge(path: string): 'PDF' | 'IMG' {
    return this.saIsImage(path) ? 'IMG' : 'PDF';
  }

  /** هل الإثبات مطلوب على هذا المسار؟ */
  proofRequired(path: string): boolean {
    if (path === 'internationalPublishing') {
      const { hIndex, citations } = this.publishingGroup.value;
      return Number(hIndex) > 0 || Number(citations) > 0;
    }
    const rel = path.replace(/^scientificActivity\./, '');
    if (
      rel.startsWith('publishedWorks.') ||
      rel.startsWith('communityActivities.') ||
      rel.startsWith('administrativePositions.')
    ) {
      return true;
    }
    return this.getSA(`${rel}.active`) === true;
  }

  uploadError(path: string): string {
    return this.backendError('scientificActivity.' + path) || '';
  }

  /** زر الرجوع خطوة واحدة. */
  goBack(): void {
    this.prevStep();
  }

  /** الحد الأقصى لعدد أي بند نشاط (حسب سقف درجاته). */
  countMaxFor(path: string): number | null {
    if (path.startsWith('awardsGrantsPatents.')) return 12;
    if (path.startsWith('scientificBodyMembership.')) return 8;
    if (path.startsWith('conferenceParticipation.')) return 8;
    if (path.startsWith('thesisSupervision.')) return 12;
    if (path.startsWith('reviewActivities.')) return 6;
    if (path.startsWith('fundedResearch.')) return 12;
    return null;
  }

  /** زيادة/تقليل عدّاد بند نشاط داخل scientificActivity. */
  stepCount(path: string, delta: number): void {
    const ctrl = this.saControl(path + '.count');
    if (!ctrl) return;
    const max = this.countMaxFor(path);
    const min = this.getSA(path + '.active') === true ? 1 : 0;
    const next = Math.min(
      max ?? Number.POSITIVE_INFINITY,
      Math.max(min, Number(ctrl.value || 0) + delta),
    );
    ctrl.setValue(next);
    ctrl.markAsDirty();
  }

  get isDirty(): boolean {
    return !!this.form?.dirty;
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

    // وضع المعاينة: تنقل حر بلا تحقق.
    if (this.previewMode) {
      this.moveToStep(step);
      return;
    }

    // الانتقال للأمام عبر الـstepper: يجب أن تكون الخطوات السابقة صحيحة.
    if (step > this.currentStep) {
      for (let s = 1; s < step; s++) {
        if (!this.validateStep(s)) return;
      }
    }

    this.moveToStep(step);
  }

  nextStep(): void {
    if (this.currentStep >= this.TOTAL_STEPS) return;

    // «التالي» يتحقق من الخطوة الحالية فقط.
    if (!this.previewMode && !this.validateStep(this.currentStep)) {
      this.cdr.markForCheck();
      return;
    }

    this.moveToStep(this.currentStep + 1);
  }

  prevStep(): void {
    if (this.currentStep > 1) this.moveToStep(this.currentStep - 1);
  }

  private moveToStep(step: number): void {
    this.currentStep = step;
    this.scrollToTop();
    this.cdr.markForCheck();
  }

  private validateStep(step: number): boolean {
    const errors = [
      ...this.formRules.validateForm('superiority', this.form),
      ...this.researchExtraErrors(),
    ].filter((err) => this.stepForPath(err.path) === step);

    if (step === 4) {
      errors.push(...this.activityValidationErrors);
    }

    if (!errors.length) return true;

    this.markStepTouched(step);
    this.applyRuleErrors(errors);
    return false;
  }

  /** المؤلفون (حسب الدور) وملف إثبات بطاقة البحث — فحص مشترك لكل الجوائز. */
  private researchExtraErrors(): FormFieldError[] {
    return researchEntriesErrors(
      this.entries,
      awardKind('superiority').research.international,
      { hasProof: (index) => !!(this.filePreviews[index]?.['file'] || this.newFiles[index]?.['file']) },
    ).filter(
      (error) =>
        error.path.endsWith('researchAuthors') || error.path.endsWith('attachments.file'),
    );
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
        break;
      case 3:
        this.publishingGroup.markAllAsTouched();
        break;
      case 4:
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
    return this.formRules
      .validateForm('superiority', this.form)
      .find((err) => err.path === path);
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
    ).subscribe((app: SuperiorityApplication | null) => {
      if (!app) return;
      this.patchApplication(app);
    });
  }

  private patchApplication(app: SuperiorityApplication): void {
    this.currentStatus = app.status;

    // هل المستخدم الحالي هو صاحب الطلب؟ (المحكّم ممكن يكون متقدمًا أيضًا)
    const applicantRef = (app as unknown as { applicantId?: unknown }).applicantId;
    const applicantId =
      typeof applicantRef === 'string'
        ? applicantRef
        : (applicantRef as { _id?: string } | null | undefined)?._id;
    const userId = this.authService.getCurrentUser()?.id;
    this.isOwnApplication = !!userId && String(applicantId) === String(userId);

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

    const ip: any = app.internationalPublishing || {};
    this.publishingGroup.patchValue(
      {
        hIndex: ip.hIndex ?? 0,
        citations: ip.citations ?? 0,
      },
      { emitEvent: false },
    );
    if (typeof ip.file === 'string' && ip.file) {
      this.saExistingFiles['internationalPublishing'] = ip.file;
    }

    this.entries.clear();
    const researchEntries = (app.internationalResearchEvaluation || []).slice(0, this.MAX_ENTRIES);
    researchEntries.forEach((entry) => this.entries.push(this.buildEntryGroupFromModel(entry)));
    if (this.entries.length === 0) this.entries.push(this.createEntryGroup());
    this.openEntries = new Set<number>([0]);
    this.restoreResearchAttachments(app.attachments || []);

    this.patchScientificActivity(app.scientificActivity || {});
    this.cdr.markForCheck();
  }

  /** استعادة مرفقات الأبحاث الموجودة عند فتح الطلب للتعديل. */
  private restoreResearchAttachments(attachments: any[]): void {
    attachments.forEach((att) => {
      if (!att || att.kind !== 'research') return;
      const idx = Number(att.entryIndex);
      if (!Number.isInteger(idx) || idx < 0 || idx >= this.entries.length) return;
      const category = String(att.category || 'other');
      this.filePreviews[idx] = this.filePreviews[idx] || {};
      this.filePreviews[idx][category] = {
        url: att.url,
        name: att.originalName || category,
      };
    });
  }

  private entryValidators(field: string) {
    return this.formRules.validators(
      'superiority',
      `internationalResearchEvaluation.*.${field}`,
    );
  }

  isEntryRequired(field: string): boolean {
    const rule = this.formRules.field(
      'superiority',
      `internationalResearchEvaluation.*.${field}`,
    );
    return !!(rule?.required || rule?.requiredOnSubmit || rule?.minItemsOnSubmit);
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

  private buildEntryGroupFromModel(entry: any): FormGroup {
    const group = this.fb.group({
      _id: [entry._id || null],
      researchTitle: [entry.researchTitle || '', this.entryValidators('researchTitle')],
      researchUrl: [entry.researchUrl || '', this.entryValidators('researchUrl')],
      journalTitle: [entry.journalTitle || '', this.entryValidators('journalTitle')],
      journalUrl: [entry.journalUrl || '', this.entryValidators('journalUrl')],
      journal_ISSN: [entry.journal_ISSN || '', this.entryValidators('journal_ISSN')],
      quartile: [entry.quartile || '', this.entryValidators('quartile')],
      researcherRole: [entry.researcherRole || '', this.entryValidators('researcherRole')],
      isWosIndexed: [entry.isWosIndexed ?? false, this.entryValidators('isWosIndexed')],
      impactFactor: [entry.impactFactor ?? null, this.entryValidators('impactFactor')],
      pageCountFrom: [entry.pageCountFrom || '', this.entryValidators('pageCountFrom')],
      pageCountTo: [entry.pageCountTo || '', this.entryValidators('pageCountTo')],
      DOIFactor: [entry.DOIFactor || '', this.entryValidators('DOIFactor')],
      // ✅ تعيد الخلفية ISO-8601 ("2026-09-30T00:00:00.000Z") — نحوّله
      //    إلى "YYYY-MM-DD" بحيث يعرضه `<input type="date">` بشكل صحيح.
      publishDate: [toDateInputValue(entry.publishDate), this.entryValidators('publishDate')],
    });
    // الربع مرتبط بتصنيف WoS: عند إيقاف التصنيف يُمسح الربع ويُخفى حقله
    // فلا تُرسل قيمة ربع لبحث غير مصنف.
    const wosCtrl = group.get('isWosIndexed');
    const quartileCtrl = group.get('quartile');
    wosCtrl?.valueChanges.subscribe((indexed) => {
      if (indexed !== true) quartileCtrl?.setValue('', { emitEvent: false });
      quartileCtrl?.updateValueAndValidity({ emitEvent: false });
      this.cdr.markForCheck();
    });
    if (wosCtrl?.value !== true) quartileCtrl?.setValue('', { emitEvent: false });

    return group;
  }

  private createEntryGroup(): FormGroup {
    return this.buildEntryGroupFromModel(createBlankJournalEntry());
  }

  addEntry(): void {
    if (this.entries.length >= this.MAX_ENTRIES) return;
    this.entries.push(this.createEntryGroup());
    this.openEntries.add(this.entries.length - 1);
    this.errorMessage = '';
    this.cdr.markForCheck();
  }

  async removeEntry(index: number): Promise<void> {
    if (this.entries.length <= this.MIN_ENTRIES) return;

    const confirmed = await this.confirmationService.confirm(
      'هل أنت متأكد من حذف هذا البحث وكل مرفقاته؟',
      {
        title: 'حذف البحث',
        confirmText: 'نعم، احذف',
        cancelText: 'إلغاء',
        tone: 'danger',
      },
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

  private patchScientificActivity(sa: any): void {
    if (!sa || typeof sa !== 'object') return;

    const setGroup = (path: string[], value: any): void => {
      let ctrl: AbstractControl | null = this.scientificActivityGroup;
      for (const p of path) { ctrl = ctrl ? ctrl.get(p) : null; }
      if (ctrl) ctrl.patchValue(value, { emitEvent: false });
    };

    const agp = sa.awardsGrantsPatents || {};
    if (Array.isArray(agp)) {
      // مسودات قديمة: مصفوفة عناصر {scope, kind, file} بعناوين عربية.
      const scopeKeyOf = (scope: unknown): string => {
        const s = String(scope || '');
        if (s.includes('إقليم')) return 'isRegional';
        if (s.includes('محل')) return 'isLocal';
        return 'isGlobal';
      };
      const kindKeyOf = (kind: unknown): string => {
        const k = String(kind || '');
        if (k.includes('منح')) return 'grants';
        if (k.includes('براء')) return 'patents';
        return 'award';
      };
      const counts = new Map<string, number>();
      for (const entry of agp) {
        if (!entry || typeof entry !== 'object') continue;
        const scope = scopeKeyOf(entry.scope);
        const kind = kindKeyOf(entry.kind);
        const rel = `awardsGrantsPatents.${scope}.${kind}`;
        const n = Number(entry.count);
        counts.set(rel, (counts.get(rel) ?? 0) + (Number.isFinite(n) && n > 0 ? n : 1));
        setGroup(['awardsGrantsPatents', scope, 'active'], true);
        if (typeof entry.file === 'string' && entry.file) {
          const path = `scientificActivity.${rel}`;
          if (!this.saExistingFiles[path]) this.saExistingFiles[path] = entry.file;
        }
      }
      counts.forEach((count, rel) => {
        setGroup([...rel.split('.'), 'active'], true);
        setGroup([...rel.split('.'), 'count'], count);
      });
    } else {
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
    }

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
    setGroup(['conferenceParticipation', 'isOrganizing', 'active'], !!cp.isOrganizing?.active);
    setGroup(['conferenceParticipation', 'isOrganizing', 'count'], cp.isOrganizing?.count ?? 0);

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

    this.publishedWorks.clear();
    if (Array.isArray(sa.publishedWorks)) {
      sa.publishedWorks.forEach((work: any) => {
        this.publishedWorks.push(this.createPublishedWorkGroup(work));
      });
    }

    this.communityActivities.clear();
    if (Array.isArray(sa.communityActivities)) {
      sa.communityActivities.forEach((act: any) => {
        const title = String(this.firstValue(act.title) ?? '').trim();
        const group = this.createCommunityActivityGroup();
        group.patchValue({ title, count: act.count ?? 1 });
        this.communityActivities.push(group);
      });
    }

    this.administrativePositions.clear();
    if (Array.isArray(sa.administrativePositions)) {
      sa.administrativePositions.forEach((position: any) =>
        this.administrativePositions.push(this.createAdministrativePositionGroup(position)),
      );
    }
    this.communityActivities.controls.forEach(ctrl => {
      ctrl.get('title')?.enable({ emitEvent: false });
    });

    this.harvestSaFiles(sa, 'scientificActivity');
    this.syncActivityDisabledStates();
  }

  private harvestSaFiles(node: any, path: string): void {
    if (!node || typeof node !== 'object') return;
    // awardsGrantsPatents كمصفوفة (مسودات قديمة) تُعالج في patchScientificActivity
    // بمساراتها الصحيحة — الحصاد العام هنا كان يخزّن مسارات رقمية وهمية.
    if (path === 'scientificActivity.awardsGrantsPatents' && Array.isArray(node)) return;
    if (Array.isArray(node)) {
      node.forEach((item, idx) => this.harvestSaFiles(item, `${path}.${idx}`));
      return;
    }
    const candidates = [(node as any).file];
    const proof = candidates.find((value) => typeof value === 'string' && value);
    if (proof) this.saExistingFiles[path] = proof;

    for (const [key, value] of Object.entries(node)) {
      if (key === '_id' || key === 'file' || key === 'image') continue;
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

  /** اسم الملف المعروض: اسم الملف الجديد أو المستخرج من رابط الملف المحفوظ. */
  saFileName(path: string): string {
    const name = this.saNewFiles[path]?.name;
    if (name) return name;
    const url = this.saExistingFiles[path] || '';
    if (!url || url.startsWith('blob:')) return name || 'عرض الإثبات';
    try {
      const clean = url.split('?')[0].split('#')[0];
      return decodeURIComponent(clean.substring(clean.lastIndexOf('/') + 1)) || 'عرض الإثبات';
    } catch {
      return 'عرض الإثبات';
    }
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
    if (path.startsWith('internationalPublishing')) return false;
    const rel = path.replace(/^scientificActivity\./, '');
    if (rel.startsWith('communityActivities.')) return false;
    if (rel.startsWith('administrativePositions.')) return false;
    if (rel.startsWith('publishedWorks.')) return false;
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
              label: this.formRules.label('superiority', countPath) || 'عدد النشاط',
              message: this.formRules.errorMessage('superiority', countPath, 'required') || 'العدد مطلوب ويجب أن يكون أكبر من صفر',
              hint: this.formRules.hint('superiority', countPath),
            });
          }

          if (!this.activityHasEvidence(apiPath)) {
            const filePath = `${apiPath}.file`;
            errors.push({
              key: filePath,
              path: filePath,
              label: this.formRules.label('superiority', filePath) || 'ملف الإثبات',
              message: this.formRules.errorMessage('superiority', filePath, 'required') || 'ملف الإثبات مطلوب',
              hint: this.formRules.hint('superiority', filePath),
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
        control.controls.forEach((child, index) =>
          visit(child, [...path, String(index)]),
        );
      }
    };

    visit(this.scientificActivityGroup, []);

    // ✅ المؤلفات العلمية: النوع + ملف الإثبات مطلوبان لكل مؤلف مضاف
    this.publishedWorks.controls.forEach((control, index) => {
      const base = `scientificActivity.publishedWorks.${index}`;
      const scope = String(control.get('scope')?.value || '').trim();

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
          key: `${base}.file`,
          path: `${base}.file`,
          label: 'ملف الإثبات',
          message: 'ملف إثبات المؤلف العلمي مطلوب',
          hint: '',
        });
      }
    });

    return errors;
  }

  activityError(path: string): string {
    return (
      this.activityValidationErrors.find((error) => error.path === path)
        ?.message || ''
    );
  }

  private activityHasEvidence(path: string): boolean {
    return !!(this.saNewFiles[path] || this.saExistingFiles[path]);
  }

  scrollToTop(): void {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  getStatusLabel(status: SuperiorityStatus): string {
    return SUPERIORITY_STATUS_LABELS[status];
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

  // ════════════════════════════════════════════════════════════
  // الفوكس على أول خطأ فقط
  // ════════════════════════════════════════════════════════════

  /** من ملخص الأخطاء: نفس منطق أول خطأ */
  focusError(path: string): void {
    if (!path) return;
    this.focusFirstError({ [path]: '' });
  }

  /** يروح لأول حقل غلط في ترتيب الصفحة (أقل خطوة، وبعدها أعلى حقل) */
  private focusFirstError(fields: Record<string, string>): void {
    const paths = Object.keys(fields);
    if (!paths.length) return;

    const stepOf = (p: string) => this.stepForPath(p) ?? 1;
    const firstStep = Math.min(...paths.map(stepOf));
    const stepPaths = paths.filter((p) => stepOf(p) === firstStep);

    this.currentStep = firstStep;

    // افتح الأبحاث المطوَّلة التي تحوي أخطاء
    if (firstStep === 2) {
      stepPaths.forEach((p) => {
        const idx = Number(p.split('.')[1]);
        if (Number.isInteger(idx)) this.openEntries.add(idx);
      });
    }

    this.cdr.markForCheck();
    this.cdr.detectChanges(); // بحيث تُرسم الخطوة والبطاقة قبل البحث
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

      // أول عنصر في ترتيب الصفحة
      found.sort((a, b) =>
        a === b
          ? 0
          : a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING
            ? -1
            : 1,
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

  /** يلاقي عنصر الـ DOM بتاع الـ path بالظبط */
  private findFieldElement(path: string): HTMLElement | null {
    const parts = path.split('.');
    const last = parts[parts.length - 1];
    const byId = (id: string) => document.getElementById(id);
    const q = (sel: string) => document.querySelector<HTMLElement>(sel);

    // ملف الإثبات: الزر في حال عدم وجود ملف، أو صندوق المعاينة في حال وجوده
    const fileTarget = (base: string): HTMLElement | null =>
      q(`label[for="file-${base}"]`) ??
      byId(`replace-file-${base}`)?.closest<HTMLElement>('.file-preview-box') ??
      null;

    // 1) الأبحاث
    if (parts[0] === 'internationalResearchEvaluation') {
      const idx = Number(parts[1]);
      if (!Number.isInteger(idx)) return q('.journals-section');
      const card = byId(`entry-card-${idx}`);
      if (!card) return null;
      if (/^(attach|file|image)/i.test(last)) {
        return card.querySelector<HTMLElement>('.upload-dropzone') ?? card;
      }
      return (
        card.querySelector<HTMLElement>(`[formcontrolname="${last}"]`) ??
        card.querySelector<HTMLElement>('.research-card-head') ??
        card
      );
    }

    // 2) النشر الدولي
    if (parts[0] === 'internationalPublishing') {
      if (parts.length === 1 || /^(file|image)$/.test(last)) {
        return fileTarget(parts.slice(0, -1).join('.') || 'internationalPublishing') ?? q('.proof-block');
      }
      return q(`[formcontrolname="${last}"]`);
    }

    // 3) النشاط العلمي
    if (parts[0] === 'scientificActivity') {
      // المؤلفات العلمية
      if (parts[1] === 'publishedWorks') {
        const idx = Number(parts[2]);
        if (Number.isInteger(idx)) {
          if (last === 'file' || last === 'image') {
            return fileTarget(`scientificActivity.publishedWorks.${idx}`);
          }
          return (
            document
              .querySelectorAll<HTMLElement>('.sa-published-record')
              [idx]?.querySelector<HTMLElement>(`[formcontrolname="${last}"]`) ??
            null
          );
        }
        return q('.sa-group.full-width');
      }

      // الأنشطة المجتمعية
      if (parts[1] === 'communityActivities') {
        const idx = Number(parts[2]);
        if (Number.isInteger(idx)) {
          if (last === 'administrativePosition') return byId(`adminPos-${idx}`);
          if (last === 'title') {
            return (
              document
                .querySelectorAll<HTMLElement>('.sa-record')
                [idx]?.querySelector<HTMLElement>('[formcontrolname="title"]') ?? null
            );
          }
          return fileTarget(`scientificActivity.communityActivities.${idx}`);
        }
        return q('.sa-group.full-width');
      }

      const base = parts.slice(0, -1).join('.');

      if (last === 'count') {
        const anchor = byId(`file-${base}`) ?? byId(`replace-file-${base}`);
        return (
          anchor
            ?.closest('.sa-row-bottom')
            ?.querySelector<HTMLElement>('input[formcontrolname="count"]') ??
          fileTarget(base)
        );
      }

      if (last === 'file' || last === 'image') return fileTarget(base);
      // خطأ «ملف إثبات مطلوب» يأتي بمسار البند نفسه (بدون file/image)
      const directProof = fileTarget(path);
      if (directProof) return directProof;
    }

    // 4) أي حقل تاني (البيانات الشخصية...)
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

    // ✅ حفظ المسودة لا يتحقق من الصحة: نمسح أي رسائل ظاهرة دون لمس الـvalidators.
    this.submitAttempted = false;
    this.form.markAsUntouched();

    // المدير أو تعديل طلب تم تقديمه (معلّق): حفظ يحافظ على الحالة
    if (this.isManagerEdit || this.isSubmittedEdit) {
      await this.saveManagerEdit();
      return;
    }

    if (this.previewMode || !this.hasAwardId) {
      this.notificationService.showError(
        'لم يتم تحديد الجائزة الفرعية. افتح الطلب من صفحة الجوائز الفرعية بالضغط على «تقديم».',
        'تعذّر حفظ المسودة',
      );
      this.cdr.markForCheck();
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
      this.applicationId = (res as unknown as { _id?: string })._id || this.applicationId;
      this.isEditMode = true;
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

    if (!this.isManagerEdit && !this.declarationAccepted) {
      this.notificationService.showError(
        'يجب الإقرار بصحة البيانات قبل تقديم الطلب.',
        'الإقرار مطلوب',
      );
      document
        .querySelector('.declaration-check')
        ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      this.cdr.markForCheck();
      return;
    }

    const ruleErrors = [
      ...this.formRules.validateForm('superiority', this.form),
      ...this.researchExtraErrors(),
      ...this.activityValidationErrors,
    ];
    if (ruleErrors.length) {
      this.form.markAllAsTouched();
      this.applyRuleErrors(ruleErrors);
      this.notificationService.showError('يرجى استكمال الحقول المطلوبة');
      return;
    }

    const confirmed = await this.confirmationService.confirmAction(
      'submitApplication'
    );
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
      this.notificationService.showSuccess('تم تقديم طلب التفوق بنجاح', 'تم بنجاح');

      // ✅ بعد التقديم نعود كذلك إلى التفاصيل في حال كنا في وضع التعديل
      if (this.isEditMode && this.applicationId) {
        this.router.navigateByUrl(
          superiorityDetailsRoute(this.roleArea, this.applicationId),
        );
      } else {
        this.router.navigateByUrl(superiorityListRoute(this.roleArea));
      }
    });
  }

  private async saveManagerEdit(): Promise<void> {
    if (!this.applicationId) return;

    this.submitAttempted = true;
    const ruleErrors = [
      ...this.formRules.validateForm('superiority', this.form),
      ...this.activityValidationErrors,
    ];
    if (ruleErrors.length) {
      this.form.markAllAsTouched();
      this.applyRuleErrors(ruleErrors);
      return;
    }

    // ✅ تأكيد مخصص للمشرف/الأدمن (بدون تحذيرات المسودة)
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
    const formData = this.buildFormData();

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
        this.notificationService.showSuccess(
          'تم حفظ التعديلات بنجاح',
          'تم بنجاح'
        );
        // ✅ الرجوع لصفحة تفاصيل الطلب
        this.router.navigateByUrl(
          superiorityDetailsRoute(this.roleArea, this.applicationId!),
        );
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

    // ✅ الانتقال إلى أول خطوة تحوي خطأ — مطابقة لنموذج النشر العلمي تمامًا.
    //    منفصل عن `focusFirstError` لأن مهمته تقتصر على تركيز العناصر في الـDOM،
    //    أما التنقل بين الخطوات فمسؤولية التحقق هنا.
    const firstStep = this.firstErrorStep(focusFields);
    if (firstStep !== null) this.currentStep = firstStep;

    this.focusFirstError(focusFields);
    this.cdr.markForCheck();
  }

  /** أول خطوة تحوي خطأ (من خريطة الأخطاء) — أو null في حال عدم وجود أخطاء. */
  private firstErrorStep(fields: Record<string, string>): number | null {
    const paths = Object.keys(fields);
    if (!paths.length) return null;

    return Math.min(...paths.map((p) => this.stepForPath(p) ?? 1));
  }

  private stepForPath(path: string): number | null {
    const p = String(path || '');
    if (p.startsWith('internationalResearchEvaluation')) return 2;
    if (p.startsWith('internationalPublishing')) return 3;
    if (p.startsWith('scientificActivity')) return 4;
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

    // رسالة الـbackend العامة + التلميح (كانا يُمسحان فيختفي البانر كله).
    const headerParts = [errorData.message, errorData.hint]
      .filter((part) => typeof part === 'string')
      .map((part) => String(part).trim())
      .filter((part, index, list) => part !== '' && list.indexOf(part) === index);
    const summaryMessage = headerParts.join(' — ') || allErrors[0] || '';

    this.summaryErrors = dedupeErrorList(
      parsed.list.map((item) => ({
        key: item.field,
        path: item.field,
        label: errorFieldLabel(
          item.field,
          this.formRules.label('superiority', item.field) || item.field,
        ),
        message: humanizeValidationMessage(item.message),
        hint: item.hint ? humanizeValidationMessage(item.hint) : '',
        code: item.code,
      })),
    );

    if (isIncomplete) {
      this.completionErrors = allErrors.length
        ? allErrors
        : (errorData.errors || []).map((item: any) =>
            typeof item === 'string' ? item : item?.message || '',
          );
      this.completionFields = parsed.fields;
      this.form.patchValue({ status: 'draft' });
      this.errorMessage = summaryMessage;
      this.scrollToTop();
    } else if (hasFields || errorData.code === 'VALIDATION_ERROR') {
      this.completionErrors = allErrors;
      this.errorMessage = summaryMessage;
      this.focusFirstError(parsed.fields);
    } else {
      this.summaryErrors = [];
      this.errorMessage = getComponentErrorMessage(err, 'فشل حفظ الطلب، حاول مرة أخرى.');
      this.scrollToTop();
    }
    this.cdr.markForCheck();
  }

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
        error: () => this.notificationService.showError('تعذر فتح الملف')
      });
      return;
    }

    this.fileService.fetchAttachmentViewBlob({ url })
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (blob) => this.previewService.open(blob, name || 'ملف'),
        error: async (err) => {
          const message = await this.fileService.parseBlobError(err);
          this.notificationService.showError(message || 'تعذر فتح الملف');
        },
      });
  }

  /** بطاقة بلا أي بيانات/مرفقات/معرّف — لا داعي لإرسالها للباك. */
  private isEmptyResearchEntry(entry: any, index: number): boolean {
    if (entry?._id) return false;
    const fields = [
      'journalTitle', 'journalUrl', 'researchTitle', 'researchUrl', 'journal_ISSN',
      'publishDate', 'pageCountFrom', 'pageCountTo', 'DOIFactor', 'impactFactor',
      'quartile', 'researcherRole',
    ];
    const hasValue = fields.some((key) => {
      const value = entry?.[key];
      return value !== null && value !== undefined && String(value).trim() !== '';
    });
    if (hasValue) return false;
    if (Object.keys(this.newFiles[index] || {}).length > 0) return false;
    if ((this.removedAttachments[index] || []).length > 0) return false;
    if (Object.keys(this.filePreviews[index] || {}).length > 0) return false;
    return true;
  }

  private buildFormData(): FormData {
    const fd = new FormData();
    const raw = this.form.getRawValue();

    fd.append('awardId', String(raw.awardId || ''));
    fd.append('status', raw.status);

    const ip = raw.internationalPublishing || {};
    fd.append('internationalPublishing[hIndex]', String(ip.hIndex ?? 0));
    fd.append('internationalPublishing[citations]', String(ip.citations ?? 0));

    // بطاقة بحث فارغة تمامًا لا تُرسل (نفس سلوك التشجيعية العامة): إرسالها
    // كان يخزّن عنصرًا بلا بيانات في المسودة ويمنع حذف آخر بطاقة.
    const entries = raw.internationalResearchEvaluation || [];
    const entryIndexMap = new Map<number, number>();
    let payloadIndex = 0;
    entries.forEach((entry: any, idx: number) => {
      if (this.isEmptyResearchEntry(entry, idx)) return;
      const target = payloadIndex++;
      entryIndexMap.set(idx, target);
      const prefix = `internationalResearchEvaluation[${target}]`;
      // إرسال _id يحافظ على ربط البحث القديم ومرفقاته عند الحفظ/التعديل.
      if (entry._id) fd.append(`${prefix}[_id]`, String(entry._id));
      fd.append(`${prefix}[researchTitle]`, entry.researchTitle || '');
      fd.append(`${prefix}[researchUrl]`, entry.researchUrl || '');
      fd.append(`${prefix}[journalTitle]`, entry.journalTitle || '');
      fd.append(`${prefix}[journalUrl]`, entry.journalUrl || '');
      fd.append(`${prefix}[journal_ISSN]`, entry.journal_ISSN || '');
      if (entry.isWosIndexed === true) fd.append(`${prefix}[quartile]`, entry.quartile || '');
      fd.append(`${prefix}[researcherRole]`, entry.researcherRole || '');
      fd.append(`${prefix}[isWosIndexed]`, String(!!entry.isWosIndexed));
      fd.append(`${prefix}[impactFactor]`, String(entry.impactFactor ?? 0));
      fd.append(`${prefix}[pageCountFrom]`, String(entry.pageCountFrom || ''));
      fd.append(`${prefix}[pageCountTo]`, String(entry.pageCountTo || ''));
      fd.append(`${prefix}[DOIFactor]`, entry.DOIFactor || '');
      fd.append(`${prefix}[publishDate]`, entry.publishDate || '');
    });

    this.appendScientificActivityFormData(fd, raw.scientificActivity || {});

    Object.keys(this.newFiles).forEach((entryIdx) => {
      const target = entryIndexMap.get(Number(entryIdx));
      if (target === undefined) return;
      const cats = this.newFiles[Number(entryIdx)];
      Object.keys(cats).forEach((cat) => {
        fd.append(`internationalResearchEvaluation[${target}][attachments][${cat}]`, cats[cat]);
      });
    });

    // حذف مرفق محفوظ: الباك يقرأ القيمة "remove" ويشيل الفئة قبل إضافة الجديد.
    Object.keys(this.removedAttachments).forEach((entryIdx) => {
      const target = entryIndexMap.get(Number(entryIdx));
      if (target === undefined) return;
      (this.removedAttachments[Number(entryIdx)] || []).forEach((cat) => {
        fd.append(`internationalResearchEvaluation[${target}][attachments][${cat}]`, 'remove');
      });
    });

    Object.entries(this.saNewFiles).forEach(([path, file]) => {
      const prefix = 'file__';
      fd.append(`${prefix}${path}`, file, file.name);
    });

    this.appendStoredItemFiles(fd);

    return fd;
  }

  /**
   * إعادة إرسال روابط ملفات البنود المحفوظة سابقًا مع كل حفظ.
   * الباك بيحتفظ بالملف لو رابطه مذكور في المستند؛ إرساله يضمن بقاءه
   * حتى لو تغيّر ترتيب العناصر أو لم يُرسل أي ملف جديد في هذه الجلسة.
   */
  private appendStoredItemFiles(fd: FormData): void {
    Object.entries(this.saExistingFiles).forEach(([path, url]) => {
      if (!url || url.startsWith('blob:') || this.saNewFiles[path]) return;

      if (path === 'internationalPublishing') {
        fd.append('internationalPublishing[file]', url);
        return;
      }
      if (!path.startsWith('scientificActivity.')) return;

      const key = 'file';
      fd.append(`${this.toBracketPath(path)}[${key}]`, url);
    });
  }

  /** يحوّل `a.b.0.c` إلى `a[b][0][c]` (صيغة الحقول المتداخلة في FormData). */
  private toBracketPath(path: string): string {
    const [head, ...rest] = path.split('.');
    return rest.reduce((acc, part) => `${acc}[${part}]`, head);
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
    setBool(`${base}[conferenceParticipation][isOrganizing][active]`, cp.isOrganizing?.active);
    setNum(`${base}[conferenceParticipation][isOrganizing][count]`, cp.isOrganizing?.count ?? 0);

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

    const works = Array.isArray(sa.publishedWorks) ? sa.publishedWorks : [];
    works.forEach((work: any, idx: number) => {
      const prefix = `${base}[publishedWorks][${idx}]`;
      if (work?._id) fd.append(`${prefix}[_id]`, String(work._id));
      fd.append(`${prefix}[scope]`, work?.scope || '');
      fd.append(`${prefix}[link]`, work?.link || '');
      fd.append(`${prefix}[publishingHousesName]`, work?.publishingHousesName || '');
      fd.append(`${prefix}[publisherName]`, work?.publisherName || '');
      if (
        work?.publishYear !== null &&
        work?.publishYear !== undefined &&
        work?.publishYear !== ''
      ) {
        fd.append(`${prefix}[publishYear]`, String(work.publishYear));
      }
    });

    const community = Array.isArray(sa.communityActivities) ? sa.communityActivities : [];
    community.forEach((row: any, idx: number) => {
      if (row?._id) fd.append(`${base}[communityActivities][${idx}][_id]`, String(row._id));
      const title = this.firstValue(row?.title);
      if (title) fd.append(`${base}[communityActivities][${idx}][title][0]`, title);
      fd.append(`${base}[communityActivities][${idx}][count]`, String(Number(row?.count) || 0));
    });

    const positions = Array.isArray(sa.administrativePositions) ? sa.administrativePositions : [];
    positions.forEach((row: any, idx: number) => {
      if (row?._id) fd.append(`${base}[administrativePositions][${idx}][_id]`, String(row._id));
      const title = this.firstValue(row?.title);
      if (title) fd.append(`${base}[administrativePositions][${idx}][title][0]`, title);
    });
  }

  // ── مراجعة الطلب: نفس هيكل القطاع الإنساني (hero + تنقّل + أقسام + تعديل) ──

  private static readonly REVIEW_LABELS: Record<string, string> = {
    researchTitle: 'عنوان البحث',
    researchUrl: 'رابط البحث',
    journalTitle: 'عنوان المجلة',
    journalUrl: 'رابط المجلة',
    journal_ISSN: 'ISSN',
    impactFactor: 'معامل التأثير',
    pageCountFrom: 'صفحة البداية',
    pageCountTo: 'صفحة النهاية',
    DOIFactor: 'DOI',
    publishDate: 'تاريخ النشر',
    researcherRole: 'دور الباحث',
    isWosIndexed: 'مصنفة في Web of Science',
    quartile: 'الربع (Quartile)',
  };

  get reviewIdentity(): ReviewIdentityVm {
    const g = this.personalDataGroup;
    const read = (key: string): string => String(g?.get(key)?.value ?? '').trim();
    const name = read('fullName');
    return {
      name: name || '—',
      initial: name ? name.charAt(0) : '؟',
      college: read('college'),
      department: read('department'),
      degree: read('scientificDegree'),
      university: read('university'),
      email: read('email'),
      phone: read('phoneNumber'),
    };
  }

  get reviewResearchCount(): number {
    return this.reviewResearchPapers('internationalResearchEvaluation').length;
  }

  get reviewActivityCount(): number {
    return this.reviewActivityTiles().reduce((sum, tile) => sum + tile.count, 0);
  }

  get reviewSections(): ReviewSectionVm[] {
    const sections: ReviewSectionVm[] = [];
    const researchCount = this.reviewResearchPapers('internationalResearchEvaluation').length;
    if (researchCount > 0) {
      sections.push({
        id: 'researches',
        formPath: 'internationalResearchEvaluation',
        title: 'الأبحاث العلمية',
        icon: 'fa-solid fa-book-open',
        count: researchCount,
        step: 2,
        subStep: null,
        kind: 'research',
      });
    }
    sections.push({
      id: 'publishing',
      formPath: 'internationalPublishing',
      title: 'النشر العلمي الدولي',
      icon: 'fa-solid fa-chart-line',
      count: 1,
      step: 3,
      subStep: null,
      kind: 'fields',
    });
    if (this.reviewActivityCount > 0) {
      sections.push({
        id: 'scientific-activities',
        formPath: 'scientificActivity',
        title: this.stepScientificTitle,
        icon: 'fa-solid fa-flask',
        count: this.reviewActivityCount,
        step: 4,
        subStep: null,
        kind: 'activities',
      });
    }
    return sections;
  }

  reviewPublishingFields(): ReviewDetailRow[] {
    const proof = this.hasEvidence('internationalPublishing');
    return [
      {
        label: 'مؤشر هيرش (H-index)',
        value: String(this.publishingGroup.get('hIndex')?.value ?? '—'),
        ltr: true,
      },
      {
        label: 'مجموع الاستشهادات (Citations)',
        value: String(this.publishingGroup.get('citations')?.value ?? '—'),
        ltr: true,
      },
      {
        label: 'مستند الإثبات',
        value: proof ? 'مرفق' : 'ناقص الإثبات',
        missing: !proof,
      },
    ];
  }

  reviewResearchPapers(_formPath: string): ReviewPaperVm[] {
    const papers: ReviewPaperVm[] = [];
    const labels = SuperiorityApplicationFormComponent.REVIEW_LABELS;
    this.entries.controls.forEach((control) => {
      const group = control as FormGroup;
      const text = (key: string): string => String(group.get(key)?.value ?? '').trim();
      if (!text('researchTitle') && !text('journalTitle') && !group.get('_id')?.value) return;

      const fields: ReviewFieldVm[] = [];
      Object.entries(group.controls).forEach(([key, ctrl]) => {
        if (key.startsWith('_')) return;
        const rawValue = ctrl.value;
        if (rawValue === null || rawValue === undefined || rawValue === '') return;
        const isBoolean = rawValue === true || rawValue === false;
        if (isBoolean && rawValue !== true) return;
        let value = String(rawValue).trim();
        if (!value) return;
        const label = labels[key] || key;
        if (key === 'researcherRole') {
          const role = this.researcherRoles.find((r) => r.value === value);
          if (role) value = role.label;
        }
        if (key === 'quartile') value = value.toUpperCase();
        const order =
          key === 'quartile' ? 0 :
          key === 'impactFactor' ? 1 :
          isBoolean ? 2 : -1;
        const href = /^https?:\/\//i.test(value) ? value : '';
        fields.push({
          key,
          label,
          value,
          chipText: isBoolean ? label : `${label}: ${value}`,
          ltr: isBoolean ? false : /https?:|doi|issn|quartile|url|@/i.test(`${key} ${label} ${value}`) || /^[0-9.,\-/:%+]+$/.test(value),
          tone: order === 0 ? 'gold' : 'plain',
          order,
          href,
        });
      });
      if (fields.length === 0) return;

      const titleField = fields.find((f) => f.key === 'researchTitle');
      const journalField = fields.find((f) => f.key === 'journalTitle');
      const dateField = fields.find((f) => f.key === 'publishDate');
      const used = new Set(
        [titleField?.key, journalField?.key, dateField?.key].filter(
          (key): key is string => !!key,
        ),
      );
      papers.push({
        title: titleField?.value || journalField?.value || 'بدون عنوان',
        meta: [journalField?.value, dateField?.value].filter(
          (value): value is string => !!value,
        ),
        chips: fields
          .filter((field) => field.order >= 0)
          .sort((a, b) => a.order - b.order),
        fields: fields.filter(
          (field) => field.order < 0 && !used.has(field.key),
        ),
      });
    });
    return papers;
  }

  reviewActivityTiles(): ReviewActivityTileVm[] {
    const tiles: ReviewActivityTileVm[] = [];
    const ensureTile = (id: string, title: string): ReviewActivityTileVm => {
      let tile = tiles.find((t) => t.id === id);
      if (!tile) {
        tile = { id, title, count: 0, entries: [] };
        tiles.push(tile);
      }
      return tile;
    };

    for (const scope of this.awardScopes) {
      if (this.getSA(`awardsGrantsPatents.${scope.key}.active`) !== true) continue;
      for (const item of scope.items) {
        const rel = `awardsGrantsPatents.${scope.key}.${item.key}`;
        if (this.getSA(`${rel}.active`) !== true) continue;
        const count = Math.max(0, Number(this.getSA(`${rel}.count`)) || 0);
        const tile = ensureTile('awardsGrantsPatents', this.catTitle('awardsGrantsPatents'));
        tile.count += count;
        tile.entries.push({
          label: `${item.label} (${scope.label})`,
          detail: String(count),
          ltr: true,
        });
      }
    }

    for (const group of this.activityGroups) {
      for (const item of group.items) {
        if (this.getSA(`${item.path}.active`) !== true) continue;
        const count = Math.max(0, Number(this.getSA(`${item.path}.count`)) || 0);
        const tile = ensureTile(group.key, group.title);
        tile.count += count;
        tile.entries.push({ label: item.label, detail: String(count), ltr: true });
      }
    }

    if (this.publishedWorks.length > 0) {
      const tile = ensureTile('publishedWorks', 'المؤلفات العلمية المنشورة');
      this.publishedWorks.controls.forEach((control) => {
        tile.count += 1;
        const parts = [
          control.get('publishingHousesName')?.value,
          control.get('publisherName')?.value,
          control.get('publishYear')?.value ? String(control.get('publishYear')?.value) : '',
        ].filter((part): part is string => !!part);
        tile.entries.push({
          label: this.publicationScopeLabel(control.get('scope')?.value) || 'مؤلف علمي',
          detail: parts.join(' · '),
          ltr: false,
        });
      });
    }

    if (this.communityActivities.length > 0) {
      const tile = ensureTile('communityActivities', 'الأنشطة المجتمعية');
      this.communityActivities.controls.forEach((control, index) => {
        tile.count += 1;
        tile.entries.push({
          label: control.get('title')?.value || `نشاط ${index + 1}`,
          detail: `العدد: ${control.get('count')?.value ?? 0}`,
          ltr: false,
        });
      });
    }

    if (this.administrativePositions.length > 0) {
      const tile = ensureTile('administrativePositions', 'المناصب الإدارية');
      this.administrativePositions.controls.forEach((control, index) => {
        tile.count += 1;
        tile.entries.push({
          label: control.get('title')?.value || `منصب ${index + 1}`,
          detail: '',
          ltr: false,
        });
      });
    }

    return tiles;
  }

  scrollToReviewSection(id: string): void {
    if (typeof document === 'undefined') return;
    document
      .getElementById(`review-${id}`)
      ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  editReviewSection(section: ReviewSectionVm): void {
    this.goToStep(section.step);
  }

  trackByIndex(_: number, item: any): string {
    return item._id || String(_);
  }

  getAttachmentCategories(entryIndex: number): string[] {
    return Object.keys(this.filePreviews[entryIndex] || {});
  }

  private draggingEntryIndex: number | null = null;

  isDraggingOver(entryIdx: number): boolean {
    return this.draggingEntryIndex === entryIdx;
  }

  onDragOver(event: DragEvent, entryIdx: number): void {
    event.preventDefault();
    event.stopPropagation();
    this.draggingEntryIndex = entryIdx;
    this.cdr.markForCheck();
  }

  onDragLeave(event: DragEvent, entryIdx: number): void {
    event.preventDefault();
    event.stopPropagation();
    if (this.draggingEntryIndex === entryIdx) {
      this.draggingEntryIndex = null;
      this.cdr.markForCheck();
    }
  }

  onDrop(event: DragEvent, entryIdx: number): void {
    event.preventDefault();
    event.stopPropagation();
    this.draggingEntryIndex = null;
    const files = event.dataTransfer?.files;
    if (!files || files.length === 0) return;
    this.handleFiles(Array.from(files), entryIdx);
    this.cdr.markForCheck();
  }

  onFilesSelected(event: Event, entryIdx: number): void {
    const input = event.target as HTMLInputElement;
    const files = input.files ? Array.from(input.files) : [];
    if (files.length === 0) return;
    this.handleFiles(files, entryIdx);
    input.value = '';
    this.cdr.markForCheck();
  }

  private handleFiles(files: File[], entryIdx: number): void {
    const errors: string[] = [];
    for (const file of files) {
      const result = this.validateFile(file);
      if (!result.valid) { errors.push(`${file.name}: ${result.error}`); continue; }
      const category = this.buildFileCategory(file);
      const existing = this.filePreviews[entryIdx]?.[category];
      if (existing) {
        if (existing.url.startsWith('blob:')) URL.revokeObjectURL(existing.url);
        else {
          this.removedAttachments[entryIdx] = this.removedAttachments[entryIdx] || [];
          if (!this.removedAttachments[entryIdx].includes(category)) this.removedAttachments[entryIdx].push(category);
        }
      }
      this.newFiles[entryIdx] = this.newFiles[entryIdx] || {};
      this.newFiles[entryIdx][category] = file;
      this.filePreviews[entryIdx] = this.filePreviews[entryIdx] || {};
      this.filePreviews[entryIdx][category] = { url: URL.createObjectURL(file), name: file.name };
    }
    if (errors.length > 0) this.notificationService.showError(errors.join(' · '));
  }

  private buildFileCategory(file: File): string {
    const base = file.name.replace(/[^\w.\-]+/g, '_');
    const allCats = Object.keys(this.filePreviews || {}).flatMap((k) => Object.keys(this.filePreviews[Number(k)] || {}));
    if (!allCats.includes(base)) return base;
    return `${base}_${Date.now()}`;
  }

  isImageFile(entryIdx: number, category: string): boolean {
    const file = this.newFiles[entryIdx]?.[category];
    if (file) return file.type.startsWith('image/');
    const preview = this.filePreviews[entryIdx]?.[category];
    if (!preview) return false;
    return /\.(jpe?g|png|gif|webp)$/i.test(preview.name);
  }

  isPdfFile(entryIdx: number, category: string): boolean {
    const file = this.newFiles[entryIdx]?.[category];
    if (file) return file.type === 'application/pdf';
    const preview = this.filePreviews[entryIdx]?.[category];
    if (!preview) return false;
    return /\.pdf$/i.test(preview.name);
  }

  getFileKindClass(entryIdx: number, category: string): string {
    if (this.isImageFile(entryIdx, category)) return 'kind-image';
    if (this.isPdfFile(entryIdx, category)) return 'kind-pdf';
    return 'kind-other';
  }

  isNewFile(entryIdx: number, category: string): boolean {
    return !!this.newFiles[entryIdx]?.[category];
  }

  getFileSizeLabel(entryIdx: number, category: string): string {
    const file = this.newFiles[entryIdx]?.[category];
    if (file) return this.formatBytes(file.size);
    return '—';
  }

  private formatBytes(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
  }

  // ── هوية العرض (مطابقة للقطاع الإنساني) ─────────────────────────
  readonly awardTitle = 'جائزة الجامعة للتفوق — قطاع العلوم';
  readonly sectorName = 'قطاع العلوم';
  readonly stepPublishingTitle = 'الأبحاث العلمية';
  readonly stepInternationalPublishingTitle = 'النشر العلمي الدولي';
  readonly stepScientificTitle = 'النشاط العلمي والمجتمعي';
  readonly stepReviewTitle = 'المراجعة والتقديم';

  get hasAwardId(): boolean {
    return !!this.form?.get('awardId')?.value;
  }

  get personalTitleParts(): string[] {
    const group = this.personalDataGroup;
    return [
      group?.get('scientificDegree')?.value,
      group?.get('college')?.value,
      group?.get('department')?.value,
    ].filter((part): part is string => !!part);
  }

  // ── حلقة التقدّم ومسار ملفات المؤلفات ───────────────────────────
  readonly publishedWorksFileBase = 'scientificActivity.publishedWorks';

  ringPercent(): number {
    const stats = this.awardStats();
    if (stats.active === 0) return 0;
    return Math.round((stats.completed / stats.active) * 100);
  }

  ringOffset(): number {
    const circumference = 2 * Math.PI * 30;
    const stats = this.awardStats();
    const pct = stats.active === 0 ? 0 : stats.completed / stats.active;
    return circumference * (1 - pct);
  }
}