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
  debounceTime,
  distinctUntilChanged,
  of,
  forkJoin,
} from 'rxjs';
import { catchError } from 'rxjs/operators';

import { AuthService } from '../../core/services/auth.service';
import { HumanAppreciationService } from '../services/appreciation-human.service';
import { NotificationService } from '../../core/services/notification.service';
import { ConfirmationService } from '../../core/services/confirmation.service';
import { NotificationToggleService } from '../../core/services/notification-toggle.service';
// import { PwaInstallService } from '../../core/services/pwa-install.service'; // PWA مُعطّل
import { AwardService } from '../../core/services/award.service';
import {
  HumanAppreciationApplication,
  HumanAppreciationStatus,
  HUMAN_STATUS_LABELS,
} from '../models/appreciation-human.models';
import { getComponentErrorMessage } from '../../core/utils/error-presentation';
import {
  humanDetailsRoute,
  humanEditRoute,
  humanNewRoute,
  HumanRoleArea,
} from '../utils/appreciation-human-routes';
import {
  AWARD_KIND_META,
  AwardKind,
  awardKindOfApplication,
  filterByKind,
  isApplicationAwardClosed,
} from '../../core/utils/award-kind';
import { getEffectiveAwardStatus } from '../../core/utils/award-status';

interface Notice {
  tone: 'amber' | 'amber-soft' | 'neutral';
  icon: string;
  text: string;
}

@Component({
  selector: 'app-appreciation-human-my-applications',
  templateUrl: './appreciation-human-my-applications.component.html',
  styleUrls: ['./appreciation-human-my-applications.component.css',
    '../../shared/styles/my-applications-design.css',
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HumanAppreciationMyApplicationsComponent implements OnInit, OnDestroy {
  private readonly router = inject(Router);
  private readonly applicantNotesStore = inject(ApplicantNotesStore);
  private readonly route = inject(ActivatedRoute);
  private readonly authService = inject(AuthService);
  private readonly service = inject(HumanAppreciationService);
  private readonly notificationService = inject(NotificationService);
  private readonly confirmationService = inject(ConfirmationService);
  private readonly notificationToggle = inject(NotificationToggleService);
  // private readonly pwaInstall = inject(PwaInstallService); // PWA مُعطّل
  private readonly awardService = inject(AwardService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly destroy$ = new Subject<void>();

  readonly roleArea: HumanRoleArea =
    this.route.snapshot.data['roleArea'] === 'judge' ? 'judge' : 'applicant';

  readonly awardKind: AwardKind = 'appreciation-human';
  readonly meta = AWARD_KIND_META['appreciation-human'];

  applications: HumanAppreciationApplication[] = [];
  filteredApplications: HumanAppreciationApplication[] = [];
  loading = false;
  error: string | null = null;

  searchControl = new FormControl('');
  selectedStatus: HumanAppreciationStatus | 'all' = 'all';
  sortBy: 'newest' | 'oldest' | 'status' = 'newest';

  readonly statusOptions: Array<{
    value: HumanAppreciationStatus | 'all';
    label: string;
  }> = [
    { value: 'all', label: 'جميع الحالات' },
    { value: 'draft', label: HUMAN_STATUS_LABELS.draft },
    { value: 'pending', label: HUMAN_STATUS_LABELS.pending },
    { value: 'under_review', label: HUMAN_STATUS_LABELS.under_review },
    { value: 'evaluated', label: HUMAN_STATUS_LABELS.evaluated },
    { value: 'finished', label: HUMAN_STATUS_LABELS.finished },
  ];

  readonly sortOptions: Array<{
    value: 'newest' | 'oldest' | 'status';
    label: string;
  }> = [
    { value: 'newest', label: 'الترتيب: الأحدث أولاً' },
    { value: 'oldest', label: 'الترتيب: الأقدم أولاً' },
    { value: 'status', label: 'الترتيب: حسب الحالة' },
  ];

  readonly quickFilters: Array<{
    value: 'all' | HumanAppreciationStatus;
    label: string;
  }> = [
    { value: 'all', label: 'الكل' },
    { value: 'draft', label: 'مسودة' },
    { value: 'under_review', label: 'قيد المراجعة' },
    { value: 'pending', label: 'معلّق' },
  ];

  currentPage = 1;
  readonly pageSize = 10;
  totalPages = 0;

  deletingId: string | null = null;
  navigatingId: string | null = null;
  loggingOut = false;
  installing = false;
  hasOpenAward = true;

  pwaAvailable = false;
  notificationsSupported = false;
  notificationsEnabled = false;
  notificationsToggling = false;

  readonly todayLabel = new Date().toLocaleDateString('ar-EG-u-nu-latn', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  get userName(): string {
    const name = this.authService.getCurrentUser()?.fullName?.trim() || 'اسم المستخدم';
    return /^(د|أ\.?\s*د)\b/.test(name) ? name : `د / ${name}`;
  }

  constructor() {
    this.searchControl.valueChanges
      .pipe(debounceTime(300), distinctUntilChanged(), takeUntil(this.destroy$))
      .subscribe(() => {
        this.currentPage = 1;
        this.applyFilters();
        this.cdr.markForCheck();
      });

    this.notificationToggle.notificationsEnabled$
      .pipe(takeUntil(this.destroy$))
      .subscribe((enabled) => {
        this.notificationsEnabled = enabled;
        this.cdr.markForCheck();
      });
    this.notificationToggle.isToggling$
      .pipe(takeUntil(this.destroy$))
      .subscribe((toggling) => {
        this.notificationsToggling = toggling;
        this.cdr.markForCheck();
      });
    this.notificationsSupported = this.notificationToggle.notificationsSupported;

//     this.pwaInstall.available$
//       .pipe(takeUntil(this.destroy$))
//       .subscribe((available) => {
//         this.pwaAvailable = available;
//         this.cdr.markForCheck();
//       });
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

  /* --------------------------- Top bar --------------------------- */

  async toggleDeviceNotifications(): Promise<void> {
    if (this.notificationsToggling) return;
    const enabled = await this.notificationToggle.toggle();
    this.cdr.markForCheck();
    if (enabled) {
      this.notificationService.showSuccess(
        'تم تفعيل إشعارات الجهاز بنجاح، وستصلكم تنبيهات التحكيم الجديدة.',
        'تم التفعيل',
      );
    } else {
      this.notificationService.showWarning(
        'لم يتم تفعيل إشعارات الجهاز — يُرجى التأكد من إذن الإشعارات في المتصفح.',
        'لم يتم التفعيل',
      );
    }
  }

  async installApp(): Promise<void> {
    // PWA مُعطّل: طريقة التثبيت الأصلية محفوظة كتعليقات بالأسفل.
    // const outcome = await this.pwaInstall.install();
    // if (outcome === 'accepted') { this.notificationService.showSuccess('تم تثبيت التطبيق بنجاح.', 'تم بنجاح'); }
    return;
  }

  logout(): void {
    if (this.loggingOut) return;
    this.loggingOut = true;
    this.cdr.markForCheck();
    this.authService.logout().subscribe({
      next: () => {
        this.loggingOut = false;
        this.cdr.markForCheck();
      },
      error: () => {
        this.loggingOut = false;
        this.cdr.markForCheck();
      },
    });
  }

  /* --------------------------- Data --------------------------- */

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

    // الطلبات + حالة باب التقديم كتلة واحدة: زر الإنشاء يعتمد على hasOpenAward
    // فلا يُرفع التحميل إلا بعد وصول الاثنين (كانا تحميلين منفصلين).
    forkJoin({
      apps: this.service.getApplicationsByUserId(userId).pipe(
        catchError((err) => {
          this.error = getComponentErrorMessage(
            err,
            'فشل تحميل طلباتي',
          );
          return of([] as HumanAppreciationApplication[]);
        }),
      ),
      awardsRes: this.awardService
        .getAwards()
        .pipe(catchError(() => of({ success: true, message: '', data: [] }))),
    })
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.loading = false;
          this.cdr.markForCheck();
        }),
      )
      .subscribe(({ apps, awardsRes }) => {
        const awards = awardsRes?.data || [];
        this.hasOpenAward = awards.some(
          (award) =>
            awardKindOfApplication({ awardId: award }) === this.awardKind &&
            getEffectiveAwardStatus(award) === 'open',
        );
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
          (statusOrder[a.status] ?? 9) - (statusOrder[b.status] ?? 9) ||
          this.toTime(b.createdAt) - this.toTime(a.createdAt)
        );
      }
      const diff = this.toTime(b.createdAt) - this.toTime(a.createdAt);
      return this.sortBy === 'oldest' ? -diff : diff;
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

  onSortChange(): void {
    this.currentPage = 1;
    this.applyFilters();
  }

  selectQuickFilter(value: 'all' | HumanAppreciationStatus): void {
    this.selectedStatus = value;
    this.onStatusChange();
  }

  statusCount(value: 'all' | HumanAppreciationStatus): number {
    return value === 'all'
      ? this.applications.length
      : this.applications.filter((a) => a.status === value).length;
  }

  clearFilters(): void {
    this.searchControl.setValue('', { emitEvent: false });
    this.selectedStatus = 'all';
    this.sortBy = 'newest';
    this.currentPage = 1;
    this.applyFilters();
    this.cdr.markForCheck();
  }

  get paginatedApplications(): HumanAppreciationApplication[] {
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

  get rangeStart(): number {
    return this.filteredApplications.length === 0
      ? 0
      : (this.currentPage - 1) * this.pageSize + 1;
  }

  get rangeEnd(): number {
    return Math.min(this.currentPage * this.pageSize, this.filteredApplications.length);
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

  /* --------------------------- Status / notices --------------------------- */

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

  getStatusLabel(status: HumanAppreciationStatus): string {
    return HUMAN_STATUS_LABELS[status] ?? status;
  }

  isAwardClosed(app: HumanAppreciationApplication): boolean {
    return isApplicationAwardClosed(app);
  }

  /** هل تم تحكيم الطلب بالفعل؟ */
  isApplicationJudged(app: HumanAppreciationApplication): boolean {
    if (app.finalAvgScore != null) return true;
    return (app.judgeProgress || []).some((p) =>
      /finish|complete|submitted|evaluated|done/i.test(String(p?.status || '')),
    );
  }

  noticeFor(app: HumanAppreciationApplication): Notice | null {
    if (app.status === 'draft') {
      return this.isAwardClosed(app)
        ? {
            tone: 'amber',
            icon: 'fa-lock',
            text: 'مسودة — باب التقديم للجائزة مغلق حاليًا',
          }
        : null;
    }
    if (app.status === 'under_review') {
      return {
        tone: 'neutral',
        icon: 'fa-clock',
        text: 'الطلب قيد المراجعة لدى السادة المحكّمين.',
      };
    }
    if (app.status === 'pending') {
      if (this.isAwardClosed(app)) {
        return {
          tone: 'amber-soft',
          icon: 'fa-triangle-exclamation',
          text:'لا يمكن التعديل: باب التقديم مغلق حالياً',
        };
      }
      if (this.isApplicationJudged(app)) {
        return {
          tone: 'amber-soft',
          icon: 'fa-circle-info',
          text: 'لا يمكن تعديل الطلب لأنه تم تحكيمه.',
        };
      }
      return {
        tone: 'amber-soft',
        icon: 'fa-triangle-exclamation',
        text: 'الطلب لم يُحكَّم بعد، ويمكنكم تعديله ما دام باب التقديم للجائزة مفتوحاً.',
      };
    }
    return {
      tone: 'neutral',
      icon: 'fa-circle-check',
      text: 'تم إنهاء التقييم — يمكنكم الاطلاع على تفاصيل الطلب.',
    };
  }

  /* --------------------------- Actions --------------------------- */

  canContinueDraft(app: HumanAppreciationApplication): boolean {
    return app.status === 'draft' && !this.isAwardClosed(app);
  }

  canEditPending(app: HumanAppreciationApplication): boolean {
    return (
      app.status === 'pending' &&
      !this.isApplicationJudged(app) &&
      !this.isAwardClosed(app)
    );
  }

  editTooltip(app: HumanAppreciationApplication): string {
    if (this.canEditPending(app)) return 'تعديل الطلب';
    if (this.isApplicationJudged(app)) return 'لا يمكن تعديل الطلب لأنه تم تحكيمه.';
    return 'لا يمكن تعديل الطلب لأن باب التقديم للجائزة مغلق حالياً.';
  }

  private navigate(url: string, app?: HumanAppreciationApplication): void {
    if (this.navigatingId) return;
    if (app) this.navigatingId = app._id;
    this.cdr.markForCheck();
    void this.router.navigateByUrl(url).finally(() => {
      this.navigatingId = null;
      this.cdr.markForCheck();
    });
  }

  continueDraft(app: HumanAppreciationApplication): void {
    if (!app._id || !this.canContinueDraft(app)) return;
    this.navigate(humanEditRoute(this.roleArea, app._id), app);
  }

  editApplication(app: HumanAppreciationApplication): void {
    if (!app._id || !this.canEditPending(app)) return;
    this.navigate(humanEditRoute(this.roleArea, app._id), app);
  }

  viewDetails(app: HumanAppreciationApplication): void {
    if (!app._id) return;
    this.navigate(humanDetailsRoute(this.roleArea, app._id), app);
  }

  createNewApplication(): void {
    if (!this.hasOpenAward) return;
    if (this.roleArea !== 'applicant') {
      this.navigate(`/${this.roleArea}/select-award`);
      return;
    }
    this.navigate(humanNewRoute(this.roleArea));
  }

  canDelete(app: HumanAppreciationApplication): boolean {
    return app.status === 'draft' && !this.isAwardClosed(app);
  }

  async deleteApplication(app: HumanAppreciationApplication): Promise<void> {
    if (!app._id || !this.canDelete(app) || this.deletingId) return;

    const confirmed = await this.confirmationService.confirm(
      'هل ترغبون في حذف هذه المسودة؟ لا يمكن التراجع عن هذا الإجراء.',
      {
        title: 'حذف مسودة الطلب',
        confirmText: 'نعم،احذف',
        cancelText: 'إلغاء',
        tone: 'danger',
      },
    );
    if (!confirmed) return;

    const id = app._id;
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
          this.applications = this.applications.filter((a) => a._id !== id);
          this.applyFilters();
          this.notificationService.showSuccess(
            'تم حذف المسودة بنجاح.',
            'تم بنجاح',
          );
        },
        error: (err) => {
          this.notificationService.showError(
            getComponentErrorMessage(err, 'تعذّر حذف المسودة، يُرجى المحاولة مرة أخرى.'),
            'تعذّر حذف المسودة',
          );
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
  getJudgingProgress(app: HumanAppreciationApplication): string {
    const progress = app.judgeProgress || [];
    if (!progress.length) return '';
    const finished = progress.filter((p) => p.status === 'finished').length;
    return `${finished}/${progress.length}`;
  }

  getResearchesCount(app: HumanAppreciationApplication): number {
    return Array.isArray(app.internationalResearchEvaluation)
      ? app.internationalResearchEvaluation.length
      : 0;
  }

  trackById(_: number, app: HumanAppreciationApplication): string {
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

  getAwardTitle(app: HumanAppreciationApplication): string {
    const award = (app.awardId as any) || (app as any).award;
    if (!award || typeof award === 'string') return 'جائزة بدون اسم';
    return award.title || award.name || 'جائزة بدون اسم';
  }

  formatDate(value: string | null, fallback = '—'): string {
    if (!value) return fallback;
    const d = new Date(value);
    if (isNaN(d.getTime())) return fallback;
    return d.toLocaleDateString('ar-EG-u-nu-latn', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  }
}
