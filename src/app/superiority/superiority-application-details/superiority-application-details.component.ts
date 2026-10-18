import {
  Component,
  OnInit,
  OnDestroy,
  inject,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { Subject, takeUntil, finalize, of } from 'rxjs';
import { catchError } from 'rxjs/operators';

import { SuperiorityService } from '../services/superiority.service';
import { AuthService } from '../../core/services/auth.service';
import { User } from '../../core/models/auth';
import { NotificationService } from '../../core/services/notification.service';
import {
  superiorityDetailsRoute,
  superiorityEvaluationRoute,
  superiorityListRoute,
} from '../utils/superiority-routes';
import { ConfirmationService } from '../../core/services/confirmation.service';
import {
  SuperiorityApplication,
  SuperiorityStatus,
  SuperiorityResearchStatus,
  SUPERIORITY_STATUS_LABELS,
  SUPERIORITY_STATUS_COLORS,
  SUPERIORITY_RESEARCH_STATUS_LABELS,
  SUPERIORITY_JOURNAL_ROLES,
  SUPERIORITY_QUARTILES,
  SuperiorityEvaluation,
  SuperiorityEvaluationSummary,
  SuperiorityEvaluationView,
  SuperiorityApplicant,
  SuperiorityJudgeView,
  SuperiorityJudgeOption,
  SuperiorityCountedItem,
  SuperiorityPublishedWork,
  SuperiorityCommunityActivity,
  SuperiorityAdministrativePosition,
  SuperiorityStatusHistoryItem,
  SuperiorityActivityField,
  SuperiorityActivityGroup,
  SUPERIORITY_EVALUATION_STATUSES,
  SUPERIORITY_EVALUATION_STATUS_COLORS,
  SUPERIORITY_EVALUATION_STATUS_LABELS,
} from '../models/superiority.models';
import { getComponentErrorMessage, isErrorPresentedGlobally } from '../../core/utils/error-presentation';
import { UserRole } from '../../core/models/auth';
import { FileService } from '../../core/services/attachment.service';
import { AttachmentPreviewService } from '../../core/services/attachment-preview.service';

@Component({
  selector: 'app-superiority-application-details',
  templateUrl: './superiority-application-details.component.html',
  styleUrls: ['./superiority-application-details.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SuperiorityApplicationDetailsComponent implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly service = inject(SuperiorityService);
  private readonly authService = inject(AuthService);
  private readonly notificationService = inject(NotificationService);
  private readonly confirmationService = inject(ConfirmationService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly fileService = inject(FileService);
  private readonly previewService = inject(AttachmentPreviewService);
  private readonly destroy$ = new Subject<void>();

  application: SuperiorityApplication | null = null;
  applicationId: string | null = null;
  loading = false;
  error: string | null = null;

  readonly currentRole: UserRole | null = this.authService.getCurrentUser()?.role ?? null;

  /** ✅ المحكمون المتاحون للاختيار (من `GET /api/users?role=judge`) */
  defaultJudges: SuperiorityJudgeOption[] = [];
  judgesLoading = false;

  get canManageStatus(): boolean {
    return (
      this.currentRole === 'admin' ||
      this.currentRole === 'supervisor' ||
      this.currentRole === 'judge'
    );
  }

  get canAssignJudges(): boolean {
    return this.currentRole === 'admin' || this.currentRole === 'supervisor';
  }

  get canDeleteApplication(): boolean {
    return (
      this.currentRole === 'admin' || this.currentRole === 'supervisor'
    );
  }

  // Status modal
  showStatusModal = false;
  newStatus: SuperiorityStatus = 'pending';
  statusReason = '';
  savingStatus = false;

  // Judges modal
  showJudgeModal = false;
  selectedJudgeIds: string[] = [];
  savingJudges = false;
  judgeAssignmentError: string | null = null;
  /** ✅ نص البحث في نافذة التعيين */
  judgeSearch = '';

  // Delete research
  showDeleteResearchConfirm = false;
  researchDeleteTarget: { index: number; id: string } | null = null;
  deletingResearch = false;

  // Delete application
  showDeleteConfirm = false;
  deleting = false;

  /* ============================================================
     Evaluations (التقييمات)
     ⚠️ الأدوار من `routes/superiority/general/application.js`:
       GET /:id/evaluations  → admin, supervisor فقط
       PATCH /:id/evaluations/:eid/status → admin, supervisor
       DELETE /:id/evaluations/:eid → admin, supervisor
       POST/PUT التقييم → judge فقط (مش بتسمح للمدير)
     ============================================================ */
  evaluations: SuperiorityEvaluation[] = [];
  /** ✅ التقييمات بعد التطبيع للعرض — أرقام مضمونة (مش nullable) */
  evaluationViews: SuperiorityEvaluationView[] = [];
  evaluationsLoading = false;
  evaluationsError: string | null = null;

  evaluationSummary: SuperiorityEvaluationSummary | null = null;
  summaryLoading = false;
  summaryError: string | null = null;

  /** ✅ كل نفس setters المحكم: canAssignJudges = admin|supervisor */
  get canViewEvaluations(): boolean {
    return this.currentRole === 'admin' || this.currentRole === 'supervisor';
  }

  /** ✅ تعديل/حذف تقييم — نفس صلاحية القراءة (admin|supervisor) */
  get canManageEvaluations(): boolean {
    return this.canViewEvaluations;
  }

  /**
   * ✅ هل المحكّم يقدر يقيّم الطلب ده؟
   *
   * ⚠️ مسار التقييم Judge فقط في الباك
   * (`allowRoles("judge")` على `GET|POST|PUT /:id/evaluations…`)،
   * فمافيش زرار التقييم للمدير/رئيس اللجنة/المتقدم.
   *
   * ⚠️ كمان بنتحقق إن المحكّم فعلاً معيَّن على الطلب ده
   * (`judgmentIds`) — والـbackend نفسه بيرفض التقييم لمن مش معيَّن.
   */
  get canEvaluate(): boolean {
    if (this.currentRole !== 'judge') return false;
    const judgeId = this.authService.getCurrentUser()?.id;
    if (!judgeId) return false;
    return this.getJudges().some((j) => j.id === String(judgeId));
  }

  /** ✅ هل المحكّم ده عنده تقييم محفوظ على الطلب؟ */
  get hasMyEvaluation(): boolean {
    return this.myEvaluationId !== null;
  }

  /** ✅ معرّف تقييمي الخاص (لو بيعدّل) */
  myEvaluationId: string | null = null;

  /** ✅ ينقّل لصفحة التقييم */
  openEvaluation(): void {
    if (!this.canEvaluate || !this.applicationId) return;
    this.router.navigateByUrl(superiorityEvaluationRoute('judge', this.applicationId));
  }

  /** ✅ يحمّل تقييمي الخاص (للعرض + حالة "عدّل تقييمي") */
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
        // ⚠️ مافيش تقييم لسه / خطأ شبكي → نخلي الزرار "تقييم الطلب"
        error: () => {
          this.myEvaluationId = null;
          this.cdr.markForCheck();
        },
      });
  }

  // تعديل حالة تقييم
  showEvalStatusModal = false;
  evalStatusTarget: SuperiorityEvaluation | null = null;
  newEvalStatus: string = SUPERIORITY_EVALUATION_STATUSES[0];
  savingEvalStatus = false;

  // حذف تقييم
  showDeleteEvalConfirm = false;
  evalDeleteTarget: SuperiorityEvaluation | null = null;
  deletingEval = false;

  readonly evaluationStatusOptions = SUPERIORITY_EVALUATION_STATUSES;
  readonly evaluationStatusColors = SUPERIORITY_EVALUATION_STATUS_COLORS;

  readonly statusOptions: Array<{ value: SuperiorityStatus; label: string }> = [
    { value: 'pending', label: SUPERIORITY_STATUS_LABELS.pending },
    { value: 'under_review', label: SUPERIORITY_STATUS_LABELS.under_review },
    { value: 'evaluated', label: SUPERIORITY_STATUS_LABELS.evaluated },
  ];

  readonly researchStatusOptions: Array<{
    value: SuperiorityResearchStatus;
    label: string;
  }> = [
    { value: 'pending', label: SUPERIORITY_RESEARCH_STATUS_LABELS.pending },
    { value: 'approved', label: SUPERIORITY_RESEARCH_STATUS_LABELS.approved },
    { value: 'rejected', label: SUPERIORITY_RESEARCH_STATUS_LABELS.rejected },
  ];

  getStatusLabel(status: SuperiorityStatus): string {
    return SUPERIORITY_STATUS_LABELS[status];
  }

  getStatusColor(status: SuperiorityStatus): string {
    return SUPERIORITY_STATUS_COLORS[status];
  }

  getResearchStatusLabel(status: SuperiorityResearchStatus): string {
    return SUPERIORITY_RESEARCH_STATUS_LABELS[status];
  }

  readonly journalRoles = SUPERIORITY_JOURNAL_ROLES;
  readonly quartiles = SUPERIORITY_QUARTILES;

  ngOnInit(): void {
    this.route.paramMap.subscribe((params) => {
      const id = params.get('id');
      if (id && id !== this.applicationId) {
        this.applicationId = id;
        this.loadApplication();
      } else if (!id) {
        this.error = 'معرّف الطلب غير موجود';
      }
    });

    if (this.canAssignJudges) {
      this.loadJudgesList();
      // ✅ التقييمات متاحة للمدير/رئيس اللجنة
      //    (routes/superiority/general/application.js:
      //     GET /:id/evaluations → allowRoles("admin","supervisor"))
      this.loadEvaluations();
    }
    // ✅ الملخص متاح لـ admin|supervisor|judge
    //    (GET /:id/evaluations/summary)
    this.loadEvaluationSummary();

    // ✅ تقييمي الخاص (Judge فقط) — عشان نعرف "تقييم الطلب" ولا "تعديل تقييمي"
    this.loadMyEvaluation();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  /* ============================================================
     Load Application
     ============================================================ */
  loadApplication(): void {
    if (!this.applicationId) return;

    this.loading = true;
    this.error = null;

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
          // ✅ بنحسب مجموعات النشاط العلمي مرة واحدة هنا
          //    (مش في getter عشان ما نعملش array جديد كل دورة تغيير)
          this.activityGroups = this.buildActivityGroups();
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

  /* ============================================================
     Helpers
     ============================================================ */
  get isDraft(): boolean {
    return !!this.application && this.application.status === 'draft';
  }

  get canEdit(): boolean {
    // يمكن التعديل فقط لو الطلب مسودة والمستخدم هو المتقدم (يُتحقق من الباك أيضاً)
    return this.isDraft;
  }

  getAwardTitle(): string {
    const award = (this.application as any)?.awardId;
    if (!award || typeof award === 'string') return '—';
    return award.title || '—';
  }

  getApplicantName(): string {
    const applicant = (this.application as any)?.applicantId;
    if (!applicant || typeof applicant === 'string') return '—';
    return applicant.fullName || applicant.email || '—';
  }

  getApplicantEmail(): string {
    const applicant = (this.application as any)?.applicantId;
    if (!applicant || typeof applicant === 'string') return '—';
    return applicant.email || '—';
  }

  getApplicantNationalId(): string {
    const applicant = (this.application as any)?.applicantId;
    if (!applicant || typeof applicant === 'string') return '—';
    return applicant.NID || '—';
  }

  getApplicantPhone(): string {
    const applicant = (this.application as any)?.applicantId;
    if (!applicant || typeof applicant === 'string') return '—';
    return applicant.phoneNumber || '—';
  }

  getApplicantCollege(): string {
    const applicant = (this.application as any)?.applicantId;
    if (!applicant || typeof applicant !== 'object') return '—';
    return applicant.college?.title || '—';
  }

  getApplicantDepartment(): string {
    const applicant = (this.application as any)?.applicantId;
    if (!applicant || typeof applicant !== 'object') return '—';
    return applicant.department?.title || '—';
  }

  getApplicantDegree(): string {
    const applicant = (this.application as any)?.applicantId;
    if (!applicant || typeof applicant !== 'object') return '—';
    return applicant.scientificDegree || '—';
  }

  getApplicantUniversity(): string {
    const applicant = (this.application as any)?.applicantId;
    if (!applicant || typeof applicant !== 'object') return '—';
    return applicant.university?.title || '—';
  }

  getJournals(): any[] {
    return this.application?.internationalResearchEvaluation || [];
  }

  getAttachments(): any[] {
    return this.application?.attachments || [];
  }

  getInternationalPublishing(): any {
    return this.application?.internationalPublishing || {};
  }

  formatDate(value?: string | null, fallback = '-'): string {
    if (!value) return fallback;
    const d = new Date(value);
    if (isNaN(d.getTime())) return fallback;
    return d.toLocaleDateString('ar-EG', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  }

  trackByIndex(_: number, item: any): string {
    return item._id || String(_);
  }

  /* ============================================================
     Judges List (for assignment)
     ============================================================ */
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
          /**
           * ⚠️ لازم نطلع الحقل باسم **`id`** مش `_id`:
           * الـtemplate بيربط `[checked]="isJudgeSelected(j.id)"` و
           * `toggleJudge(j.id)`، والـAPI بيرجّع `id`.
           * (كان الماب بيرجّع `_id` → `j.id` = undefined →
           *   مافيش checkbox بيظهر متحدد، وأي ضغطة كانت هتضيف `undefined`
           *   في `judgeIds` والباك هيرفض الـbody.)
           */
          const users: any[] = res?.users || [];
          this.defaultJudges = users
            .map((u: any): SuperiorityJudgeOption | null => {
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
            .filter((j): j is SuperiorityJudgeOption => !!j);
          this.cdr.markForCheck();
        },
        error: () => {
          this.defaultJudges = [];
          this.judgesLoading = false;
          this.cdr.markForCheck();
        },
      });
  }

  trackByIdFn(_: number, item: any): string {
    return item._id || String(_);
  }

  /* ============================================================
     Research Status Change (inline per row)
     ============================================================ */
  onResearchStatusChange(index: number, event: Event): void {
    const journal = this.getJournals()[index];
    if (!journal) return;
    const select = event.target as HTMLSelectElement;
    journal.status = select.value as SuperiorityResearchStatus;
    if (journal.status !== 'rejected') {
      journal.rejectionReason = '';
    }
    this.saveResearchStatus(index);
  }

  /* ============================================================
     Status Change Modal
     ============================================================ */
  openStatusModal(): void {
    if (!this.canManageStatus || !this.application) return;
    this.newStatus = this.statusOptions[0]?.value ?? 'pending';
    this.statusReason = this.application.statusReason || '';
    this.showStatusModal = true;
  }

  closeStatusModal(): void {
    this.showStatusModal = false;
    this.savingStatus = false;
  }

  saveStatus(): void {
    if (!this.applicationId || !this.application) return;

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
          this.notificationService.showSuccess('تم تحديث حالة الطلب بنجاح', 'تم بنجاح');
          // ✅ نفس سبب التعيين: رد الـPATCH مش متـpopulate → نعيد التحميل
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

  /* ============================================================
     Assign Judges Modal
     ============================================================ */
  openJudgeModal(): void {
    if (!this.canAssignJudges || !this.application) return;
    // ⚠️ لازم نستخرج الـ`_id` بس.
    // `judgmentIds` بيتـpopulate في رد الـGET (مستخدم كامل)، ولو بعتناه
    // زي ما هو الـZod في الباك هيرفض الـbody كله.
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

  /** ✅ المحكمون بعد تطبيق البحث (بالاسم / البريد / الكلية / القسم) */
  filteredJudges(): SuperiorityJudgeOption[] {
    const q = (this.judgeSearch || '').trim().toLowerCase();
    if (!q) return this.defaultJudges;
    return this.defaultJudges.filter((j) =>
      [j.fullName, j.email, j.college, j.department, j.scientificDegree]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q)),
    );
  }

  trackByJudgeOption(_: number, judge: SuperiorityJudgeOption): string {
    return judge.id;
  }

  /** ✅ اسم المحكّم المختار (لعرضه في الـchip) */
  getJudgeOptionName(id: string): string {
    return this.defaultJudges.find((j) => j.id === id)?.fullName || 'محكّم';
  }

  toggleJudge(judgeId: string): void {
    const idx = this.selectedJudgeIds.indexOf(judgeId);
    if (idx >= 0) {
      this.selectedJudgeIds = this.selectedJudgeIds.filter((id) => id !== judgeId);
    } else {
      this.selectedJudgeIds = [...this.selectedJudgeIds, judgeId];
    }
  }

  isJudgeSelected(judgeId: string): boolean {
    return this.selectedJudgeIds.includes(judgeId);
  }

  saveJudges(): void {
    if (!this.applicationId || !this.canAssignJudges) return;

    if (this.selectedJudgeIds.length > 3) {
      this.judgeAssignmentError = 'لا يمكن تعيين أكثر من 3 محكمين.';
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
          /**
           * ⚠️ بنعيد تحميل الطلب بدل ما نستخدم رد الـPATCH مباشرة:
           *   `PATCH /:id/judges` بيرجّع `judgmentIds` كـ**ObjectId نصّي**
           *   (مش متـpopulate)، بينما `GET /:id` بيرجّعه **متـpopulate**.
           *   فلو حطّينا رد الـPATCH هنعرض "غير محدد" بدل اسم المحكّم.
           */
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

  /* ============================================================
     Judges (المحكمون المعيَّنون)
     ============================================================ */

  /**
   * ✅ المحكمون المعيَّنون بشكل موحّد.
   *
   * ⚠️ `judgmentIds` في رد الـGET بيتـpopulate (مستخدم كامل)،
   *    لكن ممكن يبقى string لو الباك رجّعه قبل الـpopulate.
   *    فبنطبّع الشكل هنا بدل ما نكرّر الـguard في كل مكان.
   */
  getJudges(): SuperiorityJudgeView[] {
    const list = this.application?.judgmentIds || [];
    return list
      .map((entry) => (typeof entry === 'string' ? { _id: entry } : entry))
      .filter((j): j is SuperiorityApplicant => !!j && !!j._id)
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

  /** ✅ هل للمحكّم تقييم على هذا الطلب؟ */
  judgeHasEvaluation(judgeId: string): boolean {
    return this.evaluations.some((ev) => this.getEvaluationJudgeId(ev) === judgeId);
  }

  /** ✅ حالة تقييم المحكّم (لو موجود) — للعرض في كارت المحكّم */
  getJudgeEvaluationStatus(judgeId: string): string | null {
    const ev = this.evaluations.find((e) => this.getEvaluationJudgeId(e) === judgeId);
    if (!ev) return null;
    const s = ev.statusOfJudgment || 'قيد المراجعة';
    return SUPERIORITY_EVALUATION_STATUS_LABELS[s] || s;
  }

  /** ✅ اسم المحكّم اللي عنده التقييم ده (للعرض في كارت التقييم) */
  getJudgeNameById(judgeId?: string | SuperiorityApplicant | null): string {
    if (!judgeId) return 'محكّم غير محدد';
    // ✅ `judgmentId` في رد التقييمات بيتـpopulate (مستخدم كامل)
    if (typeof judgeId !== 'string') {
      return judgeId.fullName || judgeId.email || 'محكّم غير محدد';
    }
    const judge = this.getJudges().find((j) => j.id === String(judgeId));
    return judge ? judge.name : 'محكّم غير محدد';
  }

  /** ✅ معرّف المحكّم من التقييم (سواء string ولا object) */
  getEvaluationJudgeId(evaluation: SuperiorityEvaluation): string {
    const j = evaluation.judgmentId;
    if (!j) return '';
    return typeof j === 'string' ? j : j._id || '';
  }

  /* ============================================================
     Evaluations (التقييمات)
     ============================================================ */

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
          // ⚠️ الباك بيرجّع `{ evaluations, summary }` مش مصفوفة
          this.evaluations = payload?.evaluations || [];
          this.evaluationViews = this.buildEvaluationViews(this.evaluations);
          // ✅ الـsummary جاي مع نفس الرد — بنستفيد منه بدل طلب منفصل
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
    if (!this.applicationId) return;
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
          // ✅ عرض المتوسط بمنزلتين (التقريب للعرض بس)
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

  getEvaluationBadgeClass(evaluation: SuperiorityEvaluation): string {
    // ⚠️ اسم الحقل في الباك = `statusOfJudgment` (مش `status`)
    const status = evaluation.statusOfJudgment || 'قيد المراجعة';
    const color = SUPERIORITY_EVALUATION_STATUS_COLORS[status] || 'blue';
    return `status-badge status-${color}`;
  }

  /**
   * ✅ تقريب الدرجة لمنزلتين عش %.
   * الدرجات جاي من الباك بأرقام طويلة (زي `46.70285250664509`)
   * والعرض بيستحيل يبقى مقروء كده.
   * (التقريب **للعرض بس** — أي حساب تاني بيستخدم قيم الباك زي ما هي.)
   */
  private round2(value?: number | null): number {
    if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
    return Math.round(value * 100) / 100;
  }

  /**
   * ✅ تطبيع التقييمات للعرض.
   * الدرجات في الباك متدفّلة تحت `evaluation` وكلها nullable،
   * فبنحوّلها لأرقام مضمونة مرة واحدة بدل `?.` في كل سطر بالـtemplate.
   */
  private buildEvaluationViews(
    evaluations: SuperiorityEvaluation[],
  ): SuperiorityEvaluationView[] {
    return (evaluations || []).map((ev) => {
      // ⚠️ الدرجات متدفّلة تحت `evaluation` — `ev.scipScore` مباشرةً مش موجودة
      const scores = ev.evaluation || {};
      const scip = scores.scipScore || {};
      const research = scores.internationalResearchEvaluationScore || {};
      const activity = scores.scientificActivity || {};
      const status = ev.statusOfJudgment || 'قيد المراجعة';

      return {
        ref: ev,
        id: ev._id || null,
        judgeName: this.getJudgeNameById(ev.judgmentId),
        status,
        statusColor: SUPERIORITY_EVALUATION_STATUS_COLORS[status] || 'blue',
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
          scientificBodyMembership: this.round2(activity.scientificBodyMembership),
          conferenceParticipation: this.round2(activity.conferenceParticipation),
          thesisSupervision: this.round2(activity.thesisSupervision),
          publishedWorks: this.round2(activity.publishedWorks),
          reviewActivities: this.round2(activity.reviewActivities),
          fundedResearch: this.round2(activity.fundedResearch),
          communityActivities: this.round2(activity.communityActivities),
          total: this.round2(activity.total),
        },
        finalScore: scores.finalScore === null || scores.finalScore === undefined
          ? null
          : this.round2(scores.finalScore),
        createdAt: ev.createdAt,
        updatedAt: ev.updatedAt,
      };
    });
  }

  getEvaluationStatusLabel(evaluation: SuperiorityEvaluation): string {
    const s = evaluation.statusOfJudgment || 'قيد المراجعة';
    return SUPERIORITY_EVALUATION_STATUS_LABELS[s] || s;
  }

  /** ✅ درجة تقييم واحدة (متدفّلة تحت `evaluation` في رد الباك) */
  private evalScore(evaluation: SuperiorityEvaluation) {
    return evaluation.evaluation || {};
  }

  /**
   * ✅ ترجمة مفاتيح `scoreDetails` للعربية.
   *
   * ⚠️ الباك بيرجّع `key` بالإنجليزي (زي `scipScore.hindexScore`)،
   *    والصفحة كلها عربي — فنترجمه هنا ونخلي الـkey الأصلي
   *    كـtooltip لو حابب ياه لل debugging.
   */
  readonly scoreDetailLabels: Record<string, string> = {
    'scipScore.hindexScore': 'النشر العلمي — مؤشر هيرش',
    'scipScore.citationsScore': 'النشر العلمي — الاستشهادات',
    'scipScore.total': 'النشر العلمي — الإجمالي',
    'internationalResearchEvaluationScore.researchRoleScore':
      'الأبحاث — دور الباحث',
    'internationalResearchEvaluationScore.quartileScore':
      'الأبحاث — تصنيف المجلة (WOS)',
    'internationalResearchEvaluationScore.total': 'الأبحاث — الإجمالي',
    'scientificActivity.awardsGrantsPatents': 'النشاط العلمي — جوائز ومنح وبراءات',
    'scientificActivity.scientificBodyMembership':
      'النشاط العلمي — عضوية الهيئات العلمية',
    'scientificActivity.conferenceParticipation': 'النشاط العلمي — المؤتمرات',
    'scientificActivity.thesisSupervision': 'النشاط العلمي — إشراف الرسائل',
    'scientificActivity.publishedWorks': 'النشاط العلمي — الأعمال المنشورة',
    'scientificActivity.reviewActivities': 'النشاط العلمي — الأنشطة التحكيمية',
    'scientificActivity.fundedResearch': 'النشاط العلمي — الأبحاث الممولة',
    'scientificActivity.communityActivities': 'النشاط العلمي — الأنشطة المجتمعية',
    'scientificActivity.total': 'النشاط العلمي — الإجمالي',
    finalScore: 'الدرجة النهائية',
  };

  getScoreDetailLabel(key?: string | null): string {
    if (!key) return '—';
    return this.scoreDetailLabels[key] || key;
  }

  /* ---------- تعديل حالة التقييم ---------- */

  openEvalStatusModal(evaluation: SuperiorityEvaluation): void {
    if (!this.canManageEvaluations || !this.applicationId || !evaluation._id) return;
    this.evalStatusTarget = evaluation;
    /**
     * ⚠️ لازم نختار حالة **مسموحة** للمدير.
     * التقييم ممكن يكون في `"قيد المراجعة"` (بيتحط أوتوماتيك من المحكّم)
     * ودي **مش** في `JUDGMENT_STATUSES` → الـPATCH بيرجع 400.
     * فنبدأ من أول حالة صالحة بدل الحالة الحالية لو كانت مش صالحة.
     */
    const current = evaluation.statusOfJudgment || '';
    this.newEvalStatus = SUPERIORITY_EVALUATION_STATUSES.includes(current)
      ? current
      : SUPERIORITY_EVALUATION_STATUSES[0];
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

  /* ---------- حذف التقييم ---------- */

  openDeleteEvalConfirm(evaluation: SuperiorityEvaluation): void {
    if (!this.canManageEvaluations || !evaluation._id) return;
    this.evalDeleteTarget = evaluation;
    this.showDeleteEvalConfirm = true;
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

  /* ============================================================
     Scientific Activity (النشاط العلمي)
     ------------------------------------------------------------
     ✅ `scientificActivity` مش JSON مسطّح — بيتقسّم لـ10 مجموعات
        وكل مجموعة فيها عناصر من نوع `{ active, count?, pdf? }`.
        بنبني "مجموعات جاهزة للعرض" مرة واحدة عند تحميل الطلب،
        وبنشيل أي مجموعة مفيش فيها بيانات (زي ما طلب المستخدم).
     ============================================================ */

  /** ✅ المجموعات الجاهزة للعرض — تُحسب مرة واحدة في `loadApplication` */
  activityGroups: SuperiorityActivityGroup[] = [];

  get hasScientificActivity(): boolean {
    return (
      this.activityGroups.length > 0 ||
      this.getPublishedWorks().length > 0 ||
      this.getCommunityActivities().length > 0 ||
      this.getAdministrativePositions().length > 0
    );
  }

  getPublishedWorks(): SuperiorityPublishedWork[] {
    return this.application?.scientificActivity?.publishedWorks || [];
  }

  getCommunityActivities(): SuperiorityCommunityActivity[] {
    return this.application?.scientificActivity?.communityActivities || [];
  }

  getAdministrativePositions(): SuperiorityAdministrativePosition[] {
    return this.application?.scientificActivity?.administrativePositions || [];
  }

  /** ✅ ترجمة `publishedWorks[].scope` (enum الباك) */
  readonly publishedWorkScopes: Record<string, string> = {
    international: 'دولية',
    local: 'محلية',
    chapter: 'فصل كتاب',
    review: 'مراجعة',
  };

  getPublishedWorkScopeLabel(scope?: string): string {
    if (!scope) return 'غير محدد';
    return this.publishedWorkScopes[scope] || scope;
  }

  /**
   * ✅ بناء مجموعات النشاط العلمي للعرض.
   * ملاحظة: `academicActivities` فيه تكرار قديم لـ`thesisSupervision`
   * و`reviewActivities` (في موديل الباك نفسه)، فبنعرضه كـ"نشاطات أكاديمية"
   * زي ما هو مخزَّن من غير ما ندمجه في المجموعات التانية.
   */
  private buildActivityGroups(): SuperiorityActivityGroup[] {
    const sa = this.application?.scientificActivity;
    if (!sa) return [];

    const groups: SuperiorityActivityGroup[] = [];

    // — 1) الجوائز والمنح والبراءات (3 مستويات)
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
        .filter((f): f is SuperiorityActivityField => !!f);
      if (fields.length) {
        groups.push({
          key: `agp.${levelPath}`,
          title: `الجوائز والمنح والبراءات (${levelLabel})`,
          fields,
        });
      }
    }

    // — 2..6) مجموعات العناصر البسيطة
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
        'البحوث الممولة',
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
          this.toActivityField(`${groupKey}.${itemPath}`, itemLabel, holder[itemPath]),
        )
        .filter((f): f is SuperiorityActivityField => !!f);
      if (fields.length) groups.push({ key: groupKey, title, fields });
    }

    // — 7) النشاطات الأكاديمية (مجموعة مستقلة فيها ترجمة كتب + أعمال منشورة)
    const academic = sa.academicActivities;
    if (academic) {
      const fields: SuperiorityActivityField[] = [];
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
      // ⚠️ `bookTranslation` في الباك مفيهوش `active` ولا `count` — بس `pdf`
      const bookTranslation = this.toActivityField(
        'academic.bookTranslation',
        'ترجمة كتب',
        academic.bookTranslation,
      );
      if (bookTranslation) {
        // مفيش `active` في الموديل → نعتبره "مقدَّم" لمجرد وجوده
        bookTranslation.active = true;
        fields.push(bookTranslation);
      }
      if (fields.length) {
        groups.push({ key: 'academicActivities', title: 'النشاطات الأكاديمية', fields });
      }
    }

    return groups;
  }

  /** ✅ تحويل عنصر `{ active, count?, pdf? }` لعنصر عرض — أو `null` لو مش موجود */
  private toActivityField(
    key: string,
    label: string,
    item: SuperiorityCountedItem | undefined | null,
  ): SuperiorityActivityField | null {
    if (!item || typeof item !== 'object') return null;
    return {
      key,
      label,
      active: !!item.active,
      count: typeof item.count === 'number' ? item.count : null,
      pdf: item.pdf || null,
    };
  }

  /* ============================================================
     Status History (سجل الحالات)
     ============================================================ */

  /** ✅ سجل الحالات مرتّب من الأحدث للأقدم (لتسلسل العرض العكسي) */
  getStatusHistory(): SuperiorityStatusHistoryItem[] {
    return [...(this.application?.statusHistory || [])].reverse();
  }

  getStatusHistoryLabel(status?: string | null): string {
    if (!status) return 'غير محدد';
    return SUPERIORITY_STATUS_LABELS[status as SuperiorityStatus] || status;
  }

  /* ============================================================
     Attachment Viewer (عرض / تحميل)
     ⚠️ بنستخدم `AttachmentService` زي باقي المشروع — مفيش
        أي URL بنتركّبه بإيدنا.
     ============================================================ */

  /** ✅ المفتاح قيد التحميل (عشان نعمل spinner على الزر المعني) */
  attachmentLoading: Record<string, boolean> = {};
  attachmentError: string | null = null;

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

  /** ✅ اسم ملف مقروء من مسار `/uploads/...` المرجَّع من الباك */
  fileNameFromUrl(url?: string | null): string {
    if (!url) return 'ملف';
    const decoded = decodeURIComponent(url.split('/').pop() || '');
    return decoded || 'ملف';
  }

  isFileLoading(url?: string | null): boolean {
    return !!url && !!this.attachmentLoading[url];
  }

  /* ============================================================
     Delete Research Entry
     ============================================================ */
  openDeleteResearchConfirm(index: number, researchId: string): void {
    this.researchDeleteTarget = { index, id: researchId };
    this.showDeleteResearchConfirm = true;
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
          this.deletingResearch = false;
          this.cdr.markForCheck();
        },
      });
  }

  /* ============================================================
     Update Research Status
     ============================================================ */
  openResearchStatusModal(index: number): void {
    const journal = this.getJournals()[index];
    if (!journal?._id) return;
    // Handled inline in template via per-row status select
  }

  saveResearchStatus(index: number): void {
    const journal = this.getJournals()[index];
    if (!this.applicationId || !journal?._id) return;

    const status = journal.status as SuperiorityResearchStatus;
    const reason =
      status === 'rejected' ? (journal.rejectionReason || undefined) : undefined;

    this.service
      .updateResearchEntryStatus({
        applicationId: this.applicationId,
        researchId: journal._id,
        status,
        reason,
      })
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.cdr.markForCheck();
        }),
      )
      .subscribe({
        next: () => {
          this.notificationService.showSuccess('تم تحديث حالة البحث بنجاح', 'تم بنجاح');
          // ✅ نفس السبب: رد الـPATCH / researches/:id/status مش متـpopulate
          this.loadApplication();
        },
        error: (err) => {
          if (!isErrorPresentedGlobally(err)) {
            this.error = getComponentErrorMessage(err, 'فشل تحديث حالة البحث');
          }
          this.cdr.markForCheck();
        },
      });
  }

  /* ============================================================
     Delete Application
     ============================================================ */
  openDeleteConfirm(): void {
    if (!this.canDeleteApplication) return;
    this.showDeleteConfirm = true;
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
          this.router.navigateByUrl(superiorityListRoute(this.currentRole));
        },
        error: (err) => {
          if (!isErrorPresentedGlobally(err)) {
            this.error = getComponentErrorMessage(
              err,
              'فشل حذف طلب التفوق، حاول مرة أخرى',
            );
          }
          this.deleting = false;
          this.cdr.markForCheck();
        },
      });
  }

  /* ============================================================
     Navigation
     ============================================================ */
  goBack(): void {
    // ✅ رابط مُركَّب صح (كان `/superiority/applications` = 404)
    this.router.navigateByUrl(superiorityListRoute(this.currentRole));
  }

  editApplication(): void {
    if (!this.application?._id) return;
    // ✅ applicant ليه `:id/edit` بس — الباقي ليهم صفحة `:id`
    this.router.navigateByUrl(
      superiorityDetailsRoute(this.currentRole, this.application._id)
    );
  }

  getStatusBadgeClass(status: SuperiorityStatus): string {
    return `status-badge status-${SUPERIORITY_STATUS_COLORS[status]}`;
  }

  isResearchStatusOptionDisabled(status: SuperiorityResearchStatus): boolean {
    const journal = this.getJournals()[0]; // placeholder, not used
    return false;
  }
}
