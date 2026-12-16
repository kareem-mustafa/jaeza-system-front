// my-applications.component.ts — مشترك بين Applicant و Judge (roleArea من route data)
import { Component, OnInit, OnDestroy, inject, ChangeDetectorRef } from '@angular/core';
import { ApplicantNotesStore } from '../../shared/ui/applicant-notes/applicant-notes.store';
import { SearchableSelectOption } from '../../shared/ui/searchable-select/searchable-select.component';
import { ExcStatCard } from '../../exceptions/shared/exc-stat-cards.component';
import { ActivatedRoute, Router } from '@angular/router';
import { FormBuilder, FormGroup, FormControl } from '@angular/forms';
import { Subject, of, forkJoin } from 'rxjs';
import {
  switchMap,
  catchError,
  filter,
  take,
  takeUntil,
  finalize,
  debounceTime,
  distinctUntilChanged,
} from 'rxjs/operators';

import { AuthService } from '../../core/services/auth.service';
import { settled } from '../../core/utils/load-all-users';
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

interface Notice {
  tone: 'amber' | 'amber-soft' | 'neutral';
  icon: string;
  text: string;
}

@Component({
  selector: 'app-prize-my-applications',
  templateUrl: './my-applications.component.html',
  styleUrls: ['./my-applications.component.css',
    '../../shared/styles/my-applications-design.css',
  ],
})
export class PrizeMyApplicationsComponent implements OnInit, OnDestroy {
  private readonly router = inject(Router);
  private readonly applicantNotesStore = inject(ApplicantNotesStore);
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
  private readonly cdr = inject(ChangeDetectorRef);

  readonly roleArea: RoleArea = this.resolveRoleArea();
  readonly awardKind: AwardKind = 'scientific-publishing';
  readonly meta = AWARD_KIND_META['scientific-publishing'];
  readonly canEdit = canEdit;

  applications: Application[] = [];
  filteredApplications: Application[] = [];

  isLoading = false;
  error = '';

  userId = '';

  /* -------------------- Delete (draft only) -------------------- */
  deletingId: string | null = null;
  actionError = '';

  /* -------------------- Filters -------------------- */
  searchControl = new FormControl('');
  searchTerm = '';
  selectedStatus = 'all';
  selectedAward = 'all';
  selectedCategory = 'all';
  sortBy: 'newest' | 'oldest' | 'status' = 'newest';

  readonly statusOptions: FilterOption[] = [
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

  readonly sortOptions = [
    { value: 'newest', label: 'الترتيب: الأحدث أولاً' },
    { value: 'oldest', label: 'الترتيب: الأقدم أولاً' },
    { value: 'status', label: 'الترتيب: حسب الحالة' },
  ];

  readonly quickFilters = [
    { value: 'all', label: 'الكل' },
    { value: APPLICATION_STATUS.DRAFT, label: 'مسودة' },
    { value: APPLICATION_STATUS.PENDING, label: 'قيد الانتظار' },
    { value: APPLICATION_STATUS.UNDER_REVIEW, label: 'قيد التحكيم' },
    { value: APPLICATION_STATUS.EVALUATED, label: 'تم التحكيم' },
    { value: APPLICATION_STATUS.GRIEVANCE, label: 'تظلم' },
    { value: APPLICATION_STATUS.FINISHED, label: 'مكتمل' },
  ];

  awardOptions: FilterOption[] = [{ value: 'all', label: 'جميع الجوائز' }];
  categoryOptions: FilterOption[] = [
    { value: 'all', label: 'جميع القطاعات' },
  ];

  currentPage = 1;
  readonly pageSize = 10;
  totalPages = 0;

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

  /* -------- كارت الدور (المتقدم): ملاحظة بوب-أب + بيانات موسومة -------- */

  /** الطلب المفتوحة ملاحظته حاليًا — ملاحظة واحدة في كل مرة. */
  openNoteId: string | null = null;

  isNoteOpen(app: any): boolean {
    return !!app?._id && this.openNoteId === app._id;
  }

  toggleNote(app: any, event?: Event): void {
    event?.stopPropagation();
    this.openNoteId = this.isNoteOpen(app) ? null : app._id || null;
  }

  /** آخر موعد للتعديل من تاريخ نهاية الجائزة إن كان مضمّنًا في بيانات الطلب. */
  getEditDeadline(app: any): string {
    const award: any = (app as any)?.awardId || (app as any)?.award;
    if (!award || typeof award === 'string') return '';
    return award.endDate ? this.formatDate(award.endDate) : '';
  }

  /** الخطوة الجاية للطلب حسب حالته — تُعرض كبيان على الكارت. */
  getNextStep(app: any): string {
    switch (app?.status) {
      case 'draft':
        return 'استكمال الطلب وتقديمه';
      case 'pending':
        return 'انتظار تعيين المحكّمين';
      case 'under_review':
        return 'قيد التحكيم';
      case 'evaluated':
        return 'بانتظار اعتماد النتيجة';
      case 'grievance':
      case 'grievance_editing':
        return 'قيد نظر التظلم';
      case 'finished':
        return 'اكتمل الطلب';
      default:
        return this.getStatusLabel(app?.status);
    }
  }

  readonly getStatusLabel = getStatusLabel;
  readonly getStatusColor = getStatusColor;
  readonly statusTone = statusTone;

  constructor() {
    this.initGrievanceForm();
  }

  ngOnInit(): void {
    this.applicantNotesStore.ensureFresh();
    this.applicantNotesStore.notes$
      .pipe(takeUntil(this.destroy$))
      .subscribe((notes) => {
        this.notedAppIds = new Set(
          notes.map((n: any) => String(n?.application || n?.targetId || '')).filter(Boolean),
        );
        this.cdr.markForCheck();
      });

    this.searchControl.valueChanges
      .pipe(debounceTime(300), distinctUntilChanged(), takeUntil(this.destroy$))
      .subscribe((val) => {
        this.searchTerm = val || '';
        this.currentPage = 1;
        this.applyFilters();
        this.cdr.markForCheck();
      });

    this.loadApplications();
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

    // الطلبات + عناوين الجوائز/القطاعات كتلة واحدة — بطاقات الطلبات تعرض
    // العناوين من الخريطتين فلا تظهر بمعرّفات خام ثم تقفز (كانتا تحميلين منفصلين)
    const apps$ = this.authService.currentUser$.pipe(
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
    );

    forkJoin({
      apps: apps$,
      prizes: settled(this.prizeService.getPrizes(), null),
      categories: settled(this.categoryService.getCategories(), null),
    })
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.isLoading = false;
          this.cdr.markForCheck();
        })
      )
      .subscribe(({ apps, prizes, categories }) => {
        this.prizeTitleById = buildRefTitleMap(prizes?.data || []);
        this.categoryTitleById = buildRefTitleMap(categories?.data || []);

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
        this.cdr.markForCheck();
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
     Filters & Pagination
  ============================================================ */
  applyFilters(): void {
    const term = (this.searchControl.value || this.searchTerm || '').trim().toLowerCase();

    const matches = this.applications.filter((app) => {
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
        const awardTitle = this.getAwardTitle(app).toLowerCase();
        if (!code.includes(term) && !awardTitle.includes(term)) return false;
      }

      return true;
    });

    const statusOrder: Record<string, number> = {
      pending: 0,
      under_review: 1,
      draft: 2,
      evaluated: 3,
      grievance: 4,
      grievance_editing: 5,
      finished: 6,
    };

    const toTime = (v?: string | null) => (v ? new Date(v).getTime() || 0 : 0);

    this.filteredApplications = matches.sort((a, b) => {
      if (this.sortBy === 'status') {
        return (
          (statusOrder[a.status] ?? 9) - (statusOrder[b.status] ?? 9) ||
          toTime(b.createdAt) - toTime(a.createdAt)
        );
      }
      const diff = toTime(b.createdAt) - toTime(a.createdAt);
      return this.sortBy === 'oldest' ? -diff : diff;
    });

    this.totalPages = Math.max(
      1,
      Math.ceil(this.filteredApplications.length / this.pageSize)
    );
    if (this.currentPage > this.totalPages) {
      this.currentPage = this.totalPages;
    }
  }

  onSearchChange(): void {
    this.currentPage = 1;
    this.applyFilters();
  }

  onFilterChange(): void {
    this.currentPage = 1;
    this.applyFilters();
  }

  onStatusChange(): void {
    this.currentPage = 1;
    this.applyFilters();
  }

  onSortChange(): void {
    this.currentPage = 1;
    this.applyFilters();
  }

  selectQuickFilter(status: string): void {
    this.selectedStatus = status;
    this.onStatusChange();
  }

  statusCount(status: string): number {
    return status === 'all'
      ? this.applications.length
      : this.applications.filter((a) => a.status === status).length;
  }

  clearFilters(): void {
    this.searchControl.setValue('', { emitEvent: false });
    this.searchTerm = '';
    this.selectedStatus = 'all';
    this.selectedAward = 'all';
    this.selectedCategory = 'all';
    this.sortBy = 'newest';
    this.currentPage = 1;
    this.applyFilters();
    this.cdr.markForCheck();
  }

  get hasActiveFilters(): boolean {
    return (
      !!(this.searchControl.value || this.searchTerm)?.trim() ||
      this.selectedStatus !== 'all' ||
      this.selectedAward !== 'all' ||
      this.selectedCategory !== 'all' ||
      this.sortBy !== 'newest'
    );
  }

  get paginatedApplications(): Application[] {
    const start = (this.currentPage - 1) * this.pageSize;
    return this.filteredApplications.slice(start, start + this.pageSize);
  }

  get rangeStart(): number {
    return this.filteredApplications.length === 0
      ? 0
      : (this.currentPage - 1) * this.pageSize + 1;
  }

  get rangeEnd(): number {
    return Math.min(
      this.currentPage * this.pageSize,
      this.filteredApplications.length
    );
  }

  get visiblePages(): number[] {
    const pages: number[] = [];
    const from = Math.max(1, this.currentPage - 2);
    const to = Math.min(this.totalPages, this.currentPage + 2);
    for (let i = from; i <= to; i++) pages.push(i);
    return pages;
  }

  goToPage(page: number): void {
    if (page < 1 || page > this.totalPages || page === this.currentPage) return;
    this.currentPage = page;
    this.cdr.markForCheck();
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
      this.viewDetails(app);
      return;
    }

    this.router.navigate([
      `/${this.roleArea}/scientific-publishing`,
      app._id,
      'edit',
    ]);
  }

  viewDetails(app: Application): void {
    if (!app._id) return;
    this.router.navigate([
      `/${this.roleArea}/scientific-publishing`,
      app._id,
      'details',
    ]);
  }

  noticeFor(app: Application): Notice | null {
    if (app.status === APPLICATION_STATUS.DRAFT) {
      return this.isAwardClosed(app)
        ? {
            tone: 'amber',
            icon: 'fa-lock',
            text: 'مسودة — باب التقديم للجائزة مغلق حاليًا',
          }
        : null;
    }
    if (this.getStatusReason(app)) {
      return {
        tone: 'neutral',
        icon: 'fa-circle-info',
        text: `سبب تغيير الحالة: ${this.getStatusReason(app)}`,
      };
    }
    if (this.hasGrievance(app)) {
      const gReason = this.getGrievanceReason(app);
      return {
        tone: 'amber',
        icon: 'fa-gavel',
        text: gReason ? `تظلم: ${gReason}` : 'تم تقديم تظلم على نتيجة هذا الطلب',
      };
    }
    if (app.status === APPLICATION_STATUS.UNDER_REVIEW) {
      return {
        tone: 'neutral',
        icon: 'fa-clock',
        text: 'الطلب قيد المراجعة والتحكيم لدى السادة المحكّمين.',
      };
    }
    return null;
  }

  /* ───────── خيارات القوائم المنسدلة وكروت الإحصاء (نفس نمط القوائم المعتمد) ───────── */

  get categorySelectOptions(): SearchableSelectOption[] {
    return this.categoryOptions
      .filter((o) => o.value !== 'all')
      .map((o) => ({ value: String(o.value), label: o.label }));
  }

  get awardSelectOptions(): SearchableSelectOption[] {
    return this.awardOptions
      .filter((o) => o.value !== 'all')
      .map((o) => ({ value: String(o.value), label: o.label }));
  }

  onCategorySelectChange(values: string[]): void {
    this.selectedCategory = values[0] || 'all';
    this.onFilterChange();
  }

  onAwardSelectChange(values: string[]): void {
    this.selectedAward = values[0] || 'all';
    this.onFilterChange();
  }

  get statusSelectOptions(): SearchableSelectOption[] {
    return this.statusOptions
      .filter((o) => o.value !== 'all')
      .map((o) => ({ value: String(o.value), label: o.label }));
  }

  get sortSelectOptions(): SearchableSelectOption[] {
    return this.sortOptions.map((o) => ({ value: String(o.value), label: o.label }));
  }

  onStatusSelectChange(values: string[]): void {
    this.selectedStatus = (values[0] || 'all') as typeof this.selectedStatus;
    this.onStatusChange();
  }

  onSortSelectChange(values: string[]): void {
    this.sortBy = (values[0] || 'newest') as typeof this.sortBy;
    this.onSortChange();
  }

  get statCards(): ExcStatCard[] {
    const total = this.applications.length;
    const card = (
      label: string,
      status: 'draft' | 'pending' | 'under_review' | 'evaluated',
      icon: string,
    ): ExcStatCard => ({
      label,
      value: this.statusCount(status),
      icon,
      unit: `من ${total}`,
    });
    return [
      { label: 'إجمالي الطلبات', value: total, icon: 'fa-layer-group', percent: 100, unit: 'طلبًا', foot: 'كل الطلبات — 100%' },
      card('مسودة', 'draft', 'fa-file'),
      card('معلّق', 'pending', 'fa-hourglass-half'),
      card('قيد المراجعة', 'under_review', 'fa-magnifying-glass'),
      card('تم التقييم', 'evaluated', 'fa-clipboard-check'),
    ];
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
        finalize(() => {
          this.deletingId = null;
          this.cdr.markForCheck();
        })
      )
      .subscribe({
        next: () => {
          this.applications = this.applications.filter((a) => a._id !== id);
          this.buildFilterOptions();
          this.computeStats();
          this.applyFilters();
          this.cdr.markForCheck();
        },
        error: (err) => {
          if (!isErrorPresentedGlobally(err)) {
            this.actionError = getComponentErrorMessage(
              err,
              'فشل حذف المسودة، حاول مرة أخرى'
            );
            this.cdr.markForCheck();
          }
        },
      });
  }

  /* ============================================================
     ✅ Grievance Modal
  ============================================================ */

  private initGrievanceForm(): void {
    this.grievanceForm = this.fb.group({
      reason: ['', this.formRules.validators('grievance', 'reason')],
    });
  }

  canSubmitGrievance(app: Application): boolean {
    if (!app || this.roleArea !== 'applicant') return false;

    const blockedStatuses: ApplicationStatus[] = [
      APPLICATION_STATUS.DRAFT,
      APPLICATION_STATUS.FINISHED,
      APPLICATION_STATUS.GRIEVANCE,
    ];

    if (blockedStatuses.includes(app.status as ApplicationStatus)) {
      return false;
    }

    if (app.grievanceAt || app.grievanceReason) return false;

    return true;
  }

  openGrievanceModal(app: Application, event?: Event): void {
    if (event) event.stopPropagation();
    if (!this.canSubmitGrievance(app)) return;

    this.grievanceTarget = app;
    this.grievanceForm.reset({ reason: '' });
    this.grievanceServerErrors.clearAll();

    this.showGrievanceModal = true;
    this.cdr.markForCheck();
  }

  closeGrievanceModal(force = false): void {
    if (this.savingGrievance && !force) return;

    this.showGrievanceModal = false;
    this.grievanceTarget = null;
    this.grievanceForm.reset({ reason: '' });
    this.grievanceServerErrors.clearAll();
    this.cdr.markForCheck();
  }

  isGrievanceFieldInvalid(field: string): boolean {
    return !!this.grievanceFieldError(field);
  }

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

  grievanceFieldHint(field: string): string {
    return this.formRules.hint('grievance', field);
  }

  grievanceSummaryErrors: FormFieldError[] = [];

  focusGrievanceField(key: string): void {
    this.formValidation.focusControl(key);
  }

  onGrievanceFieldInput(): void {
    this.grievanceServerErrors.clear('reason');
  }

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
          this.cdr.markForCheck();
        })
      )
      .subscribe({
        next: (updated: any) => {
          this.closeGrievanceModal(true);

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

          this.notificationService.showSuccess(
            'تم تقديم التظلم بنجاح',
            'تم بنجاح'
          );
          this.cdr.markForCheck();
        },
        error: (err) => {
          const banner = this.grievanceServerErrors.apply(
            err,
            'فشل تقديم التظلم'
          );
          this.notificationService.showError(banner, 'خطأ');
          this.cdr.markForCheck();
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

  /** الكلية والقسم والدرجة العلمية للمتقدّم — بنفس بيانات كروت الإدارة والمحكّم. */
  /* -------- ملاحظة الإدارة على الكارت (نفس كارت المشرف: زرار + بوب-أب) -------- */

  private notedAppIds = new Set<string>();

  hasCardNote(app: any): boolean {
    return !!app?._id && this.notedAppIds.has(app._id);
  }

  getCardNotes(app: any): any[] {
    return this.applicantNotesStore.notesFor(app?._id);
  }

    /** ملاحظات الكارت الموحّد: نصوص جاهزة العرض بصيغة تواريخ هذا الأب كما هي. */
  getCardNotesForCard(app: any): { author: string; dateLabel: string | null; body: string }[] {
    return this.getCardNotes(app).map((note: any) => ({
      author: this.getCardNoteAuthor(note),
      dateLabel: note?.createdAt ? this.formatDate(note.createdAt) : null,
      body: note?.body ?? '',
    }));
  }

  getCardNoteAuthor(note: any): string {
    return note?.createdBy?.fullName || note?.createdBy?.email || '';
  }

  getApplicantAffiliation(app: any): string {
    const applicant: any = (app as any)?.applicantId || (app as any)?.applicant;
    if (!applicant || typeof applicant === 'string') return '';
    const fmt = (v: any): string =>
      !v ? '' : typeof v === 'string' ? v : v.title || v.name || '';
    return [fmt(applicant.college), fmt(applicant.department), fmt(applicant.scientificDegree) || fmt(applicant.degree)]
      .filter(Boolean)
      .join(' — ');
  }

  getAwardTitle(app: Application): string {
    const award: any = (app as any).award || (app as any).awardId;
    if (!award || typeof award === 'string') return 'جائزة مساهمة تكاليف النشر العلمي';
    return award.title || award.name || 'جائزة مساهمة تكاليف النشر العلمي';
  }

  trackById(_: number, app: Application): string {
    return app._id || String(_);
  }

  getJournalsCount(app: Application): number {
    const evalData: any = app.internationalResearchEvaluation;
    if (Array.isArray(evalData)) return evalData.length;
    return evalData?.journals?.length || 0;
  }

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
