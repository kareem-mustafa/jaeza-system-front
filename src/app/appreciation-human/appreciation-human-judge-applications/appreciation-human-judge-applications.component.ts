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
import { Router } from '@angular/router';
import { FormControl } from '@angular/forms';
import {
  Subject,
  takeUntil,
  finalize,
  debounceTime,
  distinctUntilChanged,
  of,
  combineLatest,
} from 'rxjs';
import { catchError } from 'rxjs/operators';

import { HumanAppreciationService } from '../services/appreciation-human.service';
import { NotificationService } from '../../core/services/notification.service';
import { ConfirmationService } from '../../core/services/confirmation.service';
import { AuthService } from '../../core/services/auth.service';
import { NotificationToggleService } from '../../core/services/notification-toggle.service';
import { SelectedPrizeService } from '../../core/services/selected-prize.service';
import {
  HumanAppreciationApplication,
  HumanApplicant,
  HumanAppreciationStatus,
  HUMAN_STATUS_LABELS,
} from '../models/appreciation-human.models';
import { getComponentErrorMessage } from '../../core/utils/error-presentation';
import {
  humanDetailsRoute,
  humanEvaluationRoute,
} from '../utils/appreciation-human-routes';

@Component({
  selector: 'app-appreciation-human-judge-applications',
  templateUrl: './appreciation-human-judge-applications.component.html',
  styleUrls: ['./appreciation-human-judge-applications.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HumanAppreciationJudgeApplicationsComponent implements OnInit, OnDestroy {
  private readonly router = inject(Router);
  private readonly applicantNotesStore = inject(ApplicantNotesStore);
  private readonly service = inject(HumanAppreciationService);
  private readonly notificationService = inject(NotificationService);
  private readonly confirmationService = inject(ConfirmationService);
  private readonly authService = inject(AuthService);
  private readonly notificationToggle = inject(NotificationToggleService);
  private readonly selectedPrizeService = inject(SelectedPrizeService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly destroy$ = new Subject<void>();

  /** الجائزة والقطاع المختاران — للعرض في ترويسة الصفحة (زي الصفحة الرئيسية). */
  selectedPrize: any = null;
  selectedSector: any = null;

  /** اسم المحكّم الحالي لشريط الترحيب. */
  get judgeName(): string {
    const user = this.authService.getCurrentUser();
    return user?.fullName  || 'محكّم';
  }

  /** تاريخ اليوم بأرقام غربية — مثال: 19 نوفمبر 2026. */
  readonly todayLabel = new Date().toLocaleDateString('ar-EG-u-nu-latn', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  get notificationsSupported(): boolean {
    return this.notificationToggle.notificationsSupported;
  }

  get notificationsEnabled(): boolean {
    return this.notificationToggle.notificationsEnabled;
  }

  get notificationsToggling(): boolean {
    return this.notificationToggle.isToggling;
  }

  /** تفعيل/إيقاف إشعارات الجهاز عبر مسار الإشعارات الحالي. */
  async toggleDeviceNotifications(): Promise<void> {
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

  /** تسجيل الخروج: إنهاء الجلسة والتحويل إلى صفحة الدخول (يديره AuthService). */
  loggingOut = false;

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

  /** الخطوة الجاية للطلب حسب حالته — تُعرض كبيان على الكارت. */
  getNextStep(app: any): string {
    switch (app?.status) {
      case 'draft':
        return 'استكمال الطلب وتقديمه';
      case 'pending':
        return 'بانتظار بدء التحكيم';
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

  readonly getStatusLabel = (status: HumanAppreciationStatus): string =>
    HUMAN_STATUS_LABELS[status];

  // List
  applications: HumanAppreciationApplication[] = [];
  filteredApplications: HumanAppreciationApplication[] = [];
  paginatedApplications: HumanAppreciationApplication[] = [];
  loading = false;
  error: string | null = null;
  updatingStatusId: string | null = null;

  // Filters
  searchControl = new FormControl('');
  selectedStatus: HumanAppreciationStatus | 'all' = 'all';
  /** 🏆 فلتر الجائزة: 'all' أو _id الجائزة */
  prizeFilter = 'all';
  /** الجوائز الموجودة فعلاً في الطلبات المسندة (بدون تكرار) */
  availablePrizes: Array<{ _id: string; title: string }> = [];

  readonly statusOptions: Array<{
    value: HumanAppreciationStatus | 'all';
    label: string;
  }> = [
    { value: 'all', label: 'جميع الحالات' },
    { value: 'pending', label: HUMAN_STATUS_LABELS.pending },
    { value: 'under_review', label: HUMAN_STATUS_LABELS.under_review },
    { value: 'evaluated', label: HUMAN_STATUS_LABELS.evaluated },
    { value: 'finished', label: HUMAN_STATUS_LABELS.finished },
  ];

  // Pagination
  currentPage = 1;
  readonly pageSize = 10;
  totalPages = 0;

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

    this.setupSearchListener();
    this.setupSelectedPrizeListener();
    this.loadApplications();
  }

  /** مزامنة الجائزة والقطاع المختارين للعرض في الترويسة (زي الصفحة الرئيسية). */
  private setupSelectedPrizeListener(): void {
    combineLatest([
      this.selectedPrizeService.selectedPrize$,
      this.selectedPrizeService.selectedSector$,
    ])
      .pipe(takeUntil(this.destroy$))
      .subscribe(([prize, sector]: [any, any]) => {
        this.selectedPrize = prize;
        this.selectedSector = sector;
        this.cdr.markForCheck();
      });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  loadApplications(): void {
    this.loading = true;
    this.error = null;
    this.cdr.markForCheck();

    this.service
      .getApplicationsByJudge()
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.loading = false;
          this.cdr.markForCheck();
        }),
        catchError((err) => {
          this.error = getComponentErrorMessage(
            err,
            'فشل تحميل الطلبات المسندة إليك',
          );
          this.notificationService.showError(this.error, this.error);
          this.applications = [];
          this.filteredApplications = [];
          this.paginatedApplications = [];
          this.availablePrizes = [];
          return of([] as HumanAppreciationApplication[]);
        }),
      )
      .subscribe((apps) => {
        this.applications = apps || [];
        this.buildPrizeOptions();
        this.applyFilters();
      });
  }

  refresh(): void {
    this.loadApplications();
  }

  retry(): void {
    this.loadApplications();
  }

  private setupSearchListener(): void {
    this.searchControl.valueChanges
      .pipe(debounceTime(300), distinctUntilChanged(), takeUntil(this.destroy$))
      .subscribe(() => this.applyFilters());
  }

  /** يستخرج قائمة الجوائز من الطلبات نفسها (يجب أن تكون الجائزة populated ولها عنوان). */
  private buildPrizeOptions(): void {
    const seen = new Map<string, string>();

    for (const app of this.applications) {
      const award: any = app.awardId;
      if (!award || typeof award === 'string') continue;
      if (award._id && award.title && !seen.has(award._id)) {
        seen.set(award._id, award.title);
      }
    }

    this.availablePrizes = Array.from(seen, ([_id, title]) => ({ _id, title }));

    // لو الجائزة المختارة مبقتش موجودة بعد التحديث، نرجع لـ "الكل"
    if (
      this.prizeFilter !== 'all' &&
      !seen.has(this.prizeFilter)
    ) {
      this.prizeFilter = 'all';
    }
  }

  private getAwardId(app: HumanAppreciationApplication): string | null {
    const award: any = app.awardId;
    if (!award) return null;
    if (typeof award === 'string') return award;
    return award._id || null;
  }

  applyFilters(): void {
    const term = (this.searchControl.value || '').trim().toLowerCase();

    this.filteredApplications = this.applications.filter((app) => {
      if (this.selectedStatus !== 'all' && app.status !== this.selectedStatus) {
        return false;
      }
      if (this.prizeFilter !== 'all' && this.getAwardId(app) !== this.prizeFilter) {
        return false;
      }
      return !term || this.buildSearchText(app).includes(term);
    });

    this.currentPage = 1;
    this.updatePagination();
    this.cdr.markForCheck();
  }

  private buildSearchText(app: HumanAppreciationApplication): string {
    const applicant = this.getApplicantObj(app);
    const researches = this.getResearches(app);

    return [
      app.referenceCode,
      this.getAwardTitle(app),
      applicant?.fullName,
      applicant?.email,
      applicant?.NID,
      applicant?.phoneNumber,
      ...researches.map((r: any) => r?.researchTitle),
      ...researches.map((r: any) => r?.journalTitle),
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
  }

  onStatusChange(): void {
    this.applyFilters();
  }

  onPrizeChange(): void {
    this.applyFilters();
  }

  clearFilters(): void {
    this.searchControl.setValue('', { emitEvent: false });
    this.selectedStatus = 'all';
    this.prizeFilter = 'all';
    this.applyFilters();
  }

  get hasActiveFilters(): boolean {
    return (
      !!this.searchControl.value?.trim() ||
      this.selectedStatus !== 'all' ||
      this.prizeFilter !== 'all'
    );
  }

  updatePagination(): void {
    this.totalPages = Math.ceil(this.filteredApplications.length / this.pageSize);
    this.currentPage = Math.min(this.currentPage, Math.max(1, this.totalPages));

    const start = (this.currentPage - 1) * this.pageSize;
    this.paginatedApplications = this.filteredApplications.slice(
      start,
      start + this.pageSize,
    );
  }

  goToPage(page: number): void {
    if (page < 1 || page > this.totalPages || page === this.currentPage) return;
    this.currentPage = page;
    this.updatePagination();
    this.cdr.markForCheck();
  }

  get stats(): {
    total: number;
    pending: number;
    underReview: number;
    evaluated: number;
  } {
    const count = (status: HumanAppreciationStatus) =>
      this.applications.filter((a) => a.status === status).length;

    return {
      total: this.applications.length,
      pending: count('pending'),
      underReview: count('under_review'),
      evaluated: count('evaluated'),
    };
  }
  /** كروت الإحصاء بنفس ترتيب وشكل قسم 4.6 (الإجمالي أولًا يمين ثم الحالات بالدورة). */
  get statCards(): ExcStatCard[] {
    const s = this.stats;
    const cards: ExcStatCard[] = [
      { label: 'إجمالي الطلبات', value: s.total, icon: 'fa-layer-group', percent: 100, unit: 'طلبًا', foot: 'كل الطلبات — 100%' },
    ];
    cards.push({ label: 'معلّق', value: s.pending, icon: 'fa-hourglass-half', unit: `من ${s.total}` });
    cards.push({ label: 'قيد المراجعة', value: s.underReview, icon: 'fa-magnifying-glass', unit: `من ${s.total}` });
    cards.push({ label: 'تم التقييم', value: s.evaluated, icon: 'fa-clipboard-check', unit: `من ${s.total}` });
    return cards;
  }

  get statusSelectOptions(): SearchableSelectOption[] {
    return this.statusOptions
      .filter((o) => o.value !== 'all')
      .map((o) => ({ value: String(o.value), label: o.label }));
  }

  get prizeSelectOptions(): SearchableSelectOption[] {
    return this.availablePrizes.map((p) => ({ value: p._id, label: p.title }));
  }

  onStatusSelectChange(values: string[]): void {
    this.selectedStatus = (values[0] || 'all') as typeof this.selectedStatus;
    this.onStatusChange();
  }

  onPrizeSelectChange(values: string[]): void {
    this.selectedPrize = values[0] || 'all';
    this.onPrizeChange();
  }

  private getApplicantObj(app: HumanAppreciationApplication): HumanApplicant | null {
    const applicantId = app.applicantId;
    if (applicantId && typeof applicantId === 'object') return applicantId;
    if (typeof applicantId === 'string' && applicantId) {
      return { _id: applicantId };
    }
    return null;
  }

  getApplicantName(app: HumanAppreciationApplication): string {
    const applicant = this.getApplicantObj(app);
    return applicant?.fullName || applicant?.email || 'غير معروف';
  }

  getApplicantEmail(app: HumanAppreciationApplication): string {
    return this.getApplicantObj(app)?.email || '—';
  }

  /** كلية/قسم المتقدم إن كانا معبّأين في بيانات الطلب. */
  /* -------- ملاحظة الإدارة على الكارت (نفس كارت المشرف: زرار + بوب-أب) -------- */

  private notedAppIds = new Set<string>();

  /** الطلب المفتوحة ملاحظته حاليًا — ملاحظة واحدة في كل مرة. */
  openNoteId: string | null = null;

  hasCardNote(app: any): boolean {
    return !!app?._id && this.notedAppIds.has(app._id);
  }

  isNoteOpen(app: any): boolean {
    return !!app?._id && this.openNoteId === app._id;
  }

  toggleNote(app: any, event?: Event): void {
    event?.stopPropagation();
    this.openNoteId = this.isNoteOpen(app) ? null : app._id || null;
  }

  getCardNotes(app: any): any[] {
    return this.applicantNotesStore.notesFor(app?._id);
  }

    /** ملاحظات كارت المحكّم الموحّد: نصوص جاهزة العرض بصيغة تواريخ هذا الأب كما هي. */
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

  getApplicantAffiliation(app: HumanAppreciationApplication): string {
    const applicant: any = this.getApplicantObj(app);
    const refTitle = (v: any): string =>
      v && typeof v === 'object' ? String(v.title || '').trim() : '';
    return [refTitle(applicant?.college), refTitle(applicant?.department), this.getApplicantDegree(app)]
      .filter(Boolean)
      .join(' — ');
  }

  getApplicantDegree(app: HumanAppreciationApplication): string {
    const applicant: any = this.getApplicantObj(app);
    return String(applicant?.scientificDegree || applicant?.degree || '').trim();
  }

  getApplicantInitial(app: HumanAppreciationApplication): string {
    const name = this.getApplicantName(app);
    if (name === 'غير معروف') return '?';
    const clean = name.replace(/^\s*(?:أ\.?\s*د|د|أ|م)\s*[\/.]\s*/, '');
    return (clean || name).charAt(0).toUpperCase();
  }

  getAwardTitle(app: HumanAppreciationApplication): string {
    const award = app.awardId;
    if (!award || typeof award === 'string') return '—';
    return award.title || '—';
  }

  private getResearches(app: HumanAppreciationApplication): any[] {
    return Array.isArray(app.internationalResearchEvaluation)
      ? app.internationalResearchEvaluation
      : [];
  }

  getResearchesCount(app: HumanAppreciationApplication): number {
    return this.getResearches(app).length;
  }

  formatDate(value: string | null, fallback = '—'): string {
    if (!value) return fallback;
    const d = new Date(value);
    if (isNaN(d.getTime())) return fallback;
    // أرقام غربية بصيغة موحّدة — مثال: 19 نوفمبر 2026
    return d.toLocaleDateString('ar-EG-u-nu-latn', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  }

  trackByAppId(_: number, app: HumanAppreciationApplication): string {
    return app._id || String(_);
  }

  trackByPrizeId(_: number, prize: { _id: string }): string {
    return prize._id;
  }

  viewDetails(app: HumanAppreciationApplication): void {
    if (!app._id) return;
    this.router.navigateByUrl(humanDetailsRoute('judge', app._id));
  }

  private myJudgeProgress(app: HumanAppreciationApplication): string {
    const judgeId = String(this.authService.getCurrentUser()?.id || '');
    const mine = (app.judgeProgress || []).find((p: any) => {
      const raw = p?.judgeId;
      const id =
        raw && typeof raw === 'object' ? String(raw._id || '') : String(raw || '');
      return id === judgeId;
    });
    return mine?.status || 'not_started';
  }

  canStartJudging(app: HumanAppreciationApplication): boolean {
    // الزر يفضل مفعّل طالما التحكيم لم ينتهِ (بدء + متابعة)
    return this.myJudgeProgress(app) !== 'finished';
  }

  judgeActionLabel(app: HumanAppreciationApplication): string {
    const progress = this.myJudgeProgress(app);
    if (progress === 'started') return 'متابعة التحكيم';
    if (progress === 'finished') return 'تم التحكيم';
    return 'بدء التحكيم';
  }

  judgeActionTooltip(app: HumanAppreciationApplication): string {
    const progress = this.myJudgeProgress(app);
    if (progress === 'started') return 'متابعة تحكيم هذا الطلب';
    if (progress === 'finished') return 'أنهيتُم التحكيم على هذا الطلب';
    return 'بدء تحكيم هذا الطلب';
  }

  async judgeApplication(app: HumanAppreciationApplication): Promise<void> {
    if (!app._id || this.updatingStatusId) return;

    const goToEvaluate = () =>
      this.router.navigateByUrl(humanEvaluationRoute('judge', app._id));

    const progress = this.myJudgeProgress(app);
    if (progress === 'finished') {
      this.notificationService.showWarning('أنهيتُم التحكيم على هذا الطلب بالفعل.', 'تحكيم مكتمل');
      return;
    }
    if (progress === 'started') {
      goToEvaluate();
      return;
    }

    const confirmed = await this.confirmationService.confirmAction('startJudging');
    if (!confirmed) return;

    this.updatingStatusId = app._id;
    this.cdr.markForCheck();

    this.service
      .startJudging(app._id)
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.updatingStatusId = null;
          this.cdr.markForCheck();
        }),
      )
      .subscribe({
        next: (updated) => {
          const idx = this.applications.findIndex((a) => a._id === app._id);
          if (idx !== -1) {
            this.applications[idx] = { ...this.applications[idx], ...(updated || {}) };
            this.applyFilters();
          }
          this.notificationService.showSuccess('تم بدء التحكيم بنجاح.', 'تم بنجاح');
          goToEvaluate();
        },
        error: (err) => {
          this.notificationService.showError(
            getComponentErrorMessage(err, 'تعذّر بدء التحكيم، يُرجى المحاولة مرة أخرى.'),
            'تعذّر بدء التحكيم',
          );
        },
      });
  }
}