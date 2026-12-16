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
import { Subject, takeUntil, finalize, of } from 'rxjs';
import { catchError } from 'rxjs/operators';

import { AuthService } from '../../core/services/auth.service';
import { SuperiorityService } from '../services/superiority.service';
import { NotificationService } from '../../core/services/notification.service';
import { ConfirmationService } from '../../core/services/confirmation.service';
import {
  SuperiorityApplication,
  SuperiorityStatus,
  SUPERIORITY_STATUS_LABELS,
  SUPERIORITY_STATUS_COLORS,
} from '../models/superiority.models';
import { getComponentErrorMessage } from '../../core/utils/error-presentation';
import { statusTone } from '../../core/utils/status-tone';
import {
  superiorityDetailsRoute,
  superiorityEditRoute,
  SuperiorityRoleArea,
} from '../utils/superiority-routes';
import {
  AwardKind,
  filterByKind,
  isApplicationAwardClosed,
} from '../../core/utils/award-kind';

/**
 * «طلباتي» — قطاع العلوم فقط.
 * طلبات القطاع الإنساني لها صفحتها المستقلة
 * `/applicant/superiority-human-applications`.
 */
@Component({
  selector: 'app-superiority-my-applications',
  templateUrl: './superiority-my-applications.component.html',
  styleUrls: ['./superiority-my-applications.component.css',
    '../../shared/styles/my-applications-design.css',
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SuperiorityMyApplicationsComponent implements OnInit, OnDestroy {
  private readonly router = inject(Router);
  private readonly applicantNotesStore = inject(ApplicantNotesStore);
  private readonly route = inject(ActivatedRoute);
  private readonly authService = inject(AuthService);
  private readonly service = inject(SuperiorityService);
  private readonly notificationService = inject(NotificationService);
  private readonly confirmationService = inject(ConfirmationService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly destroy$ = new Subject<void>();

  readonly roleArea: SuperiorityRoleArea =
    this.route.snapshot.data['roleArea'] === 'judge' ? 'judge' : 'applicant';

  readonly awardKind: AwardKind = 'superiority-science';

  applications: SuperiorityApplication[] = [];
  filteredApplications: SuperiorityApplication[] = [];
  loading = false;
  error: string | null = null;

  searchControl = new FormControl('');
  selectedStatus: SuperiorityStatus | 'all' = 'all';

  readonly statusOptions: Array<{
    value: SuperiorityStatus | 'all';
    label: string;
  }> = [
    { value: 'all', label: 'جميع الحالات' },
    { value: 'draft', label: SUPERIORITY_STATUS_LABELS.draft },
    { value: 'pending', label: SUPERIORITY_STATUS_LABELS.pending },
    { value: 'under_review', label: SUPERIORITY_STATUS_LABELS.under_review },
    { value: 'evaluated', label: SUPERIORITY_STATUS_LABELS.evaluated },
    { value: 'finished', label: SUPERIORITY_STATUS_LABELS.finished },
  ];

  currentPage = 1;
  readonly pageSize = 10;
  totalPages = 0;

  deletingId: string | null = null;
  actionError: string | null = null;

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

  getStatusLabel(status: SuperiorityStatus): string {
    return SUPERIORITY_STATUS_LABELS[status] ?? status;
  }

  getStatusColor(status: SuperiorityStatus): string {
    return SUPERIORITY_STATUS_COLORS[status] ?? 'gray';
  }

  getAppStatusLabel(app: SuperiorityApplication): string {
    return this.getStatusLabel(app.status);
  }

  getAppStatusColor(app: SuperiorityApplication): string {
    return this.getStatusColor(app.status);
  }

  readonly statusTone = statusTone;

  sortBy = 'newest';

  readonly sortOptions: Array<{ value: string; label: string }> = [
    { value: 'newest', label: 'الأحدث' },
    { value: 'oldest', label: 'الأقدم' },
  ];

  readonly quickFilters: Array<{ value: string; label: string }> = [
    { value: 'all', label: 'الكل' },
    { value: 'draft', label: 'مسودة' },
    { value: 'pending', label: 'قيد الانتظار' },
    { value: 'under_review', label: 'قيد المراجعة' },
    { value: 'evaluated', label: 'تم التقييم' },
    { value: 'finished', label: 'مُنجز' },
  ];

  selectQuickFilter(value: string): void {
    this.selectedStatus = value as any;
    this.onStatusChange();
  }

  statusCount(value: string): number {
    return this.applications.filter((app) => value === 'all' || app.status === value).length;
  }

  onSortChange(): void {
    this.applyFilters();
    const dir = this.sortBy === 'oldest' ? 1 : -1;
    this.filteredApplications = [...this.filteredApplications].sort(
      (a, b) => dir * (new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()),
    );
    this.cdr.markForCheck();
  }

  onPageChange(page: number): void {
    if (page < 1 || page > this.totalPages) return;
    this.currentPage = page;
    this.cdr.markForCheck();
  }

  constructor() {
    this.searchControl.valueChanges.subscribe(() => this.applyFilters());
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

  loadApplications(): void {
    const userId = this.currentUserId;
    if (!userId) {
      this.error = 'لم يتم التعرف على المستخدم الحالي';
      this.loading = false;
      return;
    }

    this.loading = true;
    this.error = null;
    this.actionError = null;

    this.service
      .getApplicationsByUserId(userId)
      .pipe(
        takeUntil(this.destroy$),
        catchError((err) => {
          this.error = getComponentErrorMessage(
            err,
            'فشل تحميل طلباتي',
          );
          return of([] as SuperiorityApplication[]);
        }),
        finalize(() => {
          this.loading = false;
          this.cdr.markForCheck();
        }),
      )
      .subscribe((apps) => {
        this.applications = filterByKind(apps || [], this.awardKind)
          .slice()
          .sort((a, b) => this.toTime(b.createdAt) - this.toTime(a.createdAt));
        this.applyFilters();
        this.cdr.markForCheck();
      });
  }

  private toTime(value?: string | null): number {
    if (!value) return 0;
    const t = new Date(value).getTime();
    return isNaN(t) ? 0 : t;
  }

  applyFilters(): void {
    const term = (this.searchControl.value || '').trim().toLowerCase();

    this.filteredApplications = this.applications.filter((app) => {
      if (this.selectedStatus !== 'all' && app.status !== this.selectedStatus) {
        return false;
      }

      if (term) {
        const code = (app.referenceCode || '').toLowerCase();
        const awardTitle =
          typeof app.awardId === 'object' && app.awardId
            ? (app.awardId.title || '')
            : '';
        if (!code.includes(term) && !awardTitle.includes(term)) {
          return false;
        }
      }

      return true;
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
  }

  clearFilters(): void {
    this.searchControl.setValue('');
    this.selectedStatus = 'all';
    this.currentPage = 1;
    this.applyFilters();
  }

  get paginatedApplications(): SuperiorityApplication[] {
    const start = (this.currentPage - 1) * this.pageSize;
    return this.filteredApplications.slice(start, start + this.pageSize);
  }

  get hasActiveFilters(): boolean {
    return (
      !!this.searchControl.value?.trim() || this.selectedStatus !== 'all'
    );
  }

  /** الجائزة مغلقة → عرض فقط حتى لو الطلب مسودة. */
  isAwardClosed(app: SuperiorityApplication): boolean {
    return isApplicationAwardClosed(app);
  }

  /** تعديل المعلّق للمتقدم — نفس وجهة المسودة (صفحة التعديل) ونفس تعطيل إغلاق الجائزة. */
  editApplication(app: SuperiorityApplication): void {
    if (!app._id || this.isAwardClosed(app)) return;
    this.router.navigateByUrl(superiorityEditRoute(this.roleArea, app._id));
  }

  viewApplication(app: SuperiorityApplication): void {
    if (!app._id) return;
    if (app.status === 'draft' && !this.isAwardClosed(app)) {
      this.router.navigateByUrl(superiorityEditRoute(this.roleArea, app._id));
      return;
    }
    this.router.navigateByUrl(
      superiorityDetailsRoute(this.roleArea, app._id),
    );
  }

  createNewApplication(): void {
    this.router.navigate([`/${this.roleArea}/select-award`]);
  }

  canDelete(app: SuperiorityApplication): boolean {
    return app.status === 'draft' && !this.isAwardClosed(app);
  }

  async deleteApplication(app: SuperiorityApplication): Promise<void> {
    if (!app._id || !this.canDelete(app) || this.deletingId) return;

    const confirmed = await this.confirmationService.confirm(
      'هل أنت متأكد من حذف هذا الطلب المسودة؟ سيُحذف الطلب بكل بياناته ومرفّقاته ولا يمكن التراجع عن ذلك.',
      {
        title: 'حذف مسودة طلب التفوق',
        confirmText: 'نعم، احذف',
        cancelText: 'إلغاء',
        tone: 'danger',
      },
    );
    if (!confirmed) return;

    const id = app._id;
    this.actionError = null;
    this.deletingId = id;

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
          this.applications = this.applications.filter((a) => a._id !== id);
          this.applyFilters();
          this.notificationService.showSuccess(
            'تم حذف طلب التفوق بنجاح',
            'تم بنجاح',
          );
        },
        error: (err) => {
          this.actionError = getComponentErrorMessage(
            err,
            'فشل حذف طلب التفوق، حاول مرة أخرى',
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

  /** تقدّم التحكيم: عدد المحكّمين اللي أنهوا تقييمهم من الإجمالي. */
  getJudgingProgress(app: SuperiorityApplication): string {
    const progress = app.judgeProgress || [];
    if (!progress.length) return '';
    const finished = progress.filter((p) => p.status === 'finished').length;
    return `${finished}/${progress.length}`;
  }

  getResearchesCount(app: SuperiorityApplication): number {
    return Array.isArray(app.internationalResearchEvaluation)
      ? app.internationalResearchEvaluation.length
      : 0;
  }

  trackById(_: number, app: SuperiorityApplication): string {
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

  getAwardTitle(app: SuperiorityApplication): string {
    const award = (app.awardId as any) || (app as any).award;
    if (!award || typeof award === 'string') return 'جائزة بدون اسم';
    return award.title || award.name || 'جائزة بدون اسم';
  }

  /** 📚 عدد الأبحاث المسجّلة في الطلب. */
  getResearchCount(app: SuperiorityApplication): number {
    return Array.isArray(app.internationalResearchEvaluation)
      ? app.internationalResearchEvaluation.length
      : 0;
  }

  formatDate(value: string | null, fallback = '—'): string {
    if (!value) return fallback;
    const d = new Date(value);
    if (isNaN(d.getTime())) return fallback;
    return d.toLocaleDateString('ar-EG', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  }
}
