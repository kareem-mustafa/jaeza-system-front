import {
  Component,
  OnInit,
  OnDestroy,
  inject,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { Observable, Subject, takeUntil, finalize } from 'rxjs';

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
  HumanActivityGroup,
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
  COUNCIL_RESEARCH_SECTION_TITLE,
  INTERNATIONAL_RESEARCH_SECTION_TITLE,
  EVALUATION_FORM_SECTIONS,
} from '../../core/constants/evaluation-form.config';
import {
  applicationReadOnlyBanner,
  isApplicationAwardClosed,
  isApplicationSubmitted,
} from '../../core/utils/award-kind';

/** الحالات المسموح فيها بالتعديل لصاحب الطلب. */
const EDITABLE_STATUSES: ReadonlyArray<HumanSuperiorityStatus> = ['draft', 'pending'];

@Component({
  selector: 'app-human-superiority-application-details',
  templateUrl: './human-superiority-application-details.component.html',
  styleUrls: ['./human-superiority-application-details.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HumanSuperiorityApplicationDetailsComponent implements OnInit, OnDestroy {
  /** أسماء أقسام استمارة Z2 الرسمية (عرض فقط) */
  readonly councilResearchSectionTitle = COUNCIL_RESEARCH_SECTION_TITLE;
  readonly internationalResearchSectionTitle = INTERNATIONAL_RESEARCH_SECTION_TITLE;
  readonly researchSectionLabel = EVALUATION_FORM_SECTIONS[0].label;
  readonly internationalResearchSectionLabel = EVALUATION_FORM_SECTIONS[1].label;
  readonly scientificActivitySectionLabel = EVALUATION_FORM_SECTIONS[2].label;

  // ─────────────────────────────── DI ───────────────────────────────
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
  statusReason = '';
  savingStatus = false;

  // Judges modal
  showJudgeModal = false;
  selectedJudgeIds: string[] = [];
  savingJudges = false;
  judgeAssignmentError: string | null = null;
  judgeSearch = '';
  replacementReason = '';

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

  // Activity
  activityGroups: HumanActivityGroup[] = [];

  // Research Accordion
  expandedResearchIndex: number | null = null;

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
        this.loadApplication();
      }
    });

    if (this.canAssignJudges) {
      this.loadJudgesList();
      this.loadEvaluations();
    }
    if (this.canViewEvaluationSummary) {
      this.loadEvaluationSummary();
    }
    this.loadMyEvaluation();
  }

  ngOnDestroy(): void {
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

  get canViewEvaluations(): boolean {
    return this.currentRole === 'supervisor';
  }

  get canManageEvaluations(): boolean {
    return this.currentRole === 'supervisor';
  }

  get canViewEvaluationSummary(): boolean {
    // الملخّص مخصص للإدارة (المشرف) فقط؛ إذ لا يملك صاحب الطلب
    // ولا المحكّم غير المعيَّن صلاحية عرضه، ومحاولة جلبه تنتج 403
    // كانت تجعل الصفحة تفشل بسبب إعادة التوجيه العامة.
    return this.currentRole === 'supervisor';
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
    if (this.currentRole !== 'judge') return false;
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
   *  - الأدمن / المشرف: حسب allowedActions.canEdit.
   */
  get canEditApplication(): boolean {
    if (!this.application) return false;

    // صاحب الطلب: أيًا كان دوره، draft / pending وباب التقديم مفتوح
    if (this.isOwner && this.isInEditableStatus && !this.isAwardClosed) {
      return true;
    }

    if (this.currentRole === 'admin' || this.currentRole === 'supervisor') {
      return this.allowedActions.canEdit.allowed;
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
      this.formRules.judgeProgressTransition(this.myJudgeProgress)?.description ||
      ''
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
          this.cdr.markForCheck();
        }),
      )
      .subscribe({
        next: (app) => {
          this.application = app;
          this.activityGroups = this.buildActivityGroups();
          this.loadMyEvaluation();
          if (this.allowedActions.canViewReports.allowed) {
            this.loadApplicationReports();
          }
          this.cdr.markForCheck();
        },
        error: (err) => {
          this.error = getComponentErrorMessage(err, 'فشل تحميل تفاصيل الطلب');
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
          this.myEvaluationId = payload?.evaluation?._id ?? null;
          this.cdr.markForCheck();
        },
        error: () => {
          this.myEvaluationId = null;
          this.cdr.markForCheck();
        },
      });
  }

  loadJudgesList(): void {
    this.judgesLoading = true;
    this.authService
      .getAllUsers(1, 100, 'judge' as UserRole)
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.judgesLoading = false;
          this.cdr.markForCheck();
        }),
      )
      .subscribe({
        next: (res: any) => {
          const users: any[] = res?.users || [];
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
  this.statusReason = this.application.statusReason || '';
  this.showStatusModal = true;
  this.cdr.markForCheck();
}

/** الحالات المتاحة للتغيير — مع استبعاد الحالة الحالية */
get availableStatusOptions(): Array<{ value: HumanSuperiorityStatus; label: string }> {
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
        reason: this.statusReason.trim() || undefined,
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
  openJudgeModal(): void {
    if (!this.canAssignJudges || !this.application) return;
    // تعيين المحكمين متاح فقط بعد إغلاق الجائزة
    if (!this.isAwardClosed) return;
    this.selectedJudgeIds = this.getJudges().map((j) => j.id);
    this.judgeAssignmentError = null;
    this.replacementReason = '';
    this.showJudgeModal = true;
  }

  closeJudgeModal(): void {
    this.showJudgeModal = false;
    this.savingJudges = false;
    this.judgeAssignmentError = null;
    this.judgeSearch = '';
    this.replacementReason = '';
  }

  filteredJudges(): HumanJudgeOption[] {
    const q = (this.judgeSearch || '').trim().toLowerCase();
    if (!q) return this.defaultJudges;
    return this.defaultJudges.filter((j) =>
      [j.fullName, j.email, j.college, j.department, j.scientificDegree]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q)),
    );
  }

  getJudgeOptionName(id: string): string {
    return this.defaultJudges.find((j) => j.id === id)?.fullName || 'محكّم';
  }

  toggleJudge(judgeId: string): void {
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

  get requiredJudgesCount(): number {
    return this.judgeRules.max;
  }

  get minJudgesCount(): number {
    return this.judgeRules.min;
  }

  get judgeCountError(): string {
    return this.judgeRules.countMessage;
  }

  get judgeCountHint(): string {
    return this.judgeRules.hint;
  }

  get isJudgeCountValid(): boolean {
    const count = this.selectedJudgeIds.length;
    return count >= this.minJudgesCount && count <= this.requiredJudgesCount;
  }

  get judgeCountRange(): string {
    return this.judgeRules.isExact
      ? `${this.judgeRules.max}`
      : `${this.judgeRules.min} - ${this.judgeRules.max}`;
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

  get hasJudgeReplacement(): boolean {
    const current = (this.getJudges() || []).map((j) => String(j.id));
    if (!current.length) return false;
    return current.some((id) => !this.selectedJudgeIds.includes(id));
  }

  get replacementReasonHint(): string {
    return this.formRules.hint('judgeAssignment', 'reason');
  }

  saveJudges(): void {
    if (!this.applicationId || !this.canAssignJudges) return;

    if (!this.isJudgeCountValid) {
      this.judgeAssignmentError = this.judgeCountError;
      this.cdr.markForCheck();
      return;
    }

    if (this.hasJudgeReplacement && !this.replacementReason.trim()) {
      this.judgeAssignmentError = this.formRules.message(
        'judgeAssignment',
        'reason',
        'required',
      );
      this.cdr.markForCheck();
      return;
    }

    this.savingJudges = true;
    this.judgeAssignmentError = null;

    this.service
      .assignJudgers({
        applicationId: this.applicationId,
        judgeIds: this.selectedJudgeIds,
        reason: this.replacementReason.trim() || undefined,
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

    this.confirmationService.confirmAction('finishJudging').then((confirmed) => {
      if (!confirmed) return;
      this.runJudgingAction(this.service.finishJudging(this.applicationId!));
    });
  }

  private runJudgingAction(request: Observable<HumanSuperiorityApplication>): void {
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
            this.showWarning('الطلب اتغيّر في نفس الوقت — حدّث الصفحة وحاول تاني');
            this.loadApplication();
            return;
          }
          if (status === 429) {
            this.showWarning('طلبات كتير في وقت قصير — استنى شوية وحاول تاني');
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
              'تعذر تحميل التقييمات',
            );
          }
          this.evaluations = [];
          this.cdr.markForCheck();
        },
      });
  }

  loadEvaluationSummary(): void {
    if (!this.applicationId || !this.canViewEvaluationSummary) return;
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
          if (this.evaluationSummary?.finalAvgScore != null) {
            this.evaluationSummary = {
              ...this.evaluationSummary,
              finalAvgScore: this.round2(this.evaluationSummary.finalAvgScore),
            };
          }
          this.cdr.markForCheck();
        },
        error: (err) => {
          if (!isErrorPresentedGlobally(err)) {
            this.summaryError = getComponentErrorMessage(
              err,
              'تعذر تحميل ملخص التقييمات',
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
    this.newEvalStatus = options.includes(current) ? current : options[0] ?? '';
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
          this.notificationService.showSuccess('تم حذف التقييم بنجاح', 'تم بنجاح');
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
          this.applicationReports = (res as any)?.data || [];
          this.cdr.markForCheck();
        },
        error: (err) => {
          this.reportsError = getComponentErrorMessage(
            err,
            'فشل تحميل تقارير الطلب',
          );
          this.cdr.markForCheck();
        },
      });
  }

  viewStoredReport(report: Report): void {
    if (!report?._id) return;
    this.fileService
      .fetchReportViewBlob({ id: report._id })
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (blob) =>
          this.previewService.open(blob, report.filename || 'report.pdf'),
        error: (err) => {
          this.error = getComponentErrorMessage(err, 'فشل عرض التقرير');
          this.cdr.markForCheck();
        },
      });
  }

  deleteStoredReport(report: Report): void {
    if (!report?._id || this.deletingReportId) return;

    this.confirmationService.confirmAction('deleteReport').then((confirmed) => {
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
              res?.message || 'تم حذف التقرير بنجاح',
              'تم بنجاح',
            );
            this.loadApplicationReports();
          },
          error: (err) => {
            this.error = getComponentErrorMessage(err, 'فشل حذف التقرير');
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
    if (!this.applicationId || this.reportViewLoading) return;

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
        this.handleReportError(err);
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
    this.error = getComponentErrorMessage(err, 'فشل إنشاء التقرير');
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
          this.notificationService.showSuccess('تم حذف البحث بنجاح', 'تم بنجاح');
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
            this.attachmentError = await this.fileService.parseBlobError(err);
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
            this.attachmentError = await this.fileService.parseBlobError(err);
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

  /** ✅ يرجع مرفقات البحث كـ Key/Value (يدعم object أو array) */
  getAttachmentEntries(attachments: unknown): Array<{ key: string; value: string }> {
    if (!attachments) return [];
    if (Array.isArray(attachments)) {
      return attachments
        .map((item: any, index: number) => {
          const url = item?.url || item?.path || item?.pdf || item;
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
    if (!this.application?._id) return;
    this.router.navigateByUrl(
      humanEditRoute(this.currentRole, this.application._id),
    );
  }

  // ─────────────────────────────── Research Accordion ──────────────
  toggleResearch(index: number): void {
    this.expandedResearchIndex =
      this.expandedResearchIndex === index ? null : index;
  }

  // ─────────────────────────────── Getters / display ───────────────
  readonly statusOptions: Array<{ value: HumanSuperiorityStatus; label: string }> = [
    { value: 'pending', label: HUMAN_STATUS_LABELS.pending },
    { value: 'under_review', label: HUMAN_STATUS_LABELS.under_review },
    { value: 'evaluated', label: HUMAN_STATUS_LABELS.evaluated },
  ];

  getStatusLabel(status: HumanSuperiorityStatus): string {
    return HUMAN_STATUS_LABELS[status] ?? status;
  }

  getStatusBadgeClass(status: HumanSuperiorityStatus): string {
    return `status-badge status-${HUMAN_STATUS_COLORS[status] ?? 'gray'}`;
  }

  getAwardTitle(): string {
    const award = (this.application as any)?.awardId;
    if (!award || typeof award === 'string') return '—';
    return award.title || '—';
  }

  getResearchCount(): number {
    const entries = (this.application as any)?.internationalResearchEvaluation;
    return Array.isArray(entries) ? entries.length : 0;
  }

  getJudgesCount(): number {
    const judges = (this.application as any)?.judgmentIds;
    return Array.isArray(judges) ? judges.length : 0;
  }

  getFinalScore(): string {
    const score = (this.application as any)?.finalAvgScore;
    return score === null || score === undefined ? '—' : String(score);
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
      'وحيد': 'الباحث الوحيد',
      'مراسل': 'الباحث المراسل',
      'مشارك': 'مشارك',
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

  /** اسم المؤلف — يقبل نص أو مرجع (_id) أو كائن مؤلف */
  authorDisplayName(author: unknown): string {
    if (typeof author === 'string') return author || '—';
    const a = author as { nameAr?: string; nameEn?: string; email?: string } | null;
    return a?.nameAr || a?.nameEn || a?.email || '—';
  }

  /** يدعم العنوان كنص أو كمصفوفة */
  joinTitle(title: string | string[] | null | undefined): string {
    if (Array.isArray(title)) return title.join('، ') || '—';
    return title || '—';
  }

  getInternationalPublishing(): any {
    return this.application?.internationalPublishing || {};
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

  getEvaluationJudgeId(evaluation: HumanEvaluation): string {
    const j = evaluation.judgmentId;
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

  getAdministrativePositions(): HumanAdministrativePosition[] {
    return this.application?.scientificActivity?.administrativePositions || [];
  }

  private buildActivityGroups(): HumanActivityGroup[] {
    const sa = this.application?.scientificActivity;
    if (!sa) return [];

    const groups: HumanActivityGroup[] = [];

    const agp = sa.awardsGrantsPatents;
    const agpLevels: Array<[string, string]> = [
      ['isGlobal', 'عالمية'],
      ['isRegional', 'إقليمية'],
      ['isLocal', 'محلية'],
    ];
    const agpItems: Array<[string, string]> = [
      ['award', 'جائزة'],
      ['grants', 'منحة'],
      ['patents', 'براءة'],
    ];
    for (const [levelPath, levelLabel] of agpLevels) {
      const holder = (agp as any)?.[levelPath];
      if (!holder) continue;
      const fields = agpItems
        .map(([itemPath, itemLabel]) =>
          this.toActivityField(
            `agp.${levelPath}.${itemPath}`,
            itemLabel,
            holder[itemPath],
          ),
        )
        .filter((f): f is HumanActivityField => !!f);
      if (fields.length) {
        groups.push({
          key: `agp.${levelPath}`,
          title: `الجوائز والمنح والبراءات (${levelLabel})`,
          fields,
        });
      }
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
          ['isParticipatingConference', 'المشاركة في تنظيم المؤتمرات'],
          ['isInternationalArtsExhibition', 'معارض فنية دولية'],
          ['isLocalArtsExhibition', 'معارض فنية محلية'],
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
        ],
      ],
      [
        'fundedResearch',
        'الأبحاث الممولة',
        [
          ['isMain', 'باحث رئيسي'],
          ['isParticipant', 'باحث مشارك'],
          ['isCenterOrLab', 'مركز أو معمل بحثي'],
          ['isUni', 'جامعة'],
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
        .filter((f): f is HumanActivityField => !!f);
      if (fields.length) groups.push({ key: groupKey, title, fields });
    }

    const academic = sa.academicActivities;
    if (academic) {
      const fields: HumanActivityField[] = [];
      const addAcademicCounted = (
        holder: any,
        itemPath: string,
        label: string,
        key: string,
      ) => {
        const field = this.toActivityField(key, label, holder?.[itemPath]);
        if (field) fields.push(field);
      };
      addAcademicCounted(
        academic.thesisSupervision,
        'isSupervised',
        'رسائل جامعية مُشرَف عليها',
        'academic.thesisSupervision.isSupervised',
      );
      addAcademicCounted(
        academic.reviewActivities,
        'isInternational',
        'تحكيم دوريات دولية',
        'academic.reviewActivities.isInternational',
      );
      addAcademicCounted(
        academic.reviewActivities,
        'isThesis',
        'تحكيم رسائل علمية',
        'academic.reviewActivities.isThesis',
      );
      addAcademicCounted(
        academic.reviewActivities,
        'isBook',
        'تحكيم كتب',
        'academic.reviewActivities.isBook',
      );
      const bookTranslation = this.toActivityField(
        'academic.bookTranslation',
        'ترجمة كتب',
        academic.bookTranslation,
      );
      if (bookTranslation) {
        bookTranslation.active = true;
        fields.push(bookTranslation);
      }
      if (fields.length) {
        groups.push({
          key: 'academicActivities',
          title: 'النشاطات الأكاديمية',
          fields,
        });
      }
    }

    return groups;
  }

  private toActivityField(
    key: string,
    label: string,
    item: HumanCountedItem | undefined | null,
  ): HumanActivityField | null {
    if (!item || typeof item !== 'object') return null;
    return {
      key,
      label,
      active: !!item.active,
      count: typeof item.count === 'number' ? item.count : null,
      pdf: item.pdf || null,
    };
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
      const research = scores.internationalResearchEvaluationScore || {};
      const activity = scores.scientificActivity || {};
      const status = ev.statusOfJudgment || 'قيد المراجعة';

      return {
        ref: ev,
        id: ev._id || null,
        judgeName: this.getJudgeNameById(ev.judgmentId),
        status,
        statusColor: this.evaluationStatusColors[status] || 'blue',
        hasCouncil: !!scores.councilApprovedResearchScore,
        hasResearch: !!scores.internationalResearchEvaluationScore,
        hasActivity: !!scores.scientificActivity,
        councilApprovedResearchScore: council,
        research: {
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
          thesisSupervision: this.round2(activity.thesisSupervision),
          combinedGroupScore: this.round2(activity.combinedGroupScore),
          studyPrograms: this.round2(activity.studyPrograms),
          nationalProjects: this.round2(activity.nationalProjects),
          caravansConsultations: this.round2(activity.caravansConsultations),
          communityPrograms: this.round2(activity.communityPrograms),
          charitableAssociations: this.round2(activity.charitableAssociations),
          publicServiceWorks: this.round2(activity.publicServiceWorks),
          qualityActivities: this.round2(activity.qualityActivities),
          studentCommunityActivities: this.round2(
            activity.studentCommunityActivities,
          ),
          administrativePositions: this.round2(activity.administrativePositions),
          block6: Math.round(
            Math.min(
              Math.max(
                (activity.studyPrograms || 0) +
                  (activity.nationalProjects || 0) +
                  (activity.caravansConsultations || 0) +
                  (activity.communityPrograms || 0) +
                  (activity.charitableAssociations || 0) +
                  (activity.publicServiceWorks || 0) +
                  (activity.qualityActivities || 0) +
                  (activity.studentCommunityActivities || 0) +
                  (activity.administrativePositions || 0),
                0,
              ),
              10,
            ) * 100,
          ) / 100,
          total: this.round2(
            scores.scientificActivityTotal ?? activity.total,
          ),
        },
        finalScore:
          scores.finalScore === null || scores.finalScore === undefined
            ? null
            : this.round2(scores.finalScore),
        createdAt: ev.createdAt,
        updatedAt: ev.updatedAt,
      };
    });
  }

  readonly scoreDetailLabels: Record<string, string> = {
    councilApprovedResearchScore: 'قسم أ — أبحاث المجلس الأعلى',
    'internationalResearchEvaluationScore.researchRoleScore':
      'الأبحاث الدولية — دور الباحث',
    'internationalResearchEvaluationScore.publicationTierScore':
      'الأبحاث الدولية — درجة مستوى النشر (Publication Tier)',
    'internationalResearchEvaluationScore.total':
      'قسم أ — التقييم العلمي للأبحاث الدولية (الإجمالي)',
    'scientificActivity.awardsGrantsPatents':
      'النشاط العلمي — الجوائز والمنح وبراءات الاختراع',
    'scientificActivity.scientificBodyMembership':
      'النشاط العلمي — العضوية في الهيئات العلمية',
    'scientificActivity.conferenceParticipation':
      'النشاط العلمي — المشاركة في المؤتمرات',
    'scientificActivity.thesisSupervision': 'النشاط العلمي — الإشراف على الرسائل',
    'scientificActivity.combinedGroupScore':
      'النشاط العلمي — المؤلفات والتحكيم والترجمة والمشروعات الممولة ولجان الترقيات',
    'scientificActivity.studyPrograms': 'بلوك 6 — إعداد البرامج الدراسية',
    'scientificActivity.nationalProjects': 'بلوك 6 — المشاريع القومية',
    'scientificActivity.caravansConsultations': 'بلوك 6 — القوافل والاستشارات',
    'scientificActivity.communityPrograms': 'بلوك 6 — برامج ذات مردود مجتمعي',
    'scientificActivity.charitableAssociations': 'بلوك 6 — الجمعيات الخيرية',
    'scientificActivity.publicServiceWorks': 'بلوك 6 — أعمال الخدمة العامة',
    'scientificActivity.qualityActivities': 'بلوك 6 — أعمال الجودة',
    'scientificActivity.studentCommunityActivities': 'بلوك 6 — الأنشطة الطلابية',
    'scientificActivity.administrativePositions': 'بلوك 6 — المناصب الإدارية',
    'scientificActivity.total': 'قسم ب — إجمالي النشاط العلمي (45)',
    scientificActivityTotal: 'قسم ب — إجمالي النشاط العلمي (45)',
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
      max: 20,
      method: [
        'لأبحاث المجلس المعتمدة خلال آخر 5 سنين — حسب شريحة تقييم المجلس:',
        'تقييم 7: متخصصة 5 — غير متخصصة 4',
        'تقييم 5-6: متخصصة 4 — غير متخصصة 3',
        'تقييم 3-4: متخصصة 3 — غير متخصصة 2',
        'تقييم 1-2: متخصصة 2 — غير متخصصة 1',
        'بحد أقصى 20 درجة',
      ],
    },
    {
      key: 'internationalResearchEvaluationScore.researchRoleScore',
      max: 4,
      method: [
        'نصف درجة لكل بحث للباحث الأول (وحيد) أو الباحث المراسل',
        'بحد أقصى 4 درجات',
      ],
    },
    {
      key: 'internationalResearchEvaluationScore.publicationTierScore',
      max: 16,
      method: [
        'حسب الربع ودور الباحث والمتخصصة — جدول الدرجة يحسبه النظام تلقائياً:',
        'Q1 (وحيد متخصصة = 7) — Q2 (6) — Q3 (5) — Q4 (4) لكل بحث',
        'بتناقص الدرجة حسب الدور (مراسل/مشارك) وغير المتخصصة',
      ],
    },
    {
      key: 'scientificActivity.awardsGrantsPatents',
      max: 7,
      method: [
        'حسب النطاق: عالمي، إقليمي، محلي (جائزة / منحة / براءة اختراع)',
        'بحد أقصى 7 درجات',
      ],
    },
    {
      key: 'scientificActivity.scientificBodyMembership',
      max: 7,
      method: [
        'درجة لكل عضوية في هيئة علمية دولية',
        'نصف درجة لكل هيئة محلية أو جمعية متخصصة',
        'بحد أقصى 7 درجات',
      ],
    },
    {
      key: 'scientificActivity.conferenceParticipation',
      max: 7,
      method: [
        'المؤتمرات الدولية والمحلية وتنظيم الجلسات والمعارض الفنية',
        'بحد أقصى 7 درجات',
      ],
    },
    {
      key: 'scientificActivity.thesisSupervision',
      max: 7,
      method: ['درجة لكل 3 رسائل علمية (درجة كاملة فقط)', 'بحد أقصى 7 درجات'],
    },
    {
      key: 'scientificActivity.combinedGroupScore',
      max: 7,
      method: [
        'المؤلفات العلمية + أنشطة التحكيم + ترجمة الكتب + المشروعات الممولة + لجان الترقيات',
        'المجموع بحد أقصى 7 درجات',
      ],
    },
    {
      key: 'scientificActivity.studyPrograms',
      max: 2,
      method: ['2 درجة لكل برنامج دراسي', 'بحد أقصى درجتين (ضمن بلوك 6 = 10)'],
    },
    {
      key: 'scientificActivity.nationalProjects',
      max: 3,
      method: ['للمشاركة في المشاريع القومية', 'بحد أقصى 3 درجات (ضمن بلوك 6 = 10)'],
    },
    {
      key: 'scientificActivity.caravansConsultations',
      max: 2,
      method: ['القوافل والاستشارات وخدمات المجتمع', 'بحد أقصى درجتين (ضمن بلوك 6 = 10)'],
    },
    {
      key: 'scientificActivity.communityPrograms',
      max: 2,
      method: ['برامج ذات مردود مجتمعي', 'بحد أقصى درجتين (ضمن بلوك 6 = 10)'],
    },
    {
      key: 'scientificActivity.charitableAssociations',
      max: 2,
      method: ['الاشتراك في جمعيات خيرية ومنظمات المجتمع المدني', 'بحد أقصى درجتين (ضمن بلوك 6 = 10)'],
    },
    {
      key: 'scientificActivity.publicServiceWorks',
      max: 2,
      method: ['مشاركة في أعمال إنشائية / خدمة عامة', 'بحد أقصى درجتين (ضمن بلوك 6 = 10)'],
    },
    {
      key: 'scientificActivity.qualityActivities',
      max: 10,
      method: [
        'أعمال الجودة: مدير وحدة = 3، رئيس معيار = 2، عضو = 1',
        'تدخل ضمن سقف بلوك 6 الكلي (10 درجات)',
      ],
    },
    {
      key: 'scientificActivity.studentCommunityActivities',
      max: 10,
      method: ['2 درجة لكل نشاط طلابي/مجتمعي', 'تدخل ضمن سقف بلوك 6 الكلي (10 درجات)'],
    },
    {
      key: 'scientificActivity.administrativePositions',
      max: 10,
      method: [
        'رئيس جامعة / نائب = 5، عميد / وكيل = 4، رئيس قسم / مدير برنامج = 3',
        'تدخل ضمن سقف بلوك 6 الكلي (10 درجات)',
      ],
    },
  ];

  private readonly totalMethods: Record<string, string[]> = {
    councilApprovedResearchScore: ['إجمالي درجة أبحاث المجلس — بحد أقصى 20'],
    'internationalResearchEvaluationScore.total': [
      'إجمالي درجة دور الباحث + درجة مستوى النشر — بحد أقصى 35',
    ],
    'scientificActivity.total': [
      'بنود 1-5 (7 لكل بند) + بلوك 6 (بحد أقصى 10) — إجمالي قسم ب بحد أقصى 45',
    ],
    scientificActivityTotal: [
      'بنود 1-5 (7 لكل بند) + بلوك 6 (بحد أقصى 10) — إجمالي قسم ب بحد أقصى 45',
    ],
    finalScore: ['قسم أ (55) + قسم ب (45) — بحد أقصى 100'],
  };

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

  getAverageJudgeScore(key?: string | null): number | string {
    if (!key || !this.evaluations || this.evaluations.length === 0) return '—';

    let sum = 0;
    let count = 0;

    for (const ev of this.evaluations) {
      const status = ev.statusOfJudgment;
      if (status === 'مرفوض' || status === 'مستبدل') continue;

      const scores = ev.evaluation;
      if (!scores) continue;

      let current: any = scores;
      let valid = true;

      for (const part of key.split('.')) {
        if (current === undefined || current === null) {
          valid = false;
          break;
        }
        current = current[part];
      }

      if (valid && typeof current === 'number') {
        sum += current;
        count++;
      }
    }

    return count > 0 ? this.round2(sum / count) : '—';
  }

  private groupScoreKey(groupKey: string): string | null {
    if (groupKey.startsWith('agp.'))
      return 'scientificActivity.awardsGrantsPatents';
    const simple = [
      'scientificBodyMembership',
      'conferenceParticipation',
      'thesisSupervision',
      'reviewActivities',
      'fundedResearch',
    ];
    return simple.includes(groupKey) ? `scientificActivity.${groupKey}` : null;
  }

  private findGroupDetail(groupKey: string) {
    const key = this.groupScoreKey(groupKey);
    const details = this.evaluationSummary?.suggested?.scoreDetails;
    return key && details ? (details.find((d) => d.key === key) ?? null) : null;
  }

  getGroupProposedScore(groupKey: string): number | null {
    return this.findGroupDetail(groupKey)?.suggested ?? null;
  }

  getGroupMax(groupKey: string): number | null {
    return this.findGroupDetail(groupKey)?.max ?? null;
  }

  showGroupProposed(index: number): boolean {
    if (this.currentRole !== 'judge') return false;
    const group = this.activityGroups[index];
    if (!group) return false;
    const key = this.groupScoreKey(group.key);
    if (!key) return false;
    const first = this.activityGroups.findIndex(
      (g) => this.groupScoreKey(g.key) === key,
    );
    return first === index && this.getGroupProposedScore(group.key) !== null;
  }

  // ─────────────────────────────── Helpers ─────────────────────────
  private showWarning(message: string): void {
    this.notificationService.showWarning(message, 'انتبه');
    this.cdr.markForCheck();
  }
}
