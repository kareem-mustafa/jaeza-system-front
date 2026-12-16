
import {
  Component,
  OnInit,
  OnDestroy,
  inject,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
} from '@angular/core';
import { ApplicantNotesStore } from '../../shared/ui/applicant-notes/applicant-notes.store';
import { SearchableSelectOption } from '../../shared/ui/searchable-select/searchable-select.component';
import { ExcStatCard } from '../../exceptions/shared/exc-stat-cards.component';
import { Router, ActivatedRoute } from '@angular/router';
import { FormControl } from '@angular/forms';
import {
  Subject,
  takeUntil,
  finalize,
  of,
  debounceTime,
  distinctUntilChanged,
} from 'rxjs';
import { catchError } from 'rxjs/operators';

import { AuthService } from '../../core/services/auth.service';
import { AppreciationService } from '../services/appreciation.service';
import { NotificationService } from '../../core/services/notification.service';
import { ConfirmationService } from '../../core/services/confirmation.service';
import {
  AppreciationApplication,
  AppreciationStatus,
  APPRECIATION_STATUS_LABELS,
  APPRECIATION_STATUS_COLORS,
} from '../models/appreciation.models';
import { getComponentErrorMessage } from '../../core/utils/error-presentation';
import { statusTone } from '../../core/utils/status-tone';
import {
  appreciationDetailsRoute,
  appreciationEditRoute,
  AppreciationRoleArea,
} from '../utils/appreciation-routes';
import {
  AwardKind,
  filterByKind,
  isApplicationAwardClosed,
} from '../../core/utils/award-kind';

type ApplicationSort = 'newest' | 'oldest' | 'status';
type QuickFilterStatus = 'all' | AppreciationStatus;

@Component({
  selector: 'app-appreciation-my-applications',
  templateUrl: './appreciation-my-applications.component.html',
  styleUrls: ['./appreciation-my-applications.component.css',
    '../../shared/styles/my-applications-design.css',
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppreciationMyApplicationsComponent implements OnInit, OnDestroy {
  private readonly router = inject(Router);
  private readonly applicantNotesStore = inject(ApplicantNotesStore);
  private readonly route = inject(ActivatedRoute);
  private readonly authService = inject(AuthService);
  private readonly service = inject(AppreciationService);
  private readonly notificationService = inject(NotificationService);
  private readonly confirmationService = inject(ConfirmationService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly destroy$ = new Subject<void>();

  readonly roleArea: AppreciationRoleArea =
    this.route.snapshot.data['roleArea'] === 'judge' ? 'judge' : 'applicant';

  readonly awardKind: AwardKind = 'appreciation-science';

  applications: AppreciationApplication[] = [];
  filteredApplications: AppreciationApplication[] = [];

  loading = false;
  error: string | null = null;

  searchControl = new FormControl('');
  selectedStatus: AppreciationStatus | 'all' = 'all';
  sortBy: ApplicationSort = 'newest';

  readonly statusOptions: Array<{
    value: AppreciationStatus | 'all';
    label: string;
  }> = [
    { value: 'all', label: 'جميع الحالات' },
    { value: 'draft', label: 'مسودة' },
    { value: 'pending', label: 'معلّق' },
    { value: 'under_review', label: 'قيد المراجعة' },
    { value: 'evaluated', label: 'تم التقييم' },
    { value: 'finished', label: 'مُنجز' },
  ];

  readonly sortOptions: Array<{
    value: ApplicationSort;
    label: string;
  }> = [
    { value: 'newest', label: 'الترتيب: الأحدث أولاً' },
    { value: 'oldest', label: 'الترتيب: الأقدم أولاً' },
    { value: 'status', label: 'الترتيب: حسب الحالة' },
  ];

  readonly quickFilters: Array<{
    value: QuickFilterStatus;
    label: string;
  }> = [
    { value: 'all', label: 'الكل' },
    { value: 'draft', label: 'مسودة' },
    { value: 'under_review', label: 'قيد المراجعة' },
    { value: 'pending', label: 'معلّق' },
    { value: 'evaluated', label: 'تم التقييم' },
    { value: 'finished', label: 'مُنجز' },
  ];

  currentPage = 1;
  readonly pageSize = 10;
  totalPages = 0;

  deletingId: string | null = null;
  actionError: string | null = null;

  readonly statusTone = statusTone;

  constructor() {
    this.searchControl.valueChanges
      .pipe(
        debounceTime(300),
        distinctUntilChanged(),
        takeUntil(this.destroy$),
      )
      .subscribe(() => {
        this.currentPage = 1;
        this.applyFilters();
        this.cdr.markForCheck();
      });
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

    this.loadApplications();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private get currentUserId(): string | null {
    return this.authService.getUserId();
  }

  /* --------------------------- Data --------------------------- */

  loadApplications(): void {
    const userId = this.currentUserId;

    if (!userId) {
      this.error = 'لم يتم التعرف على المستخدم الحالي';
      this.loading = false;
      this.cdr.markForCheck();
      return;
    }

    this.loading = true;
    this.error = null;
    this.actionError = null;
    this.cdr.markForCheck();

    this.service
      .getApplicationsByUserId(userId)
      .pipe(
        takeUntil(this.destroy$),
        catchError((err) => {
          this.error = getComponentErrorMessage(
            err,
            'فشل تحميل طلباتي',
          );
          return of([] as AppreciationApplication[]);
        }),
        finalize(() => {
          this.loading = false;
          this.cdr.markForCheck();
        }),
      )
      .subscribe((apps) => {
        this.applications = filterByKind(apps || [], this.awardKind).slice();

        this.currentPage = 1;
        this.applyFilters();
        this.cdr.markForCheck();
      });
  }

  private toTime(value?: string | null): number {
    if (!value) return 0;

    const time = new Date(value).getTime();
    return Number.isNaN(time) ? 0 : time;
  }

  /* --------------------------- Filtering / Sorting --------------------------- */

  applyFilters(): void {
    const term = (this.searchControl.value || '').trim().toLowerCase();

    const matches = this.applications.filter((app) => {
      if (this.selectedStatus !== 'all' && app.status !== this.selectedStatus) {
        return false;
      }

      if (!term) return true;

      const code = (app.referenceCode || '').toLowerCase();

      const awardTitle =
        typeof app.awardId === 'object' && app.awardId
          ? (app.awardId.title || '').toLowerCase()
          : '';

      return code.includes(term) || awardTitle.includes(term);
    });

    const statusOrder: Record<string, number> = {
      pending: 0,
      under_review: 1,
      draft: 2,
      evaluated: 3,
      accepted: 4,
      rejected: 5,
    };

    this.filteredApplications = matches.sort((a, b) => {
      if (this.sortBy === 'status') {
        return (
          (statusOrder[a.status] ?? 99) - (statusOrder[b.status] ?? 99) ||
          this.toTime(b.createdAt) - this.toTime(a.createdAt)
        );
      }

      const dateDifference =
        this.toTime(b.createdAt) - this.toTime(a.createdAt);

      return this.sortBy === 'oldest' ? -dateDifference : dateDifference;
    });

    this.totalPages = Math.max(
      1,
      Math.ceil(this.filteredApplications.length / this.pageSize),
    );

    if (this.currentPage > this.totalPages) {
      this.currentPage = this.totalPages;
    }
  }

  onStatusChange(): void {
    this.currentPage = 1;
    this.applyFilters();
    this.cdr.markForCheck();
  }

  onSortChange(): void {
    this.currentPage = 1;
    this.applyFilters();
    this.cdr.markForCheck();
  }

  selectQuickFilter(value: QuickFilterStatus): void {
    this.selectedStatus = value;
    this.onStatusChange();
  }

  /**
   * أعداد الحالات محسوبة من جميع الطلبات المحمّلة،
   * حتى لا تتغير الأرقام عند استخدام البحث أو التصفية.
   */
  statusCount(value: QuickFilterStatus): number {
    if (value === 'all') {
      return this.applications.length;
    }

    return this.applications.filter((app) => app.status === value).length;
  }

  clearFilters(): void {
    this.searchControl.setValue('', { emitEvent: false });
    this.selectedStatus = 'all';
    this.sortBy = 'newest';
    this.currentPage = 1;

    this.applyFilters();
    this.cdr.markForCheck();
  }

  get paginatedApplications(): AppreciationApplication[] {
    const start = (this.currentPage - 1) * this.pageSize;
    return this.filteredApplications.slice(start, start + this.pageSize);
  }

  get hasActiveFilters(): boolean {
    return (
      !!this.searchControl.value?.trim() ||
      this.selectedStatus !== 'all' ||
      this.sortBy !== 'newest'
    );
  }

  onPageChange(page: number): void {
    if (page < 1 || page > this.totalPages || page === this.currentPage) {
      return;
    }

    this.currentPage = page;
    this.cdr.markForCheck();
  }

  /* --------------------------- Status --------------------------- */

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

  getStatusLabel(status: AppreciationStatus): string {
    return APPRECIATION_STATUS_LABELS[status] ?? status;
  }

  getStatusColor(status: AppreciationStatus): string {
    return APPRECIATION_STATUS_COLORS[status] ?? 'gray';
  }

  getAppStatusLabel(app: AppreciationApplication): string {
    return this.getStatusLabel(app.status);
  }

  getAppStatusColor(app: AppreciationApplication): string {
    return this.getStatusColor(app.status);
  }

  /** الجائزة مغلقة → عرض فقط حتى لو الطلب مسودة. */
  isAwardClosed(app: AppreciationApplication): boolean {
    return isApplicationAwardClosed(app);
  }

  /* --------------------------- Actions --------------------------- */

  /** تعديل المعلّق للمتقدم — نفس وجهة المسودة (صفحة التعديل) ونفس تعطيل إغلاق الجائزة. */
  editApplication(app: AppreciationApplication): void {
    if (!app._id || this.isAwardClosed(app)) return;
    this.router.navigateByUrl(appreciationEditRoute(this.roleArea, app._id));
  }

  viewApplication(app: AppreciationApplication): void {
    if (!app._id) return;

    if (app.status === 'draft' && !this.isAwardClosed(app)) {
      this.router.navigateByUrl(
        appreciationEditRoute(this.roleArea, app._id),
      );
      return;
    }

    this.router.navigateByUrl(
      appreciationDetailsRoute(this.roleArea, app._id),
    );
  }

  createNewApplication(): void {
    this.router.navigate([`/${this.roleArea}/select-award`]);
  }

  canDelete(app: AppreciationApplication): boolean {
    return app.status === 'draft' && !this.isAwardClosed(app);
  }

  async deleteApplication(app: AppreciationApplication): Promise<void> {
    if (!app._id || !this.canDelete(app) || this.deletingId) return;

    const confirmed = await this.confirmationService.confirm(
      'هل أنت متأكد من حذف هذا الطلب المسودة؟ سيُحذف الطلب بكل بياناته ومرفّقاته ولا يمكن التراجع عن ذلك.',
      {
        title: 'حذف مسودة الطلب',
        confirmText: 'نعم، احذف',
        cancelText: 'إلغاء',
        tone: 'danger',
      },
    );

    if (!confirmed) return;

    const id = app._id;

    this.actionError = null;
    this.deletingId = id;
    this.cdr.markForCheck();

    this.service
      .deleteApplication(id)
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.deletingId = null;
          this.cdr.markForCheck();
        }),
      )
      .subscribe({
        next: () => {
          this.applications = this.applications.filter(
            (application) => application._id !== id,
          );

          this.applyFilters();

          this.notificationService.showSuccess(
            'تم حذف الطلب بنجاح',
            'تم بنجاح',
          );

          this.cdr.markForCheck();
        },
        error: (err) => {
          this.actionError = getComponentErrorMessage(
            err,
            'فشل حذف الطلب، حاول مرة أخرى',
          );

          this.cdr.markForCheck();
        },
      });
  }

  /* ───────── خيارات القوائم المنسدلة وكروت الإحصاء (نفس نمط القوائم المعتمد) ───────── */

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

  /* --------------------------- Helpers --------------------------- */

  /** تقدّم التحكيم: عدد المحكّمين اللي أنهوا تقييمهم من الإجمالي. */
  getJudgingProgress(app: AppreciationApplication): string {
    const progress = app.judgeProgress || [];
    if (!progress.length) return '';
    const finished = progress.filter((p) => p.status === 'finished').length;
    return `${finished}/${progress.length}`;
  }

  getWorksCount(app: AppreciationApplication): number {
    return app.scientificActivity?.publishedWorks?.length || 0;
  }

  trackById(_: number, app: AppreciationApplication): string {
    return app._id || String(_);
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

  getAwardTitle(app: AppreciationApplication): string {
    const award = (app.awardId as any) || (app as any).award;

    if (!award || typeof award === 'string') {
      return 'جائزة بدون اسم';
    }

    return award.title || award.name || 'جائزة بدون اسم';
  }

  formatDate(value: string | null, fallback = '—'): string {
    if (!value) return fallback;

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return fallback;
    }

    return date.toLocaleDateString('ar-EG', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  }
}
