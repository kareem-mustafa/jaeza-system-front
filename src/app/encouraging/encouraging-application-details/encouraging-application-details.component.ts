import {
  Component,
  OnInit,
  OnDestroy,
  inject,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import {
  Observable,
  Subject,
  takeUntil,
  finalize,
  switchMap,
  catchError,
  of,
} from 'rxjs';
import { loadAllUsers } from '../../core/utils/load-all-users';
import { getReportViewNotice, REPORT_NOT_CREATED_NOTICE } from '../../core/utils/report-view-message';
import { AWARD_SCORING, awardItemMaxOf, awardSectionMaxOf } from '../../core/award-form/award-scoring.config';
import { sortActivityGroupsByConfig } from '../../core/award-form/config-order';
import { fileCardCount } from '../../core/award-form/file-card-count';
import { fileCardsFor } from '../../core/award-form/item-file-cards';

const GROUP_ITEM_FOR_ORDER: Readonly<Record<string, string>> = {
  agp: 'awardsGrantsPatents', bodies: 'scientificBodyMembership', conferences: 'conferenceParticipation',
  thesis: 'thesisSupervision', works: 'publishedWorks', review: 'reviewActivities', funded: 'fundedResearch',
  community: 'communityActivities', positions: 'communityActivities',
  awardsGrantsPatents: 'awardsGrantsPatents', scientificBodyMembership: 'scientificBodyMembership',
  conferenceParticipation: 'conferenceParticipation', thesisSupervision: 'thesisSupervision',
  publishedWorks: 'publishedWorks', reviewActivities: 'reviewActivities', fundedResearch: 'fundedResearch',
  communityActivities: 'communityActivities', administrativePositions: 'communityActivities',
};


import { activityRowScoreLabel } from '../../core/award-form/activity-row-score';
import { guideAverageOf, guideItemKeysOf } from '../../core/award-form/award-guide.map';
import { awardHintSections, awardHintTableLines, awardHintText, awardHintsOf } from '../../core/award-form/award-hints.config';
import { forkJoin, map } from 'rxjs';

import { EncouragingService } from '../services/encouraging.service';
import { AuthService } from '../../core/services/auth.service';
import { NotificationService } from '../../core/services/notification.service';
import {
  encouragingEditRoute,
  encouragingEvaluationRoute,
  encouragingListRoute,
} from '../utils/encouraging-routes';
import { ConfirmationService } from '../../core/services/confirmation.service';
import {
  EncouragingApplication,
  EncouragingStatus,
  ENCOURAGING_STATUS_LABELS,
  ENCOURAGING_STATUS_COLORS,
  EncouragingEvaluation,
  EncouragingEvaluationSummary,
  EncouragingEvaluationView,
  EncouragingApplicant,
  EncouragingJudgeView,
  EncouragingJudgeOption,
  EncouragingJudgeProgress,
  EncouragingCountedItem,
  EncouragingPublishedWork,
  ENCOURAGING_PUBLICATION_SCOPE_LABELS,
  EncouragingCommunityActivity,
  EncouragingAdministrativePosition,
  EncouragingStatusHistoryItem,
  EncouragingActivityField,
  EncouragingActivityGroup,
  EncouragingScientificActivity,
  EncouragingResearchEntry,
  ENCOURAGING_RESEARCH_FILE_LABELS,
  ENCOURAGING_APPLICANT_ROLES,
  PAPER_QUARTILE_POINTS,
  PAPER_ROLE_POINTS,
} from '../models/encouraging.models';
import {
  getComponentErrorMessage,
  isErrorPresentedGlobally,
} from '../../core/utils/error-presentation';
import { UserRole } from '../../core/models/auth';
import { FileService } from '../../core/services/attachment.service';
import { AttachmentPreviewService } from '../../core/services/attachment-preview.service';
import {
  FormRulesService,
  JudgeAssignmentRules,
} from '../../core/services/form-rules.service';
import { ReportsService } from '../../core/services/reports.service';
import { Report } from '../../core/models/reports';
import {
  ACTION_REASONS,
  ApplicationActions,
  buildAllowedActions,
} from '../../core/utils/application-actions';
import {
  applicationReadOnlyBanner,
  isApplicationAwardClosed,
  isApplicationSubmitted,
} from '../../core/utils/award-kind';
import { isFinalScoreVisible } from '../../core/utils/score-visibility';

/** الحالات المسموح فيها بالتعديل لصاحب الطلب. */
const EDITABLE_STATUSES: ReadonlyArray<EncouragingStatus> = [
  'draft',
  'pending',
];

/** فلتر نوع الملف في قسم المرفقات. */
export type AttachmentFilter = 'all' | 'file' | 'image';

/** مرفق جاهز للعرض مع بياناته الإضافية. */
export interface AttachmentView {
  name: string;
  url: string;
  label: string;
  groupKey: string;
  groupTitle: string;
  groupIcon: string;
  groupOrder: number;
  ext: string;
  isImage: boolean;
  size: string | null;
  date: string | null;
}

/** مجموعة مرفقات تتبع بندًا واحدًا. */
export interface AttachmentGroupView {
  key: string;
  title: string;
  icon: string;
  order: number;
  items: AttachmentView[];
}

interface AttachmentGroupMeta {
  key: string;
  title: string;
  icon: string;
  order: number;
}

/** تجميع أنواع المرفقات (itemType) في مجموعات مفهومة للمستخدم. */
const ATTACHMENT_GROUPS: Record<string, AttachmentGroupMeta> = {
  publishing: {
    key: 'publishing',
    title: 'النشر العلمي الدولي',
    icon: 'fa-chart-line',
    order: 1,
  },
  agp: {
    key: 'agp',
    title: 'الجوائز والمنح والبراءات',
    icon: 'fa-award',
    order: 2,
  },
  bodies: {
    key: 'bodies',
    title: 'العضوية في الهيئات العلمية',
    icon: 'fa-building-columns',
    order: 3,
  },
  conferences: {
    key: 'conferences',
    title: 'المؤتمرات والمعارض',
    icon: 'fa-microphone-lines',
    order: 4,
  },
  thesis: {
    key: 'thesis',
    title: 'الإشراف على الرسائل العلمية',
    icon: 'fa-graduation-cap',
    order: 5,
  },
  review: {
    key: 'review',
    title: 'الأنشطة التحكيمية',
    icon: 'fa-scale-balanced',
    order: 6,
  },
  funded: {
    key: 'funded',
    title: 'الأبحاث الممولة',
    icon: 'fa-coins',
    order: 7,
  },
  works: {
    key: 'works',
    title: 'المؤلفات العلمية المنشورة',
    icon: 'fa-book-open',
    order: 8,
  },
  community: {
    key: 'community',
    title: 'الأنشطة المجتمعية',
    icon: 'fa-people-group',
    order: 9,
  },
  positions: {
    key: 'positions',
    title: 'المناصب الإدارية',
    icon: 'fa-briefcase',
    order: 10,
  },
  other: {
    key: 'other',
    title: 'مرفقات أخرى',
    icon: 'fa-folder-open',
    order: 99,
  },
};

const ATTACHMENT_GROUP_OF_TYPE: Record<string, string> = {
  internationalPublishing: 'publishing',
  award: 'agp',
  grants: 'agp',
  patents: 'agp',
  isInternational: 'bodies',
  isSpecial: 'bodies',
  isLocal: 'bodies',
  isInternationalConference: 'conferences',
  isLocalConference: 'conferences',
  isOrganizing: 'conferences',
  isSupervised: 'thesis',
  isThesis: 'review',
  isBook: 'review',
  isPromotionCommittee: 'review',
  isMain: 'funded',
  isParticipant: 'funded',
  isCenterOrLab: 'funded',
  isUni: 'funded',
  publishedWorks: 'works',
  communityActivities: 'community',
  administrativePositions: 'positions',
};


import { AwardResearchGroup } from '../../shared/ui/award-research-card/award-research-card.component';
@Component({
  selector: 'app-encouraging-application-details',
  templateUrl: './encouraging-application-details.component.html',
  styleUrls: [
    './encouraging-application-details.component.css',
    '../../shared/styles/award-details-dossier.css',
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EncouragingApplicationDetailsComponent
  implements OnInit, OnDestroy
{
  /** عدد البطاقة = عدد البند نفسه (شارة الصف)، وإلا عدد الملفات. */
  readonly fileCardCount = fileCardCount;

  /** مفتاح الجائزة في المصدر المشترك للدرجات. */
  readonly awardKind = 'encouraging' as const;

  // ─────────────────────────────── DI ───────────────────────────────

  /**
   * سطر درجة القسم أعلى عنوانه — الرقم من إعدادات الاستمارة الرسمية فقط
   * (award-hints.data المولّد من config/awardHints في الخادم). بلا حد أقصى
   * معرَّف للقسم لا يُعرض أي سطر، ولا تُكتب أي درجة يدويًا في القالب.
   */
  sectionScoreHint(...sectionKeys: string[]): string {
    const sections = awardHintSections('encouraging');
    const maxes = sectionKeys
      .map((key) => sections.find((section) => section.key === key)?.max)
      .filter((max): max is number => typeof max === 'number' && max > 0);
    if (maxes.length === 0) return '';
    const total = maxes.reduce((sum, max) => sum + max, 0);
    const unit = total >= 3 && total <= 10 ? 'درجات' : 'درجة';
    return `بحد أقصى ${total} ${unit}`;
  }


  /** درجة الصف بجانب عدّاده — من award-scoring.config عبر الحساب المشترك. */
  rowScoreLabel(groupKey: string, field: any): string {
    const group = (this.activityGroups || []).find((entry: any) => entry?.key === groupKey);
    const rowIndex = group ? (group.fields || []).indexOf(field) : -1;
    if (rowIndex < 0) return '';
    return activityRowScoreLabel('encouraging', groupKey, rowIndex);
  }

  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly service = inject(EncouragingService);
  private readonly authService = inject(AuthService);
  private readonly notificationService = inject(NotificationService);
  private readonly confirmationService = inject(ConfirmationService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly fileService = inject(FileService);
  private readonly previewService = inject(AttachmentPreviewService);
  private readonly formRules = inject(FormRulesService);
  private readonly reportsService = inject(ReportsService);
  private readonly destroy$ = new Subject<void>();

  // ─────────────────────────────── State ────────────────────────────
  application: EncouragingApplication | null = null;
  applicationId: string | null = null;
  loading = false;
  error: string | null = null;

  readonly currentRole: UserRole | null =
    this.authService.getCurrentUser()?.role ?? null;

  defaultJudges: EncouragingJudgeOption[] = [];
  judgesLoading = false;

  // Status modal
  showStatusModal = false;
  newStatus: EncouragingStatus = 'pending';
  savingStatus = false;

  // Judges modal
  showJudgeModal = false;
  selectedJudgeIds: string[] = [];
  savingJudges = false;
  judgeAssignmentError: string | null = null;
  judgeSearch = '';

  // المحكّم الرابع
  showFourthPanel = false;
  fourthJudgeCandidateId = '';

  // Delete application
  showDeleteConfirm = false;
  deleting = false;

  // Delete research
  showDeleteResearchConfirm = false;
  researchDeleteTarget: { index: number; id: string } | null = null;
  deletingResearch = false;

  // Evaluations
  evaluations: EncouragingEvaluation[] = [];
  evaluationViews: EncouragingEvaluationView[] = [];
  evaluationsLoading = false;
  evaluationsError: string | null = null;
  myEvaluationId: string | null = null;
  /** تقييم المحكّم نفسه — يظهر في كارته بصفحة التفاصيل (لا يرى سواه) */
  myEvaluationView: EncouragingEvaluationView | null = null;

  // Evaluation summary
  evaluationSummary: EncouragingEvaluationSummary | null = null;
  summaryLoading = false;
  summaryError: string | null = null;

  // Evaluation status modal
  showEvalStatusModal = false;
  evalStatusTarget: EncouragingEvaluation | null = null;
  newEvalStatus = '';
  savingEvalStatus = false;

  // Delete evaluation
  showDeleteEvalConfirm = false;
  evalDeleteTarget: EncouragingEvaluation | null = null;
  deletingEval = false;

  // Reports
  applicationReports: Report[] = [];
  reportsLoading = false;
  reportsError: string | null = null;
  deletingReportId: string | null = null;

  // PDF reports
  reportLoading = false;
  reportViewLoading = false;

  // Judging
  judgingBusy = false;

  // Attachments
  attachmentLoading: Record<string, boolean> = {};
  attachmentError: string | null = null;
  attachmentSearch = '';
  attachmentFilter: AttachmentFilter = 'all';

  // Activity
  activityGroups: EncouragingActivityGroup[] = [];

  // Page navigation / layout
  activeSection = 'sec-overview';
  collapsedSections: Record<string, boolean> = {};
  private spy: IntersectionObserver | null = null;
  private readonly spyVisible = new Set<string>();

  // ─────────────────────────────── Lifecycle ────────────────────────
  ngOnInit(): void {
    this.route.paramMap.pipe(takeUntil(this.destroy$)).subscribe((params) => {
      const id = params.get('id');
      if (!id) {
        this.error = 'معرّف الطلب غير موجود';
        this.cdr.markForCheck();
        return;
      }
      if (id !== this.applicationId) {
        this.applicationId = id;
        this.loadInitialBundle();
      }
    });

  }

  /**
   * التحميل الأولي كتلة واحدة: الطلب + (المحكّمون/التقييمات/الملخص حسب الصلاحية)
   * ثم — بعد معرفة الطلب وقواعد الصلاحية المعتمدة عليه — تقييمي وتقارير الطلب.
   * لا عرض أي قسم قبل اكتمال كتلته، ولا طلب مكرر لتقييمي (كان يُطلب في البداية
   * ثم مجددًا داخل رد الطلب). مسارات التحديث بعد الإجراءات تبقى كما هي.
   */
  private loadInitialBundle(): void {
    if (!this.applicationId) return;
    const appId = this.applicationId;

    this.loading = true;
    this.error = null;
    this.evaluations = [];
    this.evaluationViews = [];
    this.evaluationSummary = null;
    this.defaultJudges = [];
    this.applicationReports = [];
    this.myEvaluationId = null;
    if ('myEvaluationView' in this) (this as any).myEvaluationView = null;
    if (this.canAssignJudges) this.judgesLoading = true;
    if (this.canViewEvaluations) this.evaluationsLoading = true;
    if (this.canViewEvaluationSummary) this.summaryLoading = true;
    this.cdr.markForCheck();

    forkJoin({
      app: this.service.getApplication(appId),
      judges: this.canAssignJudges
        ? loadAllUsers(this.authService, 'judge').pipe(catchError(() => of([] as any[])))
        : of(null),
      evaluations: this.canViewEvaluations
        ? this.service.getEvaluations(appId).pipe(
            catchError((err) => {
              if (!isErrorPresentedGlobally(err)) {
                this.evaluationsError = getComponentErrorMessage(err, 'تعذر تحميل التقييمات');
              }
              return of(null);
            }),
          )
        : of(null),
      summary: this.shouldFetchSummary
        ? this.service.getEvaluationSummary(appId).pipe(
            catchError((err) => {
              if (!isErrorPresentedGlobally(err)) {
                this.summaryError = getComponentErrorMessage(err, 'تعذّر تحميل ملخص التقييمات');
              }
              return of(null);
            }),
          )
        : of(null),
    })
      .pipe(
        takeUntil(this.destroy$),
        switchMap((bundle) => {
          this.application = bundle.app;
          this.activityGroups = sortActivityGroupsByConfig('encouraging', this.buildActivityGroups(), (groupKey) => GROUP_ITEM_FOR_ORDER[groupKey]);

          const mine$ = this.canEvaluate
            ? this.service.getMyEvaluation(appId).pipe(catchError(() => of(null)))
            : of(null);
          const wantsReports =
            this.canSeeReports && !this.isJudgeOwner;
          if (wantsReports) this.reportsLoading = true;
          const reports$ = wantsReports
            ? this.reportsService.getReportsByApplication(appId).pipe(
                catchError((err) => {
                  this.reportsError = getComponentErrorMessage(err, 'تعذّر تحميل تقارير الطلب. أعد المحاولة.');
                  return of(null);
                }),
              )
            : of(null);

          return forkJoin({ mine: mine$, reports: reports$ }).pipe(
            map((extra) => ({ bundle, extra })),
          );
        }),
        finalize(() => {
          this.loading = false;
          this.judgesLoading = false;
          this.evaluationsLoading = false;
          this.summaryLoading = false;
          this.reportsLoading = false;
          if (!this.application && !this.error) {
            this.error = 'لا تملك صلاحية عرض هذا الطلب، أو أنه غير مسند إليك.';
          }
          this.cdr.markForCheck();
        }),
      )
      .subscribe({
        next: ({ bundle, extra }) => {
          if (bundle.judges) this.applyJudges(bundle.judges);
          if (bundle.evaluations) {
            this.evaluations = bundle.evaluations?.evaluations || [];
            this.evaluationViews = this.buildEvaluationViews(this.evaluations);
            if (bundle.evaluations?.summary) {
              this.evaluationSummary = bundle.evaluations.summary;
            }
          }
          if (bundle.summary) {
            this.evaluationSummary = bundle.summary;
          }
          this.applyMyEvaluation(extra.mine);
          if (extra.reports) {
            this.applicationReports = this.filterReportsForViewer((extra.reports as any)?.data || []);
          }
          setTimeout(() => this.setupScrollSpy());
          this.cdr.markForCheck();
          setTimeout(() => this.setupScrollSpy(), 0);
        },
        error: (err) => {
          this.error = getComponentErrorMessage(err, 'تعذّر تحميل بيانات الطلب. تحقّق من الاتصال ثم أعد المحاولة.');
          this.cdr.markForCheck();
        },
      });
  }

  private applyJudges(users: any[]): void {
    this.defaultJudges = users
                .map((u: any): EncouragingJudgeOption | null => {
                  const id = u?.id || u?._id;
                  if (!id) return null;
                  return {
                    id: String(id),
                    fullName: u.fullName || 'بدون اسم',
                    email: u.email || '',
                    scientificDegree: u.scientificDegree || null,
                    college: u.college?.title || u.college || null,
                    department: u.department?.title || u.department || null,
                  };
                })
                .filter((j): j is EncouragingJudgeOption => !!j);
  }

  private applyMyEvaluation(payload: any): void {
    const evaluation = payload?.evaluation ?? null;
    this.myEvaluationId = evaluation?._id ?? null;
    if ('myEvaluationView' in this) {
      (this as any).myEvaluationView = evaluation
        ? (this.buildEvaluationViews([evaluation])[0] ?? null)
        : null;
    }
  }
  ngOnDestroy(): void {
    this.spy?.disconnect();
    this.spy = null;
    this.destroy$.next();
    this.destroy$.complete();
  }

  /** معرّف المستخدم الحالي (يدعم id و _id). */
  private get currentUserId(): string {
    const user = this.authService.getCurrentUser() as {
      id?: string;
      _id?: string;
    } | null;
    return String(user?.id || user?._id || '');
  }

  /** معرّف المحكّم من مدخل تقدّم التحكيم (نص أو كائن). */
  private judgeIdOf(raw: EncouragingJudgeProgress['judgeId']): string {
    return raw && typeof raw === 'object'
      ? String((raw as { _id?: string })._id || '')
      : String(raw || '');
  }

  // ─────────────────────────────── Permissions ──────────────────────
  get canManageStatus(): boolean {
    return this.currentRole === 'admin' || this.currentRole === 'supervisor';
  }

  get canAssignJudges(): boolean {
    return this.currentRole === 'admin' || this.currentRole === 'supervisor';
  }

  get canViewEvaluations(): boolean {
    return this.currentRole === 'supervisor' || this.currentRole === 'admin';
  }

  get canManageEvaluations(): boolean {
    return this.currentRole === 'supervisor' || this.currentRole === 'admin';
  }

  /** الملخص ومتوسطات البنود يُجلبان لكل الأدوار (المتوسطات في جدول الدرجات لأي دور). */
  get shouldFetchSummary(): boolean {
    return true;
  }

  /** متوسطات البنود: للإدارة دائمًا، وللمحكّم والمتقدّم بعد انتهاء الطلب فقط. */
  get canViewScoringAverages(): boolean {
    if (this.currentRole === 'admin' || this.currentRole === 'supervisor') return true;
    return isFinalScoreVisible((this.application as any)?.status);
  }

  get canViewEvaluationSummary(): boolean {
    // الملخّص مخصص للإدارة (المشرف) فقط؛ إذ لا يملك صاحب الطلب
    // ولا المحكّم غير المعيَّن صلاحية عرضه، ومحاولة جلبه تنتج 403
    // كانت تجعل الصفحة تفشل بسبب إعادة التوجيه العامة.
    return this.currentRole === 'supervisor' || this.currentRole === 'admin';
  }

  /** المحكّم صاحب الطلب يُعامَل كمتقدّم عادي على طلبه. */
  get isJudgeOwner(): boolean {
    return this.currentRole === 'judge' && this.isOwner;
  }

  /** أقسام المحكّمين والتقييمات: تختفي عن المحكّم صاحب الطلب كما تختفي عن المتقدّم العادي. */
  get canViewJudgeSections(): boolean {
    return this.currentRole !== 'applicant' && !this.isJudgeOwner;
  }

  get isOwner(): boolean {
    const applicant = (this.application as any)?.applicantId;
    const applicantId =
      typeof applicant === 'string' ? applicant : applicant?._id;
    const userId = this.authService.getCurrentUser()?.id;
    return !!userId && String(applicantId) === String(userId);
  }

  /** الجائزة مغلقة فعليًا (انتهى باب التقديم أو أُغلقت يدويًا). */
  get isAwardClosed(): boolean {
    return isApplicationAwardClosed(this.application);
  }

  /** عرض فقط: الجائزة مغلقة أو الطلب خرج من مرحلة المسودة. */
  get isReadOnlyView(): boolean {
    return this.isAwardClosed || isApplicationSubmitted(this.application);
  }

  get readOnlyBanner(): string {
    return applicationReadOnlyBanner(this.application);
  }

  get canDeleteApplication(): boolean {
    if (this.currentRole === 'admin' || this.currentRole === 'supervisor') {
      return true;
    }
    return this.isOwner && this.isDraft && !this.isAwardClosed;
  }

  get canDeleteResearch(): boolean {
    if (this.currentRole === 'admin' || this.currentRole === 'supervisor') {
      return true;
    }
    return this.isOwner && this.isDraft && !this.isAwardClosed;
  }

  get canEvaluate(): boolean {
    if (this.currentRole !== 'judge' || this.isOwner) return false;
    const judgeId = this.currentUserId;
    if (!judgeId) return false;
    return this.getJudges().some((j) => String(j.id) === judgeId);
  }

  get hasMyEvaluation(): boolean {
    return this.myEvaluationId !== null;
  }

  /**
   * المحكّم (وهو ليس صاحب الطلب) يستطيع إنشاء/عرض تقرير التقييم.
   * المتقدم لا يرى التقرير نهائيًا، والمحكّم إذا كان هو نفسه مقدم الطلب لا يراه.
   */
  get isJudgeNotApplicant(): boolean {
    return this.currentRole === 'judge' && !this.isOwner;
  }

  /** زرّا «إنشاء التقرير / عرض التقرير»: لرئيس اللجنة وللمحكّم (وليس مقدم الطلب). */
  get canGenerateReport(): boolean {
    return (
      (this.currentRole === 'supervisor' || this.isJudgeNotApplicant) &&
      !!this.application
    );
  }

  /**
   * إنهاء التحكيم: مسموح عندما يكون التحكيم «بدأ»، أو عندما يحفظ المحكّم تقييمه
   * بالفعل دون تسجيل «بدء التحكيم» — فحينها نبدأ التحكيم ثم ننهيه تلقائيًا.
   */
  get canFinishJudgingNow(): boolean {
    if (this.judgingBusy || !this.canEvaluate) return false;
    if (this.allowedActions.canFinishJudging.allowed) return true;
    return this.hasMyEvaluation && this.myJudgeProgress !== 'finished';
  }

  get isDraft(): boolean {
    return !!this.application && this.application.status === 'draft';
  }

  /** حالة الطلب الحالية ضمن الحالات القابلة للتعديل (draft / pending). */
  private get isInEditableStatus(): boolean {
    return (
      !!this.application &&
      EDITABLE_STATUSES.includes(this.application.status as EncouragingStatus)
    );
  }

  /**
   * صلاحية تعديل بيانات الطلب:
   *  - المتقدم (صاحب الطلب): فقط عندما تكون الحالة draft أو pending
   *    والجائزة مفتوحة (open).
   *  - الأدمن / المشرف: حسب allowedActions.canEdit.
   */
  get canEditApplication(): boolean {
    if (!this.application) return false;

    // صاحب الطلب: أيًا كان دوره، draft / pending وباب التقديم مفتوح
    if (this.isOwner && this.isInEditableStatus && !this.isAwardClosed) {
      return true;
    }

    if (this.currentRole === 'supervisor') {
      return true;
    }

    if (this.currentRole === 'judge') {
      // المحكّم المعيَّن يعدّل بيانات الطلب في كل الحالات
      // (المسودة تبقى مقفولة عمليًا — لا يُعيَّن محكّم على طلب مسودة)
      return this.canEvaluate;
    }

    return false;
  }

  /** للتوافق مع أي استخدام قديم. */
  get canEdit(): boolean {
    return this.canEditApplication;
  }

  /** زر تعديل المتقدم (صاحب الطلب): نفس حالة الكارت — ظاهر في draft/pending ومعطّل عند إغلاق الجائزة. */
  get applicantEditVisible(): boolean {
    return !!this.application && this.isOwner && this.isInEditableStatus;
  }

  get showEditButton(): boolean {
    return this.applicantEditVisible || this.canEditApplication;
  }

  get editButtonDisabled(): boolean {
    return this.applicantEditVisible && this.isAwardClosed;
  }

  get editButtonReason(): string {
    if (!this.applicantEditVisible || !this.editButtonDisabled) return '';
    return 'لا يمكن التعديل: باب التقديم مغلق حالياً';
  }

  get editButtonLabel(): string {
    if (!this.applicantEditVisible) return 'تعديل البيانات';
    return this.isDraft ? 'استكمال الطلب' : 'تعديل الطلب';
  }

  /** أيقونة المتقدم تطابق الكارت: استكمال للمسودة وقلم للتعديل. */
  get editButtonIcon(): string {
    return this.applicantEditVisible && this.isDraft ? 'fa-file-arrow-up' : 'fa-pen';
  }

  get allowedActions(): ApplicationActions {
    return buildAllowedActions({
      role: this.currentRole || 'applicant',
      judgeProgress: this.myJudgeProgress,
      totalJudges: this.getJudges().length,
      finishedJudges: this.finishedJudgesCount,
      locked: this.isEditLocked,
      lockedReason: this.editLockReason,
    });
  }

  get isEditLocked(): boolean {
    if (!this.application) return false;
    if (this.isDraft && !this.isOwner) return true;
    if (!this.isOwner) return false;
    // المتقدم: القفل عند خروج الحالة من draft / pending أو عند إغلاق الجائزة
    return !this.isInEditableStatus || this.isAwardClosed;
  }

  get editLockReason(): string {
    if (!this.isEditLocked) return '';
    if (this.isDraft && !this.isOwner) {
      return ACTION_REASONS.draftOwnerOnly;
    }
    if (this.isAwardClosed) return 'انتهى باب التقديم';
    const status = this.application?.status;
    if (status === 'under_review' || status === 'evaluated') {
      return ACTION_REASONS.lockedForEdit;
    }
    return 'لا يمكن التعديل في الحالة الحالية للطلب';
  }

  // ─────────────────────────────── Judging progress ─────────────────
  get myJudgeProgress(): string {
    const judgeId = this.currentUserId;
    if (!judgeId) return 'not_started';
    const mine = (this.application?.judgeProgress || []).find(
      (p) => this.judgeIdOf(p.judgeId) === judgeId,
    );
    return mine?.status || 'not_started';
  }

  /**
   * تحديث حالة تقدّم المحكّم الحالي محليًا فور نجاح العملية،
   * حتى تظهر الحالة الجديدة («بدأ/أنهى التحكيم») حتى لو أعاد الباك قائمة تقدّم قديمة.
   */
  private patchLocalJudgeProgress(status: 'started' | 'finished'): void {
    const app = this.application;
    const judgeId = this.currentUserId;
    if (!app || !judgeId) return;
    const entries = [...(app.judgeProgress || [])];
    const index = entries.findIndex(
      (p) => this.judgeIdOf(p.judgeId) === judgeId,
    );
    if (index >= 0) {
      entries[index] = { ...entries[index], status };
    } else {
      entries.push({ judgeId, status });
    }
    this.application = { ...app, judgeProgress: entries };
  }

  get finishedJudgesCount(): number {
    const progress = this.application?.judgeProgress || [];
    if (!progress.length) return 0;
    return progress.filter((p) => p.status === 'finished').length;
  }

  /** نسبة المحكّمين الذين أنهوا التحكيم (لشريط التقدم). */
  get judgesProgressPct(): number {
    const total = this.getJudges().length;
    if (!total) return 0;
    return Math.min(100, Math.round((this.finishedJudgesCount / total) * 100));
  }

  get judgeProgressLabel(): string {
    return this.formRules.judgeProgressLabel(this.myJudgeProgress);
  }

  get judgeProgressColor(): string {
    return this.formRules.judgeProgressColor(this.myJudgeProgress);
  }

  get judgeProgressDescription(): string {
    return (
      this.formRules.judgeProgressTransition(this.myJudgeProgress)
        ?.description || ''
    );
  }

  // ─────────────────────────────── Data loading ─────────────────────
  loadApplication(): void {
    if (!this.applicationId) return;

    this.loading = true;
    this.error = null;
    this.cdr.markForCheck();

    this.service
      .getApplication(this.applicationId)
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.loading = false;
          // لا بيانات ولا خطأ (مثلاً 403 مُعالَج عامًا) — نوضّح السبب بدل صفحة فاضية.
          if (!this.application && !this.error) {
            this.error = 'لا تملك صلاحية عرض هذا الطلب، أو أنه غير مسند إليك.';
          }
          this.cdr.markForCheck();
        }),
      )
      .subscribe({
        next: (app) => {
          this.application = app;
          this.activityGroups = sortActivityGroupsByConfig('encouraging', this.buildActivityGroups(), (groupKey) => GROUP_ITEM_FOR_ORDER[groupKey]);
          this.loadMyEvaluation();
          if (this.allowedActions.canViewReports.allowed && !this.isJudgeOwner) {
            this.loadApplicationReports();
          }
          this.cdr.markForCheck();
          // بعد رسم الأقسام نربط مراقب التمرير بالتنقل الجانبي
          setTimeout(() => this.setupScrollSpy(), 0);
        },
        error: (err) => {
          this.error = getComponentErrorMessage(err, 'تعذّر تحميل بيانات الطلب. تحقّق من الاتصال ثم أعد المحاولة.');
          this.cdr.markForCheck();
        },
      });
  }

  refresh(): void {
    this.loadApplication();
  }

  private loadMyEvaluation(): void {
    if (!this.applicationId || !this.canEvaluate) return;
    this.service
      .getMyEvaluation(this.applicationId)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (payload) => {
          const evaluation = payload?.evaluation ?? null;
          this.myEvaluationId = evaluation?._id ?? null;
          // المحكّم يرى تقييمه هو في كارته بصفحة التفاصيل — ولا يرى غيره
          this.myEvaluationView = evaluation
            ? (this.buildEvaluationViews([evaluation])[0] ?? null)
            : null;
          this.cdr.markForCheck();
        },
        error: () => {
          this.myEvaluationId = null;
          this.myEvaluationView = null;
          this.cdr.markForCheck();
        },
      });
  }

  loadJudgesList(): void {
    this.judgesLoading = true;
    loadAllUsers(this.authService, 'judge')
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.judgesLoading = false;
          this.cdr.markForCheck();
        }),
      )
      .subscribe({
        next: (users: any[]) => {
          this.defaultJudges = users
            .map((u: any): EncouragingJudgeOption | null => {
              const id = u?.id || u?._id;
              if (!id) return null;
              return {
                id: String(id),
                fullName: u.fullName || 'بدون اسم',
                email: u.email || '',
                scientificDegree: u.scientificDegree || null,
                college: u.college?.title || u.college || null,
                department: u.department?.title || u.department || null,
              };
            })
            .filter((j): j is EncouragingJudgeOption => !!j);
          this.cdr.markForCheck();
        },
        error: () => {
          this.defaultJudges = [];
          this.cdr.markForCheck();
        },
      });
  }

  // ─────────────────────────────── Status update ────────────────────
  openStatusModal(): void {
    if (!this.canManageStatus || !this.application) return;

    // يبدأ من أول حالة متاحة مختلفة عن الحالة الحالية
    this.newStatus =
      this.availableStatusOptions[0]?.value ??
      (this.application.status as EncouragingStatus);
    this.showStatusModal = true;
    this.cdr.markForCheck();
  }

  /** الحالات المتاحة للتغيير — مع استبعاد الحالة الحالية */
  get availableStatusOptions(): Array<{
    value: EncouragingStatus;
    label: string;
  }> {
    const current = this.application?.status;
    return this.statusOptions.filter((opt) => opt.value !== current);
  }

  closeStatusModal(): void {
    this.showStatusModal = false;
    this.savingStatus = false;
  }

  async saveStatus(): Promise<void> {
    if (!this.applicationId || !this.application) return;

    const from = this.getStatusLabel(this.application.status);
    const to = this.getStatusLabel(this.newStatus);
    if (this.application.status === this.newStatus) {
      this.notificationService.showError(`الطلب بالفعل في حالة "${to}"`);
      return;
    }

    const confirmed = await this.confirmationService.confirm(
      `سيتم تغيير حالة الطلب من "${from}" إلى "${to}". ${
        this.newStatus === 'evaluated'
          ? 'بعد الاعتماد تُقفل التقييمات ولا يمكن تعديلها.'
          : 'سيتم تسجيل التغيير في سجل الطلب.'
      }`,
      {
        title: 'تأكيد تغيير الحالة',
        confirmText: 'نعم، غيّر الحالة',
        cancelText: 'إلغاء',
        tone: this.newStatus === 'evaluated' ? 'warning' : 'primary',
      },
    );
    if (!confirmed) return;

    this.savingStatus = true;
    this.service
      .updateApplicationStatus({
        applicationId: this.applicationId,
        status: this.newStatus,
      })
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.savingStatus = false;
          this.cdr.markForCheck();
        }),
      )
      .subscribe({
        next: () => {
          this.closeStatusModal();
          this.notificationService.showSuccess(
            'تم تحديث حالة الطلب بنجاح',
            'تم بنجاح',
          );
          this.loadApplication();
        },
        error: (err) => {
          if (!isErrorPresentedGlobally(err)) {
            this.notificationService.showError(
              getComponentErrorMessage(err, 'فشل تحديث الحالة'),
            );
          }
          this.cdr.markForCheck();
        },
      });
  }

  // ─────────────────────────────── Judges assignment ────────────────
  openJudgeModal(): void {
    if (!this.canAssignJudges || !this.application) return;
    // تعيين المحكمين متاح فقط بعد إغلاق الجائزة
    if (!this.isAwardClosed) return;
    // المحكّم الرابع بعد تعيينه عضو عادي في القائمة — يظهر ويُدار معهم.
    this.selectedJudgeIds = this.getJudges().map((j) => j.id);
    this.judgeAssignmentError = null;
    this.showJudgeModal = true;
  }

  closeJudgeModal(): void {
    this.showJudgeModal = false;
    this.savingJudges = false;
    this.judgeAssignmentError = null;
    this.judgeSearch = '';
  }

  filteredJudges(): EncouragingJudgeOption[] {
    const applicantId = this.applicantIdValue;
    const candidates = this.defaultJudges.filter(
      (j) => String(j.id) !== applicantId,
    );
    const q = (this.judgeSearch || '').trim().toLowerCase();
    if (!q) return candidates;
    return candidates.filter((j) =>
      [j.fullName, j.email, j.college, j.department, j.scientificDegree]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q)),
    );
  }

  getJudgeOptionName(id: string): string {
    return this.defaultJudges.find((j) => j.id === id)?.fullName || 'محكّم';
  }

  toggleJudge(judgeId: string): void {
    if (String(judgeId) === this.applicantIdValue) {
      this.judgeAssignmentError = 'لا يمكن تعيين مقدّم الطلب محكّمًا على طلبه';
      this.cdr.markForCheck();
      return;
    }
    const idx = this.selectedJudgeIds.indexOf(judgeId);
    if (idx >= 0) {
      this.selectedJudgeIds = this.selectedJudgeIds.filter(
        (id) => id !== judgeId,
      );
    } else if (this.selectedJudgeIds.length >= this.requiredJudgesCount) {
      // بلغ الحد المسموح — لا يُسمح بالزيادة.
      this.judgeAssignmentError = this.judgeCountError;
      this.cdr.markForCheck();
      return;
    } else {
      this.selectedJudgeIds = [...this.selectedJudgeIds, judgeId];
    }
  }

  isJudgeSelected(judgeId: string): boolean {
    return this.selectedJudgeIds.includes(judgeId);
  }

  get judgeRules(): JudgeAssignmentRules {
    return this.formRules.judgeAssignmentRules('encouraging');
  }

  /** معرّف مقدّم الطلب — لا يُعيَّن محكّمًا على طلبه أبدًا. */
  get applicantIdValue(): string {
    const applicant: any = (this.application as any)?.applicantId;
    if (!applicant) return '';
    return typeof applicant === 'object'
      ? String(applicant._id || applicant.id || '')
      : String(applicant);
  }

  /** المحكّم الرابع متاح (أهلية) أو مفعّل فعلًا — عندها الحد الأقصى 4 بدل 3. */
  get hasFourthSlot(): boolean {
    return (
      !!(this.application as any)?.fourthJudgeEligible ||
      (this.application?.judgeProgress || []).some(
        (p: any) => p?.slot === 'fourth',
      )
    );
  }

  get requiredJudgesCount(): number {
    return this.judgeRules.max + (this.hasFourthSlot ? 1 : 0);
  }

  get minJudgesCount(): number {
    return this.judgeRules.min;
  }

  get judgeCountError(): string {
    if (this.requiredJudgesCount === this.judgeRules.max) {
      return this.judgeRules.countMessage;
    }
    return `قائمة المحكّمين: يلزم من ${this.minJudgesCount} إلى ${this.requiredJudgesCount} محكّم`;
  }

  get judgeCountHint(): string {
    if (this.hasFourthSlot) {
      return `قائمة المحكّمين: من ${this.minJudgesCount} إلى ${this.requiredJudgesCount} محكّم (بما فيهم المحكّم الرابع).`;
    }
    return this.judgeRules.hint;
  }

  get isJudgeCountValid(): boolean {
    const count = this.selectedJudgeIds.length;
    return count >= this.minJudgesCount && count <= this.requiredJudgesCount;
  }

  get judgeCountRange(): string {
    return this.judgeRules.isExact
      ? `${this.requiredJudgesCount}`
      : `${this.minJudgesCount} - ${this.requiredJudgesCount}`;
  }

  get isBelowRecommendedCount(): boolean {
    return this.judgeRules.isBelowRecommended(this.selectedJudgeIds.length);
  }

  get judgeCountState(): 'ok' | 'below' | 'over' {
    const count = this.selectedJudgeIds.length;
    if (count > this.requiredJudgesCount) return 'over';
    if (this.isBelowRecommendedCount) return 'below';
    return 'ok';
  }


  saveJudges(): void {
    if (!this.applicationId || !this.canAssignJudges) return;

    if (!this.isJudgeCountValid) {
      this.judgeAssignmentError = this.judgeCountError;
      this.cdr.markForCheck();
      return;
    }

    if (this.applicantIdValue && this.selectedJudgeIds.some((id) => String(id) === this.applicantIdValue)) {
      this.judgeAssignmentError = 'لا يمكن تعيين مقدّم الطلب محكّمًا على طلبه';
      this.cdr.markForCheck();
      return;
    }
    this.savingJudges = true;
    this.judgeAssignmentError = null;

    this.service
      .assignJudgers({
        applicationId: this.applicationId,
        judgeIds: this.selectedJudgeIds,
      })
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.savingJudges = false;
          this.cdr.markForCheck();
        }),
      )
      .subscribe({
        next: () => {
          this.closeJudgeModal();
          this.notificationService.showSuccess(
            'تم تعيين المحكمين بنجاح',
            'تم بنجاح',
          );
          this.loadApplication();
        },
        error: (err) => {
          this.judgeAssignmentError = getComponentErrorMessage(
            err,
            'فشل تعيين المحكمين',
          );
          this.cdr.markForCheck();
        },
      });
  }

  // ─────────────────────────── المحكّم الرابع ─────────────────────

  /** المحكّم الرابع: المحكّم الذي له دور fourth في تقدّم المحكّمين. */
  get fourthJudgeIdValue(): string {
    const entry = (this.application?.judgeProgress || []).find(
      (item) => item?.slot === 'fourth',
    );
    const judge = entry?.judgeId as any;
    return typeof judge === 'object'
      ? String(judge?._id || '')
      : String(judge || '');
  }

  get isFourthActive(): boolean {
    return !!this.fourthJudgeIdValue;
  }

  get fourthRequiredCount(): number {
    return 3;
  }

  get fourthFinishedCount(): number {
    return (this.application?.judgeProgress || []).filter(
      (item) =>
        (item?.slot || 'primary') === 'primary' && item?.status === 'finished',
    ).length;
  }

  /** الأهلية تأتي من حقل الطلب `fourthJudgeEligible`. */
  get fourthAvailable(): boolean {
    return !!this.application?.fourthJudgeEligible && !this.isFourthActive;
  }

  get fourthStatusLabel(): string {
    if (this.isFourthActive) return 'مفعّل';
    if (this.fourthAvailable) return 'متاح الآن';
    return 'غير متاح بعد';
  }

  get fourthAssignedJudgeName(): string {
    const id = this.fourthJudgeIdValue;
    if (!id) return '—';
    const fromOptions = this.defaultJudges.find((j) => j.id === id)?.fullName;
    return fromOptions || this.getJudgeNameById(id);
  }

  /** مرشحو المحكّم الرابع: كل المحكّمين عدا المعيّنين ومقدّم الطلب. */
  get fourthJudgeCandidates(): EncouragingJudgeOption[] {
    const assigned = new Set(this.getJudges().map((j) => String(j.id)));
    const applicantId = this.applicantIdValue;
    return this.defaultJudges.filter(
      (j) => !assigned.has(String(j.id)) && String(j.id) !== applicantId,
    );
  }

  /** تعيين المحكّم الرابع من قائمة المودال: يُضاف آخرًا فيصبح صاحب خانة fourth. */
  assignFourthJudge(judgeId?: string): void {
    if (!this.applicationId || !this.canAssignJudges || !this.isAwardClosed) return;
    const fourthId = String(judgeId || this.fourthJudgeCandidateId || '');
    if (!fourthId) return;
    if (fourthId === this.applicantIdValue) {
      this.judgeAssignmentError = 'لا يمكن تعيين مقدّم الطلب محكّمًا على طلبه';
      this.cdr.markForCheck();
      return;
    }
    const currentIds = this.getJudges().map((j) => String(j.id));
    if (currentIds.includes(fourthId)) return;

    this.savingJudges = true;
    this.judgeAssignmentError = null;
    this.service
      .assignJudgers({
        applicationId: this.applicationId,
        judgeIds: [...currentIds, fourthId],
      })
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.savingJudges = false;
          this.cdr.markForCheck();
        }),
      )
      .subscribe({
        next: () => {
          this.fourthJudgeCandidateId = '';
          this.closeFourthPanel();
          this.notificationService.showSuccess(
            'تم تعيين المحكّم الرابع بنجاح',
            'تم بنجاح',
          );
          this.loadApplication();
        },
        error: (err) => {
          this.judgeAssignmentError = getComponentErrorMessage(
            err,
            'فشل تعيين المحكّم الرابع',
          );
          this.cdr.markForCheck();
        },
      });
  }

  isFourthJudge(judgeId: string): boolean {
    return (
      !!this.fourthJudgeIdValue && this.fourthJudgeIdValue === String(judgeId)
    );
  }

  /** كل المحكّمين المعيّنين حاليًا — المحكّم الرابع عضو عادي بعد تفعيله. */
  getPrimaryJudges(): EncouragingJudgeView[] {
    return this.getJudges();
  }

  /** فتح حالة المحكّم الرابع في نافذة مستقلة (ظاهرة بدون تمرير الصفحة). */
  openFourthPanel(): void {
    if (!this.canAssignJudges) return;
    this.showFourthPanel = true;
    this.cdr.markForCheck();
  }

  closeFourthPanel(): void {
    this.showFourthPanel = false;
    this.cdr.markForCheck();
  }

  // ─────────────────────────────── Judging actions ─────────────────
  startJudging(): void {
    if (!this.applicationId || this.judgingBusy) return;
    if (!this.allowedActions.canStartJudging.allowed) {
      this.showWarning(
        this.allowedActions.canStartJudging.reason ||
          'غير مسموح ببدء التحكيم في الوقت الحالي',
      );
      return;
    }

    this.confirmationService.confirmAction('startJudging').then((confirmed) => {
      if (!confirmed) return;
      this.runJudgingAction(
        this.service.startJudging(this.applicationId!),
        'started',
      );
    });
  }

  finishJudging(): void {
    if (!this.applicationId || this.judgingBusy) return;
    if (!this.canFinishJudgingNow) {
      this.showWarning(
        this.allowedActions.canFinishJudging.reason ||
          'غير مسموح بإنهاء التحكيم في الوقت الحالي',
      );
      return;
    }

    this.confirmationService
      .confirmAction('finishJudging')
      .then((confirmed) => {
        if (!confirmed) return;
        const id = this.applicationId!;
        // المحكّم حفظ تقييمه دون تسجيل «بدء التحكيم»: نبدأ التحكيم ثم ننهيه
        const request =
          this.myJudgeProgress === 'not_started'
            ? this.service.startJudging(id).pipe(
                // إن كان «بدء التحكيم» غير متاح (بدأ بالفعل من الخلفية) نُكمل الإنهاء
                catchError(() => of(null)),
                switchMap(() => this.service.finishJudging(id)),
              )
            : this.service.finishJudging(id);
        this.runJudgingAction(request, 'finished');
      });
  }

  private runJudgingAction(
    request: Observable<EncouragingApplication>,
    successStatus: 'started' | 'finished',
  ): void {
    this.judgingBusy = true;
    this.error = null;
    this.cdr.markForCheck();

    request
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.judgingBusy = false;
          this.cdr.markForCheck();
        }),
      )
      .subscribe({
        next: (app) => {
          this.application = app;
          // الحالة تتغيّر فورًا دون انتظار إعادة تحميل الصفحة
          if (this.myJudgeProgress !== successStatus) {
            this.patchLocalJudgeProgress(successStatus);
          }
          this.notificationService.showSuccess(
            successStatus === 'finished'
              ? 'تم إنهاء التحكيم بنجاح'
              : 'تم بدء التحكيم بنجاح',
            'تم بنجاح',
          );
          this.cdr.markForCheck();
        },
        error: (err) => {
          const status = Number((err as any)?.status || 0);
          if (status === 409) {
            this.showWarning(
              'الطلب اتغيّر في نفس الوقت — حدّث الصفحة وحاول تاني',
            );
            this.loadApplication();
            return;
          }
          if (status === 429) {
            this.showWarning('طلبات كتير في وقت قصير — استنى شوية وحاول تاني');
            return;
          }
          // الباك بيرفض العملية لأن بيانات الطلب نفسه (لا التحكيم) غير صالحة — نوضّح السبب.
          const dataErrors = this.applicationDataErrors(err);
          if (dataErrors.length) {
            this.error =
              'تعذّر تغيير حالة التحكيم: بيانات الطلب نفسه غير صالحة — ' +
              dataErrors.join('، ') +
              '. صحّح بيانات الطلب من «تعديل الطلب» ثم أعد المحاولة.';
            this.cdr.markForCheck();
            return;
          }
          if (!isErrorPresentedGlobally(err)) {
            this.notificationService.showError(
              getComponentErrorMessage(err, 'فشل تحديث حالة التحكيم'),
            );
          }
          this.cdr.markForCheck();
        },
      });
  }

  /**
   * أخطاء حقول الطلب الراجعة من الباك (422) عند محاولة تغيير حالة التحكيم:
   * الباك بيحفظ مستند الطلب كامل، فأي قيمة قديمة غير صالحة بتوقف العملية كلها.
   */
  private applicationDataErrors(err: unknown): string[] {
    const raw = (err as { error?: { errors?: unknown } })?.error?.errors;
    if (!Array.isArray(raw) || raw.length === 0) return [];

    const messages = new Set<string>();
    for (const item of raw) {
      const field = String((item as { field?: string })?.field || '');
      if (field.startsWith('internationalPublishing')) {
        messages.add(
          'بيانات النشر الدولي (h-index / الاستشهادات) محفوظة بشكل غير صالح',
        );
      } else if (field.startsWith('scientificActivity')) {
        messages.add(
          'نوع أحد الأنشطة العلمية/المجتمعية غير مسموح في قطاع العلوم',
        );
      }
    }
    if (messages.size === 0) {
      messages.add('البيانات المحفوظة لا تطابق قواعد الجائزة');
    }
    return [...messages];
  }

  openEvaluation(): void {
    if (!this.canEvaluate || !this.applicationId) return;
    this.router.navigateByUrl(
      encouragingEvaluationRoute('judge', this.applicationId),
    );
  }

  // ─────────────────────────────── Evaluations ──────────────────────
  loadEvaluations(): void {
    if (!this.applicationId || !this.canViewEvaluations) return;
    this.evaluationsLoading = true;
    this.evaluationsError = null;
    this.service
      .getEvaluations(this.applicationId)
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.evaluationsLoading = false;
          this.cdr.markForCheck();
        }),
      )
      .subscribe({
        next: (payload) => {
          this.evaluations = payload?.evaluations || [];
          this.evaluationViews = this.buildEvaluationViews(this.evaluations);
          if (payload?.summary) {
            this.evaluationSummary = payload.summary;
          }
          this.cdr.markForCheck();
        },
        error: (err) => {
          if (!isErrorPresentedGlobally(err)) {
            this.evaluationsError = getComponentErrorMessage(
              err,
              'تعذر تحميل التقييمات',
            );
          }
          this.evaluations = [];
          this.cdr.markForCheck();
        },
      });
  }

  loadEvaluationSummary(): void {
    // الملخّص يُجلب أيضًا للمحكّم والمتقدّم بعد انتهاء الطلب، لأن قسم
    // «طريقة احتساب الدرجات» وحده يعرض متوسطات البنود لهما.
    if (!this.applicationId || !this.canViewScoringAverages) return;
    this.summaryLoading = true;
    this.summaryError = null;
    this.service
      .getEvaluationSummary(this.applicationId)
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.summaryLoading = false;
          this.cdr.markForCheck();
        }),
      )
      .subscribe({
        next: (summary) => {
          this.evaluationSummary = summary;
          this.cdr.markForCheck();
        },
        error: (err) => {
          if (!isErrorPresentedGlobally(err)) {
            this.summaryError = getComponentErrorMessage(
              err,
              'تعذّر تحميل ملخص التقييمات',
            );
          }
          this.cdr.markForCheck();
        },
      });
  }

  openEvalStatusModal(evaluation: EncouragingEvaluation): void {
    if (!this.canManageEvaluations || !this.applicationId || !evaluation._id)
      return;
    this.evalStatusTarget = evaluation;
    const current = evaluation.statusOfJudgment || '';
    const options = this.evaluationStatusOptions;
    this.newEvalStatus = options.includes(current)
      ? current
      : (options[0] ?? '');
    this.showEvalStatusModal = true;
  }

  closeEvalStatusModal(): void {
    this.showEvalStatusModal = false;
    this.savingEvalStatus = false;
    this.evalStatusTarget = null;
  }

  saveEvalStatus(): void {
    if (!this.applicationId || !this.evalStatusTarget?._id) return;
    this.savingEvalStatus = true;
    this.service
      .updateEvaluationStatus(
        this.applicationId,
        this.evalStatusTarget._id,
        this.newEvalStatus,
      )
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.savingEvalStatus = false;
          this.cdr.markForCheck();
        }),
      )
      .subscribe({
        next: () => {
          this.closeEvalStatusModal();
          this.notificationService.showSuccess(
            'تم تحديث حالة التقييم بنجاح',
            'تم بنجاح',
          );
          this.loadEvaluations();
          this.loadEvaluationSummary();
        },
        error: (err) => {
          if (!isErrorPresentedGlobally(err)) {
            this.notificationService.showError(
              getComponentErrorMessage(err, 'فشل تحديث حالة التقييم'),
            );
          }
        },
      });
  }

  async openDeleteEvalConfirm(
    evaluation: EncouragingEvaluation,
  ): Promise<void> {
    if (!this.canManageEvaluations || !evaluation._id) return;
    const confirmed = await this.confirmationService.confirm(
      'سيتم حذف تقييم المحكم نهائيًا، ولا يمكن التراجع عن هذه الخطوة.',
      {
        title: 'حذف تقييم المحكم',
        confirmText: 'نعم، احذف',
        cancelText: 'إلغاء',
        tone: 'danger',
      },
    );
    if (!confirmed) return;
    this.evalDeleteTarget = evaluation;
    this.executeDeleteEval();
  }

  cancelDeleteEval(): void {
    this.showDeleteEvalConfirm = false;
    this.evalDeleteTarget = null;
    this.deletingEval = false;
  }

  executeDeleteEval(): void {
    if (!this.applicationId || !this.evalDeleteTarget?._id) return;
    this.deletingEval = true;
    this.service
      .deleteEvaluation(this.applicationId, this.evalDeleteTarget._id)
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.deletingEval = false;
          this.cdr.markForCheck();
        }),
      )
      .subscribe({
        next: () => {
          this.cancelDeleteEval();
          this.notificationService.showSuccess(
            'تم حذف التقييم بنجاح',
            'تم بنجاح',
          );
          this.loadEvaluations();
          this.loadEvaluationSummary();
        },
        error: (err) => {
          if (!isErrorPresentedGlobally(err)) {
            this.notificationService.showError(
              getComponentErrorMessage(err, 'فشل حذف التقييم'),
            );
          }
        },
      });
  }

  // ─────────────────────────────── Reports ─────────────────────────
    /** فلترة قائمة التقارير حسب دور المشاهِد (متقدم: مشرف فقط — محكّم: هو + المشرف — إدارة: الكل). */
  private filterReportsForViewer(all: any[]): any[] {
    const roleOf = (r: any): string =>
      String(r?.ownerRole || r?.createdBy?.role || r?.uploadedBy?.role || '').toLowerCase();
    const isSupervisorReport = (r: any): boolean => roleOf(r) === 'supervisor';

    if (this.currentRole === 'applicant') {
      return (all || []).filter(isSupervisorReport);
    }
    if (this.currentRole !== 'judge') {
      return all || [];
    }

    const user = this.authService.getCurrentUser() as any;
    const myId = String(user?.id || '');
    const norm = (s: unknown): string =>
      String(s ?? '')
        .replace(/[_\s]+/g, ' ')
        .replace(/[\u200e\u200f\u200b]/g, '')
        .trim()
        .toLowerCase();
    const myName = norm(user?.fullName);
    const nameCore = myName
      .split(' ')
      .filter((w) => w && w.replace(/[./\\-]/g, '') !== 'د' && w !== 'dr' && w.length > 1)
      .join(' ');

    const ownerId = (r: any): string => {
      const cand =
        r?.judgeId ?? r?.judge ?? r?.createdBy ?? r?.generatedBy ?? r?.ownerId ?? r?.uploadedBy;
      return typeof cand === 'object' && cand !== null
        ? String((cand as any)._id || '')
        : String(cand || '');
    };

    return (all || []).filter((r: any) => {
      if (isSupervisorReport(r)) return true;
      const owner = ownerId(r);
      if (owner) return owner === myId;
      const fn = norm(r?.filename);
      if (!fn) return false;
      return (
        (!!myName && fn.includes(myName)) ||
        (!!nameCore && fn.includes(nameCore))
      );
    });
  }

private loadApplicationReports(): void {
    if (!this.applicationId) return;
    this.reportsLoading = true;
    this.reportsError = null;
    this.cdr.markForCheck();

    this.reportsService
      .getReportsByApplication(this.applicationId)
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.reportsLoading = false;
          this.cdr.markForCheck();
        }),
      )
      .subscribe({
        next: (res) => {
          const all = (res as any)?.data || [];
          this.applicationReports = this.filterReportsForViewer(all);
          this.cdr.markForCheck();
        },
        error: (err) => {
          this.reportsError = getComponentErrorMessage(
            err,
            'تعذّر تحميل تقارير الطلب. أعد المحاولة.',
          );
          this.cdr.markForCheck();
        },
      });
  }

  /** يظهر قسم التقارير والمستندات لكل من يملك صلاحية عرض التقارير. */
  get canSeeReports(): boolean {
    return (
      this.currentRole === 'admin' ||
      this.currentRole === 'supervisor' ||
      this.isJudgeNotApplicant ||
      (this.currentRole === 'applicant' && this.isOwner)
    );
  }

  get showReportsSection(): boolean {
    return (this.allowedActions.canViewReports.allowed ||
        (this.currentRole === 'applicant' && this.isOwner)) &&
        !this.isJudgeOwner;
  }

  reportDate(report: Report): string {
    const raw = (report as any)?.createdAt || (report as any)?.generatedAt;
    return this.formatDateTime(raw);
  }

  viewStoredReport(report: Report): void {
    if (!this.canSeeReports) return;
    if (!report?._id) {
      this.notificationService.showWarning(
        REPORT_NOT_CREATED_NOTICE.message,
        REPORT_NOT_CREATED_NOTICE.title,
      );
      this.cdr.markForCheck();
      return;
    }
    this.fileService
      .fetchReportViewBlob({ id: report._id })
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (blob) =>
          this.previewService.open(blob, report.filename || 'report.pdf'),
        error: (err) => {
          this.handleReportViewError(err);
          this.cdr.markForCheck();
        },
      });
  }

  deleteStoredReport(report: Report): void {
    if (!report?._id || this.deletingReportId) return;

    this.confirmationService.confirm('سيتم حذف هذا التقرير نهائيًا. هل تريد المتابعة؟', { title: 'حذف التقرير', confirmText: 'حذف', cancelText: 'إلغاء' }).then((confirmed) => {
      if (!confirmed) return;
      this.deletingReportId = report._id;
      this.cdr.markForCheck();

      this.reportsService
        .deleteReportById(report._id)
        .pipe(
          takeUntil(this.destroy$),
          finalize(() => {
            this.deletingReportId = null;
            this.cdr.markForCheck();
          }),
        )
        .subscribe({
          next: (res) => {
            this.notificationService.showSuccess(
              res?.message || 'تم حذف التقرير.',
              'تم بنجاح',
            );
            this.loadApplicationReports();
          },
          error: (err) => {
            if (!isErrorPresentedGlobally(err)) {
              this.notificationService.showError(
                getComponentErrorMessage(err, 'تعذّر حذف التقرير. أعد المحاولة.'),
              );
            }
            this.cdr.markForCheck();
          },
        });
    });
  }

  downloadEvaluationReport(): void {
    if (!this.applicationId || this.reportLoading) return;

    this.reportLoading = true;
    this.error = null;
    this.cdr.markForCheck();

    this.getEvaluationPdf().subscribe({
      next: (blob) => {
        this.reportLoading = false;
        this.downloadBlob(blob, this.buildReportFileName());
        this.cdr.markForCheck();
      },
      error: (err) => {
        this.reportLoading = false;
        this.handleReportError(err);
        this.cdr.markForCheck();
      },
    });
  }

  viewEvaluationReport(): void {
    if (
      !this.canGenerateReport ||
      !this.applicationId ||
      this.reportViewLoading
    )
      return;

    this.reportViewLoading = true;
    this.error = null;
    this.cdr.markForCheck();

    this.getEvaluationPdf().subscribe({
      next: (blob) => {
        this.reportViewLoading = false;
        this.previewService.open(blob, this.buildReportFileName());
        this.cdr.markForCheck();
      },
      error: (err) => {
        this.reportViewLoading = false;
        this.handleReportViewError(err);
        this.cdr.markForCheck();
      },
    });
  }

  private getEvaluationPdf(): Observable<Blob> {
    return this.currentRole === 'supervisor' || this.currentRole === 'admin'
      ? this.service.getSupervisorEvaluationPdf(this.applicationId!)
      : this.service.getJudgeEvaluationPdf(this.applicationId!);
  }

  private buildReportFileName(): string {
    const code =
      this.application?.referenceCode || this.applicationId || 'application';
    return `تقرير-تقييم-${code}.pdf`;
  }

  private handleReportViewError(err: unknown): void {
    this.error = null;
    const notice = getReportViewNotice(err);
    this.notificationService.showWarning(notice.message, notice.title);
  }

  private handleReportError(err: unknown): void {
    const status = Number((err as any)?.status || 0);
    if (status === 403) {
      this.showWarning('غير مسموح لك بإنشاء التقرير في الوقت الحالي');
      return;
    }
    if (status === 429) {
      this.showWarning('طلبات كتير في وقت قصير — استنى شوية وحاول تاني');
      return;
    }
    if (!isErrorPresentedGlobally(err)) {
      this.notificationService.showError(
        getComponentErrorMessage(err, 'تعذّر إنشاء التقرير. أعد المحاولة.'),
      );
    }
  }

  private downloadBlob(blob: Blob, fileName: string): void {
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
  }

  // ─────────────────────────────── Delete application ──────────────
  async openDeleteConfirm(): Promise<void> {
    if (!this.canDeleteApplication) return;
    const confirmed = await this.confirmationService.confirm(
      'سيتم حذف طلب جائزة الجامعة التشجيعية وكل مرفقاته نهائيًا، ولا يمكن التراجع.',
      {
        title: 'حذف طلب جائزة الجامعة التشجيعية',
        confirmText: 'نعم، احذف',
        cancelText: 'إلغاء',
        tone: 'danger',
      },
    );
    if (!confirmed) return;
    this.executeDelete();
  }

  cancelDelete(): void {
    this.showDeleteConfirm = false;
    this.deleting = false;
  }

  executeDelete(): void {
    if (!this.applicationId || !this.canDeleteApplication) return;

    this.deleting = true;
    this.service
      .deleteApplication(this.applicationId)
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.deleting = false;
          this.cdr.markForCheck();
        }),
      )
      .subscribe({
        next: () => {
          this.showDeleteConfirm = false;
          this.notificationService.showSuccess(
            'تم حذف طلب جائزة الجامعة التشجيعية بنجاح',
            'تم بنجاح',
          );
          this.router.navigateByUrl(encouragingListRoute(this.currentRole));
        },
        error: (err) => {
          if (!isErrorPresentedGlobally(err)) {
            this.notificationService.showError(
              getComponentErrorMessage(
                err,
                'فشل حذف طلب جائزة الجامعة التشجيعية، حاول مرة أخرى',
              ),
            );
          }
          this.cdr.markForCheck();
        },
      });
  }

  // ─────────────────────────────── Attachments ─────────────────────
  viewFile(url?: string | null, name?: string): void {
    if (!url) return;
    this.attachmentLoading[url] = true;
    this.attachmentError = null;
    this.cdr.markForCheck();

    this.fileService
      .fetchAttachmentViewBlob({ url })
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (blob) => {
          this.attachmentLoading[url] = false;
          this.previewService.open(blob, name || 'ملف');
          this.cdr.markForCheck();
        },
        error: async (err) => {
          this.attachmentLoading[url] = false;
          if (isErrorPresentedGlobally(err)) {
            this.attachmentError = null;
          } else {
            this.attachmentError = (await this.fileService.parseBlobError(err)) || 'تعذّر تنزيل الملف. أعد المحاولة.';
          }
          this.cdr.markForCheck();
        },
      });
  }

  downloadFile(url?: string | null, name?: string): void {
    if (!url) return;
    this.attachmentLoading[url] = true;
    this.attachmentError = null;
    this.cdr.markForCheck();

    this.fileService
      .downloadAttachment({ url }, name || 'attachment')
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: () => {
          this.attachmentLoading[url] = false;
          this.cdr.markForCheck();
        },
        error: async (err) => {
          this.attachmentLoading[url] = false;
          if (!isErrorPresentedGlobally(err)) {
            this.attachmentError = (await this.fileService.parseBlobError(err)) || 'تعذّر تنزيل الملف. أعد المحاولة.';
          }
          this.cdr.markForCheck();
        },
      });
  }

  fileNameFromUrl(url?: string | null): string {
    if (!url) return 'ملف';
    const decoded = decodeURIComponent(url.split('/').pop() || '');
    return decoded || 'ملف';
  }

  isFileLoading(url?: string | null): boolean {
    return !!url && !!this.attachmentLoading[url];
  }

  /** إخفاء تنبيه خطأ المرفقات بعد عرضه. */
  clearAttachmentError(): void {
    this.attachmentError = null;
    this.cdr.markForCheck();
  }

  /** ✅ يرجع مرفقات البحث كـ Key/Value (يدعم object أو array) */
  getAttachmentEntries(
    attachments: unknown,
  ): Array<{ key: string; value: string }> {
    if (!attachments) return [];
    if (Array.isArray(attachments)) {
      return attachments
        .map((item: any, index: number) => {
          const url = item?.url || item?.path || item?.file || item;
          if (typeof url !== 'string' || !url) return null;
          return { key: item?.name || `مرفق ${index + 1}`, value: url };
        })
        .filter((x): x is { key: string; value: string } => !!x);
    }
    if (typeof attachments === 'object') {
      return Object.entries(attachments as Record<string, unknown>)
        .map(([key, value]) => {
          if (typeof value !== 'string' || !value) return null;
          return { key, value };
        })
        .filter((x): x is { key: string; value: string } => !!x);
    }
    return [];
  }

  // ─────────────────────────────── Navigation ──────────────────────
  goBack(): void {
    this.router.navigateByUrl(encouragingListRoute(this.currentRole));
  }

  editApplication(): void {
    if (!this.application?._id) return;
    this.router.navigateByUrl(
      encouragingEditRoute(this.currentRole, this.application._id),
    );
  }

  // ─────────────────────────────── Getters / display ───────────────
  readonly statusOptions: Array<{ value: EncouragingStatus; label: string }> =
    [
      { value: 'pending', label: ENCOURAGING_STATUS_LABELS.pending },
      { value: 'under_review', label: ENCOURAGING_STATUS_LABELS.under_review },
      { value: 'evaluated', label: ENCOURAGING_STATUS_LABELS.evaluated },
    ];

  getStatusLabel(status: EncouragingStatus): string {
    return ENCOURAGING_STATUS_LABELS[status] ?? status;
  }

  /** كلاس الشارة المناسب لحالة الطلب (يطابق أنماط hd-badge). */
  getStatusBadgeClass(status: EncouragingStatus): string {
    const byStatus: Record<string, string> = {
      draft: 'muted',
      pending: 'warning',
      under_review: 'info',
      evaluated: 'success',
    };
    const byColor: Record<string, string> = {
      green: 'success',
      yellow: 'warning',
      orange: 'warning',
      red: 'danger',
      blue: 'info',
      gray: 'muted',
    };
    const color = String(ENCOURAGING_STATUS_COLORS[status] ?? 'gray');
    return `hd-badge--${byStatus[status] ?? byColor[color] ?? 'muted'}`;
  }

  getAwardTitle(): string {
    const award = (this.application as any)?.awardId;
    if (!award || typeof award === 'string') return '—';
    return award.title || '—';
  }

  getJudgesCount(): number {
    const judges = (this.application as any)?.judgmentIds;
    return Array.isArray(judges) ? judges.length : 0;
  }

  /** الدرجة النهائية: درجة المحكّم نفسه، أو المتوسط المجمّع، أو الدرجة المعتمدة. */
  get finalScoreNumber(): number | null {
    const isPrivateJudge =
      this.isJudgeNotApplicant && !this.canViewEvaluationSummary;

    // المحكّم الذي لا يرى ملخّص التقييمات يجب أن يرى درجته الشخصية فقط.
    if (isPrivateJudge && !this.isJudgingFinished) {
      const own = this.myEvaluationView?.finalScore;
      return own !== null && own !== undefined && Number.isFinite(Number(own))
        ? this.round2(Number(own))
        : null;
    }

    // المتوسط النهائي يُقرأ من مستند الطلب فقط.
    // المتقدم لا يرى الدرجة النهائية قبل اعتماد رئيس اللجنة (evaluated / finished)
    if (this.currentRole === 'applicant' || this.isJudgeOwner) {
      const appStatus = String((this.application as any)?.status || '');
      if (!isFinalScoreVisible(appStatus)) {
        return null;
      }
    }

    const appScore = (this.application as any)?.finalAvgScore;
    if (
      appScore !== null &&
      appScore !== undefined &&
      Number.isFinite(Number(appScore))
    ) {
      return this.round2(Number(appScore));
    }

    if (
      this.isJudgeNotApplicant &&
      this.myEvaluationView?.finalScore != null
    ) {
      return this.round2(this.myEvaluationView.finalScore);
    }
    return null;
  }

  get hasFinalScore(): boolean {
    return this.finalScoreNumber !== null;
  }

  getFinalScore(): string {
    // القيمة تأتي من الـAPI كما هي مخزّنة في قاعدة البيانات (finalScore / finalAvgScore)
    // وتُعرض دائمًا برقمين عشريين.
    return this.finalScoreNumber === null
      ? '—'
      : this.finalScoreNumber.toFixed(2);
  }

  /** نسبة الامتلاء (0–100) لحلقة/شريط الدرجة. */
  get finalScorePercent(): number {
    const value = this.finalScoreNumber;
    if (value === null) return 0;
    return Math.min(100, Math.max(0, value));
  }

  /** تقدير لفظي للدرجة النهائية. */
  getFinalScoreGrade(): string {
    const score = this.finalScoreNumber;
    if (score === null) return 'لم تُحتسب بعد';
    if (score >= 90) return 'ممتاز';
    if (score >= 80) return 'جيد جدًا';
    if (score >= 70) return 'جيد';
    if (score >= 60) return 'مقبول';
    return 'ضعيف';
  }

  /** توضيح مصدر الدرجة وحالتها حسب الدور. */
  getFinalScoreHint(): string {
    if (!this.application) return '';
    if (this.isJudgeNotApplicant && !this.canViewEvaluationSummary) {
      return this.finalScoreNumber === null
        ? 'لم تُحتسب درجتك بعد. أكمل تقييمك ليتم احتسابها.'
        : 'درجة تقييمك المحتسبة لهذا الطلب من 100.';
    }
    if (this.finalScoreNumber === null) {
      return this.currentRole === 'applicant' || this.isJudgeOwner
        ? 'تظهر الدرجة بعد اكتمال التقييم واعتماد رئيس اللجنة.'
        : 'بانتظار انتهاء تقييم المحكّمين لاحتساب المتوسط النهائي.';
    }
    const counted = this.evaluationSummary?.countedEvaluations;
    if (counted != null && this.canViewEvaluationSummary) {
      return `متوسط ${counted} تقييمًا محتسبًا من أصل 100.`;
    }
    return 'الدرجة النهائية المحتسبة للطلب من 100.';
  }

  /** عنوان الدرجة: درجة المحكّم الشخصية أو الدرجة النهائية للطلب. */
  getFinalScoreLabel(): string {
    return this.isJudgeNotApplicant && !this.canViewEvaluationSummary
      ? 'درجتك في التقييم'
      : 'الدرجة النهائية المعتمدة';
  }

  /** حالة تقدّم محكّم معيّن (not_started / started / finished). */
  private judgeProgressOf(judgeId: string): string {
    const entry = (this.application?.judgeProgress || []).find(
      (p) => this.judgeIdOf(p.judgeId) === String(judgeId),
    );
    return entry?.status || 'not_started';
  }

  /** كلاس شارة حالة تقييم المحكّم. */
  evaluationStatusTone(status?: string | null): string {
    const value = String(status || '');
    if (/مرفوض|مستبدل|ملغي/.test(value)) return 'hd-badge--danger';
    if (/مقبول|معتمد|مكتمل|منته/.test(value)) return 'hd-badge--success';
    if (/مراجعة|انتظار|جار/.test(value)) return 'hd-badge--warning';
    return 'hd-badge--muted';
  }

  /** كلاس شارة تقدّم المحكّم. */
  judgeProgressTone(judgeId: string): string {
    const status = this.judgeProgressOf(judgeId);
    if (status === 'finished') return 'hd-badge--success';
    if (status === 'started') return 'hd-badge--warning';
    return 'hd-badge--muted';
  }

  /** صفوف موحّدة تُستخدم في لوحة النتائج وبطاقات المحكّمين. */
  get judgeResultRows(): Array<{
    id: string;
    name: string;
    status: string;
    statusTone: string;
    progressLabel: string;
    progressTone: string;
    finalScore: number | null;
    evaluation: EncouragingEvaluation | null;
  }> {
    return this.getJudges().map((judge) => {
      const evaluation = this.evaluationForJudge(judge.id);
      const progress = this.judgeProgressOf(judge.id);
      return {
        id: judge.id,
        name: judge.name,
        status:
          evaluation?.status || this.formRules.judgeProgressLabel(progress),
        statusTone: evaluation
          ? this.evaluationStatusTone(evaluation.status)
          : this.judgeProgressTone(judge.id),
        progressLabel: this.formRules.judgeProgressLabel(progress),
        progressTone: this.judgeProgressTone(judge.id),
        finalScore: evaluation?.finalScore ?? null,
        evaluation: evaluation?.ref ?? null,
      };
    });
  }

  /** درجة محكّم معيّن أو '—'. */
  getJudgeFinalScore(judgeId: string): string {
    const value = this.evaluationForJudge(judgeId)?.finalScore;
    return value === null || value === undefined ? '—' : String(value);
  }

  getHIndex(): string {
    const value = (this.application as any)?.internationalPublishing?.hIndex;
    return value === null || value === undefined ? '—' : String(value);
  }

  getCitations(): string {
    const value = (this.application as any)?.internationalPublishing?.citations;
    return value === null || value === undefined ? '—' : String(value);
  }


  getApplicantObj(): any {
    const applicant = (this.application as any)?.applicantId;
    if (!applicant || typeof applicant === 'string') return null;
    return applicant;
  }

  getApplicantName(): string {
    const a = this.getApplicantObj();
    if (!a) return '—';
    return a.fullName || a.email || '—';
  }

  getApplicantEmail(): string {
    return this.getApplicantObj()?.email || '—';
  }

  getApplicantNationalId(): string {
    return this.getApplicantObj()?.NID || '—';
  }

  getApplicantPhone(): string {
    return this.getApplicantObj()?.phoneNumber || '—';
  }

  getApplicantCollege(): string {
    return this.getApplicantObj()?.college?.title || '—';
  }

  getApplicantDepartment(): string {
    return this.getApplicantObj()?.department?.title || '—';
  }

  getApplicantDegree(): string {
    return this.getApplicantObj()?.scientificDegree || '—';
  }

  getApplicantUniversity(): string {
    return this.getApplicantObj()?.university?.title || '—';
  }

  getApplicantInitial(): string {
    const name = this.getApplicantName();
    if (name === '—') return '?';
    const clean = name.replace(/^\s*(?:أ\.?\s*د|د|أ|م)\s*[\/.]\s*/, '');
    return (clean || name).charAt(0).toUpperCase();
  }

  getInternationalPublishing(): any {
    return this.application?.internationalPublishing || {};
  }

  /** أبحاث الطلب الدولية (استمارة Z1). */
  getJournals(): EncouragingResearchEntry[] {
    return this.application?.researches || [];
  }

  /** تسمية الربع (Quartile) لعرضه في كارت البحث. */
  quartileLabel(value: unknown): string {
    const labels: Record<string, string> = {
      q1: 'Q1',
      q2: 'Q2',
      q3: 'Q3',
      q4: 'Q4',
    };
    return labels[String(value || '')] || '—';
  }

  /** تسمية دور مقدّم الطلب في البحث. */
  applicantRoleLabel(value: unknown): string {
    const key = String(value || '');
    return (
      ENCOURAGING_APPLICANT_ROLES.find((role) => role.value === key)?.label ||
      '—'
    );
  }

  /** درجة ربع البحث الواحد من الجدول الرسمي (Q1=5..Q4=2). */
  paperQuartileScore(entry: EncouragingResearchEntry): number {
    return PAPER_QUARTILE_POINTS[String(entry?.quartile || '').toLowerCase()] ?? 0;
  }

  /** درجة دور الباحث للبحث الواحد (وحيد=2، مراسل=1، مشارك=0.5؛ القديم=0.5). */
  paperRoleScore(entry: EncouragingResearchEntry): number {
    const role = String(entry?.researcherRole || '');
    if (PAPER_ROLE_POINTS[role] !== undefined) return PAPER_ROLE_POINTS[role];
    if (role === 'first_author' || role === 'other') return 0.5;
    return 0;
  }

  /** إجمالي درجة البحث الواحد (ربع + دور). */
  paperTotalScore(entry: EncouragingResearchEntry): number {
    return Math.round((this.paperQuartileScore(entry) + this.paperRoleScore(entry)) * 100) / 100;
  }

  /** مرفقات البحث الجاهزة للعرض (ملف المجلة / شهادة النشر / مرفق آخر). */
  researchAttachments(
    research: EncouragingResearchEntry,
  ): Array<{ key: string; label: string; url: string; loading: boolean }> {
    const attachments = research?.attachments;
    if (!attachments || typeof attachments !== 'object') return [];
    return Object.entries(attachments)
      .filter(([, url]) => typeof url === 'string' && !!url)
      .map(([key, url]) => ({
        key,
        label: ENCOURAGING_RESEARCH_FILE_LABELS[key] || key,
        url: url as string,
        loading: this.isFileLoading(url as string),
      }));
  }

  // ─────────────────────────────── Delete research ─────────────────
  async openDeleteResearchConfirm(
    index: number,
    researchId: string,
  ): Promise<void> {
    if (!this.canDeleteResearch || !researchId) return;
    const confirmed = await this.confirmationService.confirm(
      'سيتم حذف هذا البحث ومرفقاته نهائيًا، ولا يمكن التراجع.',
      {
        title: 'حذف البحث',
        confirmText: 'نعم، احذف',
        cancelText: 'إلغاء',
        tone: 'danger',
      },
    );
    if (!confirmed) return;
    this.researchDeleteTarget = { index, id: researchId };
    this.executeDeleteResearch();
  }

  cancelDeleteResearch(): void {
    this.showDeleteResearchConfirm = false;
    this.researchDeleteTarget = null;
    this.deletingResearch = false;
  }

  executeDeleteResearch(): void {
    const target = this.researchDeleteTarget;
    if (!this.applicationId || !target) return;

    this.deletingResearch = true;
    this.service
      .deleteResearchEntry(this.applicationId, target.id)
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.deletingResearch = false;
          this.cdr.markForCheck();
        }),
      )
      .subscribe({
        next: (res) => {
          this.application = res.data || this.application;
          this.cancelDeleteResearch();
          this.notificationService.showSuccess('تم حذف البحث بنجاح', 'تم بنجاح');
          this.cdr.markForCheck();
        },
        error: (err) => {
          if (!isErrorPresentedGlobally(err)) {
            this.notificationService.showError(
              getComponentErrorMessage(err, 'فشل حذف البحث'),
            );
          }
          this.cdr.markForCheck();
        },
      });
  }

  getJudges(): EncouragingJudgeView[] {
    const list = this.application?.judgmentIds || [];
    return list
      .map((entry) => (typeof entry === 'string' ? { _id: entry } : entry))
      .filter((j): j is EncouragingApplicant => !!j && !!j._id)
      .map((j) => ({
        id: j._id as string,
        name: j.fullName || 'غير محدد',
        email: j.email || null,
        scientificDegree: j.scientificDegree || null,
        university: j.university?.title || null,
        college: j.college?.title || null,
        department: j.department?.title || null,
      }));
  }

  getJudgeEvaluationStatus(judgeId: string): string | null {
    const ev = this.evaluations.find(
      (e) => this.getEvaluationJudgeId(e) === judgeId,
    );
    if (!ev) return null;
    const s = ev.statusOfJudgment || this.evaluationStatusOptions[0] || '';
    return this.evaluationStatusLabels[s] || s;
  }

  getJudgeProgressLabel(judgeId: string): string {
    const progress = this.application?.judgeProgress || [];
    const entry = progress.find(
      (p) => this.judgeIdOf(p.judgeId) === String(judgeId),
    );
    if (entry?.slot === 'fourth') return 'محكم رابع';
    const status = entry?.status || 'not_started';
    return this.formRules.judgeProgressLabel(status);
  }

  getJudgeNameById(judgeId?: string | EncouragingApplicant | null): string {
    if (!judgeId) return 'محكّم غير محدد';
    if (typeof judgeId !== 'string') {
      return judgeId.fullName || judgeId.email || 'محكّم غير محدد';
    }
    const judge = this.getJudges().find((j) => j.id === String(judgeId));
    return judge ? judge.name : 'محكّم غير محدد';
  }

  /** عدد المحكّمين المستبدلين على الطلب (من سجل الاستبدال في ملخص التقييمات). */
  get replacedJudgesCount(): number {
    return this.evaluationSummary?.replacedJudges?.length ?? 0;
  }

  getEvaluationJudgeId(evaluation: EncouragingEvaluation): string {
    const j = evaluation.judgeId;
    if (!j) return '';
    return typeof j === 'string' ? j : j._id || '';
  }

  getStatusHistory(): EncouragingStatusHistoryItem[] {
    return [...(this.application?.statusHistory || [])].reverse();
  }

  getStatusHistoryLabel(status?: string | null): string {
    if (!status) return 'غير محدد';
    return ENCOURAGING_STATUS_LABELS[status as EncouragingStatus] || status;
  }

  formatDate(value?: string | null, fallback = '—'): string {
    if (!value) return fallback;
    const d = new Date(value);
    if (isNaN(d.getTime())) return fallback;
    return d.toLocaleDateString('ar-EG', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  }

  formatDateTime(value: string | null | undefined): string {
    if (!value) return '—';
    const date = new Date(value);
    if (isNaN(date.getTime())) return '—';
    return date.toLocaleDateString('ar-EG', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  trackByIndex(index: number, item: any): string {
    return item?._id || item?.key || item?.id || String(index);
  }

  trackByIdFn(index: number, item: any): string {
    return item?._id || item?.id || String(index);
  }

  trackByJudgeOption(_: number, judge: EncouragingJudgeOption): string {
    return judge.id;
  }

  trackByReportId(_index: number, report: Report): string {
    return report._id;
  }

  // ─────────────────────────────── ملخص الطلب ───────────────────────
  /** بطاقات الملخص السريع أعلى الصفحة. */
  get overviewStats(): Array<{
    key: string;
    label: string;
    value: string;
    icon: string;
    tone?: 'gold';
  }> {
    const app = this.application as any;
    if (!app) return [];

    const stats: Array<{
      key: string;
      label: string;
      value: string;
      icon: string;
      tone?: 'gold';
    }> = [
      {
        key: 'ref',
        label: 'رمز الطلب',
        value: app.referenceCode || '—',
        icon: 'fa-hashtag',
      },
      {
        key: 'award',
        label: 'الجائزة',
        value: this.getAwardTitle(),
        icon: 'fa-trophy',
      },
      {
        key: 'status',
        label: 'حالة الطلب',
        value: this.getStatusLabel(app.status),
        icon: 'fa-flag',
      },
      {
        key: 'submitted',
        label: 'تاريخ التقديم',
        value: this.formatDate(app.submittedAt || app.createdAt),
        icon: 'fa-calendar-check',
      },
      {
        key: 'updated',
        label: 'آخر تحديث',
        value: this.formatDate(app.updatedAt),
        icon: 'fa-clock-rotate-left',
      },
    ];

    if (this.canViewEvaluations) {
      stats.push({
        key: 'judges',
        label: 'المحكّمون (أنهوا / الإجمالي)',
        value: `${this.finishedJudgesCount} / ${this.getJudges().length}`,
        icon: 'fa-user-tie',
      });
    }

    stats.push(
      {
        key: 'h',
        label: 'مؤشر هيرش',
        value: this.getHIndex(),
        icon: 'fa-chart-line',
      },
      {
        key: 'c',
        label: 'الاستشهادات',
        value: this.getCitations(),
        icon: 'fa-quote-right',
      },
      {
        key: 'items',
        label: 'بنود النشاط المُدخلة',
        value: String(this.totalActivityItems),
        icon: 'fa-flask',
      },
    );
    return stats;
  }

  /** إجمالي البنود المفعّلة + المؤلفات + الأنشطة المجتمعية + المناصب. */
  get totalActivityItems(): number {
    return (
      this.activityStats.active +
      this.getPublishedWorks().length +
      this.getCommunityActivities().length +
      this.getAdministrativePositions().length
    );
  }

  /** إحصاءات مختصرة للنشاط العلمي. */
  get activityStats(): { active: number; total: number; withProof: number } {
    let active = 0;
    let total = 0;
    let withProof = 0;
    for (const group of this.activityGroups) {
      for (const f of group.fields) {
        if (!f.active) continue;
        active++;
        total += f.count ?? 0;
        if (f.file) withProof++;
      }
    }
    return { active, total, withProof };
  }

  /** بنود المجموعة التي تُعرض حاليًا. */
  visibleFields(group: EncouragingActivityGroup): EncouragingActivityField[] {
    return group.fields;
  }

  /** عدد البنود المفعّلة داخل مجموعة نشاط علمي واحدة. */
  groupActiveCount(group: EncouragingActivityGroup): number {
    return group.fields.filter((f) => f.active).length;
  }

  /** أيقونة مميّزة لكل مجموعة نشاط علمي (توحيد بصري بين القطاعين). */
  groupIcon(group: EncouragingActivityGroup): string {
    const key = group.key || '';
    if (key.startsWith('agp.')) return 'fa-medal';
    if (key.startsWith('scientificBodyMembership'))
      return 'fa-building-columns';
    if (key.startsWith('conferenceParticipation')) return 'fa-microphone-lines';
    if (key.startsWith('thesisSupervision')) return 'fa-user-graduate';
    if (key.startsWith('reviewActivities')) return 'fa-file-signature';
    if (key.startsWith('fundedResearch')) return 'fa-flask';
    return 'fa-list-check';
  }

  // ─────────────────────────────── التنقل الجانبي ──────────────────
  /** روابط التنقل الجانبي (sticky) — تعرض الأقسام الموجودة فعليًا فقط. */
  get isJudgingFinished(): boolean {
    return ['evaluated', 'finished'].includes(String((this.application as any)?.status || ''));
  }

  isOwnJudge(judgeId?: string | null): boolean {
    if (!judgeId) return false;
    const user = this.authService.getCurrentUser() as any;
    const myId = String(user?.id || '');
    const myEmail = String(user?.email || '').toLowerCase();
    const judge = this.getJudges().find((j: any) => String(j.id) === String(judgeId)) as any;
    return String(judgeId) === myId || (!!myEmail && String(judge?.email || '').toLowerCase() === myEmail);
  }

  /** المحكّم لا يرى درجات المحكّمين الآخرين — بطاقة «نتيجة كل محكّم» لا تُعرض أبدًا. */
  get judgeFinalScoreRows(): Array<{ judgeId: string; judgeName: string; finalScore: number | string | null; status: string }> {
    return [];
  }

  /** حقل الدرجة النهائية أمام المحكّم: رقمه هو فقط، وبعد انتهاء الطلب. */
  judgeFinalScoreFor(judgeId?: string | null): string {
    if (
      this.currentRole === 'judge' &&
      this.isOwnJudge(judgeId) &&
      isFinalScoreVisible((this.application as any)?.status)
    ) {
      const own = this.myEvaluationView?.finalScore;
      if (own !== null && own !== undefined && Number.isFinite(Number(own))) {
        return String(this.round2(Number(own)));
      }
    }
    return '—';
  }

  get navLinks(): Array<{
    id: string;
    label: string;
    icon: string;
    count: number | null;
    group?: boolean;
  }> {
    const links: Array<{
      id: string;
      label: string;
      icon: string;
      count: number | null;
      group?: boolean;
    }> = [
      { id: 'sec-overview', label: 'لوحة النتيجة', icon: 'fa-medal', count: null },
      { id: 'sec-applicant', label: 'البيانات الشخصية والأكاديمية', icon: 'fa-id-card', count: null },
    ];
    if (this.canViewJudgeSections) {
      links.push({
        id: 'sec-judges',
        label: this.currentRole === 'judge' ? 'تقييمي' : 'المحكّمون والتقييمات',
        icon: 'fa-user-tie',
        count: this.currentRole === 'judge' ? null : this.getJudges().length,
      });
    }
    if (this.showReportsSection) {
      links.push({
        id: 'sec-reports',
        label: 'التقارير والمستندات',
        icon: 'fa-file-lines',
        count: this.applicationReports.length,
      });
    }
    if (this.canViewEvaluations || this.currentRole === 'judge' || this.currentRole === 'applicant') {
      links.push({ id: 'sec-scoring', label: 'طريقة احتساب الدرجات', icon: 'fa-chart-pie', count: null });
    }
    links.push({ id: '__group__', label: 'بيانات الطلب', icon: '', count: null, group: true });
    links.push({
      id: 'sec-research',
      label: 'البحوث والنشر العلمي',
      icon: 'fa-book-open',
      count: this.getJournals().length,
    });
    if (this.hasScientificActivity) {
      links.push({
        id: 'sec-activity',
        label: 'النشاط العلمي',
        icon: 'fa-flask',
        count: this.activityGroups.length,
      });
    }
    if (true) {
      links.push({
        id: 'sec-community',
        label: 'الأنشطة المجتمعية',
        icon: 'fa-people-group',
        count: this.getCommunityActivities().length,
      });
    }
    if (true) {
      links.push({
        id: 'sec-positions',
        label: 'المناصب الإدارية',
        icon: 'fa-briefcase',
        count: this.getAdministrativePositions().length,
      });
    }
    links.push({ id: 'sec-summary', label: 'ملخص الدرجات والنتيجة', icon: 'fa-scale-balanced', count: null });
    if (this.getStatusHistory().length) {
      links.push({
        id: 'sec-history',
        label: 'سجل الحالات',
        icon: 'fa-timeline',
        count: this.getStatusHistory().length,
      });
    }
    return links;
  }

  scrollTo(sectionId: string): void {
    // نفتح القسم إن كان مطويًّا ثم ننتقل إليه
    this.collapsedSections[sectionId] = false;
    this.activeSection = sectionId;
    this.cdr.markForCheck();
    const target =
      typeof document === 'undefined'
        ? null
        : document.getElementById(sectionId);
    target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  isCollapsed(sectionId: string): boolean {
    return !!this.collapsedSections[sectionId];
  }

  toggleSection(sectionId: string): void {
    this.collapsedSections[sectionId] = !this.collapsedSections[sectionId];
    this.cdr.markForCheck();
  }

  /** يراقب الأقسام الظاهرة ويحدّد القسم النشط في التنقل الجانبي. */
  private setupScrollSpy(): void {
    if (
      typeof document === 'undefined' ||
      typeof IntersectionObserver === 'undefined'
    ) {
      return;
    }
    this.spy?.disconnect();
    this.spyVisible.clear();

    this.spy = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const id = (entry.target as HTMLElement).id;
          if (entry.isIntersecting) this.spyVisible.add(id);
          else this.spyVisible.delete(id);
        }
        let best: string | null = null;
        let bestTop = Number.POSITIVE_INFINITY;
        this.spyVisible.forEach((id) => {
          const el = document.getElementById(id);
          if (!el) return;
          const top = Math.abs(el.getBoundingClientRect().top - 100);
          if (top < bestTop) {
            bestTop = top;
            best = id;
          }
        });
        if (best && best !== this.activeSection) {
          this.activeSection = best;
          this.cdr.detectChanges();
        }
      },
      { rootMargin: '-100px 0px -55% 0px', threshold: [0, 0.1] },
    );

    for (const link of this.navLinks) {
      const el = document.getElementById(link.id);
      if (el) this.spy.observe(el);
    }
  }

  /** إزاحة حلقة الدرجة النهائية (محيط الدائرة 326.7). */
  ringOffset(): number {
    const raw = Number(this.getFinalScore());
    const pct = Number.isFinite(raw) ? Math.min(100, Math.max(0, raw)) : 0;
    return 326.7 * (1 - pct / 100);
  }

  /** تقييم محكّم معيّن لعرضه داخل كارت المحكّم نفسه. */
  evaluationForJudge(judgeId: string): EncouragingEvaluationView | null {
    // المحكّم يرى تقييمه هو فقط قبل انتهاء التحكيم؛ بعد الانتهاء يرى الدرجات النهائية فقط
    if (this.currentRole === 'judge') {
      return this.isOwnJudge(judgeId) && !this.isJudgingFinished ? this.myEvaluationView : null;
    }
    return (
      this.evaluationViews.find(
        (view) => this.getEvaluationJudgeId(view.ref) === String(judgeId),
      ) ?? null
    );
  }

  /**
   * المحكّم في صفحة التفاصيل يرى كارته هو فقط —
   * لا يرى باقي المحكّمين ولا تقييماتهم؛ الإدارة ترى الجميع.
   */
  get visibleJudges(): EncouragingJudgeView[] {
    const judges = this.getJudges();
    if (this.currentRole !== 'judge') return judges;
    if (this.isJudgingFinished) return judges;
    const user = this.authService.getCurrentUser() as any;
    const myId = this.currentUserId;
    const myEmail = String(user?.email || '').toLowerCase();
    return judges.filter(
      (j) =>
        String(j.id) === myId ||
        (!!myEmail && String(j.email || '').toLowerCase() === myEmail),
    );
  }

  get hasScientificActivity(): boolean {
    return (
      this.activityGroups.length > 0 || this.getPublishedWorks().length > 0
    );
  }

  getPublishedWorks(): EncouragingPublishedWork[] {
    // دمج صفًا بصف: ملف أي نسخة (علوية أو academicActivities) يظهر على الصف.
    const sa = this.normalizeScientificActivity(this.application?.scientificActivity);
    return sa?.publishedWorks || [];
  }

  /** تسمية نوع المؤلف العلمي (دولي / محلي / فصل / مراجعة). */
  publicationScopeLabel(value: unknown): string {
    const scope = String(
      value || '',
    ) as keyof typeof ENCOURAGING_PUBLICATION_SCOPE_LABELS;
    return ENCOURAGING_PUBLICATION_SCOPE_LABELS[scope] || '—';
  }

  getCommunityActivities(): EncouragingCommunityActivity[] {
    return this.application?.scientificActivity?.communityActivities || [];
  }

  getAdministrativePositions(): EncouragingAdministrativePosition[] {
    return this.application?.scientificActivity?.administrativePositions || [];
  }

  /**
   * يدمج البنود العلوية (الإشراف والتحكيم والمؤلفات) مع نسختها المرآة داخل
   * `academicActivities` بندًا ببند: أي ملف/عدد/تفعيل محفوظ في نسخة واحدة
   * يظهر على البند المعروض، لأن الباك بيخزّنها في المكانين (أعلام itemFlag).
   */
  private normalizeScientificActivity(
    rawSa: EncouragingScientificActivity | undefined | null,
  ): EncouragingScientificActivity | null {
    if (!rawSa) return null;
    const sa: any = { ...rawSa };
    const aa = sa.academicActivities || {};

    const mergeCounted = (topItem: any, aaItem: any): any => {
      if (!topItem && !aaItem) return undefined;
      return {
        ...aaItem,
        ...topItem,
        active: topItem?.active ?? aaItem?.active,
        count: topItem?.count ?? aaItem?.count,
        file: topItem?.file || aaItem?.file || null,
      };
    };

    const thesis = mergeCounted(
      sa.thesisSupervision?.isSupervised,
      aa.thesisSupervision?.isSupervised,
    );
    if (thesis) sa.thesisSupervision = { isSupervised: thesis };

    const reviewKeys = ['isInternational', 'isThesis', 'isBook', 'isPromotionCommittee'];
    const review: Record<string, any> = {};
    for (const key of reviewKeys) {
      const merged = mergeCounted(sa.reviewActivities?.[key], aa.reviewActivities?.[key]);
      if (merged) review[key] = merged;
    }
    if (Object.keys(review).length) sa.reviewActivities = review;

    const topWorks = Array.isArray(sa.publishedWorks) ? sa.publishedWorks : [];
    const aaWorks = Array.isArray(aa.publishedWorks) ? aa.publishedWorks : [];
    const worksCount = Math.max(topWorks.length, aaWorks.length);
    if (worksCount > 0) {
      sa.publishedWorks = Array.from({ length: worksCount }, (_, idx) => ({
        ...aaWorks[idx],
        ...topWorks[idx],
        file: topWorks[idx]?.file || aaWorks[idx]?.file || null,
      }));
    }

    return sa as EncouragingScientificActivity;
  }

  private buildActivityGroups(): EncouragingActivityGroup[] {
    const sa = this.normalizeScientificActivity(
      this.application?.scientificActivity,
    );
    if (!sa) return [];

    const groups: EncouragingActivityGroup[] = [];

    const agp = sa.awardsGrantsPatents;
    const agpTiers: Array<[string, string]> = [
      ['isGlobal', 'جائزة أو منحة أو براءة اختراع عالمية'],
      ['isRegional', 'جائزة أو منحة أو براءة اختراع إقليمية'],
      ['isLocal', 'جائزة أو منحة أو براءة اختراع محلية'],
    ];
    const agpParts = ['award', 'grants', 'patents'];
    const agpFields: any[] = [];
    for (const [levelPath, levelLabel] of agpTiers) {
      const holder = (agp as any)?.[levelPath];
      if (!holder) continue;
      const active = agpParts.some((part) => !!holder?.[part]?.active);
      const count = agpParts.reduce(
        (sum, part) => sum + (Number(holder?.[part]?.count) || 0),
        0,
      );
      const files = agpParts.map((part) => holder?.[part]?.file).filter(Boolean) as string[];
      const file = files[0] || null;
      if (!active && !count && !file) continue;
      agpFields.push({
        key: `agp.${levelPath}`,
        label: levelLabel,
        active,
        count,
        file,
        files,
      });
    }
    if (agpFields.length) {
      const agpTitle = 'الجوائز والمنح وبراءات الاختراع';
      groups.push({
        key: 'agp',
        title: agpTitle,
        label: agpTitle,
        icon: 'fa-trophy',
        fields: agpFields,
      } as any);
    }

    const simpleGroups: Array<[string, string, Array<[string, string]>]> = [
      [
        'scientificBodyMembership',
        'العضوية في الهيئات العلمية',
        [
          ['isInternational', 'عضوية في هيئة علمية دولية'],
          ['isSpecial', 'عضوية في جمعية متخصصة'],
          ['isLocal', 'عضوية في هيئة علمية محلية'],
        ],
      ],
      [
        'conferenceParticipation',
        'المشاركة في المؤتمرات والمعارض',
        [
          ['isInternationalConference', 'مؤتمرات دولية'],
          ['isLocalConference', 'مؤتمرات محلية'],
          ['isOrganizing', 'المشاركة في تنظيم المؤتمرات'],
        ],
      ],
      [
        'thesisSupervision',
        'الإشراف على الرسائل العلمية',
        [['isSupervised', 'رسائل جامعية مُشرَف عليها']],
      ],
      [
        'reviewActivities',
        'الأنشطة التحكيمية',
        [
          ['isInternational', 'تحكيم دوريات دولية'],
          ['isThesis', 'تحكيم رسائل علمية'],
          ['isBook', 'تحكيم كتب'],
          ['isPromotionCommittee', 'تحكيم لجان ترقيات'],
        ],
      ],
      [
        'fundedResearch',
        'الحصول على المشروعات البحثية الممولة أو إنشاء مراكز ومعامل بحثية بالجامعة',
        [
          ['isMain', 'باحث رئيسي لمشروع ممول من الأكاديمية أو تمويل دولي'],
          ['isParticipant', 'باحث مشارك لمشروع ممول من الأكاديمية أو دولي'],
          ['isUni', 'مشروع ممول من الجامعة'],
          ['isCenterOrLab', 'إنشاء معمل أو مركز بحثي متخصص بالجامعة'],
        ],
      ],
    ];

    for (const [groupKey, title, items] of simpleGroups) {
      const holder = (sa as any)?.[groupKey];
      if (!holder) continue;
      const fields = items
        .map(([itemPath, itemLabel]) =>
          this.toActivityField(
            `${groupKey}.${itemPath}`,
            itemLabel,
            holder[itemPath],
          ),
        )
        .filter((f): f is EncouragingActivityField => !!f);
      if (fields.length) groups.push({ key: groupKey, title, fields });
    }

    return groups;
  }

  private toActivityField(
    key: string,
    label: string,
    item: EncouragingCountedItem | undefined | null,
  ): EncouragingActivityField | null {
    if (!item || typeof item !== 'object') return null;
    return {
      key,
      label,
      active: !!item.active,
      count: typeof item.count === 'number' ? item.count : null,
      file: item.file || null,
      fileCards: fileCardsFor(label, item),
    };
  }

  /** رابط مرفق البند: محفوظ في `file`. */
  itemFile(item: unknown): string | null {
    if (!item || typeof item !== 'object') return null;
    const rec = item as { file?: string | null };
    return rec.file || null;
  }

  /** إثبات النشر العلمي الدولي. */
  publishingProofFile(): string | null {
    const ip = this.application?.internationalPublishing as
      | { file?: string | null }
      | undefined;
    return ip?.file || null;
  }

  /** أسماء بنود المرفقات كما تُخزَّن في الباك (itemType). */
  private static readonly ATTACHMENT_LABELS: Record<string, string> = {
    award: 'جوائز',
    grants: 'منح',
    patents: 'براءات اختراع',
    isInternational: 'هيئة علمية دولية',
    isSpecial: 'هيئة علمية متخصصة',
    isLocal: 'هيئة علمية محلية',
    isInternationalConference: 'مؤتمر دولي',
    isLocalConference: 'مؤتمر محلي',
    isOrganizing: 'تنظيم مؤتمر',
    internationalPublishing: 'النشر العلمي الدولي',
    isSupervised: 'إشراف على رسائل',
    isThesis: 'تحكيم رسائل',
    isBook: 'تحكيم كتب',
    isPromotionCommittee: 'تحكيم لجان ترقيات',
    isMain: 'باحث رئيسي',
    isParticipant: 'باحث مشارك',
    isCenterOrLab: 'مركز/معمل',
    isUni: 'بحث ممول جامعي',
    publishedWorks: 'مؤلفات علمية منشورة',
    communityActivities: 'أنشطة مجتمعية',
    administrativePositions: 'مناصب إدارية',
    scientificActivity: 'نشاط علمي',
  };

  /**
   * ✅ كل مرفقات الطلب في مكان واحد: اسم الملف + البند + المجموعة + النوع والحجم والتاريخ.
   * تُعرض كقسم مستقل في صفحة التفاصيل حتى لا تضيع أي وثيقة رفعها المتقدم.
   */
  getAttachments(): AttachmentView[] {
    const raw = (this.application as unknown as { attachments?: unknown })
      ?.attachments;
    if (!Array.isArray(raw)) return [];

    return raw
      .filter((att: any) => att && att.url)
      .map((att: any): AttachmentView => {
        const itemType = String(att.itemType || '');
        const meta =
          ATTACHMENT_GROUPS[ATTACHMENT_GROUP_OF_TYPE[itemType] || 'other'];
        const name = String(
          att.originalName || att.displayName || att.fileName || 'ملف',
        );
        const url = String(att.url);
        return {
          name,
          url,
          label:
            EncouragingApplicationDetailsComponent.ATTACHMENT_LABELS[
              itemType
            ] || String(att.label || att.category || 'مرفق'),
          groupKey: meta.key,
          groupTitle: meta.title,
          groupIcon: meta.icon,
          groupOrder: meta.order,
          ext: this.fileExt(name) || this.fileExt(url),
          isImage: this.isImageFile(url) || this.isImageFile(name),
          size: this.formatFileSize(att.size ?? att.fileSize),
          date: att.uploadedAt || att.createdAt || null,
        };
      });
  }

  /** المرفقات بعد البحث والفلترة، مجمّعة ومرتّبة حسب البند. */
  getAttachmentGroups(): AttachmentGroupView[] {
    const q = (this.attachmentSearch || '').trim().toLowerCase();
    const map = new Map<string, AttachmentGroupView>();

    for (const file of this.getAttachments()) {
      if (this.attachmentFilter === 'file' && file.isImage) continue;
      if (this.attachmentFilter === 'image' && !file.isImage) continue;
      if (
        q &&
        !`${file.name} ${file.label} ${file.groupTitle}`
          .toLowerCase()
          .includes(q)
      ) {
        continue;
      }
      let group = map.get(file.groupKey);
      if (!group) {
        group = {
          key: file.groupKey,
          title: file.groupTitle,
          icon: file.groupIcon,
          order: file.groupOrder,
          items: [],
        };
        map.set(file.groupKey, group);
      }
      group.items.push(file);
    }
    return [...map.values()].sort((a, b) => a.order - b.order);
  }

  /** أعداد الملفات حسب النوع (لأزرار الفلترة). */
  get attachmentCounts(): { all: number; file: number; image: number } {
    const files = this.getAttachments();
    const image = files.filter((f) => f.isImage).length;
    return { all: files.length, file: files.length - image, image };
  }

  /** امتداد الملف بحروف كبيرة (PDF / PNG …). */
  fileExt(nameOrUrl?: string | null): string {
    if (!nameOrUrl) return '';
    const m = String(nameOrUrl)
      .split('?')[0]
      .match(/\.([a-z0-9]{2,5})$/i);
    return m ? m[1].toUpperCase() : '';
  }

  private formatFileSize(bytes: unknown): string | null {
    const n = Number(bytes);
    if (!Number.isFinite(n) || n <= 0) return null;
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
    return `${(n / (1024 * 1024)).toFixed(1)} MB`;
  }

  /** هل المرفق صورة؟ (لأيقونة النوع في شريحة الملف) */
  isImageFile(url?: string | null): boolean {
    if (!url) return false;
    return /\.(jpe?g|png|gif|webp)$/i.test(String(url).split('?')[0]);
  }

  // ─────────────────────────────── Evaluation helpers ──────────────
  get evaluationStatusOptions(): string[] {
    return this.formRules.judgmentStatus?.values ?? [];
  }

  get evaluationStatusColors(): Record<string, string> {
    return this.formRules.judgmentStatus?.colors ?? {};
  }

  get evaluationStatusLabels(): Record<string, string> {
    return this.formRules.judgmentStatus?.labels ?? {};
  }

  private round2(value?: number | null): number {
    if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
    return Math.round(value * 100) / 100;
  }

  private buildEvaluationViews(
    evaluations: EncouragingEvaluation[],
  ): EncouragingEvaluationView[] {
    return (evaluations || []).map((ev) => {
      const scores = ev.evaluation || {};
      const scip = scores.scipScore || {};
      const research = scores.internationalResearchEvaluationScore || {};
      const activity = scores.scientificActivity || {};
      const status = ev.statusOfJudgment || 'قيد المراجعة';

      return {
        ref: ev,
        id: ev._id || null,
        judgeName: this.getJudgeNameById(ev.judgeId),
        status,
        statusColor: this.evaluationStatusColors[status] || 'blue',
        hasScip: !!scores.scipScore,
        hasResearch: !!scores.internationalResearchEvaluationScore,
        hasActivity: !!scores.scientificActivity,
        scip: {
          hindexScore: this.round2(scip.hindexScore),
          citationsScore: this.round2(scip.citationsScore),
          total: this.round2(scip.total),
        },
        research: {
          researchRoleScore: this.round2(research.researchRoleScore),
          quartileScore: this.round2(research.quartileScore),
          total: this.round2(research.total),
        },
        activity: {
          awardsGrantsPatents: this.round2(activity.awardsGrantsPatents),
          scientificBodyMembership: this.round2(
            activity.scientificBodyMembership,
          ),
          conferenceParticipation: this.round2(
            activity.conferenceParticipation,
          ),
          academicActivities: this.round2(activity.academicActivities),
          fundedResearch: this.round2(activity.fundedResearch),
          communityActivities: this.round2(activity.communityActivities),
          total: this.round2(activity.total),
        },
        finalScore:
          scores.finalScore === null || scores.finalScore === undefined
            ? null
            : this.round2(scores.finalScore),
        notes: this.evaluationNotes(scores, ev),
        createdAt: ev.createdAt,
        updatedAt: ev.updatedAt,
      };
    });
  }

  /** ملاحظات/أسباب المحكّم لكل بند — تظهر للمحكّم ولرئيس اللجنة. */
  private evaluationNotes(
    scores: any,
    ev: any,
  ): Array<{ key: string; label: string; text: string }> {
    const raw = scores?.notes ?? ev?.notes ?? null;
    if (!raw || typeof raw !== 'object') return [];
    return Object.entries(raw as Record<string, unknown>)
      .filter(([, text]) => typeof text === 'string' && String(text).trim())
      .map(([key, text]) => ({
        key,
        label: this.getScoreDetailLabel(key),
        text: String(text).trim(),
      }));
  }

  readonly scoreDetailLabels: Record<string, string> = {
    'scipScore.hindexScore': 'النشر العلمي — مؤشر هيرش',
    'scipScore.citationsScore': 'النشر العلمي — الاستشهادات',
    'scipScore.total': 'النشر العلمي — الإجمالي',
    'internationalResearchEvaluationScore.researchRoleScore':
      'الأبحاث الدولية — دور الباحث',
    'internationalResearchEvaluationScore.quartileScore':
      'الأبحاث الدولية — ربع المجلة (Quartile)',
    'internationalResearchEvaluationScore.total': 'الأبحاث الدولية — الإجمالي',
    'scientificActivity.awardsGrantsPatents':
      'النشاط العلمي — جوائز ومنح وبراءات',
    'scientificActivity.scientificBodyMembership':
      'النشاط العلمي — عضوية الهيئات العلمية',
    'scientificActivity.conferenceParticipation': 'النشاط العلمي — المؤتمرات',
    'scientificActivity.academicActivities':
      'النشاط العلمي — الأنشطة الأكاديمية',
    'scientificActivity.fundedResearch': 'النشاط العلمي — الأبحاث الممولة',
    'scientificActivity.communityActivities':
      'النشاط العلمي — الأنشطة المجتمعية',
    'scientificActivity.total': 'النشاط العلمي — الإجمالي',
    finalScore: 'الدرجة النهائية',
  };

  getScoreDetailLabel(key?: string | null): string {
    if (!key) return '—';
    return this.scoreDetailLabels[key] || key;
  }

  readonly scoringCriteria: Array<{
    key: string;
    method: string[];
    max: number;
  }> = [
    {
      key: 'scipScore.hindexScore',
      max: awardItemMaxOf('encouraging', 'hindexScore') ?? 20,
      method: [
          awardHintText('encouraging', 'hindexScore'),
          ...awardHintTableLines('encouraging', 'hindexScore'),
        ],
    },
    {
      key: 'scipScore.citationsScore',
      max: awardItemMaxOf('encouraging', 'citationsScore') ?? 15,
      method: [
          awardHintText('encouraging', 'citationsScore'),
          ...awardHintTableLines('encouraging', 'citationsScore'),
        ],
    },
    {
      key: 'internationalResearchEvaluationScore.researchRoleScore',
      max: awardItemMaxOf('encouraging', 'researchRoleScore') ?? 10,
      method: [
          awardHintText('encouraging', 'researchRoleScore'),
          ...awardHintTableLines('encouraging', 'researchRoleScore'),
        ],
    },
    {
      key: 'internationalResearchEvaluationScore.quartileScore',
      max: awardItemMaxOf('encouraging', 'quartileScore') ?? 25,
      method: [
          awardHintText('encouraging', 'quartileScore'),
          ...awardHintTableLines('encouraging', 'quartileScore'),
        ],
    },
    {
      key: 'scientificActivity.awardsGrantsPatents',
      max: awardItemMaxOf('encouraging', 'awardsGrantsPatents') ?? 5,
      method: [
          awardHintText('encouraging', 'awardsGrantsPatents'),
          ...awardHintTableLines('encouraging', 'awardsGrantsPatents'),
        ],
    },
    {
      key: 'scientificActivity.scientificBodyMembership',
      max: awardItemMaxOf('encouraging', 'scientificBodyMembership') ?? 5,
      method: [
          awardHintText('encouraging', 'scientificBodyMembership'),
          ...awardHintTableLines('encouraging', 'scientificBodyMembership'),
        ],
    },
    {
      key: 'scientificActivity.conferenceParticipation',
      max: awardItemMaxOf('encouraging', 'conferenceParticipation') ?? 5,
      method: [
          awardHintText('encouraging', 'conferenceParticipation'),
          ...awardHintTableLines('encouraging', 'conferenceParticipation'),
        ],
    },
    {
      key: 'scientificActivity.academicActivities',
      max: awardItemMaxOf('encouraging', 'academicActivities') ?? 5,
      method: [
          awardHintText('encouraging', 'academicActivities'),
          ...awardHintTableLines('encouraging', 'academicActivities'),
        ],
    },
    {
      key: 'scientificActivity.fundedResearch',
      max: awardItemMaxOf('encouraging', 'fundedResearch') ?? 5,
      method: [
          awardHintText('encouraging', 'fundedResearch'),
          ...awardHintTableLines('encouraging', 'fundedResearch'),
        ],
    },
    {
      key: 'scientificActivity.communityActivities',
      max: awardItemMaxOf('encouraging', 'communityActivities') ?? 5,
      method: [
          awardHintText('encouraging', 'communityActivities'),
          ...awardHintTableLines('encouraging', 'communityActivities'),
        ],
    },
  ];

  private readonly totalMethods: Record<string, string[]> = Object.fromEntries([
    ...awardHintSections('encouraging').map((section) => [
      `${section.key}.total`,
      [`${section.label} — إجمالي بحد أقصى ${section.max} درجة`],
    ]),
    ['finalScore', [`الدرجة النهائية — مجموع الأقسام بحد أقصى ${awardHintsOf('encouraging')?.total ?? 100} درجة`]],
  ]);

  /** صفوف جدول الاحتساب: البنود + إجمالي كل قسم + الدرجة النهائية. */
  readonly scoringRows: Array<{ key: string; method: string[]; max: number }> =
    this.buildScoringRows();

  private buildScoringRows(): Array<{
    key: string;
    method: string[];
    max: number;
  }> {
    const rows: Array<{ key: string; method: string[]; max: number }> = [];
    const sections: Array<[string, string, number]> = [
      ['scipScore.', 'scipScore.total', awardSectionMaxOf('encouraging', 'internationalPublication') ?? 35],
      [
        'internationalResearchEvaluationScore.',
        'internationalResearchEvaluationScore.total',
        awardSectionMaxOf('encouraging', 'internationalResearchEvaluation') ?? 35,
      ],
      ['scientificActivity.', 'scientificActivity.total', awardSectionMaxOf('encouraging', 'scientificActivity') ?? 30],
    ];
    for (const [prefix, totalKey, max] of sections) {
      rows.push(
        ...this.scoringCriteria.filter((c) => c.key.startsWith(prefix)),
      );
      rows.push({ key: totalKey, method: this.totalMethods[totalKey], max });
    }
    rows.push({
      key: 'finalScore',
      method: this.totalMethods['finalScore'],
      max: AWARD_SCORING['encouraging'].total,
    });
    return rows;
  }

  isTotalKey(key?: string | null): boolean {
    return !!key && (key === 'finalScore' || key.endsWith('.total'));
  }

  getScoreMethodLines(key?: string | null): string[] {
    if (!key) return [];
    return (
      this.totalMethods[key] ??
      this.scoringCriteria.find((c) => c.key === key)?.method ??
      []
    );
  }

  /** متوسطات المحكمين بمفاتيح بنود دليل الدرجات (للعرض داخل بطاقات البنود لكل الأدوار). */
  /** متوسطات المحكّمين من السيرفر فقط (summary.scoreAverages) — بلا أي جمع في الواجهة. */
  get scoringAverageByItem(): Record<string, number | string> {
    if (!this.averagesVisible) return {};
    const source = (this.evaluationSummary as any)?.scoreAverages || null;
    const map: Record<string, number | string> = {};
    guideItemKeysOf(this.awardKind).forEach((key) => {
      const value = guideAverageOf(this.awardKind, key, source);
      if (value !== null) map[key] = value;
    });
    return map;
  }

  /** متوسطات أقسام دليل الدرجات كما يحسبها السيرفر (summary.sectionAverages). */
  get scoringSectionAverages(): Record<string, number | string> {
    if (!this.averagesVisible) return {};
    return ((this.evaluationSummary as any)?.sectionAverages || {}) as Record<string, number | string>;
  }

  /** عمود المتوسطات يظهر بعد انتهاء الطلب فقط، للأدوار الثلاثة. */
  get averagesVisible(): boolean {
    return String((this.application as any)?.status || '') === 'finished';
  }

  /** متوسط بند من السيرفر فقط — قراءة، بلا جمع ولا حساب. */
  getAverageJudgeScore(key?: string | null): number | string {
    if (!key || !this.averagesVisible) return '—';
    const averages = (this.evaluationSummary as any)?.scoreAverages;
    if (!averages) return '—';
    let current: any = averages;
    for (const part of key.split('.')) {
      if (current === null || typeof current !== 'object') return '—';
      current = current[part];
    }
    return typeof current === 'number' && Number.isFinite(current) ? this.round2(current) : '—';
  }


  /** مجموعات قسم الأبحاث من بيانات الطلب الحالية؛ الحد الأقصى من award-scoring.config.ts. */
  researchGroups(): AwardResearchGroup[] {
    return [
      {
        key: 'international',
        title: 'أبحاث المجلات الدولية',
        max: awardSectionMaxOf('encouraging', 'internationalResearchEvaluation') ?? null,
        cap: null,
        entries: this.getJournals(),
      },
    ];
  }


  /** إجمالي الأبحاث من طول القوائم الفعلية (يتحدّث بعد أي حذف لأن البيانات تُستبدل). */
  totalResearchCount(): number {
    return this.researchGroups().reduce((total, group) => total + group.entries.length, 0);
  }


  /** شريحة درجة البحث الواحد بنفس حساب الصفحة الحالي (ربع + دور). */
  researchScoreLabel(entry: any): string {
    // تصنيف ودور فقط — لا مجموع درجات في الواجهة.
    const quartile = entry?.quartile ? this.quartileLabel(entry.quartile) : '';
    const role = entry?.researcherRole ? this.applicantRoleLabel(entry.researcherRole) : '';
    return [quartile, role].filter(Boolean).join(' · ');
  }


  /** تمرير حدث حذف البطاقة المشتركة إلى منطق الحذف الحالي بالحرف (الصلاحية داخل الدالة الأصلية). */
  confirmDeleteResearch(entry: any): void {
    const id = entry?._id || '';
    const index = this.getJournals().findIndex((row: any) => row?._id === id);
    void this.openDeleteResearchConfirm(index >= 0 ? index : 0, id);
  }


  /** ملف بطاقة مؤشر هيرش إن وُجد في بيانات الطلب (حقل/مرفق مخصّص للبطاقة). */
  hIndexProofFile(): string | null {
    return this.publishingFileForMetric('hIndex');
  }

  /** ملف بطاقة مجموع الاستشهادات إن وُجد في بيانات الطلب. */
  citationsProofFile(): string | null {
    return this.publishingFileForMetric('citations');
  }

  /** ملف الإثبات الموحّد للنشر الدولي كما هو حاليًا، بشرط ألا يكون معروضًا أصلًا داخل بطاقة. */
  sharedPublishingProofFile(): string | null {
    const file = this.publishingProofFile();
    if (!file) return null;
    return file !== this.hIndexProofFile() && file !== this.citationsProofFile() ? file : null;
  }

  private publishingFileForMetric(metric: 'hIndex' | 'citations'): string | null {
    const publishing = (this.application as any)?.internationalPublishing;
    if (!publishing || typeof publishing !== 'object') return null;
    const direct = publishing[`${metric}File`];
    if (typeof direct === 'string' && direct) return direct;
    const attachments = publishing.attachments;
    if (attachments && typeof attachments === 'object' && !Array.isArray(attachments)) {
      const value = attachments[metric];
      if (typeof value === 'string' && value) return value;
    }
    return null;
  }


  /** تحميل تقرير مخزّن بنفس صلاحية المعاينة الحالية (canSeeReports) — العرض فقط يتغيّر. */
  downloadStoredReport(report: Report): void {
    if (!this.canSeeReports) return;
    if (!report?._id) {
      this.notificationService.showWarning(
        REPORT_NOT_CREATED_NOTICE.message,
        REPORT_NOT_CREATED_NOTICE.title,
      );
      this.cdr.markForCheck();
      return;
    }
    this.fileService
      .downloadReport({ id: report._id }, report.filename || 'report.pdf')
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        error: (err) => {
          this.handleReportViewError(err);
          this.cdr.markForCheck();
        },
      });
  }


  /** عدد ملفات مجموعة نشاط فعلية (من ملفات بنودها الحالية). */
  activityGroupFilesCount(group: any): number {
    return (group?.fields ?? []).filter((field: any) => !!field?.file).length;
  }

  /** عدد ملفات المؤلفات المنشورة الفعلية. */
  publishedWorksFilesCount(): number {
    return this.getPublishedWorks().filter((work: any) => !!this.itemFile(work)).length;
  }

  // ─────────────────────────────── Helpers ─────────────────────────
  private showWarning(message: string): void {
    this.notificationService.showWarning(message, 'انتبه');
    this.cdr.markForCheck();
  }
}
