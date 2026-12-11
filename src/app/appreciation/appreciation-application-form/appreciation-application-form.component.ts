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
  Validators,
} from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Subject, takeUntil, finalize, of, from } from 'rxjs';
import { catchError, switchMap } from 'rxjs/operators';

import { AuthService } from '../../core/services/auth.service';
import { AppreciationService } from '../services/appreciation.service';
import { NotificationService } from '../../core/services/notification.service';
import { ConfirmationService } from '../../core/services/confirmation.service';
import { FileService } from '../../core/services/attachment.service';
import { AttachmentPreviewService } from '../../core/services/attachment-preview.service';
import {
  AppreciationApplication,
  AppreciationStatus,
  APPRECIATION_STATUS_LABELS,
  APPRECIATION_PUBLICATION_SCOPES,
  APPRECIATION_PUBLICATION_SCOPE_LABELS,
  normalizeAppreciationCommunityTitle,
  MAX_APPRECIATION_PUBLISHED_WORKS,
  MAX_APPRECIATION_COMMUNITY_ACTIVITIES,
  MAX_APPRECIATION_ADMIN_POSITIONS,
} from '../models/appreciation.models';
import {
  FormRulesService,
  FormFieldError,
} from '../../core/services/form-rules.service';
import { getComponentErrorMessage } from '../../core/utils/error-presentation';
import { parseFieldErrors, errorFieldLabel, dedupeErrorList } from '../../core/utils/field-errors';
import { humanizeValidationMessage } from '../../core/utils/backend-validation-errors';
import { User } from '../../core/models/auth';
import { AwardKindKey } from '../../core/award-form/award-kinds.config';
import { AwardFieldHints, ScoreHint, awardFieldHints, proofScoreHint } from '../../core/award-form/award-field-hints.config';
import {
  appreciationDetailsRoute,
  appreciationListRoute,
  AppreciationRoleArea,
} from '../utils/appreciation-routes';

interface ActivityItemConfig {
  /** المسار الكامل داخل `scientificActivity`. */
  path: string;
  /** اسم عنصر التحكم داخل مجموعة النشاط. */
  key: string;
  label: string;
  maxCount?: number;
}

interface ActivityGroupConfig {
  /** اسم مجموعة التحكم داخل `scientificActivity`. */
  key: string;
  title: string;
  icon: string;
  items: ActivityItemConfig[];
}

interface AwardScopeItemConfig {
  key: string;
  label: string;
  maxCount?: number;
}

interface AwardScopeConfig {
  key: string;
  label: string;
  items: AwardScopeItemConfig[];
}

/** صف واحد في ملخص المراجعة (خطوة المراجعة والتقديم). */
interface ReviewDetailRow {
  label: string;
  value: string;
  ltr?: boolean;
  missing?: boolean;
}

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

@Component({
  selector: 'app-appreciation-application-form',
  templateUrl: './appreciation-application-form.component.html',
  styleUrls: ['./appreciation-application-form.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppreciationApplicationFormComponent implements OnInit, OnDestroy {
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly authService = inject(AuthService);
  private readonly service = inject(AppreciationService);
  private readonly notificationService = inject(NotificationService);
  private readonly confirmationService = inject(ConfirmationService);
  private readonly fileService = inject(FileService);
  private readonly previewService = inject(AttachmentPreviewService);
  private readonly formRules = inject(FormRulesService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly destroy$ = new Subject<void>();

  /** متاح للـtemplate (تلميحات الحقول). */
  readonly rules = this.formRules;

  readonly TOTAL_STEPS = 4;

  readonly STEPS = [
    { num: 1, label: 'البيانات الشخصية', icon: 'fa-solid fa-user' },
    { num: 2, label: 'النشر العلمي الدولي', icon: 'fa-solid fa-chart-line' },
    { num: 3, label: 'النشاط العلمي والمجتمعي', icon: 'fa-solid fa-flask' },
    { num: 4, label: 'المراجعة والتقديم', icon: 'fa-solid fa-clipboard-check' },
  ];

  readonly publicationScopes = APPRECIATION_PUBLICATION_SCOPES;
  readonly publicationScopeLabels = APPRECIATION_PUBLICATION_SCOPE_LABELS;

  readonly MAX_PUBLISHED_WORKS = MAX_APPRECIATION_PUBLISHED_WORKS;
  readonly MAX_COMMUNITY_ACTIVITIES = MAX_APPRECIATION_COMMUNITY_ACTIVITIES;
  readonly MAX_ADMIN_POSITIONS = MAX_APPRECIATION_ADMIN_POSITIONS;

  /** بنود النشاط العلمي البسيطة (داخل scientificActivity). */
  readonly awardKindKey: AwardKindKey = 'appreciation';
  readonly fieldHints: AwardFieldHints = awardFieldHints(this.awardKindKey);

  /** إرشاد درجات كاتيجوري نشاط (يُعرض بجانب عنوان الكاتيجوري وكل بند). */
  catHint(key: string): ScoreHint | undefined {
    return this.fieldHints.byCategory[key];
  }

  /** إرشاد زر رفع الإثبات حسب مفتاح ملفه في الاستمارة. */
  proofHint(key: string): ScoreHint {
    return proofScoreHint(this.awardKindKey, key);
  }

  readonly activityGroups: ActivityGroupConfig[] = [
    {
      key: 'scientificBodyMembership',
      title: 'العضوية في الهيئات العلمية',
      icon: 'fa-solid fa-id-card',
      items: [
        { path: 'scientificBodyMembership.isInternational', key: 'isInternational', label: 'عضوية هيئة علمية دولية', maxCount: 5 },
        { path: 'scientificBodyMembership.isSpecial', key: 'isSpecial', label: 'عضوية جمعية علمية متخصصة', maxCount: 5 },
        { path: 'scientificBodyMembership.isLocal', key: 'isLocal', label: 'عضوية محلية', maxCount: 10 },
      ],
    },
    {
      key: 'conferenceParticipation',
      title: 'المشاركة في المؤتمرات',
      icon: 'fa-solid fa-users',
      items: [
        { path: 'conferenceParticipation.isInternationalConference', key: 'isInternationalConference', label: 'مؤتمر دولي', maxCount: 5 },
        { path: 'conferenceParticipation.isLocalConference', key: 'isLocalConference', label: 'مؤتمر محلي', maxCount: 10 },
        { path: 'conferenceParticipation.isOrganizing', key: 'isOrganizing', label: 'المشاركة في تنظيم مؤتمر', maxCount: 10 },
      ],
    },
    {
      key: 'thesisSupervision',
      title: 'الإشراف على الرسائل العلمية',
      icon: 'fa-solid fa-graduation-cap',
      items: [
        { path: 'thesisSupervision.isSupervised', key: 'isSupervised', label: 'رسائل جامعية مُشرَف عليها', maxCount: 15 },
      ],
    },
    {
      key: 'reviewActivities',
      title: 'أنشطة التحكيم والمراجعة',
      icon: 'fa-solid fa-scale-balanced',
      items: [
        { path: 'reviewActivities.isInternational', key: 'isInternational', label: 'تحكيم مجلات دولية', maxCount: 10 },
        { path: 'reviewActivities.isThesis', key: 'isThesis', label: 'تحكيم رسائل علمية', maxCount: 10 },
        { path: 'reviewActivities.isBook', key: 'isBook', label: 'تحكيم كتب', maxCount: 10 },
        { path: 'reviewActivities.isPromotionCommittee', key: 'isPromotionCommittee', label: 'تحكيم لجان ترقيات', maxCount: 10 },
      ],
    },
    {
      // بند ٧ في كشف التقديرية: ١.٥ رئيسي (أكاديمية/دولي)، ١ مشارك، ٠.٥ جامعة، ٢ لكل معمل/مركز — بحد أقصى ١٠.
      key: 'fundedResearch',
      title: 'الحصول على المشروعات البحثية الممولة أو إنشاء مراكز ومعامل بحثية بالجامعة',
      icon: 'fa-solid fa-money-check-dollar',
      items: [
        { path: 'fundedResearch.isMain', key: 'isMain', label: 'باحث رئيسي لمشروع ممول من الأكاديمية أو تمويل دولي (1.5 درجة)', maxCount: 6 },
        { path: 'fundedResearch.isParticipant', key: 'isParticipant', label: 'باحث مشارك لمشروع ممول من الأكاديمية أو دولي (1 درجة)', maxCount: 10 },
        { path: 'fundedResearch.isUni', key: 'isUni', label: 'مشروع ممول من الجامعة (0.5 درجة)', maxCount: 20 },
        { path: 'fundedResearch.isCenterOrLab', key: 'isCenterOrLab', label: 'إنشاء معمل أو مركز بحثي متخصص بالجامعة (درجتان لكل معمل/مركز)', maxCount: 5 },
      ],
    },
  ];

  readonly awardScopes: AwardScopeConfig[] = [
    {
      key: 'isGlobal',
      label: 'دولي',
      items: [
        { key: 'award', label: 'جائزة دولية', maxCount: 2 },
        { key: 'grants', label: 'منحة دولية', maxCount: 2 },
        { key: 'patents', label: 'براءة اختراع دولية', maxCount: 2 },
      ],
    },
    {
      key: 'isRegional',
      label: 'إقليمي',
      items: [
        { key: 'award', label: 'جائزة إقليمية', maxCount: 5 },
        { key: 'grants', label: 'منحة إقليمية', maxCount: 5 },
      ],
    },
    {
      key: 'isLocal',
      label: 'محلي',
      items: [
        { key: 'award', label: 'جائزة محلية', maxCount: 10 },
      ],
    },
  ];

  // ── State ──────────────────────────────────────────────────────────
  isEditMode = false;
  applicationId: string | null = null;
  loading = false;
  saving = false;
  errorMessage = '';
  currentStep = 1;

  form!: FormGroup;

  saNewFiles: Record<string, File> = {};
  saExistingFiles: Record<string, string> = {};

  // ── صفحة الجوائز والإنجازات: حالة العرض (UI فقط، لا تؤثر على الـpayload) ──
  /** الحد الأقصى لعدد البند الواحد في صفحة الجوائز. */
  readonly MAX_AWARD_COUNT = 20;

  /** بحث وفلترة صفحة الجوائز. */
  awardSearch = '';
  awardFilter: 'all' | 'missing' | 'active' = 'all';

  /** شارة «تغييرات غير محفوظة». */
  isDirty = false;
  private suppressDirty = false;

  /** رسالة خطأ الرفع لكل مسار (تظهر تحت زرار الرفع بدل الـalert). */
  uploadErrors: Record<string, string> = {};

  /** إشعار مؤقت أسفل الصفحة (تم رفع الإثبات / تم حفظ التغييرات). */
  toast: { text: string } | null = null;
  private toastTimer: ReturnType<typeof setTimeout> | null = null;

  /** حالة طي/فتح الكاتيجوريات (override بعد أول ضغطة من المستخدم). */
  private catOverrides = new Map<string, boolean>();

  /** سجل بنود الجوائز: المسار النسبي + الاسم + الكاتيجوري. */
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

  currentUser: User | null = null;
  readonly roleArea: AppreciationRoleArea = this.resolveRoleArea();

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

  /** إقرار المتقدم بصحة البيانات قبل التقديم النهائي. */
  declarationAccepted = false;
  previewMode = false;
  summaryErrors: FormFieldError[] = [];

  get previewDescription(): string {
    return this.formRules.validationModes?.['draft']?.description || '';
  }

  get MAX_FILE_SIZE_MB(): number {
    return this.formRules.maxFileSizeMb;
  }

  get ALLOWED_MIME_TYPES(): string[] {
    return this.formRules.allowedMimeTypes;
  }

  /**
   * قائمة الأنشطة المجتمعية للتقديرية-عام (ج: درجة لكل نشاط، بحد أقصى 15):
   * القائمة المعيارية من الباك بدون «مناصب إدارية» وبدون أي تكرار — مع تحويل
   * الأسماء القديمة لصيغتها المعيارية حتى لا يتعارض الاختيار مع enum الباك.
   */
  get communityActivityOptions(): string[] {
    const parent = this.formRules.administrativePositionParent;
    const seen = new Set<string>();
    return this.formRules.communityActivityTitles
      .map((title) => normalizeAppreciationCommunityTitle(title))
      .filter((title) => {
        if (!title || (parent && title === parent) || seen.has(title)) return false;
        seen.add(title);
        return true;
      });
  }

  get administrativePositionOptions(): string[] {
    return this.formRules.administrativePositions;
  }

  private resolveRoleArea(): AppreciationRoleArea {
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
  }

  ngOnInit(): void {
    this.loadCurrentUser();

    this.route.paramMap.pipe(takeUntil(this.destroy$)).subscribe((params) => {
      const id = params.get('id');
      if (id) {
        this.applicationId = id;
        this.isEditMode = true;
        this.loadApplication(id);
      }
    });

    this.route.queryParamMap.pipe(takeUntil(this.destroy$)).subscribe((qp) => {
      const awardId = qp.get('awardId');
      if (awardId && !this.isEditMode) {
        this.form.patchValue({ awardId }, { emitEvent: false });
      }
    });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.revokeAllPreviews();
  }

  // ── Form builders ─────────────────────────────────────────────────
  private buildForm(): void {
    this.form = this.fb.group({
      awardId: [null, this.formRules.validators('appreciation', 'awardId')],
      status: ['draft', this.formRules.validators('appreciation', 'status')],

      personalData: this.fb.group({
        fullName: [''],
        email: [''],
        scientificDegree: [''],
        phoneNumber: [''],
        university: [''],
        college: [''],
        department: [''],
      }),

      internationalPublishing: this.fb.group({
        hIndex: [0],
        citations: [0],
      }),

      scientificActivity: this.buildScientificActivityGroup(),
    });

    this.wireActivityToggles();
    this.wireDirtyTracking();
  }

  private countedItem(maxCount?: number): FormGroup {
    return this.fb.group({
      active: [false],
      count: [0, maxCount ? [Validators.max(maxCount)] : []],
    });
  }

  private buildScientificActivityGroup(): FormGroup {
    return this.fb.group({
      awardsGrantsPatents: this.fb.group({
        isGlobal: this.fb.group({
          active: [false],
          award: this.countedItem(2),
          grants: this.countedItem(2),
          patents: this.countedItem(2),
        }),
        isRegional: this.fb.group({
          active: [false],
          award: this.countedItem(5),
          grants: this.countedItem(5),
        }),
        isLocal: this.fb.group({
          active: [false],
          award: this.countedItem(10),
        }),
      }),
      scientificBodyMembership: this.fb.group({
        isInternational: this.countedItem(5),
        isSpecial: this.countedItem(5),
        isLocal: this.countedItem(10),
      }),
      conferenceParticipation: this.fb.group({
        isInternationalConference: this.countedItem(5),
        isLocalConference: this.countedItem(10),
        isOrganizing: this.countedItem(10),
      }),
      thesisSupervision: this.fb.group({
        isSupervised: this.countedItem(15),
      }),
      reviewActivities: this.fb.group({
        isInternational: this.countedItem(10),
        isThesis: this.countedItem(10),
        isBook: this.countedItem(10),
        isPromotionCommittee: this.countedItem(10),
      }),
      fundedResearch: this.fb.group({
        isMain: this.countedItem(6),
        isParticipant: this.countedItem(10),
        isCenterOrLab: this.countedItem(5),
        isUni: this.countedItem(20),
      }),
      academicActivities: this.fb.group({
        thesisSupervision: this.fb.group({
          isSupervised: this.countedItem(15),
        }),
        publishedWorks: this.fb.array([]),
        reviewActivities: this.fb.group({
          isInternational: this.countedItem(10),
          isThesis: this.countedItem(10),
          isBook: this.countedItem(10),
          isPromotionCommittee: this.countedItem(10),
        }),
      }),
      publishedWorks: this.fb.array([]),
      communityActivities: this.fb.array([]),
      administrativePositions: this.fb.array([]),
    });
  }

  // ── Published works ───────────────────────────────────────────────
  get publishedWorks(): FormArray {
    return this.form.get('scientificActivity.publishedWorks') as FormArray;
  }

  addPublishedWork(): void {
    if (this.publishedWorks.length >= this.MAX_PUBLISHED_WORKS) return;
    this.publishedWorks.push(
      this.fb.group({
        _id: [null],
        scope: [''],
        link: [''],
        publishingHousesName: [''],
        publisherName: [''],
        publishYear: [null],
      }),
    );
    this.cdr.markForCheck();
  }

  async removePublishedWork(index: number): Promise<void> {
    const confirmed = await this.confirmationService.confirm(
      'هل تريد حذف هذا المؤلف العلمي؟',
      { title: 'حذف مؤلف علمي', confirmText: 'نعم، احذف', cancelText: 'إلغاء', tone: 'danger' },
    );
    if (!confirmed) return;
    this.clearSAFile(`scientificActivity.publishedWorks.${index}`);
    this.publishedWorks.removeAt(index);
    this.reindexArrayFiles('publishedWorks', index);
    this.cdr.markForCheck();
  }

  // ── Community activities ──────────────────────────────────────────
  get communityActivities(): FormArray {
    return this.form.get('scientificActivity.communityActivities') as FormArray;
  }

  addCommunityActivity(): void {
    if (this.communityActivities.length >= this.MAX_COMMUNITY_ACTIVITIES) return;
    this.communityActivities.push(
      this.fb.group({ _id: [null], title: [''], count: [1] }),
    );
    this.cdr.markForCheck();
  }

  async removeCommunityActivity(index: number): Promise<void> {
    const confirmed = await this.confirmationService.confirm(
      'هل تريد حذف هذا النشاط المجتمعي؟',
      { title: 'حذف نشاط مجتمعي', confirmText: 'نعم، احذف', cancelText: 'إلغاء', tone: 'danger' },
    );
    if (!confirmed) return;
    this.clearSAFile(`scientificActivity.communityActivities.${index}`);
    this.communityActivities.removeAt(index);
    this.reindexArrayFiles('communityActivities', index);
    this.cdr.markForCheck();
  }

  // ── Administrative positions ──────────────────────────────────────
  get administrativePositions(): FormArray {
    return this.form.get('scientificActivity.administrativePositions') as FormArray;
  }

  addAdministrativePosition(): void {
    if (this.administrativePositions.length >= this.MAX_ADMIN_POSITIONS) return;
    this.administrativePositions.push(
      this.fb.group({ _id: [null], title: [''] }),
    );
    this.cdr.markForCheck();
  }

  async removeAdministrativePosition(index: number): Promise<void> {
    const confirmed = await this.confirmationService.confirm(
      'هل تريد حذف هذا المنصب الإداري؟',
      { title: 'حذف منصب إداري', confirmText: 'نعم، احذف', cancelText: 'إلغاء', tone: 'danger' },
    );
    if (!confirmed) return;
    this.clearSAFile(`scientificActivity.administrativePositions.${index}`);
    this.administrativePositions.removeAt(index);
    this.reindexArrayFiles('administrativePositions', index);
    this.cdr.markForCheck();
  }

  // ── Getters ───────────────────────────────────────────────────────
  get personalDataGroup(): FormGroup {
    return this.form.get('personalData') as FormGroup;
  }

  get publishingGroup(): FormGroup {
    return this.form.get('internationalPublishing') as FormGroup;
  }

  get scientificActivityGroup(): FormGroup {
    return this.form.get('scientificActivity') as FormGroup;
  }

  /** مجموعة نشاط فرعية عبر مسار مثل `awardsGrantsPatents.isGlobal`. */
  activityGroup(path: string): FormGroup {
    return this.scientificActivityGroup.get(path) as FormGroup;
  }

  /** نفس `saControl` لكن بنوع غير قابل للعدم — لربط القوالب مباشرة. */
  saCtl(path: string): FormControl {
    return this.saControl(path) as FormControl;
  }

  /** الرجوع لصفحة الطلبات (زر الخروج من النموذج). */
  goBack(): void {
    this.router.navigateByUrl(appreciationListRoute(this.roleArea));
  }

  /** عنصر تحكم بأي مسار داخل `scientificActivity` (للتغليف في القوالب). */
  saControl(path: string): AbstractControl | null {
    let ctrl: AbstractControl | null = this.scientificActivityGroup;
    for (const part of path.split('.')) ctrl = ctrl ? ctrl.get(part) : null;
    return ctrl;
  }

  getSA(path: string): any {
    let ctrl: AbstractControl | null = this.scientificActivityGroup;
    for (const part of path.split('.')) ctrl = ctrl ? ctrl.get(part) : null;
    return ctrl?.value;
  }

  // ── User / loading ────────────────────────────────────────────────
  private loadCurrentUser(): void {
    this.currentUser = this.authService.getCurrentUser();
    if (this.currentUser) this.prefillPersonalData();
  }

  private prefillPersonalData(): void {
    const u = this.currentUser!;
    this.patchQuietly(() =>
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
      ),
    );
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
      .subscribe((app) => {
        if (app) this.patchApplication(app);
      });
  }

  private patchApplication(app: AppreciationApplication): void {
    this.currentStatus = app.status;

    // هل المستخدم الحالي هو صاحب الطلب؟ (المحكّم ممكن يكون متقدمًا أيضًا)
    const applicantRef = (app as unknown as { applicantId?: unknown }).applicantId;
    const applicantId =
      typeof applicantRef === 'string'
        ? applicantRef
        : (applicantRef as { _id?: string } | null | undefined)?._id;
    const userId = this.authService.getCurrentUser()?.id;
    this.isOwnApplication = !!userId && String(applicantId) === String(userId);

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

    // بيانات قديمة: الباك كان يخزّن `internationalPublishing` كمصفوفة — نقرأ أول عنصر.
    const ipRaw: any = app.internationalPublishing;
    const ip = Array.isArray(ipRaw) ? ipRaw[0] || {} : ipRaw || {};
    this.publishingGroup.patchValue(
      { hIndex: ip.hIndex ?? 0, citations: ip.citations ?? 0 },
      { emitEvent: false },
    );
    // إثبات النشر محفوظ في `file`.
    const publishingProof =
      (typeof ip.file === 'string' && ip.file) ||
                  '';
    if (publishingProof) {
      this.saExistingFiles['internationalPublishing'] = publishingProof;
    }

    this.patchQuietly(() => this.patchScientificActivity(app.scientificActivity || {}));
    this.cdr.markForCheck();
  }

  private patchScientificActivity(rawSa: any): void {
    if (!rawSa || typeof rawSa !== 'object') return;

    const sa = rawSa;
    const aa = sa.academicActivities || {};

    const setGroup = (path: string, value: any): void => {
      const ctrl = this.scientificActivityGroup.get(path);
      if (ctrl) ctrl.patchValue(value, { emitEvent: false });
    };

    const copyCounted = (path: string, item: any): void => {
      if (!item || typeof item !== 'object') return;
      setGroup(`${path}.active`, !!item.active);
      setGroup(`${path}.count`, item.count ?? 0);
    };

    const agp = sa.awardsGrantsPatents || {};
    if (Array.isArray(agp)) {
      // مسودات قديمة: awardsGrantsPatents مصفوفة عناصر {scope, kind, file}
      // بعناوين عربية — تُحوَّل لأعلام ونطاقات بدل ما تضيع عند التعديل.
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
        setGroup(`awardsGrantsPatents.${scope}.active`, true);
        if (typeof entry.file === 'string' && entry.file) {
          const path = `scientificActivity.${rel}`;
          if (!this.saExistingFiles[path]) this.saExistingFiles[path] = entry.file;
        }
      }
      counts.forEach((count, rel) => copyCounted(rel, { active: true, count }));
    } else {
      for (const scope of ['isGlobal', 'isRegional', 'isLocal']) {
        const holder = agp[scope] || {};
        setGroup(`awardsGrantsPatents.${scope}.active`, !!holder.active);
        for (const item of ['award', 'grants', 'patents']) {
          if (!holder[item]) continue;
          copyCounted(`awardsGrantsPatents.${scope}.${item}`, holder[item]);
        }
      }
    }

    for (const group of ['scientificBodyMembership', 'fundedResearch']) {
      const holder = sa[group] || {};
      Object.keys(holder).forEach((key) => {
        copyCounted(`${group}.${key}`, holder[key]);
      });
    }

    for (const group of ['conferenceParticipation', 'reviewActivities']) {
      const holder = sa[group] || {};
      Object.keys(holder).forEach((key) => {
        if (key === 'isInternationalArtsExhibition' || key === 'isLocalArtsExhibition') return;
        copyCounted(`${group}.${key}`, holder[key]);
      });
    }

    const thesisSrc = sa.thesisSupervision?.isSupervised ? sa.thesisSupervision : aa.thesisSupervision;
    copyCounted('thesisSupervision.isSupervised', thesisSrc?.isSupervised);
    copyCounted(
      'academicActivities.thesisSupervision.isSupervised',
      (aa.thesisSupervision || thesisSrc)?.isSupervised,
    );

    const reviewSrc = sa.reviewActivities || aa.reviewActivities;
    if (reviewSrc && reviewSrc !== sa.reviewActivities) {
      Object.keys(reviewSrc).forEach((key) => copyCounted(`reviewActivities.${key}`, reviewSrc[key]));
    }
    if (aa.reviewActivities) {
      Object.keys(aa.reviewActivities).forEach((key) =>
        copyCounted(`academicActivities.reviewActivities.${key}`, aa.reviewActivities[key]),
      );
    }

    this.publishedWorks.clear();
    const worksSrc = Array.isArray(sa.publishedWorks) && sa.publishedWorks.length ? sa.publishedWorks : aa.publishedWorks;
    (Array.isArray(worksSrc) ? worksSrc : []).forEach((work: any) => {
      this.publishedWorks.push(
        this.fb.group({
          _id: [work._id || null],
          scope: [work.scope || ''],
          link: [work.link || ''],
          publishingHousesName: [work.publishingHousesName || ''],
          publisherName: [work.publisherName || ''],
          publishYear: [work.publishYear ?? null],
        }),
      );
    });

    // (ج) عند الاستدعاء: نوحّد الأسماء القديمة ونرحّل أي صف قديم عنوانه «مناصب إدارية»
    // داخل الأنشطة المجتمعية إلى المناصب الإدارية (المنصب الحقيقي في `administrativePosition`)
    // — ثم نحصد الملفات من النسخة المرحّلة حتى يبقى كل ملف على صفه الصحيح بعد تغيّر الترقيم.
    const positionParent = this.formRules.administrativePositionParent;
    const realPositionTitle = (row: any): string => {
      const title = normalizeAppreciationCommunityTitle(this.firstValue(row?.title));
      if (title && title !== positionParent) return title;
      return String(row?.administrativePosition || '').trim();
    };

    const migratedPositions: any[] = (
      Array.isArray(sa.administrativePositions) ? sa.administrativePositions : []
    ).map((row: any) => ({ ...row, title: [realPositionTitle(row)] }));

    const migratedCommunity: any[] = [];
    (Array.isArray(sa.communityActivities) ? sa.communityActivities : []).forEach((row: any) => {
      const title = normalizeAppreciationCommunityTitle(this.firstValue(row?.title));
      if (positionParent && title === positionParent) {
        const realTitle = realPositionTitle(row);
        if (realTitle) migratedPositions.push({ ...row, title: [realTitle] });
        return;
      }
      migratedCommunity.push({ ...row, title: [title] });
    });

    this.administrativePositions.clear();
    migratedPositions.forEach((row: any) => {
      this.administrativePositions.push(
        this.fb.group({
          _id: [row?._id || null],
          title: [this.firstValue(row?.title)],
        }),
      );
    });

    this.communityActivities.clear();
    migratedCommunity.forEach((row: any) => {
      this.communityActivities.push(
        this.fb.group({
          _id: [row._id || null],
          title: [this.firstValue(row.title)],
          count: [row.count ?? 1],
        }),
      );
    });

    this.harvestSaFiles(
      { ...sa, communityActivities: migratedCommunity, administrativePositions: migratedPositions },
      'scientificActivity',
    );
    // ملف محفوظ في نسخة واحدة (علوية أو academicActivities) يظهر في الواجهة
    // على النسخة المعروضة (العلوية) ويُرسل للنسختين عند الحفظ.
    this.mirrorExistingFiles();
    this.syncActivityDisabledStates();
  }

  /** أول قيمة نصية (يدعم المصفوفة في الطلبات القديمة). */
  private firstValue(value: unknown): string {
    if (Array.isArray(value)) return String(value[0] ?? '');
    return value == null ? '' : String(value);
  }

  // ── Files ─────────────────────────────────────────────────────────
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
      if (key === '_id' || key === 'file' || key === 'title') continue;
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
      // رسالة خطأ واضحة تحت زرار الرفع بدل الـalert.
      this.uploadErrors[path] = result.hint || result.error || 'ملف غير صالح';
      this.cdr.markForCheck();
      return;
    }
    delete this.uploadErrors[path];

    const previous = this.saExistingFiles[path];
    if (previous?.startsWith('blob:')) URL.revokeObjectURL(previous);

    this.saNewFiles[path] = file;
    this.saExistingFiles[path] = URL.createObjectURL(file);
    this.showToast('تم رفع الإثبات');
    this.cdr.markForCheck();
  }

  /**
   * المسار المرآة داخل/خارج `academicActivities`:
   * (thesisSupervision.isSupervised, reviewActivities.*, publishedWorks.N)
   * موجودة بنسختين — علوية (المعروضة في الواجهة) وداخل academicActivities
   * (التي يقرأها الباك عند التحقق من ملفات المؤلفات). الملف يُرفع على
   * العلوية فقط، والباك يعكسه على المرآة، لكن الحالة هنا لازم تبقى متزامنة
   * عشان التحقق والاسترجاع وإعادة الإرسال تشوف الملف في النسختين.
   */
  private academicMirrorPath(path: string): string | null {
    const aaPrefix = 'scientificActivity.academicActivities.';
    const topPrefix = 'scientificActivity.';
    const rel = path.startsWith(aaPrefix)
      ? path.slice(aaPrefix.length)
      : path.startsWith(topPrefix)
        ? path.slice(topPrefix.length)
        : null;
    if (!rel) return null;
    const countedRels = [
      'thesisSupervision.isSupervised',
      'reviewActivities.isInternational',
      'reviewActivities.isThesis',
      'reviewActivities.isBook',
      'reviewActivities.isPromotionCommittee',
    ];
    if (!countedRels.includes(rel) && !/^publishedWorks\.\d+$/.test(rel)) return null;
    return path.startsWith(aaPrefix) ? `${topPrefix}${rel}` : `${aaPrefix}${rel}`;
  }

  /** أي ملف محفوظ في نسخة يُتاح فورًا في النسخة المقابلة (للعرض والتحقق). */
  private mirrorExistingFiles(): void {
    Object.entries({ ...this.saExistingFiles }).forEach(([path, url]) => {
      const mirror = this.academicMirrorPath(path);
      if (mirror && url && !this.saExistingFiles[mirror]) {
        this.saExistingFiles[mirror] = url;
      }
    });
  }

  clearSAFile(path: string): void {
    this.clearFileAt(path);
    const mirror = this.academicMirrorPath(path);
    if (mirror) this.clearFileAt(mirror);
    this.cdr.markForCheck();
  }

  private clearFileAt(path: string): void {
    delete this.saNewFiles[path];
    const current = this.saExistingFiles[path];
    if (current?.startsWith('blob:')) URL.revokeObjectURL(current);
    delete this.saExistingFiles[path];
    delete this.uploadErrors[path];
  }

  /** إعادة ترقيم ملفات مصفوفة بعد حذف عنصر (العلوية ومرآة academicActivities معًا). */
  private reindexArrayFiles(arrayName: string, removedIndex: number): void {
    const prefixes = [
      `scientificActivity.${arrayName}.`,
      `scientificActivity.academicActivities.${arrayName}.`,
    ];
    const shiftKey = (key: string): string | null => {
      const prefix = prefixes.find((p) => key.startsWith(p));
      if (!prefix) return key;
      const idx = Number(key.slice(prefix.length));
      if (!Number.isInteger(idx) || idx === removedIndex) return null;
      return `${prefix}${idx > removedIndex ? idx - 1 : idx}`;
    };

    const nextFiles: Record<string, File> = {};
    Object.entries(this.saNewFiles).forEach(([key, file]) => {
      const shifted = shiftKey(key);
      if (shifted) nextFiles[shifted] = file;
    });
    this.saNewFiles = nextFiles;

    const nextExisting: Record<string, string> = {};
    Object.entries(this.saExistingFiles).forEach(([key, url]) => {
      const shifted = shiftKey(key);
      if (shifted) nextExisting[shifted] = url;
    });
    this.saExistingFiles = nextExisting;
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
    return !!url && /\.(jpe?g|png|gif|webp)$/i.test(url);
  }

  /** اسم الملف المعروض: اسم الملف الجديد أو المستخرج من رابط الملف المحفوظ. */
  saDisplayName(path: string): string {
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

  /** هل يوجد ملف إثبات مرفق على هذا المسار؟ (للعرض في خطوة المراجعة) */
  hasEvidence(path: string): boolean {
    return !!(this.saNewFiles[path] || this.saExistingFiles[path]);
  }

  // ── صفحة الجوائز والإنجازات: حسابات العرض ─────────────────────────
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

  catIcon(key: string): string {
    if (key === 'awardsGrantsPatents') return 'fa-solid fa-trophy';
    return this.activityGroups.find((g) => g.key === key)?.icon || 'fa-solid fa-star';
  }

  /** لون أيقونة الكاتيجوري: يلفّ على الألوان الخمسة بالترتيب. */
  private static readonly CAT_TONES = ['tone-blue', 'tone-purple', 'tone-teal', 'tone-green', 'tone-amber'];

  catTone(key: string): string {
    const keys = this.allCatKeys();
    const idx = Math.max(0, keys.indexOf(key));
    return AppreciationApplicationFormComponent.CAT_TONES[idx % AppreciationApplicationFormComponent.CAT_TONES.length];
  }

  /** حالة البند: معطّل / ناقص إثبات / مكتمل. */
  rowState(rel: string): 'off' | 'missing' | 'completed' {
    if (this.getSA(`${rel}.active`) !== true) return 'off';
    return this.hasEvidence(`scientificActivity.${rel}`) ? 'completed' : 'missing';
  }

  rowMatches(rel: string, label: string, catTitle: string): boolean {
    const q = this.awardSearch.trim();
    if (q && !label.includes(q) && !catTitle.includes(q)) return false;
    const state = this.rowState(rel);
    if (this.awardFilter === 'missing') return state === 'missing';
    if (this.awardFilter === 'active') return state !== 'off';
    return true;
  }

  /** المسار النسبي لبند جائزة داخل نطاق (دولي/إقليمي/محلي). */
  scopeRowRel(scope: { key: string }, item: { key: string }): string {
    return `awardsGrantsPatents.${scope.key}.${item.key}`;
  }

  /** هل فيه بند مطابق للبحث/الفلترة داخل نطاق الجائزة ده؟ */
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

  // ── مراجعة الطلب: نفس هيكل القطاع الإنساني (hero + تنقّل + أقسام + تعديل) ──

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

  get reviewActivityCount(): number {
    return this.reviewActivityTiles().reduce((sum, tile) => sum + tile.count, 0);
  }

  get reviewSections(): ReviewSectionVm[] {
    const sections: ReviewSectionVm[] = [
      {
        id: 'publishing',
        formPath: 'internationalPublishing',
        title: this.stepPublishingTitle,
        icon: 'fa-solid fa-chart-line',
        count: 1,
        step: 2,
        subStep: null,
        kind: 'fields',
      },
    ];
    if (this.reviewActivityCount > 0) {
      sections.push({
        id: 'scientific-activities',
        formPath: 'scientificActivity',
        title: this.stepScientificTitle,
        icon: 'fa-solid fa-flask',
        count: this.reviewActivityCount,
        step: 3,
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

  /** التقديرية العامة بلا أبحاث — الدالة تظل موجودة لتوحيد قالب المراجعة. */
  reviewResearchPapers(_formPath: string): ReviewPaperVm[] {
    return [];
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

  awardStats(): { active: number; completed: number; missing: number; total: number } {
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

    return { active, completed, missing: active - completed, total };
  }

  ringPercent(): number {
    const stats = this.awardStats();
    if (stats.active === 0) return 0;
    return Math.round((stats.completed / stats.active) * 100);
  }

  /** إزاحة حلقة التقدّم (محيط دائرة نصف قطرها 30). */
  ringOffset(): number {
    const circumference = 2 * Math.PI * 30;
    const stats = this.awardStats();
    const pct = stats.active === 0 ? 0 : stats.completed / stats.active;
    return circumference * (1 - pct);
  }

  /** زيادة/تقليل العدد بخطوة واحدة (حدود 1 إلى 20). */
  stepCount(rel: string, delta: number): void {
    const ctrl = this.scientificActivityGroup.get(`${rel}.count`);
    if (!ctrl || ctrl.disabled) return;
    const current = Number(ctrl.value) || 0;
    const next = Math.min(this.MAX_AWARD_COUNT, Math.max(1, current + delta));
    if (next === current) return;
    ctrl.setValue(next);
    ctrl.markAsTouched();
    this.cdr.markForCheck();
  }

  /** هل الإثبات مطلوب على هذا المسار؟ */
  proofRequired(path: string): boolean {
    if (path === 'internationalPublishing') return this.publishingProofRequired();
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

  /** بادج نوع المرفق: PDF أو IMG. */
  proofBadge(path: string): 'PDF' | 'IMG' {
    const file = this.saNewFiles[path];
    if (file) return file.type.startsWith('image/') ? 'IMG' : 'PDF';
    const url = this.saExistingFiles[path] || '';
    return /\.(jpe?g|png|gif|webp)$/i.test(url.split('?')[0]) ? 'IMG' : 'PDF';
  }

  uploadError(path: string): string {
    return this.uploadErrors[path] || '';
  }

  private showToast(text: string): void {
    this.toast = { text };
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      this.toast = null;
      this.cdr.markForCheck();
    }, 2200);
  }

  /** تتبّع «تغييرات غير محفوظة» — يتجاهل الـpatches البرمجية وقت التحميل. */
  private wireDirtyTracking(): void {
    this.form.valueChanges
      .pipe(takeUntil(this.destroy$))
      .subscribe(() => {
        if (this.suppressDirty) return;
        this.isDirty = true;
        this.cdr.markForCheck();
      });
  }

  private patchQuietly(patch: () => void): void {
    this.suppressDirty = true;
    try {
      patch();
    } finally {
      this.suppressDirty = false;
    }
  }

  saFileDisabled(path: string): boolean {
    if (path === 'internationalPublishing') return false;
    const rel = path.replace(/^scientificActivity\./, '');
    if (
      rel.startsWith('publishedWorks.') ||
      rel.startsWith('communityActivities.') ||
      rel.startsWith('administrativePositions.')
    ) {
      return false;
    }
    return this.getSA(`${rel}.active`) !== true;
  }

  private validateFile(file: File): { valid: boolean; error?: string; hint?: string } {
    return this.formRules.validateFile(file);
  }

  private revokeAllPreviews(): void {
    Object.values(this.saExistingFiles).forEach((url) => {
      if (url?.startsWith('blob:')) URL.revokeObjectURL(url);
    });
  }

  viewFile(url: string, name: string): void {
    if (!url) return;

    // كل الملفات المحفوظة (PDF أو صور) بتمر على /files/view بـBlob
    // عشان الرابط الخام غالبًا مسار نسبي أو محتاج توثيق، وفتحه في تاب جديد
    // كان بيفتح صفحة غلط. المعاينة الموحّدة بتتعامل مع النوعين.
    if (url.startsWith('blob:')) {
      from(fetch(url))
        .pipe(switchMap((res) => res.blob()))
        .subscribe({
          next: (blob) => this.previewService.open(blob, name || 'ملف'),
          error: () => this.notificationService.showError('تعذر فتح الملف'),
        });
      return;
    }

    this.fileService
      .fetchAttachmentViewBlob({ url })
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (blob) => this.previewService.open(blob, name || 'ملف'),
        error: async (err) => {
          const message = await this.fileService.parseBlobError(err);
          this.notificationService.showError(message || 'تعذر فتح الملف');
        },
      });
  }

  // ── Activity state ────────────────────────────────────────────────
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
          active.valueChanges
            .pipe(takeUntil(this.destroy$))
            .subscribe(() => {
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

  hasAnyActivity(): boolean {
    const sa = this.scientificActivityGroup.value;
    if (this.communityActivities.length > 0) return true;
    if (this.publishedWorks.length > 0) return true;
    if (this.administrativePositions.length > 0) return true;

    const active = (holder: any, key: string): boolean =>
      holder?.[key]?.active === true;

    for (const path of ['isGlobal', 'isRegional', 'isLocal']) {
      const scope = sa.awardsGrantsPatents?.[path];
      if (scope?.award?.active || scope?.grants?.active || scope?.patents?.active) {
        return true;
      }
    }
    for (const group of this.activityGroups) {
      for (const item of group.items) {
        const holder = item.path.split('.').reduce<any>((node, part) => node?.[part], sa);
        if (holder?.active) return true;
      }
    }
    return false;
  }

  // ── Validation ────────────────────────────────────────────────────
  get activityValidationErrors(): FormFieldError[] {
    const errors: FormFieldError[] = [];

    const visitCounted = (control: AbstractControl, path: string[]): void => {
      if (!(control instanceof FormGroup)) return;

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
            label: 'عدد النشاط',
            message: 'العدد مطلوب ويجب أن يكون أكبر من صفر',
            hint: '',
          });
        }

        if (!this.activityHasEvidence(apiPath)) {
          errors.push({
            key: `${apiPath}.file`,
            path: `${apiPath}.file`,
            label: 'ملف الإثبات',
            message: 'ملف الإثبات مطلوب لكل نشاط مفعّل',
            hint: '',
          });
        }
      }

      Object.entries(control.controls).forEach(([key, child]) => {
        if (key === 'active' || key === 'count') return;
        // academicActivities مرآة غير معروضة في الواجهة: لا نطلب إثباتها
        // منفصلًا (العلوية المعروضة هي مصدر الإثبات وتُعكَس عليها).
        if (path.length === 0 && key === 'academicActivities') return;
        visitCounted(child, [...path, key]);
      });
    };

    visitCounted(this.scientificActivityGroup, []);

    this.publishedWorks.controls.forEach((control, index) => {
      const path = `scientificActivity.publishedWorks.${index}`;
      const scope = String(control.get('scope')?.value || '').trim();
      if (!scope) {
        errors.push({
          key: `${path}.scope`,
          path: `${path}.scope`,
          label: 'نوع المؤلف',
          message: 'نوع المؤلف مطلوب',
          hint: '',
        });
      }
      if (!this.activityHasEvidence(path)) {
        errors.push({
          key: `${path}.file`,
          path: `${path}.file`,
          label: 'ملف المؤلف',
          message: 'ملف إثبات المؤلف مطلوب',
          hint: '',
        });
      }
    });

    this.communityActivities.controls.forEach((control, index) => {
      const path = `scientificActivity.communityActivities.${index}`;
      if (!String(control.get('title')?.value || '').trim()) {
        errors.push({
          key: `${path}.title`,
          path: `${path}.title`,
          label: 'نوع النشاط المجتمعي',
          message: 'نوع النشاط المجتمعي مطلوب',
          hint: '',
        });
      }
      if (Number(control.get('count')?.value) <= 0) {
        errors.push({
          key: `${path}.count`,
          path: `${path}.count`,
          label: 'عدد الأنشطة',
          message: 'عدد الأنشطة مطلوب ويجب أن يكون أكبر من صفر',
          hint: '',
        });
      }
      if (!this.activityHasEvidence(path)) {
        errors.push({
          key: `${path}.file`,
          path: `${path}.file`,
          label: 'ملف النشاط',
          message: 'ملف إثبات النشاط المجتمعي مطلوب',
          hint: '',
        });
      }
    });

    this.administrativePositions.controls.forEach((control, index) => {
      const path = `scientificActivity.administrativePositions.${index}`;
      if (!String(control.get('title')?.value || '').trim()) {
        errors.push({
          key: `${path}.title`,
          path: `${path}.title`,
          label: 'المنصب الإداري',
          message: 'المنصب الإداري مطلوب',
          hint: '',
        });
      }
      if (!this.activityHasEvidence(path)) {
        errors.push({
          key: `${path}.file`,
          path: `${path}.file`,
          label: 'ملف المنصب',
          message: 'ملف إثبات المنصب الإداري مطلوب',
          hint: '',
        });
      }
    });

    return errors;
  }

  activityError(path: string): string {
    return this.activityValidationErrors.find((e) => e.path === path)?.message || '';
  }

  private activityHasEvidence(path: string): boolean {
    if (this.saNewFiles[path] || this.saExistingFiles[path]) return true;
    const mirror = this.academicMirrorPath(path);
    return !!(
      mirror &&
      (this.saNewFiles[mirror] || this.saExistingFiles[mirror])
    );
  }

  private publishingProofRequired(): boolean {
    const { hIndex, citations } = this.publishingGroup.value;
    return Number(hIndex) > 0 || Number(citations) > 0;
  }

  private publishingProofPresent(): boolean {
    return this.activityHasEvidence('internationalPublishing');
  }

  private get stepErrors(): FormFieldError[] {
    const errors = this.formRules.validateForm('appreciation', this.form);

    if (this.publishingProofRequired() && !this.publishingProofPresent()) {
      errors.push({
        key: 'internationalPublishing.file',
        path: 'internationalPublishing',
        label: 'إثبات النشر العلمي',
        message: 'ملف إثبات النشر العلمي مطلوب',
        hint: '',
      });
    }

    return errors;
  }

  private validateStep(step: number): boolean {
    const errors = this.stepErrors.filter((err) => this.stepForPath(err.path) === step);
    if (step === 3) errors.push(...this.activityValidationErrors);

    if (!errors.length) return true;

    this.markStepTouched(step);
    this.applyRuleErrors(errors);
    return false;
  }

  private markStepTouched(step: number): void {
    switch (step) {
      case 1:
        this.personalDataGroup.markAllAsTouched();
        this.form.get('awardId')?.markAsTouched();
        break;
      case 2:
        this.publishingGroup.markAllAsTouched();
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
    return this.stepErrors.find((err) => err.path === path);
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

  // ── Navigation ────────────────────────────────────────────────────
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

  private stepForPath(path: string): number {
    const p = String(path || '');
    if (p.startsWith('internationalPublishing')) return 2;
    if (p.startsWith('scientificActivity')) return 3;
    return 1;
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
    return [...this.stepErrors, ...this.activityValidationErrors];
  }

  /** زر «حفظ التعديلات»: يتفعّل فقط عندما يقبل مسار الحفظ نفس التحقق (+ الإقرار للمتقدم). */
  get canSaveEdit(): boolean {
    if (this.previewMode || this.saving) return false;
    if (!this.isManagerEdit && !this.isJudgeExternalEdit && !this.declarationAccepted) return false;
    return this.saveEditErrors().length === 0;
  }

  get canSubmitFinal(): boolean {
    if (this.previewMode || this.saving) return false;
    if (!this.isManagerEdit && !this.declarationAccepted) return false;
    return this.saveEditErrors().length === 0;
  }

  scrollToTop(): void {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  getStatusLabel(status: AppreciationStatus): string {
    return APPRECIATION_STATUS_LABELS[status];
  }

  publicationScopeLabel(value: unknown): string {
    const scope = String(value || '') as keyof typeof APPRECIATION_PUBLICATION_SCOPE_LABELS;
    return APPRECIATION_PUBLICATION_SCOPE_LABELS[scope] || '—';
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

  focusError(path: string): void {
    if (!path) return;
    this.focusFirstError({ [path]: '' });
  }

  private focusFirstError(fields: Record<string, string>): void {
    const paths = Object.keys(fields);
    if (!paths.length) return;

    const firstStep = Math.min(...paths.map((p) => this.stepForPath(p)));
    this.currentStep = firstStep;
    this.cdr.markForCheck();
    this.cdr.detectChanges();
    this.revealFirstField(paths);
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

  private findFieldElement(path: string): HTMLElement | null {
    const parts = path.split('.');
    const last = parts[parts.length - 1];
    const byId = (id: string) => document.getElementById(id);
    const q = (sel: string) => document.querySelector<HTMLElement>(sel);

    if (parts[0] === 'internationalPublishing') {
      return last === 'file' || parts.length === 1
        ? byId('proof-internationalPublishing') ?? q('.proof-block')
        : q(`[formcontrolname="${last}"]`);
    }

    if (parts[0] === 'scientificActivity') {
      if (last === 'file') {
        const base = parts.slice(0, -1).join('.');
        return (
          byId(`proof-${base}`) ??
          q(`label[for="file-${base}"]`) ??
          q('.scientific-activity-section')
        );
      }
      return q(`[formcontrolname="${last}"]`) ?? q('.scientific-activity-section');
    }

    return q(`[formcontrolname="${last}"]`);
  }

  // ── Save / submit ─────────────────────────────────────────────────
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

    const confirmed = await this.confirmationService.confirmAction('saveDraft');
    if (!confirmed) return;

    this.saving = true;
    this.cdr.markForCheck();
    this.form.patchValue({ status: 'draft' });
    const formData = this.buildFormData();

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
        this.applicationId = res._id || this.applicationId;
        this.isEditMode = true;
        this.isDirty = false;
        this.showToast('تم حفظ التغييرات');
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

    if (!this.declarationAccepted) {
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

    const ruleErrors = [...this.stepErrors, ...this.activityValidationErrors];
    if (ruleErrors.length) {
      this.form.markAllAsTouched();
      this.applyRuleErrors(ruleErrors);
      this.notificationService.showError('يرجى استكمال الحقول المطلوبة');
      return;
    }

    const confirmed = await this.confirmationService.confirmAction('submitApplication');
    if (!confirmed) return;

    this.saving = true;
    this.cdr.markForCheck();
    this.form.patchValue({ status: 'pending' });
    const formData = this.buildFormData();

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
        if (this.isEditMode && this.applicationId) {
          this.router.navigateByUrl(
            appreciationDetailsRoute(this.roleArea, this.applicationId),
          );
        } else {
          this.router.navigateByUrl(appreciationListRoute(this.roleArea));
        }
      });
  }

  private async saveManagerEdit(): Promise<void> {
    if (!this.applicationId) return;

    this.submitAttempted = true;
    const ruleErrors = [...this.stepErrors, ...this.activityValidationErrors];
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
        this.isDirty = false;
        this.showToast('تم حفظ التغييرات');
        this.notificationService.showSuccess('تم حفظ التعديلات بنجاح', 'تم بنجاح');
        this.router.navigateByUrl(
          appreciationDetailsRoute(this.roleArea, this.applicationId!),
        );
      });
  }

  private applyRuleErrors(errors: FormFieldError[]): void {
    const sorted = [...errors].sort(
      (a, b) => this.stepForPath(a.path) - this.stepForPath(b.path),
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

    const firstStep = Math.min(...Object.keys(focusFields).map((p) => this.stepForPath(p)));
    if (Number.isFinite(firstStep)) this.currentStep = firstStep;

    this.focusFirstError(focusFields);
    this.cdr.markForCheck();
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
          this.formRules.label('appreciation', item.field) || item.field,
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
      this.errorMessage = getComponentErrorMessage(
        err,
        'فشل حفظ الطلب، حاول مرة أخرى.',
      );
      this.scrollToTop();
    }
    this.cdr.markForCheck();
  }

  // ── Payload ───────────────────────────────────────────────────────
  private buildFormData(): FormData {
    const fd = new FormData();
    const raw = this.form.getRawValue();

    fd.append('awardId', String(raw.awardId || ''));
    fd.append('status', raw.status);

    fd.append('internationalPublishing[hIndex]', String(raw.internationalPublishing?.hIndex ?? 0));
    fd.append('internationalPublishing[citations]', String(raw.internationalPublishing?.citations ?? 0));

    this.appendScientificActivityFormData(fd, raw.scientificActivity || {});

    Object.entries(this.saNewFiles).forEach(([path, file]) => {
      fd.append(`file__${path}`, file, file.name);
    });

    this.appendStoredItemFiles(fd);

    return fd;
  }

  /**
   * ✅ يُرسل مسارات ملفات الإثبات المحفوظة سابقًا مع كل طلب.
   *
   * السبب: الباك يستبدل `scientificActivity` / `internationalPublishing`
   * بالكائن المُرسَل كما هو (بدون دمج الملفات القديمة كما يفعل التفوق)،
   * فلو لم نُرسل الـ`file` المخزّن ستُفقد شواهد البنود عند أي حفظ.
   */
  private appendStoredItemFiles(fd: FormData): void {
    const stored = new Map<string, string>();

    Object.entries(this.saExistingFiles).forEach(([path, url]) => {
      if (!url || url.startsWith('blob:')) return;

      const mirror = this.academicMirrorPath(path);
      // ملف جديد على أي نسخة يكسب: لا نُرسل المخزّن، والباك يعكس الجديد على المرآة.
      if (this.saNewFiles[path] || (mirror && this.saNewFiles[mirror])) return;

      if (!mirror) {
        stored.set(path, url);
        return;
      }

      // النسختان بنفس الرابط، والعلوية (المعروضة) هي المعيارية عند الاختلاف.
      const topPath = path.startsWith('scientificActivity.academicActivities.')
        ? mirror
        : path;
      const aaPath = path.startsWith('scientificActivity.academicActivities.')
        ? path
        : mirror;
      const chosen =
        this.saExistingFiles[topPath] || this.saExistingFiles[aaPath] || url;
      stored.set(topPath, chosen);
      stored.set(aaPath, chosen);
    });

    stored.forEach((url, path) => {
      if (path === 'internationalPublishing') {
        fd.append('internationalPublishing[file]', url);
        return;
      }
      if (!path.startsWith('scientificActivity.')) return;
      fd.append(`${this.toBracketPath(path)}[file]`, url);
    });
  }

  /** يحوّل `a.b.c` إلى `a[b][c]` (صيغة الحقول المتداخلة في FormData). */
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

    const emitFlag = (prefix: string, item: any): void => {
      setBool(`${prefix}[active]`, item?.active);
      if (item?.active) fd.append(`${prefix}[count]`, String(item?.count ?? 0));
    };

    const ts = sa.thesisSupervision || {};
    setBool(`${base}[thesisSupervision][isSupervised][active]`, ts.isSupervised?.active);
    setNum(`${base}[thesisSupervision][isSupervised][count]`, ts.isSupervised?.count ?? 0);
    emitFlag(`${base}[academicActivities][thesisSupervision][isSupervised]`, ts.isSupervised);

    const ra = sa.reviewActivities || {};
    setBool(`${base}[reviewActivities][isInternational][active]`, ra.isInternational?.active);
    setNum(`${base}[reviewActivities][isInternational][count]`, ra.isInternational?.count ?? 0);
    setBool(`${base}[reviewActivities][isThesis][active]`, ra.isThesis?.active);
    setNum(`${base}[reviewActivities][isThesis][count]`, ra.isThesis?.count ?? 0);
    setBool(`${base}[reviewActivities][isBook][active]`, ra.isBook?.active);
    setNum(`${base}[reviewActivities][isBook][count]`, ra.isBook?.count ?? 0);
    setBool(`${base}[reviewActivities][isPromotionCommittee][active]`, ra.isPromotionCommittee?.active);
    setNum(`${base}[reviewActivities][isPromotionCommittee][count]`, ra.isPromotionCommittee?.count ?? 0);
    emitFlag(`${base}[academicActivities][reviewActivities][isInternational]`, ra.isInternational);
    emitFlag(`${base}[academicActivities][reviewActivities][isThesis]`, ra.isThesis);
    emitFlag(`${base}[academicActivities][reviewActivities][isBook]`, ra.isBook);
    emitFlag(`${base}[academicActivities][reviewActivities][isPromotionCommittee]`, ra.isPromotionCommittee);

    const works = Array.isArray(sa.publishedWorks) ? sa.publishedWorks : [];
    works.forEach((work: any, idx: number) => {
      for (const prefix of [`${base}[publishedWorks][${idx}]`, `${base}[academicActivities][publishedWorks][${idx}]`]) {
        if (work._id) fd.append(`${prefix}[_id]`, String(work._id));
        fd.append(`${prefix}[scope]`, work.scope || '');
        fd.append(`${prefix}[link]`, work.link || '');
        fd.append(`${prefix}[publishingHousesName]`, work.publishingHousesName || '');
        fd.append(`${prefix}[publisherName]`, work.publisherName || '');
        if (work.publishYear !== null && work.publishYear !== undefined && work.publishYear !== '') {
          fd.append(`${prefix}[publishYear]`, String(work.publishYear));
        }
      }
    });

    const fr = sa.fundedResearch || {};
    setBool(`${base}[fundedResearch][isMain][active]`, fr.isMain?.active);
    setNum(`${base}[fundedResearch][isMain][count]`, fr.isMain?.count ?? 0);
    setBool(`${base}[fundedResearch][isParticipant][active]`, fr.isParticipant?.active);
    setNum(`${base}[fundedResearch][isParticipant][count]`, fr.isParticipant?.count ?? 0);
    setBool(`${base}[fundedResearch][isCenterOrLab][active]`, fr.isCenterOrLab?.active);
    setNum(`${base}[fundedResearch][isCenterOrLab][count]`, fr.isCenterOrLab?.count ?? 0);
    setBool(`${base}[fundedResearch][isUni][active]`, fr.isUni?.active);
    setNum(`${base}[fundedResearch][isUni][count]`, fr.isUni?.count ?? 0);

    const community = Array.isArray(sa.communityActivities) ? sa.communityActivities : [];
    community.forEach((row: any, idx: number) => {
      if (row._id) fd.append(`${base}[communityActivities][${idx}][_id]`, String(row._id));
      const title = normalizeAppreciationCommunityTitle(this.firstValue(row.title));
      if (title) fd.append(`${base}[communityActivities][${idx}][title][0]`, title);
      fd.append(`${base}[communityActivities][${idx}][count]`, String(Number(row.count) || 0));
    });

    const positions = Array.isArray(sa.administrativePositions) ? sa.administrativePositions : [];
    positions.forEach((row: any, idx: number) => {
      if (row._id) fd.append(`${base}[administrativePositions][${idx}][_id]`, String(row._id));
      const title = this.firstValue(row.title);
      if (title) fd.append(`${base}[administrativePositions][${idx}][title][0]`, title);
    });
  }

  trackByIndex(index: number, item: any): string {
    return item?._id || String(index);
  }

  // ── هوية العرض (مطابقة للقطاع الإنساني) ─────────────────────────
  readonly awardTitle = 'جائزة الجامعة التقديرية — قطاع العلوم';
  readonly sectorName = 'قطاع العلوم';
  readonly stepPublishingTitle = 'النشر العلمي الدولي';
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
}
