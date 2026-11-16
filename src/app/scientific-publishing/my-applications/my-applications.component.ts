// my-applications.component.ts — مشترك بين Applicant و Judge (roleArea من route data)
import { Component, OnInit, OnDestroy, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { Subject, of, forkJoin } from 'rxjs';
import {
  switchMap,
  catchError,
  filter,
  take,
  takeUntil,
  finalize,
} from 'rxjs/operators';

import { AuthService } from '../../core/services/auth.service';
import { ScientificPublishingService } from '../../core/services/scientific-publishing.service';
import { CategoryService } from '../../core/services/category.service';
import { PrizeService } from '../../core/services/prize.service';
import { ConfirmationService } from '../../core/services/confirmation.service';
import { NotificationService } from '../../core/services/notification.service';
import { FormRulesService, FormFieldError } from '../../core/services/form-rules.service';
import { FormValidationService } from '../../core/services/form-validation.service';
import {
  Application,
  ApplicationStatus,
  APPLICATION_STATUS,
  APPLICATION_STATUS_LABELS,
  canEdit,
  getStatusLabel,
  getStatusColor,
} from '../../core/models/scientificPublishingFiles';
import { Category } from '../../core/models/category';
import { Prize } from '../../core/models/prize';
import {
  getComponentErrorMessage,
  isErrorPresentedGlobally,
} from '../../core/utils/error-presentation';
import { ServerFieldErrorState } from '../../core/utils/server-field-error-state';
import { statusTone } from '../../core/utils/status-tone';
import {
  applicationAwardOf,
  applicationCategoryIdOf,
  buildRefTitleMap,
} from '../../core/utils/award-scope';
import {
  AWARD_KIND_META,
  AwardKind,
  filterByKind,
  isApplicationAwardClosed,
} from '../../core/utils/award-kind';

interface StatCard {
  key: string;
  label: string;
  value: number;
  icon: string;
  color: 'gray' | 'green' | 'blue' | 'red' | 'orange' | 'yellow' | 'purple';
}

interface FilterOption {
  value: string;
  label: string;
}

type RoleArea = 'applicant' | 'judge';

@Component({
  selector: 'app-prize-my-applications',
  templateUrl: './my-applications.component.html',
  styleUrls: ['./my-applications.component.css'],
})
export class PrizeMyApplicationsComponent implements OnInit, OnDestroy {
  private readonly router = inject(Router);
  private readonly authService = inject(AuthService);
  private readonly spService = inject(ScientificPublishingService);
  private readonly confirmationService = inject(ConfirmationService);
  private readonly notificationService = inject(NotificationService);
  private readonly route = inject(ActivatedRoute);
  private readonly fb = inject(FormBuilder);
  private readonly categoryService = inject(CategoryService);
  private readonly prizeService = inject(PrizeService);
  private readonly formRules = inject(FormRulesService);
  private readonly formValidation = inject(FormValidationService);

  readonly roleArea: RoleArea = this.resolveRoleArea();
  readonly awardKind: AwardKind = 'scientific-publishing';
  readonly meta = AWARD_KIND_META['scientific-publishing'];

  applications: Application[] = [];
  filteredApplications: Application[] = [];

  isLoading = false;
  error = '';

  userId = '';

  /* -------------------- Delete (draft only) -------------------- */
  deletingId: string | null = null;
  actionError = '';

  /* -------------------- Filters -------------------- */
  searchTerm = '';
  selectedStatus = 'all';
  selectedAward = 'all';
  selectedCategory = 'all';

  statusOptions: FilterOption[] = [
    { value: 'all', label: 'جميع الحالات' },
    { value: APPLICATION_STATUS.DRAFT, label: APPLICATION_STATUS_LABELS.draft },
    { value: APPLICATION_STATUS.PENDING, label: APPLICATION_STATUS_LABELS.pending },
    { value: APPLICATION_STATUS.UNDER_REVIEW, label: APPLICATION_STATUS_LABELS.under_review },
    { value: APPLICATION_STATUS.EVALUATED, label: APPLICATION_STATUS_LABELS.evaluated },
    { value: APPLICATION_STATUS.GRIEVANCE, label: APPLICATION_STATUS_LABELS.grievance },
    {
      value: APPLICATION_STATUS.GRIEVANCE_EDITING,
      label: APPLICATION_STATUS_LABELS.grievance_editing,
    },
    { value: APPLICATION_STATUS.FINISHED, label: APPLICATION_STATUS_LABELS.finished },
  ];

  awardOptions: FilterOption[] = [{ value: 'all', label: 'جميع الجوائز' }];
  categoryOptions: FilterOption[] = [
    { value: 'all', label: 'جميع القطاعات' },
  ];

  /**
   * الـ backend ينفّذ `.populate("awardId")` من غير nested populate،
   * فـ `award.category` و`award.type` يبقيان ObjectId strings.
   * لعرض العناوين بشكل صحيح نحمّل القوائم ونبني خرائط الـ id → title.
   */
  private prizeTitleById = new Map<string, string>();
  private categoryTitleById = new Map<string, string>();

  stats: StatCard[] = [];

  /* ============================================================
     ✅ Grievance Modal State
  ============================================================ */
  showGrievanceModal = false;
  grievanceForm!: FormGroup;
  grievanceTarget: Application | null = null;
  savingGrievance = false;

  /** أخطاء الـbackend على الحقول */
  readonly grievanceServerErrors = new ServerFieldErrorState();

  private destroy$ = new Subject<void>();

  readonly getStatusLabel = getStatusLabel;
  readonly getStatusColor = getStatusColor;
  readonly statusTone = statusTone;

  constructor() {
    this.initGrievanceForm();
  }

  ngOnInit(): void {
    this.loadApplications();
    this.loadRefTitles();
  }

  /**
   * نحمّل الجوائز والقطاعات مرة واحدة لعرض عناوينها بدل الـ
   * ObjectId الخام الذي يرجعه `populate("awardId")` من غير nested populate.
   * فشل التحميل هنا لا يكسر الصفحة — ننتقل fallback إلى "جائزة"/"قطاع".
   */
  private loadRefTitles(): void {
    forkJoin({
      prizes: this.prizeService.getPrizes().pipe(
        catchError(() => of({ success: false, data: [] as Prize[] }))
      ),
      categories: this.categoryService.getCategories().pipe(
        catchError(() => of({ success: false, data: [] as Category[] }))
      ),
    })
      .pipe(takeUntil(this.destroy$))
      .subscribe(({ prizes, categories }) => {
        this.prizeTitleById = buildRefTitleMap(prizes?.data || []);
        this.categoryTitleById = buildRefTitleMap(categories?.data || []);
        // الطلبات ممكن تكون اتحمّلت الأول — نعيد بناء الفلاتر بالعناوين الجديدة.
        this.buildFilterOptions();
      });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  /* ============================================================
     Role resolution
  ============================================================ */
  private resolveRoleArea(): RoleArea {
    const area = this.route.snapshot.data['roleArea'];
    if (area === 'applicant' || area === 'judge') return area;

    const role = this.authService.getCurrentUser()?.role;
    return role === 'judge' ? 'judge' : 'applicant';
  }

  /* ============================================================
     استخراج ID
  ============================================================ */
  private extractId(value: any): string {
    if (!value) return '';
    if (typeof value === 'string') return value;
    return String(value._id || value.id || '');
  }

  /* ============================================================
     Load Applications
  ============================================================ */
  loadApplications(): void {
    this.isLoading = true;
    this.error = '';

    this.authService.currentUser$
      .pipe(
        filter((user) => !!user),
        take(1),
        switchMap((user) => {
          this.userId = String((user as any).id || (user as any)._id || '');

          if (!this.userId) {
            this.error = 'لم يتم التعرف على المستخدم';
            return of([] as Application[]);
          }

          return this.spService.getApplicationsByUserId(this.userId);
        }),
        catchError((err) => {
          this.error = getComponentErrorMessage(
            err,
            'حدث خطأ أثناء تحميل الطلبات'
          );
          return of([] as Application[]);
        }),
        takeUntil(this.destroy$)
      )
      .subscribe((apps: Application[]) => {
        this.isLoading = false;

        const allApps = apps || [];

        this.applications =
          this.roleArea === 'applicant'
            ? filterByKind(
                allApps.filter((app) => this.isScientificPublishingApp(app)),
                this.awardKind,
              )
            : allApps;

        this.buildFilterOptions();
        this.computeStats();
        this.applyFilters();
      });
  }

  private isScientificPublishingApp(app: Application): boolean {
    const awardId: any = (app as any).awardId;

    if (awardId && typeof awardId === 'object') {
      if (awardId.type) return true;
    }

    const award: any = (app as any).award;
    if (award && typeof award === 'object' && award.type) {
      return true;
    }

    const evalData = (app as any).internationalResearchEvaluation;
    if (Array.isArray(evalData) && evalData.length > 0) return true;

    return false;
  }

  /* ============================================================
     Build Filter Options
  ============================================================ */
  private buildFilterOptions(): void {
    const awardsMap = new Map<string, string>();
    const categoriesMap = new Map<string, string>();

    this.applications.forEach((app) => {
      const award: any = applicationAwardOf(app);

      if (award) {
        const id = this.extractId(award);
        // `awardId` معبّأ بالكامل من الباك → `award.title` متاح دائمًا.
        const title = award.title || award.name || 'جائزة';
        if (id && !awardsMap.has(id)) awardsMap.set(id, title);
      }

      const catId = applicationCategoryIdOf(app);
      if (catId && !categoriesMap.has(catId)) {
        categoriesMap.set(
          catId,
          this.categoryTitleById.get(catId) || 'قطاع'
        );
      }
    });

    this.awardOptions = [
      { value: 'all', label: 'جميع الجوائز' },
      ...Array.from(awardsMap, ([value, label]) => ({ value, label })),
    ];

    this.categoryOptions = [
      { value: 'all', label: 'جميع القطاعات' },
      ...Array.from(categoriesMap, ([value, label]) => ({ value, label })),
    ];
  }

  /* ============================================================
     Compute Stats
  ============================================================ */
  private computeStats(): void {
    const count = (status: string) =>
      this.applications.filter((a) => a.status === status).length;

    this.stats = [
      {
        key: 'total',
        label: 'إجمالي الطلبات',
        value: this.applications.length,
        icon: 'fa-solid fa-list-check',
        color: 'gray',
      },
      {
        key: APPLICATION_STATUS.DRAFT,
        label: APPLICATION_STATUS_LABELS.draft,
        value: count(APPLICATION_STATUS.DRAFT),
        icon: 'fa-regular fa-file-lines',
        color: 'gray',
      },
      {
        key: APPLICATION_STATUS.PENDING,
        label: APPLICATION_STATUS_LABELS.pending,
        value: count(APPLICATION_STATUS.PENDING),
        icon: 'fa-regular fa-clock',
        color: 'yellow',
      },
      {
        key: APPLICATION_STATUS.UNDER_REVIEW,
        label: APPLICATION_STATUS_LABELS.under_review,
        value: count(APPLICATION_STATUS.UNDER_REVIEW),
        icon: 'fa-regular fa-hourglass-half',
        color: 'blue',
      },
      {
        key: APPLICATION_STATUS.EVALUATED,
        label: APPLICATION_STATUS_LABELS.evaluated,
        value: count(APPLICATION_STATUS.EVALUATED),
        icon: 'fa-solid fa-star-half-alt',
        color: 'purple',
      },
      {
        key: APPLICATION_STATUS.GRIEVANCE,
        label: APPLICATION_STATUS_LABELS.grievance,
        value: count(APPLICATION_STATUS.GRIEVANCE),
        icon: 'fa-solid fa-gavel',
        color: 'orange',
      },
      {
        key: APPLICATION_STATUS.FINISHED,
        label: APPLICATION_STATUS_LABELS.finished,
        value: count(APPLICATION_STATUS.FINISHED),
        icon: 'fa-solid fa-circle-check',
        color: 'green',
      },
    ];
  }

  /* ============================================================
     Filters
  ============================================================ */
  applyFilters(): void {
    const term = this.searchTerm.trim().toLowerCase();

    this.filteredApplications = this.applications.filter((app) => {
      if (
        this.selectedStatus !== 'all' &&
        app.status !== this.selectedStatus
      ) {
        return false;
      }

      if (this.selectedAward !== 'all') {
        const appAwardId = this.extractId(app.awardId);
        if (appAwardId !== this.selectedAward) return false;
      }

      if (this.selectedCategory !== 'all') {
        const catId = applicationCategoryIdOf(app);
        if (catId !== this.selectedCategory) return false;
      }

      if (term) {
        const code = (app.referenceCode || '').toLowerCase();
        if (!code.includes(term)) return false;
      }

      return true;
    });
  }

  onSearchChange(): void {
    this.applyFilters();
  }

  onFilterChange(): void {
    this.applyFilters();
  }

  clearFilters(): void {
    this.searchTerm = '';
    this.selectedStatus = 'all';
    this.selectedAward = 'all';
    this.selectedCategory = 'all';
    this.applyFilters();
  }

  get hasActiveFilters(): boolean {
    return (
      !!this.searchTerm.trim() ||
      this.selectedStatus !== 'all' ||
      this.selectedAward !== 'all' ||
      this.selectedCategory !== 'all'
    );
  }

  /* ============================================================
     Actions
  ============================================================ */
  createNewApplication(): void {
    if (this.roleArea !== 'applicant') {
      this.router.navigate([`/${this.roleArea}/select-award`]);
      return;
    }
    this.router.navigateByUrl(this.meta.applicantNewRoute);
  }

  /** الجائزة مغلقة → عرض فقط حتى لو الطلب مسودة. */
  isAwardClosed(app: Application): boolean {
    return isApplicationAwardClosed(app);
  }

  openApplication(app: Application): void {
    if (!app._id) return;

    const closed = this.isAwardClosed(app);
    const editable = !closed && canEdit(app);

    if (this.roleArea === 'applicant' && !editable) {
      this.router.navigate([
        `/${this.roleArea}/scientific-publishing`,
        app._id,
        'details',
      ]);
      return;
    }

    this.router.navigate([
      `/${this.roleArea}/scientific-publishing`,
      app._id,
      'edit',
    ]);
  }

  retry(): void {
    this.loadApplications();
  }

  /* ============================================================
     Delete draft
  ============================================================ */
  canDelete(app: Application): boolean {
    return app?.status === APPLICATION_STATUS.DRAFT && !this.isAwardClosed(app);
  }

  async deleteApplication(app: Application): Promise<void> {
    if (!app._id || !this.canDelete(app) || this.deletingId) return;

    const confirmed = await this.confirmationService.confirm(
      'هل أنت متأكد من حذف هذه المسودة؟ سيُحذف الطلب بكل بياناته ومرفقاته ولا يمكن التراجع.',
      {
        title: 'حذف المسودة',
        confirmText: 'نعم، احذف',
        tone: 'danger',
      }
    );
    if (!confirmed) return;

    const id = app._id;
    this.actionError = '';
    this.deletingId = id;

    this.spService
      .deleteApplication(id)
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => (this.deletingId = null))
      )
      .subscribe({
        next: () => {
          this.applications = this.applications.filter((a) => a._id !== id);
          this.buildFilterOptions();
          this.computeStats();
          this.applyFilters();
        },
        error: (err) => {
          if (!isErrorPresentedGlobally(err)) {
            this.actionError = getComponentErrorMessage(
              err,
              'فشل حذف المسودة، حاول مرة أخرى'
            );
          }
        },
      });
  }

  /* ============================================================
     ✅ Grievance Modal
  ============================================================ */

  private initGrievanceForm(): void {
    this.grievanceForm = this.fb.group({
      // ✅ القيود من قواعد الباك
      reason: ['', this.formRules.validators('grievance', 'reason')],
    });
  }

  /** ✅ هل يمكن تقديم تظلم على هذا الطلب؟ */
  canSubmitGrievance(app: Application): boolean {
    if (!app || this.roleArea !== 'applicant') return false;

    // ✅ لا يمكن تقديم تظلم إذا كان الطلب لا يزال مسودة أو منتهيًا أو فيه تظلم بالفعل
    const blockedStatuses: ApplicationStatus[] = [
      APPLICATION_STATUS.DRAFT,
      APPLICATION_STATUS.FINISHED,
      APPLICATION_STATUS.GRIEVANCE,
    ];

    if (blockedStatuses.includes(app.status as ApplicationStatus)) {
      return false;
    }

    // إذا وُجد تظلم مقدم بالفعل على نفس الطلب
    if (app.grievanceAt || app.grievanceReason) return false;

    return true;
  }

  /** ✅ فتح المودال */
  openGrievanceModal(app: Application, event?: Event): void {
    if (event) event.stopPropagation();
    if (!this.canSubmitGrievance(app)) return;

    this.grievanceTarget = app;
    this.grievanceForm.reset({ reason: '' });
    this.grievanceServerErrors.clearAll();

    this.showGrievanceModal = true;
  }

/** ✅ إغلاق المودال */
closeGrievanceModal(force = false): void {
  if (this.savingGrievance && !force) return;

  this.showGrievanceModal = false;
  this.grievanceTarget = null;
  this.grievanceForm.reset({ reason: '' });
  this.grievanceServerErrors.clearAll();
}

  /** ✅ الحقل غير صحيح؟ */
  isGrievanceFieldInvalid(field: string): boolean {
    return !!this.grievanceFieldError(field);
  }

  /** ✅ رسالة الخطأ للحقل — من الباك */
  grievanceFieldError(field: string): string {
    const serverError = this.grievanceServerErrors.message(field);
    if (serverError) return serverError;

    const ctrl = this.grievanceForm.get(field);
    if (!ctrl || !ctrl.touched || !ctrl.errors) return '';

    for (const errorKey of Object.keys(ctrl.errors)) {
      const message = this.formRules.errorMessage(
        'grievance',
        field,
        errorKey,
        ctrl.errors[errorKey],
      );
      if (message) return message;
    }
    return '';
  }

  /** ✅ هينت الحقل — من الباك */
  grievanceFieldHint(field: string): string {
    return this.formRules.hint('grievance', field);
  }

  /** ملخص أخطاء التظلم (للـapp-error-summary). */
  grievanceSummaryErrors: FormFieldError[] = [];

  /** يركّز على حقل (من ملخص الأخطاء). */
  focusGrievanceField(key: string): void {
    this.formValidation.focusControl(key);
  }

  /** ✅ عند الكتابة في الحقل — امسح خطأ الـbackend */
  onGrievanceFieldInput(): void {
    this.grievanceServerErrors.clear('reason');
  }

  /** ✅ إرسال التظلم */
/** ✅ إرسال التظلم */
submitGrievance(): void {
  if (!this.grievanceTarget?._id || this.savingGrievance) return;

  this.grievanceForm.markAllAsTouched();

  if (this.grievanceForm.invalid) {
    this.grievanceSummaryErrors = this.formValidation.summaryFromForm(
      this.grievanceForm,
      'grievance',
    );
    this.formValidation.focusFirstInvalid(this.grievanceForm);
    return;
  }
  this.grievanceSummaryErrors = [];

  const reason = String(this.grievanceForm.value.reason || '').trim();
  if (!reason) {
    this.grievanceForm.get('reason')?.setErrors({ required: true });
    return;
  }

  this.savingGrievance = true;
  const appId = this.grievanceTarget._id;

  this.spService
    .submitGrievance(appId, reason)
    .pipe(
      takeUntil(this.destroy$),
      finalize(() => {
        this.savingGrievance = false;
      })
    )
    .subscribe({
      next: (updated: any) => {
        // ✅ اقفل المودال الأول
        this.closeGrievanceModal(true);

        // ✅ بعدين حدّث القائمة
        const updatedApp = updated?.application || updated;
        const idx = this.applications.findIndex((a) => a._id === appId);

        if (idx !== -1 && updatedApp) {
          this.applications[idx] = {
            ...this.applications[idx],
            ...updatedApp,
          };
        }

        this.computeStats();
        this.applyFilters();

        // ✅ الإشعار في الآخر
        this.notificationService.showSuccess(
          'تم تقديم التظلم بنجاح',
          'تم بنجاح'
        );
      },
      error: (err) => {
        // في حالة الخطأ: نتركه مفتوحًا ليراه المستخدم
        const banner = this.grievanceServerErrors.apply(
          err,
          'فشل تقديم التظلم'
        );
        this.notificationService.showError(banner, 'خطأ');
      },
    });
}

  /* ============================================================
     Helpers
  ============================================================ */
  formatDate(
    value: string | Date | null | undefined,
    fallback = '—'
  ): string {
    if (!value) return fallback;
    const d = new Date(value);
    if (isNaN(d.getTime())) return fallback;
    return d.toLocaleDateString('ar-EG', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  }

  getAwardTitle(app: Application): string {
    const award: any = (app as any).award || (app as any).awardId;
    if (!award || typeof award === 'string') return 'جائزة بدون اسم';
    return award.title || award.name || 'جائزة بدون اسم';
  }

  trackById(_: number, app: Application): string {
    return app._id || String(_);
  }

  getJournalsCount(app: Application): number {
    const evalData: any = app.internationalResearchEvaluation;
    if (Array.isArray(evalData)) return evalData.length;
    return evalData?.journals?.length || 0;
  }

  /** 📎 عدد المرفقات المرفوعة مع الطلب. */
  getAttachmentsCount(app: Application): number {
    return Array.isArray(app.attachments) ? app.attachments.length : 0;
  }

  getStatusReason(app: Application): string | null {
    const reason = (app as any)?.statusReason;
    return typeof reason === 'string' ? reason.trim() || null : null;
  }

  /* ============================================================
     Grievance helpers
  ============================================================ */
  hasGrievance(app: Application): boolean {
    return (
      app.status === APPLICATION_STATUS.GRIEVANCE ||
      !!app.grievanceAt ||
      !!this.getGrievanceReason(app)
    );
  }

  getGrievanceReason(app: Application): string | null {
    const reason = app?.grievanceReason;
    return typeof reason === 'string' ? reason.trim() || null : null;
  }

  getGrievanceStatusLabel(app: Application): string {
    const effective = (app.effectiveStatus ??
      app.status) as ApplicationStatus;
    return getStatusLabel(effective);
  }

  getGrievanceStatusColor(app: Application): string {
    const effective = (app.effectiveStatus ??
      app.status) as ApplicationStatus;
    return getStatusColor(effective);
  }

  getStatusBeforeGrievanceLabel(app: Application): string {
    return app.statusBeforeGrievance
      ? getStatusLabel(app.statusBeforeGrievance)
      : '—';
  }
}