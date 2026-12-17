import { awardItemMaxOf, awardSectionMaxOf } from '../../core/award-form/award-scoring.config';
import { sortActivityGroupsByConfig } from '../../core/award-form/config-order';
import { fileCardCount } from '../../core/award-form/file-card-count';
import { fileCardsFor, ItemFileCard } from '../../core/award-form/item-file-cards';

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
import { awardHintLabel, awardHintMax, awardHintSection, awardHintSections, awardHintTableLines, awardHintText, awardHintsOf } from '../../core/award-form/award-hints.config';
﻿import {
  Component,
  OnInit,
  OnDestroy,
  inject,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { Observable, Subject, takeUntil, finalize } from 'rxjs';
import { loadAllUsers } from '../../core/utils/load-all-users';
import { getReportViewNotice, REPORT_NOT_CREATED_NOTICE } from '../../core/utils/report-view-message';
import { forkJoin, map, switchMap, catchError, of } from 'rxjs';

import { SuperiorityHumanService } from '../services/superiority-human.service';
import { AuthService } from '../../core/services/auth.service';
import { NotificationService } from '../../core/services/notification.service';
import {
  humanEditRoute,
  humanEvaluationRoute,
  humanListRoute,
} from '../utils/superiority-human-routes';
import { ConfirmationService } from '../../core/services/confirmation.service';
import {
  HumanSuperiorityApplication,
  HumanSuperiorityStatus,
  HUMAN_STATUS_LABELS,
  HUMAN_STATUS_COLORS,
  HumanEvaluation,
  HumanEvaluationSummary,
  HumanEvaluationView,
  HumanApplicant,
  HumanJudgeView,
  HumanJudgeOption,
  HumanCountedItem,
  HumanPublishedWork,
  HumanCommunityActivity,
  HumanAdministrativePosition,
  HumanStatusHistoryItem,
  HumanActivityField,
} from '../models/superiority-human.models';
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
import { cleanAwardSectionTitle } from '../../shared/ui/award-form/award-section-title';
import { isFinalScoreVisible } from '../../core/utils/score-visibility';

/** مرفق إثبات (ملف) مرتبط ببند أو بحث. */
interface ActivityAttachment {
  name: string;
  url: string;
  loading?: boolean;
}

/** بند نشاط مع مرفقاته (إثبات). */
interface ActivityFieldView {
  key: string;
  label: string;
  active: boolean;
  count: number | null;
  attachments: ActivityAttachment[];  /** بطاقة لكل بند فرعي مفعّل وله ملف، بعدده وتسميته. */
  fileCards: ItemFileCard[];

}

interface ActivityGroupView {
  key: string;
  title: string;
  fields: ActivityFieldView[];
}

/** صف في جدول ملخص الدرجات (بند أو إجمالي أو الدرجة النهائية). */
interface SummaryRow {
  key: string;
  label: string;
  method: string[];
  max: number;
  kind: 'item' | 'total' | 'final';
  /** درجة المحكّم الواحد لهذا الصف (null لو غير متاحة). */
  value: (ev: HumanEvaluation) => number | null;
}

/** أسماء الحقول المحتملة لمرفقات الإثبات في الـ API. */
const ATTACHMENT_KEYS = [
  'attachments',
  'attachment',
  'files',
  'file',
  'proofs',
  'proof',
  'evidence',
  'documents',
  'document',
  'file',
  'fileUrl',
  'attachmentUrl',
];

/** الحالات المسموح فيها بالتعديل لصاحب الطلب. */
const EDITABLE_STATUSES: ReadonlyArray<HumanSuperiorityStatus> = [
  'draft',
  'pending',
];

import { AwardResearchGroup } from '../../shared/ui/award-research-card/award-research-card.component';
@Component({
  selector: 'app-human-superiority-application-details',
  templateUrl: './human-superiority-application-details.component.html',
  styleUrls: [
    './human-superiority-application-details.component.css',
    '../../shared/styles/award-details-dossier.css',
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HumanSuperiorityApplicationDetailsComponent
  implements OnInit, OnDestroy
{
  /** عدد البطاقة = عدد البند نفسه (شارة الصف)، وإلا عدد الملفات. */
  readonly fileCardCount = fileCardCount;

  /** مفتاح الجائزة في المصدر المشترك للدرجات. */
  readonly awardKind = 'superiorityHuman' as const;

  /** تنقية عناوين الأقسام من حروف التقسيم والدرجات — للعرض فقط. */
  readonly cleanAwardSectionTitle = cleanAwardSectionTitle;

  /** أسماء أقسام استمارة التفوق الرسمية (عرض فقط) */
  readonly councilResearchMax =
    awardItemMaxOf('superiorityHuman', 'councilApprovedResearch') ?? null;
  readonly internationalResearchMax =
    awardItemMaxOf('superiorityHuman', 'internationalResearchEvaluation') ?? null;
  readonly councilResearchSectionTitle =
    'أبحاث منشورة في مجلات مقيمة من المجلس الأعلى للجامعات (آخر 5 سنوات — بحد أقصى 4 أبحاث)';
  readonly internationalResearchSectionTitle =
    'أبحاث منشورة في مجلات دولية (آخر 5 سنوات — بحد أقصى 5 أبحاث)';
  readonly researchSectionLabel = 'أ- النشر العلمي (55 درجة)';
  readonly internationalResearchSectionLabel =
    'أبحاث منشورة في مجلات دولية (آخر 5 سنوات — بحد أقصى 5 أبحاث)';
  readonly scientificActivitySectionLabel =
    'ب- الأنشطة العلمية والإدارية والمجتمعية (45 درجة)';

  // ─────────────────────────────── DI ───────────────────────────────

  /**
   * سطر درجة القسم أعلى عنوانه — الرقم من إعدادات الاستمارة الرسمية فقط
   * (award-hints.data المولّد من config/awardHints في الخادم). بلا حد أقصى
   * معرَّف للقسم لا يُعرض أي سطر، ولا تُكتب أي درجة يدويًا في القالب.
   */
  sectionScoreHint(...sectionKeys: string[]): string {
    const sections = awardHintSections('superiorityHuman');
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
    return activityRowScoreLabel('superiorityHuman', groupKey, rowIndex);
  }


  /** نص حالة الفراغ: صياغة خاصة بكل نوع مجموعة بدل رسالة عامة. */
  emptyGroupText(group: any): string {
    const key = String(group?.key || '');
    if (key === 'council' || key === 'international' || key === 'research') {
      return 'لا توجد أبحاث في هذه المجموعة.';
    }
    if (key === 'community') return 'لا توجد أنشطة مجتمعية في هذه المجموعة.';
    if (key === 'positions') return 'لا توجد مناصب إدارية في هذه المجموعة.';
    if (key === 'agp' || key === 'bodies' || key === 'conferences' || key === 'thesis'
      || key === 'works' || key === 'review' || key === 'funded') {
      return 'لا توجد بنود في هذه المجموعة.';
    }
    return 'لا توجد بنود في هذه المجموعة.';
  }

  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly service = inject(SuperiorityHumanService);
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
  application: HumanSuperiorityApplication | null = null;
  applicationId: string | null = null;
  loading = false;
  error: string | null = null;

  readonly currentRole: UserRole | null =
    this.authService.getCurrentUser()?.role ?? null;

  defaultJudges: HumanJudgeOption[] = [];
  judgesLoading = false;

  // Status modal
  showStatusModal = false;
  newStatus: HumanSuperiorityStatus = 'pending';
  savingStatus = false;

  // Judges modal
  showJudgeModal = false;
  showFourthPanel = false;
  selectedJudgeIds: string[] = [];
  savingJudges = false;
  judgeAssignmentError: string | null = null;
  judgeSearch = '';

  // Delete application
  showDeleteConfirm = false;
  deleting = false;

  // Delete research
  showDeleteResearchConfirm = false;
  researchDeleteTarget: { index: number; id: string } | null = null;
  deletingResearch = false;

  // Evaluations
  evaluations: HumanEvaluation[] = [];
  evaluationViews: HumanEvaluationView[] = [];
  evaluationsLoading = false;
  evaluationsError: string | null = null;
  myEvaluationId: string | null = null;
  /** تقييم المحكّم نفسه — يظهر في كارته بصفحة التفاصيل (لا يرى سواه) */
  myEvaluationView: HumanEvaluationView | null = null;

  // Evaluation summary
  evaluationSummary: HumanEvaluationSummary | null = null;
  summaryLoading = false;
  summaryError: string | null = null;

  // Evaluation status modal
  showEvalStatusModal = false;
  evalStatusTarget: HumanEvaluation | null = null;
  newEvalStatus = '';
  savingEvalStatus = false;

  // Delete evaluation
  showDeleteEvalConfirm = false;
  evalDeleteTarget: HumanEvaluation | null = null;
  deletingEval = false;

  // Reports (أدمن / مشرف / محكّم غير مقدم الطلب)
  applicationReports: Report[] = [];
  reportsLoading = false;
  reportsError: string | null = null;
  deletingReportId: string | null = null;

  // PDF reports (المحكّم)
  reportLoading = false;
  reportViewLoading = false;

  // Judging
  judgingBusy = false;

  // Attachments
  attachmentLoading: Record<string, boolean> = {};
  attachmentError: string | null = null;

  // Activity
  activityGroups: ActivityGroupView[] = [];

  // إظهار البنود غير المفعّلة في قسم النشاط العلمي
  showInactiveActivity = false;

  // Research Accordions (منفصلان: أبحاث المجلس / الأبحاث الدولية)
  // كل الأقسام مفتوحة افتراضيًا: null = لا يوجد قسم مطوي،
  // ويُخزّن هنا فهرس القسم المطوي فقط عند طيّه.
  collapsedCouncilIndex: number | null = null;
  collapsedInternationalIndex: number | null = null;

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
                this.evaluationsError = getComponentErrorMessage(err, 'تعذّر تحميل التقييمات');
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
          this.activityGroups = sortActivityGroupsByConfig('superiorityHuman', this.buildActivityGroups(), (groupKey) => GROUP_ITEM_FOR_ORDER[groupKey]);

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
          setTimeout(() => this.observeSections());
          this.cdr.markForCheck();
        },
        error: (err) => {
          this.error = getComponentErrorMessage(err, 'تعذّر تحميل بيانات الطلب. تحقّق من الاتصال ثم أعد المحاولة.');
          this.cdr.markForCheck();
        },
      });
  }

  private applyJudges(users: any[]): void {
    this.defaultJudges = users
                .map((u: any): HumanJudgeOption | null => {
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
                .filter((j): j is HumanJudgeOption => !!j);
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
    this.sectionObserver?.disconnect();
    this.destroy$.next();
    this.destroy$.complete();
  }

  // ─────────────────────────────── Permissions ──────────────────────
  get canManageStatus(): boolean {
    return this.currentRole === 'admin' || this.currentRole === 'supervisor';
  }

  get canAssignJudges(): boolean {
    return this.currentRole === 'admin' || this.currentRole === 'supervisor';
  }

  // عرض التقييمات وإدارة حالتها (تغيير حالة تقييم المحكّم): رئيس اللجنة والأدمن
  get canViewEvaluations(): boolean {
    return this.currentRole === 'admin' || this.currentRole === 'supervisor';
  }

  get canManageEvaluations(): boolean {
    return this.currentRole === 'admin' || this.currentRole === 'supervisor';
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
    // الملخّص مخصص للإدارة (رئيس اللجنة / الأدمن) فقط؛ إذ لا يملك صاحب الطلب
    // ولا المحكّم غير المعيَّن صلاحية عرضه، ومحاولة جلبه تنتج 403
    // كانت تجعل الصفحة تفشل بسبب إعادة التوجيه العامة.
    return this.currentRole === 'admin' || this.currentRole === 'supervisor';
  }

  /**
   * المحكّم (وهو ليس صاحب الطلب) يستطيع إنشاء/عرض تقرير التقييم.
   * المتقدم لا يرى التقارير نهائيًا، والمحكّم إذا كان هو نفسه مقدم الطلب لا يراها.
   */
  get isJudgeNotApplicant(): boolean {
    return this.currentRole === 'judge' && !this.isOwner;
  }

  /** زرّا "إنشاء التقرير / عرض التقرير": لرئيس اللجنة وللمحكّم (وليس مقدم الطلب). */
  get canGenerateReport(): boolean {
    return (
      (this.currentRole === 'supervisor' || this.isJudgeNotApplicant) &&
      !!this.application
    );
  }

  /** التقارير المحفوظة: أدمن / مشرف / محكّم (غير مقدم الطلب). */
  get canSeeReports(): boolean {
    return (
      this.currentRole === 'admin' ||
      this.currentRole === 'supervisor' ||
      this.isJudgeNotApplicant ||
      (this.currentRole === 'applicant' && this.isOwner)
    );
  }

  /** هل يُعرض قسم "تقارير الطلب" في الصفحة؟ */
  get canViewReportsSection(): boolean {
    return (
      this.canSeeReports &&
      (this.currentRole === 'applicant' ||
        this.allowedActions.canViewReports.allowed ||
        this.applicationReports.length > 0)
    );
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
      typeof applicant === 'string'
        ? applicant
        : applicant?._id || applicant?.id;
    const user = this.authService.getCurrentUser() as any;
    const userId = user?.id || user?._id;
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
    const judgeId = this.authService.getCurrentUser()?.id;
    if (!judgeId) return false;
    return this.getJudges().some((j) => j.id === String(judgeId));
  }

  get hasMyEvaluation(): boolean {
    return this.myEvaluationId !== null;
  }

  get isDraft(): boolean {
    return !!this.application && this.application.status === 'draft';
  }

  /** حالة الطلب الحالية ضمن الحالات القابلة للتعديل (draft / pending). */
  private get isInEditableStatus(): boolean {
    return (
      !!this.application &&
      EDITABLE_STATUSES.includes(
        this.application.status as HumanSuperiorityStatus,
      )
    );
  }

  /**
   * صلاحية تعديل بيانات الطلب:
   *  - المتقدم (صاحب الطلب): فقط عندما تكون الحالة draft أو pending
   *    والجائزة مفتوحة (open).
   *  - المحكّم المعيَّن على الطلب: في جميع الحالات.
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
      // المحكّم يعدّل على بيانات المتقدم في كل الحالات (طالما معيَّن على الطلب)
      return this.canEvaluate;
    }

    return false;
  }

  /** للتوافق مع أي استخدام قديم. */
  get canEdit(): boolean {
    return this.canEditApplication;
  }

  /** هل حُكّم الطلب فعليًا (نفس كشف الكارت في نسخ الإنساني)? */
  get isApplicationJudged(): boolean {
    if (!this.application) return false;
    if ((this.application as any).finalAvgScore != null) return true;
    return (this.application.judgeProgress || []).some((p) =>
      /finish|complete|submitted|evaluated|done/i.test(String(p?.status || '')),
    );
  }

  /** زر تعديل المتقدم (صاحب الطلب): نفس حالة الكارت — ظاهر في draft/pending،
   *  ومعطّل عند إغلاق الجائزة أو (للمعلّق) بعد تحكيم الطلب، بنفس أسباب الكارت. */
  get applicantEditVisible(): boolean {
    return !!this.application && this.isOwner && this.isInEditableStatus;
  }

  get showEditButton(): boolean {
    return this.applicantEditVisible || this.canEditApplication;
  }

  get editButtonDisabled(): boolean {
    if (!this.applicantEditVisible) return false;
    if (this.isAwardClosed) return true;
    return this.application?.status === 'pending' && this.isApplicationJudged;
  }

  get editButtonReason(): string {
    if (!this.applicantEditVisible || !this.editButtonDisabled) return '';
    if (this.application?.status === 'pending' && this.isApplicationJudged) {
      return 'لا يمكن تعديل الطلب لأنه تم تحكيمه.';
    }
    if (this.application?.status === 'pending') {
      return 'لا يمكن تعديل الطلب لأن باب التقديم للجائزة مغلق حالياً.';
    }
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
    const judgeId = String(this.authService.getCurrentUser()?.id || '');
    const mine = (this.application?.judgeProgress || []).find((p) => {
      const raw = p.judgeId as unknown;
      const id =
        raw && typeof raw === 'object'
          ? String((raw as { _id?: string })._id || '')
          : String(raw || '');
      return id === judgeId;
    });
    return mine?.status || 'not_started';
  }

  get finishedJudgesCount(): number {
    const progress = this.application?.judgeProgress || [];
    if (!progress.length) return 0;
    return progress.filter((p) => p.status === 'finished').length;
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
            this.error =
              "لا تملك صلاحية عرض هذا الطلب، أو أنه غير مسند إليك.";
          }
          this.cdr.markForCheck();
        }),
      )
      .subscribe({
        next: (app) => {
          this.application = app;
          this.activityGroups = sortActivityGroupsByConfig('superiorityHuman', this.buildActivityGroups(), (groupKey) => GROUP_ITEM_FOR_ORDER[groupKey]);
          this.loadMyEvaluation();
          if (this.canSeeReports) {
            this.loadApplicationReports();
          }
          this.cdr.markForCheck();
          // الأقسام تظهر بعد التحميل — ابدأ ملاحظتها لتظليل التنقل الجانبي
          setTimeout(() => this.observeSections());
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
            .map((u: any): HumanJudgeOption | null => {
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
            .filter((j): j is HumanJudgeOption => !!j);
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

    // ✅ يبدأ من الحالة الحالية للطلب
    this.newStatus = this.application.status as HumanSuperiorityStatus;
    this.showStatusModal = true;
    this.cdr.markForCheck();
  }

  /** الحالات المتاحة للتغيير — مع استبعاد الحالة الحالية */
  get availableStatusOptions(): Array<{
    value: HumanSuperiorityStatus;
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
            this.error = getComponentErrorMessage(err, 'فشل تحديث الحالة');
          }
          this.cdr.markForCheck();
        },
      });
  }

  // ─────────────────────────────── Judges assignment ────────────────
  /** تعيين المحكّم الرابع من لوحة الرابع: يُضاف آخرًا فيصبح صاحب خانة fourth. */
  assignFourthJudge(judgeId: string): void {
    if (!this.applicationId || !this.canAssignJudges || !this.isAwardClosed) return;
    const fourthId = String(judgeId || '');
    if (!fourthId) return;
    if (fourthId === this.applicantIdValue) {
      this.notificationService.showError('لا يمكن تعيين مقدّم الطلب محكّمًا على طلبه');
      return;
    }
    const currentIds = this.getJudges().map((j) => String(j.id));
    if (currentIds.includes(fourthId)) return;

    this.savingJudges = true;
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
          this.notificationService.showSuccess(
            'تم تعيين المحكّم الرابع بنجاح',
            'تم بنجاح',
          );
          this.loadApplication();
        },
        error: (err) => {
          this.notificationService.showError(
            getComponentErrorMessage(err, 'فشل تعيين المحكّم الرابع'),
          );
          this.cdr.markForCheck();
        },
      });
  }

  openJudgeModal(): void {
    if (!this.canAssignJudges || !this.application) return;
    // تعيين المحكمين متاح فقط بعد إغلاق الجائزة
    if (!this.isAwardClosed) return;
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

  openFourthPanel(): void {
    if (!this.canAssignJudges) return;
    this.showFourthPanel = true;
  }

  closeFourthPanel(): void {
    this.showFourthPanel = false;
  }

  filteredJudges(): HumanJudgeOption[] {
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
      // ⬤ بلغ الحد المسموح — لا يُسمح بالزيادة.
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
    return this.formRules.judgeAssignmentRules('superiority');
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

  /** هل أُفعّل المحكّم الرابع فعلًا (مش بس مؤهّل)؟ */
  get isFourthActive(): boolean {
    return (this.application?.judgeProgress || []).some(
      (item) => item?.slot === 'fourth',
    );
  }

  get minJudgesCount(): number {
    return this.judgeRules.min;
  }

  get judgeCountError(): string {
    return this.hasFourthSlot
      ? `قائمة المحكّمين: يلزم من ${this.minJudgesCount} إلى ${this.requiredJudgesCount} محكّم`
      : this.judgeRules.countMessage;
  }

  get judgeCountHint(): string {
    return this.hasFourthSlot
      ? `قائمة المحكّمين: من ${this.minJudgesCount} إلى ${this.requiredJudgesCount} محكّم (بما فيهم المحكّم الرابع).`
      : this.judgeRules.hint;
  }

  get isJudgeCountValid(): boolean {
    const count = this.selectedJudgeIds.length;
    return count >= this.minJudgesCount && count <= this.requiredJudgesCount;
  }

  get judgeCountRange(): string {
    return this.judgeRules.isExact
      ? `${this.requiredJudgesCount}`
      : `${this.judgeRules.min} - ${this.requiredJudgesCount}`;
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
      this.runJudgingAction(this.service.startJudging(this.applicationId!));
    });
  }

  finishJudging(): void {
    if (!this.applicationId || this.judgingBusy) return;
    if (!this.allowedActions.canFinishJudging.allowed) {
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
        this.runJudgingAction(this.service.finishJudging(this.applicationId!));
      });
  }

  private runJudgingAction(
    request: Observable<HumanSuperiorityApplication>,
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
          this.notificationService.showSuccess(
            this.myJudgeProgress === 'finished'
              ? 'تم إنهاء التحكيم بنجاح'
              : 'تم بدء التحكيم بنجاح',
            'تم بنجاح',
          );
          this.loadApplication();
        },
        error: (err) => {
          const status = Number((err as any)?.status || 0);
          if (status === 409) {
            this.showWarning(
              'تعذّر إتمام العملية لتغيّر الطلب في الوقت نفسه. يُرجى تحديث الصفحة ثم إعادة المحاولة.',
            );
            this.loadApplication();
            return;
          }
          if (status === 429) {
            this.showWarning(
              'تعذّر إتمام العملية لكثرة الطلبات في وقت قصير. يُرجى الانتظار قليلًا ثم إعادة المحاولة.',
            );
            return;
          }
          this.error = getComponentErrorMessage(err, 'فشل تحديث حالة التحكيم');
          this.cdr.markForCheck();
        },
      });
  }

  openEvaluation(): void {
    if (!this.canEvaluate || !this.applicationId) return;
    this.router.navigateByUrl(
      humanEvaluationRoute('judge', this.applicationId),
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
              'تعذّر تحميل التقييمات',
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

  openEvalStatusModal(evaluation: HumanEvaluation): void {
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

  async openDeleteEvalConfirm(evaluation: HumanEvaluation): Promise<void> {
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
    if (!this.applicationId || !this.canSeeReports) return;
    this.reportsLoading = true;
    this.reportsError = null;
    this.cdr.markForCheck();

    // المحكّم يرى مرفقاته/ملفاته هو فقط في قسم التقارير —
    // تقارير المحكّم تتولّد باسم يتضمن اسمه (AHA-0001-judge-<الاسم>.pdf)
    // والموقّع المرفوع كذلك، فالفلترة بالاسم داخل اسم الملف + بالـowner لو متاح
    const all$ = this.reportsService.getReportsByApplication(this.applicationId);

    all$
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

  viewStoredReport(report: Report): void {
    if (!this.canSeeReports) return;
    if (!report?._id) {
      this.error = null;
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
    if (!this.canSeeReports || !report?._id || this.deletingReportId) return;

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
            this.error = getComponentErrorMessage(err, 'تعذّر حذف التقرير. أعد المحاولة.');
            this.cdr.markForCheck();
          },
        });
    });
  }

  downloadEvaluationReport(): void {
    if (!this.canGenerateReport || !this.applicationId || this.reportLoading)
      return;

    const blocked = this.reportPreconditionMessage();
    if (blocked) {
      this.showWarning(blocked);
      return;
    }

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

    const blocked = this.reportPreconditionMessage();
    if (blocked) {
      this.showWarning(blocked);
      return;
    }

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

  /** رئيس اللجنة يجلب تقريره الخاص، والمحكّم يجلب تقرير تحكيمه. */
  private getEvaluationPdf(): Observable<Blob> {
    return this.currentRole === 'supervisor'
      ? this.service.getSupervisorEvaluationPdf(this.applicationId!)
      : this.service.getJudgeEvaluationPdf(this.applicationId!);
  }

  private buildReportFileName(): string {
    const code =
      this.application?.referenceCode || this.applicationId || 'application';
    return `تقرير-تقييم-${code}.pdf`;
  }

  /**
   * تقرير التقييم يُولَّد من التقييم المحفوظ؛ فقبل وجود تقييم لا معنى لطلب PDF.
   */
  private reportPreconditionMessage(): string | null {
    if (this.currentRole === 'judge' && !this.hasMyEvaluation) {
      return 'عذرًا، لم يتم إنشاء تقرير لهذا الطلب بعد لأنه لم يتم حفظ تقييمك. يُرجى إكمال التقييم وحفظه ثم الضغط على «إنشاء التقرير»، وبعدها ستتمكن من عرضه.';
    }
    if (
      this.currentRole === 'supervisor' &&
      this.evaluationSummary &&
      !this.evaluationSummary.evaluationsCount
    ) {
      return 'عذرًا، لم يتم إنشاء تقرير لهذا الطلب بعد لعدم وجود تقييمات محكّمين محفوظة. يُرجى انتظار حفظ التقييمات ثم الضغط على «إنشاء التقرير»، وبعدها ستتمكن من عرضه.';
    }
    return null;
  }

  private handleReportViewError(err: unknown): void {
    this.error = null;
    const notice = getReportViewNotice(err);
    this.notificationService.showWarning(notice.message, notice.title);
  }

  private handleReportError(err: unknown): void {
    const status = Number((err as any)?.status || 0);
    if (status === 403) {
      this.showWarning(
        'لا يمكن إنشاء التقرير في الوقت الحالي. يُرجى مراجعة صلاحياتكم أو حالة الطلب.',
      );
      return;
    }
    if (status === 409 || (err as any)?.code === 'EVALUATION_NOT_FOUND') {
      this.showWarning(
        'لا يوجد تقييم محفوظ لهذا الطلب بعد، لذا لا يمكن إنشاء التقرير. أكمل التقييم أولًا ثم أعد المحاولة.',
      );
      return;
    }
    if (status === 429) {
      this.showWarning(
        'تعذّر إتمام العملية لكثرة الطلبات في وقت قصير. يُرجى الانتظار قليلًا ثم إعادة المحاولة.',
      );
      return;
    }
    this.error = getComponentErrorMessage(err, 'تعذّر إنشاء التقرير. أعد المحاولة.');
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
      'سيتم حذف طلب التفوق وكل مرفقاته نهائيًا، ولا يمكن التراجع.',
      {
        title: 'حذف طلب التفوق',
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
            'تم حذف طلب التفوق بنجاح',
            'تم بنجاح',
          );
          this.router.navigateByUrl(humanListRoute(this.currentRole));
        },
        error: (err) => {
          if (!isErrorPresentedGlobally(err)) {
            this.error = getComponentErrorMessage(
              err,
              'فشل حذف طلب التفوق، حاول مرة أخرى',
            );
          }
          this.cdr.markForCheck();
        },
      });
  }

  // ─────────────────────────────── Delete research ─────────────────
  async openDeleteResearchConfirm(
    index: number,
    researchId: string,
  ): Promise<void> {
    if (!this.canDeleteResearch) return;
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
          this.notificationService.showSuccess(
            'تم حذف البحث بنجاح',
            'تم بنجاح',
          );
        },
        error: (err) => {
          if (!isErrorPresentedGlobally(err)) {
            this.error = getComponentErrorMessage(err, 'فشل حذف البحث');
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

  clearAttachmentError(): void {
    this.attachmentError = null;
  }

  /** هل المرفق صورة؟ (لتمييز شريحة الملف ah-chip--img) */
  isImageFile(url?: string | null): boolean {
    if (!url) return false;
    return /\.(png|jpe?g|gif|webp|bmp|svg)$/i.test(url.split('?')[0]);
  }

  /** ✅ يرجع مرفقات البحث كـ Key/Value (يدعم object أو array) */
  getAttachmentEntries(
    attachments: unknown,
  ): Array<{ key: string; value: string }> {
    if (!attachments) return [];
    if (Array.isArray(attachments)) {
      return attachments
        .map((item: any, index: number) => {
          const url = item?.url || item?.path || item;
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
    this.router.navigateByUrl(humanListRoute(this.currentRole));
  }

  editApplication(): void {
    if (!this.canEditApplication || !this.application?._id) return;
    this.router.navigateByUrl(
      humanEditRoute(this.currentRole, this.application._id),
    );
  }

  // ─────────────────────────────── Research Accordion ──────────────
  /** هل قسم بحث المجلس رقم index مفتوح؟ (الافتراضي: مفتوح) */
  isCouncilOpen(index: number): boolean {
    return this.collapsedCouncilIndex !== index;
  }

  /** هل البحث الدولي رقم index مفتوح؟ (الافتراضي: مفتوح) */
  isInternationalOpen(index: number): boolean {
    return this.collapsedInternationalIndex !== index;
  }

  toggleCouncil(index: number): void {
    this.collapsedCouncilIndex =
      this.collapsedCouncilIndex === index ? null : index;
  }

  toggleInternational(index: number): void {
    this.collapsedInternationalIndex =
      this.collapsedInternationalIndex === index ? null : index;
  }

  // ─────────────────────────────── Getters / display ───────────────
  readonly statusOptions: Array<{
    value: HumanSuperiorityStatus;
    label: string;
  }> = [
    { value: 'pending', label: HUMAN_STATUS_LABELS.pending },
    { value: 'under_review', label: HUMAN_STATUS_LABELS.under_review },
    { value: 'evaluated', label: HUMAN_STATUS_LABELS.evaluated },
  ];

  getStatusLabel(status: HumanSuperiorityStatus): string {
    return HUMAN_STATUS_LABELS[status] ?? status;
  }

  getStatusBadgeClass(status: HumanSuperiorityStatus): string {
    return this.statusToneClass(HUMAN_STATUS_COLORS[status]);
  }

  /** تحويل اسم لون عام إلى صنف شارة ah-badge الموحّدة. */
  statusToneClass(color: string | null | undefined): string {
    const map: Record<string, string> = {
      green: 'hd-badge--success',
      yellow: 'hd-badge--warning',
      orange: 'hd-badge--warning',
      red: 'hd-badge--danger',
      blue: 'hd-badge--info',
      purple: 'hd-badge--info',
      gray: 'hd-badge--muted',
    };
    return map[String(color || '').toLowerCase()] || 'hd-badge--muted';
  }

  getAwardTitle(): string {
    const award = (this.application as any)?.awardId;
    if (!award || typeof award === 'string') return '—';
    return award.title || '—';
  }

  getResearchCount(): number {
    const international = (this.application as any)?.internationalResearchEvaluation;
    const council = (this.application as any)?.councilApprovedResearch;
    return (
      (Array.isArray(international) ? international.length : 0) +
      (Array.isArray(council) ? council.length : 0)
    );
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

    if (this.isJudgeNotApplicant && this.myEvaluationView?.finalScore != null) {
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

  get finalScorePercent(): number {
    const value = this.finalScoreNumber;
    if (value === null) return 0;
    return Math.min(100, Math.max(0, value));
  }

  getFinalScoreGrade(): string {
    const score = this.finalScoreNumber;
    if (score === null) return 'لم تُحتسب بعد';
    if (score >= 90) return 'ممتاز';
    if (score >= 80) return 'جيد جدًا';
    if (score >= 70) return 'جيد';
    if (score >= 60) return 'مقبول';
    return 'ضعيف';
  }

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

  private judgeProgressOf(judgeId: string): string {
    const entry = (this.application?.judgeProgress || []).find((p) => {
      const raw = p.judgeId as unknown;
      const id =
        raw && typeof raw === 'object'
          ? String((raw as { _id?: string })._id || '')
          : String(raw || '');
      return id === String(judgeId);
    });
    return entry?.status || 'not_started';
  }

  evaluationStatusTone(status?: string | null): string {
    const value = String(status || '');
    if (/مرفوض|مستبدل|ملغي/.test(value)) return 'hd-badge--danger';
    if (/مقبول|معتمد|مكتمل|منته/.test(value)) return 'hd-badge--success';
    if (/مراجعة|انتظار|جار/.test(value)) return 'hd-badge--warning';
    return 'hd-badge--muted';
  }

  judgeProgressTone(judgeId: string): string {
    const status = this.judgeProgressOf(judgeId);
    if (status === 'finished') return 'hd-badge--success';
    if (status === 'started') return 'hd-badge--warning';
    return 'hd-badge--muted';
  }

  get judgeResultRows(): Array<{
    id: string;
    name: string;
    status: string;
    statusTone: string;
    progressLabel: string;
    progressTone: string;
    finalScore: number | null;
    evaluation: HumanEvaluation | null;
  }> {
    return this.getJudges().map((judge) => {
      const evaluation = this.getEvaluationForJudge(judge);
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

  getJudgeFinalScore(judgeId: string): string {
    const value = this.getEvaluationForJudge(
      this.getJudges().find((j) => j.id === judgeId) || null,
    )?.finalScore;
    return value === null || value === undefined ? '—' : String(value);
  }


  /** بطاقات لوحة النتيجة والملخص أعلى الصفحة. */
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
        key: 'research',
        label: 'البحوث الدولية',
        value: String(this.getResearchCount()),
        icon: 'fa-book-open',
      },
      {
        key: 'items',
        label: 'بنود النشاط المُدخلة',
        value: String(this.activeActivityItemsCount),
        icon: 'fa-flask',
      },
    );
    return stats;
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

  getJournals(): any[] {
    return this.application?.internationalResearchEvaluation || [];
  }

  getCouncilResearch(): any[] {
    return (this.application as any)?.councilApprovedResearch || [];
  }

  /** شارة الربع (q1 → Q1) */
  quartileBadge(quartile: string | null | undefined): string {
    if (!quartile) return '';
    return String(quartile).toUpperCase();
  }

  researcherRoleLabel(role: string | null | undefined): string {
    if (!role) return '—';
    const labels: Record<string, string> = {
      وحيد: 'الباحث الوحيد',
      مراسل: 'الباحث المراسل',
      مشارك: 'مشارك',
    };
    return labels[role] ?? role;
  }

  specializedLabel(entry: { isSpecialized?: boolean | null }): string {
    if (entry?.isSpecialized === true) return 'متخصصة';
    if (entry?.isSpecialized === false) return 'غير متخصصة';
    return 'غير محدد';
  }

  councilBandLabel(band: string | null | undefined): string {
    return band ? `تقييم ${band}` : '—';
  }

  /** يدعم العنوان كنص أو كمصفوفة */
  joinTitle(title: string | string[] | null | undefined): string {
    if (Array.isArray(title)) return title.join('، ') || '—';
    return title || '—';
  }

  getJudges(): HumanJudgeView[] {
    const list = this.application?.judgmentIds || [];
    return list
      .map((entry) => (typeof entry === 'string' ? { _id: entry } : entry))
      .filter((j): j is HumanApplicant => !!j && !!j._id)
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

  /**
   * المحكّم في صفحة التفاصيل/التقارير يرى كارته هو فقط —
   * لا يرى باقي المحكّمين ولا تقييماتهم؛ الإدارة ترى الجميع.
   */
  get visibleJudges(): HumanJudgeView[] {
    const judges = this.getJudges();
    if (this.currentRole !== 'judge') return judges;
    if (this.isJudgingFinished) return judges;
    const user = this.authService.getCurrentUser() as any;
    const myId = String(user?.id || '');
    const myEmail = String(user?.email || '').toLowerCase();
    return judges.filter(
      (j) =>
        String(j.id) === myId ||
        (!!myEmail && String(j.email || '').toLowerCase() === myEmail),
    );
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
    const entry = progress.find((p) => {
      const raw = p.judgeId as unknown;
      const id =
        raw && typeof raw === 'object'
          ? String((raw as { _id?: string })._id || '')
          : String(raw || '');
      return id === String(judgeId);
    });
    if (entry?.slot === 'fourth') return 'محكم رابع';
    const status = entry?.status || 'not_started';
    return this.formRules.judgeProgressLabel(status);
  }

  getJudgeNameById(judgeId?: string | HumanApplicant | null): string {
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

  getEvaluationJudgeId(evaluation: HumanEvaluation): string {
    const j = evaluation.judgeId;
    if (!j) return '';
    return typeof j === 'string' ? j : j._id || '';
  }

  getStatusHistory(): HumanStatusHistoryItem[] {
    return [...(this.application?.statusHistory || [])].reverse();
  }

  getStatusHistoryLabel(status?: string | null): string {
    if (!status) return 'غير محدد';
    return HUMAN_STATUS_LABELS[status as HumanSuperiorityStatus] || status;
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
    return item?._id || item?.key || String(index);
  }

  trackByIdFn(index: number, item: any): string {
    return item?._id || item?.id || String(index);
  }

  trackByJudgeOption(_: number, judge: HumanJudgeOption): string {
    return judge.id;
  }

  trackByReportId(_index: number, report: Report): string {
    return report._id;
  }

  // ─────────────────────────────── Activity groups ─────────────────
  get hasScientificActivity(): boolean {
    return (
      this.activityGroups.length > 0 ||
      this.getPublishedWorks().length > 0 ||
      this.getCommunityActivities().length > 0 ||
      this.getAdministrativePositions().length > 0
    );
  }

  getPublishedWorks(): HumanPublishedWork[] {
    return this.application?.scientificActivity?.publishedWorks || [];
  }

  /** تسمية نوع المؤلف العلمي (دولي / محلي / فصل / مراجعة). */
  publicationScopeLabel(value: unknown): string {
    const map: Record<string, string> = {
      international: 'كتاب منشور دولي',
      local: 'كتاب منشور محلي',
      chapter: 'فصل في كتاب',
      review: 'بحث مرجعي (Review)',
    };
    return map[String(value || '')] || '—';
  }

  getCommunityActivities(): HumanCommunityActivity[] {
    return this.application?.scientificActivity?.communityActivities || [];
  }

  /** المناصب الإدارية: الصفوف المستقلة + المناصب المدمجة داخل الأنشطة المجتمعية. */
  getAdministrativePositions(): HumanAdministrativePosition[] {
    const explicit =
      this.application?.scientificActivity?.administrativePositions || [];
    const communityRows =
      this.application?.scientificActivity?.communityActivities || [];
    const derived = communityRows
      .filter((row) => String((row as any)?.administrativePosition || '').trim())
      .map((row) => ({
        ...(row as any),
        title: String((row as any)?.administrativePosition || '').trim(),
        count: null,
      }));
    return [...explicit, ...derived];
  }

  /** المنصب الإداري المرتبط بنشاط مجتمعي (إن وُجد). */
  getCommunityPosition(item: unknown): string {
    const value = (item as { administrativePosition?: string | null } | null)
      ?.administrativePosition;
    return value ? String(value) : '';
  }

  private buildActivityGroups(): ActivityGroupView[] {
    const sa = this.application?.scientificActivity;
    if (!sa) return [];

    const groups: ActivityGroupView[] = [];

    const agp = sa.awardsGrantsPatents;
    const agpTiers: Array<[string, string]> = [
      ['isGlobal', 'جائزة أو منحة أو براءة اختراع عالمية'],
      ['isRegional', 'جائزة أو منحة أو براءة اختراع إقليمية'],
      ['isLocal', 'جائزة أو منحة أو براءة اختراع محلية'],
    ];
    const agpParts = ['award', 'grants', 'patents'];
    const agpFields: ActivityFieldView[] = [];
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
      const attachments: ActivityAttachment[] = [];
      for (const part of agpParts) {
        for (const att of this.getEntryAttachments(holder?.[part])) {
          if (!attachments.some((a) => a.url === att.url)) attachments.push(att);
        }
      }
      agpFields.push({
        key: `agp.${levelPath}`,
        label: levelLabel,
        active,
        count,
        attachments,
        fileCards: fileCardsFor(levelLabel, holder),
      });
    }
    if (agpFields.length) {
      const agpTitle = 'الجوائز والمنح وبراءات الاختراع';
      groups.push({ key: 'agp', title: agpTitle, fields: agpFields });
    }

    const simpleGroups: Array<[string, string, Array<[string, string]>]> = [
      [
        'scientificBodyMembership',
        'ب-2 الانضمام لهيئات النشر الدولية أو عضوية الجمعيات العلمية المتخصصة',
        [
          ['isInternational', 'عضوية في هيئة علمية دولية'],
          ['isSpecial', 'عضوية في جمعية متخصصة'],
          ['isLocal', 'عضوية في هيئة علمية محلية'],
        ],
      ],
      [
        'conferenceParticipation',
        'ب-3 المشاركة في المؤتمرات الدولية وورش العمل والمعارض الفنية',
        [
          ['isInternationalConference', 'مؤتمرات دولية'],
          ['isLocalConference', 'مؤتمرات محلية'],
          ['isOrganizing', 'تنظيم أو ورشة أو رئاسة جلسات'],
          ['isInternationalArtsExhibition', 'معارض فنية دولية'],
          ['isLocalArtsExhibition', 'معارض فنية محلية'],
        ],
      ],
      [
        'thesisSupervision',
        'ب-4 الإشراف على الرسائل العلمية',
        [['isSupervised', 'رسائل جامعية مُشرَف عليها']],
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
        .filter((f): f is ActivityFieldView => !!f);
      if (fields.length) groups.push({ key: groupKey, title, fields });
    }

    // ب-5: التحكيم الخارجي للرسائل والكتب + المشاركة في المشروعات البحثية الممولة.
    const combinedItems: Array<[string, Array<[string, string]>]> = [
      [
        'reviewActivities',
        [
          ['isInternational', 'تحكيم دوريات دولية مفهرسة'],
          ['isLocal', 'تحكيم دوريات أو جهات محلية'],
          ['isThesis', 'تحكيم رسائل علمية'],
          ['isBook', 'تحكيم كتب علمية'],
          ['isPromotionCommittee', 'التحكيم للجان العلمية (الترقيات)'],
        ],
      ],
      [
        'fundedResearch',
        [
          ['isMain', 'باحث رئيسي'],
          ['isParticipant', 'باحث مشارك'],
          ['isCenterOrLab', 'مركز أو معمل بحثي'],
          ['isUni', 'جامعة'],
        ],
      ],
    ];
    const combinedFields: ActivityFieldView[] = [];
    for (const [groupKey, items] of combinedItems) {
      const holder = (sa as any)?.[groupKey];
      if (!holder) continue;
      for (const [itemPath, itemLabel] of items) {
        const field = this.toActivityField(
          `${groupKey}.${itemPath}`,
          itemLabel,
          holder[itemPath],
        );
        if (field) combinedFields.push(field);
      }
    }
    if (combinedFields.length) {
      groups.push({
        key: 'combinedGroup',
        title:
          'ب-5 التحكيم الخارجي للرسائل والكتب - المشاركة في المشروعات البحثية الممولة',
        fields: combinedFields,
      });
    }

    // تحقيق وترجمة الكتب تُحفظ في الباك تحت scientificActivity.academicActivities.
    const translations = sa.academicActivities?.bookTranslations;
    if (Array.isArray(translations) && translations.length) {
      const fields: ActivityFieldView[] = translations.map(
        (entry: any, index: number) => {
          const proofUrl = entry?.file || '';
          return {
            key: `academicActivities.bookTranslations.${index}`,
            label:
              String(entry?.title || '').trim() ||
              `تحقيق أو ترجمة كتاب رقم ${index + 1}`,
            active: true,
            count: 1,
            attachments: proofUrl
              ? [{ url: proofUrl, name: this.fileNameFromUrl(proofUrl) }]
              : [],
            fileCards: fileCardsFor(
              String(entry?.title || '').trim() ||
                `تحقيق أو ترجمة كتاب رقم ${index + 1}`,
              entry,
            ),
          };
        },
      );
      groups.push({
        key: 'academicActivities',
        title: 'ب-5 تحقيق وترجمة الكتب',
        fields,
      });
    }

    return groups;
  }

  private toActivityField(
    key: string,
    label: string,
    item: HumanCountedItem | undefined | null,
  ): ActivityFieldView | null {
    if (!item || typeof item !== 'object') return null;
    return {
      key,
      label,
      active: !!item.active,
      count: typeof item.count === 'number' ? item.count : null,
      attachments: this.getEntryAttachments(item),
      fileCards: fileCardsFor(label, item),
    };
  }

  /**
   * يستخرج مرفقات الإثبات من أي عنصر (بحث / بند نشاط / مؤلف / نشاط مجتمعي).
   * يدعم: نص (رابط) أو مصفوفة روابط/كائنات أو كائن Key/Value،
   * تحت أي من الأسماء المعروفة في ATTACHMENT_KEYS.
   */
  getEntryAttachments(entry: unknown): ActivityAttachment[] {
    if (!entry || typeof entry !== 'object') return [];
    const source = entry as Record<string, any>;
    const result: ActivityAttachment[] = [];
    const seen = new Set<string>();

    const push = (url: unknown, name?: unknown): void => {
      if (typeof url !== 'string' || !url.trim() || seen.has(url)) return;
      seen.add(url);
      result.push({
        url,
        loading: this.isFileLoading(url),
        name:
          typeof name === 'string' && name.trim()
            ? name
            : this.fileNameFromUrl(url),
      });
    };
    const pushObject = (obj: any, fallbackName?: string): void => {
      push(
        obj?.url || obj?.path || obj?.fileUrl,
        obj?.name ||
          obj?.filename ||
          obj?.originalName ||
          obj?.title ||
          fallbackName,
      );
    };

    for (const key of ATTACHMENT_KEYS) {
      const value = source[key];
      if (!value) continue;

      if (typeof value === 'string') {
        push(value);
      } else if (Array.isArray(value)) {
        for (const item of value) {
          if (typeof item === 'string') push(item);
          else if (item && typeof item === 'object') pushObject(item);
        }
      } else if (typeof value === 'object') {
        if (value.url || value.path || value.fileUrl) {
          pushObject(value);
        } else {
          for (const [k, v] of Object.entries(value)) {
            if (typeof v === 'string') push(v, k);
            else if (v && typeof v === 'object') pushObject(v, k);
          }
        }
      }
    }
    return result;
  }

  toggleInactiveActivity(): void {
    this.showInactiveActivity = !this.showInactiveActivity;
    this.cdr.markForCheck();
  }

  /** البنود الظاهرة في المجموعة (المفعّلة فقط ما لم يُطلب إظهار الكل). */
  visibleFields(group: ActivityGroupView): ActivityFieldView[] {
    return this.showInactiveActivity
      ? group.fields
      : group.fields.filter((f) => f.active);
  }

  /** عدد البنود المفعّلة التي ليس لها أي مرفق إثبات. */
  get missingProofCount(): number {
    const fromGroups = this.activityGroups.reduce(
      (sum, g) =>
        sum +
        g.fields.filter((f) => f.active && f.attachments.length === 0).length,
      0,
    );
    const others = [
      ...this.getPublishedWorks(),
      ...this.getCommunityActivities(),
      ...this.getAdministrativePositions(),
    ].filter((x) => this.getEntryAttachments(x).length === 0).length;
    return fromGroups + others;
  }

  /** سنة من تاريخ (للشارات). */
  yearOf(value?: string | null): string {
    if (!value) return '';
    const d = new Date(value);
    return isNaN(d.getTime()) ? '' : String(d.getFullYear());
  }

  /** تمرير سلس لقسم داخل الصفحة — يفتح القسم أولًا لو كان مطويًا. */
  /** روابط الشريط الجانبي — نفس ترتيب الأقسام الموحّد لكل الجوائز. */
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
        count: this.currentRole === 'judge' ? null : this.visibleJudges.length,
      });
    }
    if (this.canViewReportsSection) {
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
      count: this.getCouncilResearch().length + this.getJournals().length,
    });
    if (this.activityGroups.length > 0 || this.getPublishedWorks().length > 0) {
      links.push({
        id: 'sec-activity',
        label: 'النشاط العلمي',
        icon: 'fa-flask',
        count: this.activeActivityItemsCount,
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
    if (this.getStatusHistory().length > 0) {
      links.push({ id: 'sec-history', label: 'سجل الحالات', icon: 'fa-timeline', count: null });
    }
    return links;
  }

  scrollToSection(id: string) {
    this.activeSection = id;
    if (this.collapsedSections[id]) {
      this.collapsedSections[id] = false;
      this.cdr.markForCheck();
    }
    const el = document.getElementById(id);
    if (!el) return;
    if (el instanceof HTMLDetailsElement) el.open = true;
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  // ─────────────────────────── طيّ/فتح الأقسام ───────────────────────────
  /** حالة طيّ الأقسام — القسم المطويّ لا يُعرض. */
  collapsedSections: Record<string, boolean> = {};

  isCollapsed(sectionId: string): boolean {
    return !!this.collapsedSections[sectionId];
  }

  toggleSection(sectionId: string): void {
    this.collapsedSections[sectionId] = !this.collapsedSections[sectionId];
    this.cdr.markForCheck();
  }

  // ─────────────────────── التنقل الجانبي (القسم النشط) ───────────────────────
  /** معرّف القسم الظاهر حاليًا — لتظليل عنصر التنقل الجانبي أثناء التمرير. */
  activeSection = 'sec-overview';

  private sectionObserver: IntersectionObserver | null = null;

  /** ملاحظة الأقسام داخل الصفحة وتحديث القسم النشط أثناء التمرير (عرض فقط). */
  private observeSections(): void {
    if (typeof IntersectionObserver === 'undefined') return;
    this.sectionObserver?.disconnect();
    const sections = document.querySelectorAll<HTMLElement>(
      '.hd-panel[id^="sec-"]',
    );
    if (!sections.length) return;
    this.sectionObserver = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort(
            (a, b) =>
              a.target.getBoundingClientRect().top - b.target.getBoundingClientRect().top,
          );
        if (visible.length) {
          this.activeSection = visible[0].target.id;
          this.cdr.markForCheck();
        }
      },
      { rootMargin: '-20% 0px -60% 0px' },
    );
    sections.forEach((section) => this.sectionObserver!.observe(section));
  }

  // ربط تقييم بالمحكّم (عدّل أسماء الحقول لو مختلفة عندك)
  private matchEval(ev: any, judge: any): boolean {
    return (
      (ev.judgeId && String(ev.judgeId) === String(judge.id)) ||
      ev.judgeName === judge.name
    );
  }

  getEvaluationForJudge(judge: any) {
    return this.evaluationViews.find((ev) => this.matchEval(ev, judge)) ?? null;
  }

  // تقييمات لمحكّمين اتشالوا أو اتبدّلوا، عشان ماتختفوش من الصفحة
  getUnmatchedEvaluations() {
    const judges = this.getJudges();
    return this.evaluationViews.filter(
      (ev) => !judges.some((j) => this.matchEval(ev, j)),
    );
  }
cleanLabel(label: string | null | undefined): string {
  return (label || '').replace(/^\s*[\u0621-\u064A]\s*(?:[\)\.:]\s*|-\s+)/, '');
}
  /** عدد البنود المفعّلة في قسم النشاط العلمي (للعرض في العنوان). */
  get activeActivityItemsCount(): number {
    const fromGroups = this.activityGroups.reduce(
      (sum, g) => sum + g.fields.filter((f) => f.active).length,
      0,
    );
    return (
      fromGroups +
      this.getPublishedWorks().length +
      this.getCommunityActivities().length +
      this.getAdministrativePositions().length
    );
  }

  /** عدد البنود المعروضة داخل قسم النشاط العلمي فقط (بدون الأقسام المنفصلة). */
  get activitySectionCount(): number {
    const fromGroups = this.activityGroups.reduce(
      (sum, g) => sum + g.fields.filter((f) => f.active).length,
      0,
    );
    return fromGroups + this.getPublishedWorks().length;
  }

  /** عدد البنود المفعّلة داخل مجموعة نشاط علمي واحدة. */
  groupActiveCount(group: ActivityGroupView): number {
    return group.fields.filter((f) => f.active).length;
  }

  /** أيقونة مميّزة لكل مجموعة نشاط علمي (توحيد بصري بين القطاعين). */
  groupIcon(group: ActivityGroupView): string {
    const key = group.key || '';
    if (key.startsWith('agp.')) return 'fa-medal';
    if (key.startsWith('scientificBodyMembership')) return 'fa-building-columns';
    if (key.startsWith('conferenceParticipation')) return 'fa-microphone-lines';
    if (key.startsWith('thesisSupervision')) return 'fa-user-graduate';
    if (key.startsWith('reviewActivities')) return 'fa-file-signature';
    if (key.startsWith('fundedResearch')) return 'fa-flask';
    return 'fa-list-check';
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
    evaluations: HumanEvaluation[],
  ): HumanEvaluationView[] {
    return (evaluations || []).map((ev) => {
      const scores = ev.evaluation || ({} as any);
      const council = this.round2(scores.councilApprovedResearchScore);
      // الخلفية تخزّن أ-2 في حقل رقمي مستقل (internationalResearchScore).
      const international = this.round2(
        scores.internationalResearchScore ??
          scores.internationalResearchEvaluationScore?.total,
      );
      const activity = scores.scientificActivity || {};
      const block6Total = Math.min(10, this.round2(activity.block6));
      const status = ev.statusOfJudgment || 'قيد المراجعة';

      return {
        ref: ev,
        id: ev._id || null,
        judgeName: this.getJudgeNameById(ev.judgeId),
        status,
        statusColor: this.evaluationStatusColors[status] || 'blue',
        hasCouncil: council > 0 || international > 0,
        hasActivity: !!scores.scientificActivity,
        councilApprovedResearchScore: council,
        internationalResearchScore: international,
        activity: {
          awardsGrantsPatents: this.round2(activity.awardsGrantsPatents),
          scientificBodyMembership: this.round2(
            activity.scientificBodyMembership,
          ),
          conferenceParticipation: this.round2(
            activity.conferenceParticipation,
          ),
          thesisSupervision: this.round2(activity.thesisSupervision),
          combinedGroupScore: this.round2(activity.combinedGroupScore),
          block6Total: this.round2(block6Total),
          total: this.round2(activity.total ?? scores.scientificActivityTotal),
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
    councilApprovedResearchScore:
      'أ-1 أبحاث منشورة في مجلات مقيمة من المجلس الأعلى للجامعات',
    'councilApprovedResearchScore.councilApprovedResearchScore':
      'أ-1 أبحاث منشورة في مجلات مقيمة من المجلس الأعلى للجامعات',
    'councilApprovedResearchScore.total': 'أ-1 إجمالي أبحاث المجلس الأعلى',
    internationalResearchScore: 'أ-2 أبحاث منشورة في مجلات دولية',
    'internationalResearchEvaluationScore.total':
      'أ-2 أبحاث منشورة في مجلات دولية',
    'scientificActivity.awardsGrantsPatents':
      'ب-1 الجوائز والمنح وبراءات الاختراع',
    'scientificActivity.scientificBodyMembership':
      'ب-2 الانضمام لهيئات النشر الدولية أو عضوية الجمعيات العلمية المتخصصة',
    'scientificActivity.conferenceParticipation':
      'ب-3 المشاركة في المؤتمرات الدولية وورش العمل والمعارض الفنية',
    'scientificActivity.thesisSupervision':
      'ب-4 الإشراف على الرسائل العلمية',
    'scientificActivity.combinedGroupScore':
      'ب-5 المؤلفات العلمية المنشورة والتحكيم الخارجي للرسائل والكتب والمشروعات البحثية الممولة وتحقيق وترجمة الكتب',
    'scientificActivity.part1Total': 'إجمالي ب-1 إلى ب-5',
    'scientificActivity.total': 'إجمالي ب- الأنشطة العلمية',
    'block6.total': 'ب-6 الأنشطة المجتمعية والمناصب الإدارية',
    scientificActivityTotal: 'إجمالي ب- الأنشطة العلمية والإدارية والمجتمعية',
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
      key: 'councilApprovedResearchScore',
      max: awardItemMaxOf('superiorityHuman', 'councilApprovedResearch') ?? 20,
      method: [
          awardHintText('superiorityHuman', 'councilApprovedResearchScore'),
          ...awardHintTableLines('superiorityHuman', 'councilApprovedResearchScore'),
        ],
    },
    {
      key: 'internationalResearchEvaluationScore.total',
      max: awardItemMaxOf('superiorityHuman', 'internationalResearchEvaluation') ?? 35,
      method: [
          awardHintText('superiorityHuman', 'internationalResearchScore'),
          ...awardHintTableLines('superiorityHuman', 'internationalResearchScore'),
        ],
    },
    {
      key: 'scientificActivity.awardsGrantsPatents',
      max: awardItemMaxOf('superiorityHuman', 'awardsGrantsPatents') ?? 7,
      method: [
          awardHintText('superiorityHuman', 'awardsGrantsPatents'),
          ...awardHintTableLines('superiorityHuman', 'awardsGrantsPatents'),
        ],
    },
    {
      key: 'scientificActivity.scientificBodyMembership',
      max: awardItemMaxOf('superiorityHuman', 'scientificBodyMembership') ?? 7,
      method: [
          awardHintText('superiorityHuman', 'scientificBodyMembership'),
          ...awardHintTableLines('superiorityHuman', 'scientificBodyMembership'),
        ],
    },
    {
      key: 'scientificActivity.conferenceParticipation',
      max: awardItemMaxOf('superiorityHuman', 'conferenceParticipation') ?? 7,
      method: [
          awardHintText('superiorityHuman', 'conferenceParticipation'),
          ...awardHintTableLines('superiorityHuman', 'conferenceParticipation'),
        ],
    },
    {
      key: 'scientificActivity.thesisSupervision',
      max: awardItemMaxOf('superiorityHuman', 'thesisSupervision') ?? 7,
      method: [
          awardHintText('superiorityHuman', 'thesisSupervision'),
          ...awardHintTableLines('superiorityHuman', 'thesisSupervision'),
        ],
    },
    {
      key: 'scientificActivity.combinedGroupScore',
      max: awardItemMaxOf('superiorityHuman', 'combinedGroupScore') ?? 7,
      method: [
          awardHintText('superiorityHuman', 'combinedGroupScore'),
          ...awardHintTableLines('superiorityHuman', 'combinedGroupScore'),
        ],
    },
    {
      key: 'block6.total',
      max: awardItemMaxOf('superiorityHuman', 'block6') ?? 10,
      method: [
          awardHintText('superiorityHuman', 'block6'),
          ...awardHintTableLines('superiorityHuman', 'block6'),
        ],
    },
  ];

  private readonly totalMethods: Record<string, string[]> = Object.fromEntries([
    ...awardHintSections('superiorityHuman').map((section) => [
      `${section.key}.total`,
      [`${section.label} — إجمالي بحد أقصى ${section.max} درجة`],
    ]),
    ['finalScore', [`الدرجة النهائية — مجموع الأقسام بحد أقصى ${awardHintsOf('superiorityHuman')?.total ?? 100} درجة`]],
  ]);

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

  // ─────────────────────────────── Summary table ───────────────────
  /** قراءة درجة رقمية من تقييم محكّم بمسار نقطي (a.b.c). */
  private evalNum(ev: HumanEvaluation, path: string): number | null {
    const scores: any = ev.evaluation || {};
    const read = (p: string): number | null => {
      let cur: any = scores;
      for (const part of p.split('.')) {
        if (cur === undefined || cur === null) return null;
        cur = cur[part];
      }
      return typeof cur === 'number' && Number.isFinite(cur) ? cur : null;
    };

    // بعض المفاتيح في الاستمارة تختلف عن مسار التخزين في الخلفية.
    const aliases: Record<string, string[]> = {
      'internationalResearchEvaluationScore.total': [
        'internationalResearchScore',
        'internationalResearchEvaluationScore.total',
      ],
      scientificActivityTotal: [
        'scientificActivity.total',
        'scientificActivityTotal',
      ],
    };
    for (const candidate of aliases[path] ?? [path]) {
      const value = read(candidate);
      if (value !== null) return value;
    }
    return null;
  }

  /** مجموع ب-6 (مقصوص عند 10) من الحقل الرقمي block6. */
  private evalBlock6(ev: HumanEvaluation): number | null {
    const sa: any = ev.evaluation?.scientificActivity;
    if (!sa) return null;
    const direct =
      typeof sa.block6 === 'number' && Number.isFinite(sa.block6)
        ? this.round2(sa.block6)
        : null;
    return direct === null ? null : Math.min(10, direct);
  }

  /** أسس التقييم للبند — أول سطر عنوان البند وهو موجود في عمود "البند". */
  private criteriaMethod(key: string): string[] {
    return (
      this.scoringCriteria.find((c) => c.key === key)?.method.slice(1) ?? []
    );
  }

  /** صفوف جدول ملخص الدرجات حسب استمارة التفوق (55 + 45 = 100). */
  get summaryRows(): SummaryRow[] {
    const item = (
      key: string,
      label: string,
      max: number,
      value?: (ev: HumanEvaluation) => number | null,
    ): SummaryRow => ({
      key,
      label,
      max,
      kind: 'item',
      method: this.criteriaMethod(key),
      value: value ?? ((ev) => this.evalNum(ev, key)),
    });

    return [
      item(
        'councilApprovedResearchScore',
        `أ-1 ${awardHintLabel('superiorityHuman', 'councilApprovedResearchScore')}`,
        20,
      ),
      item(
        'internationalResearchEvaluationScore.total',
        `أ-2 ${awardHintLabel('superiorityHuman', 'internationalResearchScore')}`,
        35,
      ),
      {
        key: 'sectionA.total',
        label: 'أ- إجمالي النشر العلمي',
        max: 55,
        kind: 'total',
        method: [
          `أ-1 (${awardHintMax('superiorityHuman', 'councilApprovedResearchScore')}) + أ-2 (${awardHintMax('superiorityHuman', 'internationalResearchScore')}) — بحد أقصى ${awardHintSection('superiorityHuman', 'publishing')?.max} درجة`,
        ],
        value: (ev) => {
          const a = this.evalNum(ev, 'councilApprovedResearchScore');
          const b = this.evalNum(
            ev,
            'internationalResearchEvaluationScore.total',
          );
          return a === null && b === null
            ? null
            : this.round2((a ?? 0) + (b ?? 0));
        },
      },
      item(
        'scientificActivity.awardsGrantsPatents',
        'ب-1 الجوائز والمنح وبراءات الاختراع',
        7,
      ),
      item(
        'scientificActivity.scientificBodyMembership',
        'ب-2 الانضمام لهيئات النشر الدولية أو عضوية الجمعيات العلمية المتخصصة',
        7,
      ),
      item(
        'scientificActivity.conferenceParticipation',
        'ب-3 المشاركة في المؤتمرات الدولية وورش العمل والمعارض الفنية',
        7,
      ),
      item(
        'scientificActivity.thesisSupervision',
        'ب-4 الإشراف على الرسائل العلمية',
        7,
      ),
      item(
        'scientificActivity.combinedGroupScore',
        'ب-5 المؤلفات العلمية والتحكيم الخارجي والمشروعات البحثية الممولة وتحقيق وترجمة الكتب',
        7,
      ),
      item(
        'block6.total',
        'ب-6 الأنشطة المجتمعية والمناصب الإدارية',
        10,
        (ev) => this.evalBlock6(ev),
      ),
      {
        key: 'scientificActivityTotal',
        label: 'ب- إجمالي الأنشطة العلمية والإدارية والمجتمعية',
        max: 45,
        kind: 'total',
        method: [
          `ب-1 إلى ب-5 (${awardHintMax('superiorityHuman', 'awardsGrantsPatents')} لكل بند) + ب-6 (${awardHintMax('superiorityHuman', 'block6')}) — بحد أقصى ${awardHintSection('superiorityHuman', 'scientificActivity')?.max} درجة`,
        ],
        value: (ev) => this.evalNum(ev, 'scientificActivityTotal'),
      },
      {
        key: 'finalScore',
        label: 'الدرجة النهائية',
        max: 100,
        kind: 'final',
        method: [
          `أ) النشر العلمي (${awardHintSection('superiorityHuman', 'publishing')?.max}) + ب) الأنشطة (${awardHintSection('superiorityHuman', 'scientificActivity')?.max}) — بحد أقصى ${awardHintsOf('superiorityHuman')?.total} درجة`,
        ],
        value: (ev) => this.evalNum(ev, 'finalScore'),
      },
    ];
  }

  /** متوسط درجات المحكّمين المحتسبة (بدون المرفوض/المستبدل) للصف. */
  getRowAverage(row: SummaryRow): number | string {
    let sum = 0;
    let count = 0;
    for (const ev of this.evaluations || []) {
      if (ev.statusOfJudgment === 'مرفوض' || ev.statusOfJudgment === 'مستبدل') {
        continue;
      }
      const v = row.value(ev);
      if (v !== null) {
        sum += v;
        count++;
      }
    }
    return count > 0 ? this.round2(sum / count) : '—';
  }


  /** مجموعات قسم الأبحاث مشتقة من مصدر كل بحث في بيانات الطلب؛ الحدود من award-scoring.config.ts. */
  researchGroups(): AwardResearchGroup[] {
    return [
      {
        key: 'council',
        title: this.councilResearchSectionTitle,
        max: this.councilResearchMax,
        cap: null,
        entries: this.getCouncilResearch(),
      },
      {
        key: 'international',
        title: this.internationalResearchSectionTitle,
        max: this.internationalResearchMax,
        cap: null,
        entries: this.getJournals(),
      },
    ];
  }


  /** إجمالي الأبحاث من طول القوائم الفعلية (يتحدّث بعد أي حذف لأن البيانات تُستبدل). */
  totalResearchCount(): number {
    return this.researchGroups().reduce((total, group) => total + group.entries.length, 0);
  }


  /** تمرير حدث حذف البطاقة المشتركة إلى منطق الحذف الحالي بالحرف (الصلاحية داخل الدالة الأصلية). */
  confirmDeleteResearch(entry: any): void {
    const id = entry?._id || '';
    const sources = [this.getCouncilResearch(), this.getJournals()];
    let index = 0;
    for (const source of sources) {
      const found = source.findIndex((row: any) => row?._id === id);
      if (found >= 0) {
        index = found;
        break;
      }
    }
    void this.openDeleteResearchConfirm(index, id);
  }


  /** قيم النشر الدولي إن وُجدت في بيانات الطلب (تُقرأ فقط؛ لا حقول جديدة). */
  getHIndex(): string {
    const value = (this.application as any)?.internationalPublishing?.hIndex;
    return value === null || value === undefined ? '—' : String(value);
  }

  getCitations(): string {
    const value = (this.application as any)?.internationalPublishing?.citations;
    return value === null || value === undefined ? '—' : String(value);
  }

  hasInternationalPublishingMetrics(): boolean {
    const publishing = (this.application as any)?.internationalPublishing;
    return !!publishing && typeof publishing === 'object';
  }

  hIndexProofFile(): string | null {
    return this.publishingFileForMetric('hIndex');
  }

  citationsProofFile(): string | null {
    return this.publishingFileForMetric('citations');
  }

  sharedPublishingProofFile(): string | null {
    const file = (this.application as any)?.internationalPublishing?.file;
    if (typeof file !== 'string' || !file) return null;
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


  /** عدد ملفات مجموعة نشاط فعلية (من مرفقات بنودها الحالية). */
  activityGroupFilesCount(group: any): number {
    return (group?.fields ?? []).reduce(
      (sum: number, field: any) => sum + (Array.isArray(field?.attachments) ? field.attachments.length : 0),
      0,
    );
  }

  /** عدد ملفات المؤلفات المنشورة الفعلية. */
  publishedWorksFilesCount(): number {
    return this.getPublishedWorks().reduce(
      (sum: number, work: any) => sum + this.getEntryAttachments(work).length,
      0,
    );
  }

  // ─────────────────────────────── Helpers ─────────────────────────
  private showWarning(message: string): void {
    this.notificationService.showWarning(message, 'انتبه');
    this.cdr.markForCheck();
  }
}