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
  forkJoin,
  combineLatest,
} from 'rxjs';
import { catchError } from 'rxjs/operators';

import { AppreciationService } from '../services/appreciation.service';
import { NotificationService } from '../../core/services/notification.service';
import { AwardService } from '../../core/services/award.service';
import { PrizeService } from '../../core/services/prize.service';
import { SelectedPrizeService } from '../../core/services/selected-prize.service';
import {
  AppreciationApplication,
  AppreciationApplicant,
  AppreciationStatus,
  APPRECIATION_STATUS_LABELS,
} from '../models/appreciation.models';
import { Award } from '../../core/models/award';
import { Prize } from '../../core/models/prize';
import { getComponentErrorMessage } from '../../core/utils/error-presentation';
import { awardTypeIdOf } from '../../core/utils/award-scope';
import {
  appreciationDetailsRoute,
  appreciationEvaluationRoute,
} from '../utils/appreciation-routes';

/** جائزة الجامعة التقديرية — قطاع العلوم */
const PRIZE_TITLE_KEYWORD = 'تقديرية';

@Component({
  selector: 'app-appreciation-judge-applications',
  templateUrl: './appreciation-judge-applications.component.html',
  styleUrls: ['./appreciation-judge-applications.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppreciationJudgeApplicationsComponent
  implements OnInit, OnDestroy
{
  private readonly router = inject(Router);
  private readonly applicantNotesStore = inject(ApplicantNotesStore);
  private readonly service = inject(AppreciationService);
  private readonly awardService = inject(AwardService);
  private readonly prizeService = inject(PrizeService);
  private readonly notificationService = inject(NotificationService);
  private readonly selectedPrizeService = inject(SelectedPrizeService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly destroy$ = new Subject<void>();

  /** الجائزة والقطاع المختاران — للعرض في ترويسة الصفحة. */
  headerPrize: any = null;
  headerSector: any = null;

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

  /** عدد الأبحاث في الطلب من حقل الأبحاث كما أرسله الباك. */
  getResearchesCount(app: any): number {
    const a: any = app as any;
    const list = a.internationalResearchEvaluation ?? a.internationalPublishing ?? a.researches ?? a.journals;
    return Array.isArray(list) ? list.length : 0;
  }

  readonly getStatusLabel = (status: AppreciationStatus): string =>
    APPRECIATION_STATUS_LABELS[status];

  applications: AppreciationApplication[] = [];
  filteredApplications: AppreciationApplication[] = [];
  paginatedApplications: AppreciationApplication[] = [];
  loading = false;
  error: string | null = null;
  updatingStatusId: string | null = null;

  // Filters
  searchControl = new FormControl('');
  selectedStatus: AppreciationStatus | 'all' = 'all';

  selectedPrize = 'all';
  availablePrizes: Array<{ _id: string; title: string }> = [];

  private allAwards: Award[] = [];
  fixedPrize: Prize | null = null;

  readonly statusOptions: Array<{
    value: AppreciationStatus | 'all';
    label: string;
  }> = [
    { value: 'all', label: 'جميع الحالات' },
    { value: 'pending', label: APPRECIATION_STATUS_LABELS.pending },
    { value: 'under_review', label: APPRECIATION_STATUS_LABELS.under_review },
    { value: 'evaluated', label: APPRECIATION_STATUS_LABELS.evaluated },
    { value: 'finished', label: APPRECIATION_STATUS_LABELS.finished },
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
    this.setupHeaderPrizeListener();
    this.loadApplications();
  }

  /** مزامنة الجائزة والقطاع المختارين للعرض في الترويسة. */
  private setupHeaderPrizeListener(): void {
    combineLatest([
      this.selectedPrizeService.selectedPrize$,
      this.selectedPrizeService.selectedSector$,
    ])
      .pipe(takeUntil(this.destroy$))
      .subscribe(([prize, sector]: [any, any]) => {
        this.headerPrize = prize;
        this.headerSector = sector;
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

    forkJoin({
      apps: this.service.getApplicationsByJudge().pipe(
        catchError((err) => {
          this.error = getComponentErrorMessage(
            err,
            'فشل تحميل الطلبات المسندة إليك',
          );
          this.notificationService.showError(this.error, this.error);
          return of([] as AppreciationApplication[]);
        }),
      ),
      awards: this.awardService.getAwards().pipe(
        catchError(() => of({ success: false, data: [] as Award[] })),
      ),
      prizes: this.prizeService.getPrizes().pipe(
        catchError(() => of({ success: false, data: [] as Prize[] })),
      ),
    })
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.loading = false;
          this.cdr.markForCheck();
        }),
      )
      .subscribe(({ apps, awards, prizes }) => {
        this.applications = apps || [];
        this.allAwards = awards?.data || [];
        this.fixedPrize = this.findPrize(prizes?.data || []);
        this.availablePrizes = this.buildAllAwardsOptions();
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

  private findPrize(prizes: Prize[]): Prize | null {
    return (
      prizes.find((p) => (p.title || '').includes(PRIZE_TITLE_KEYWORD)) || null
    );
  }

  private buildAllAwardsOptions(): Array<{ _id: string; title: string }> {
    if (!this.allAwards || this.allAwards.length === 0) {
      const seen = new Map<string, string>();
      for (const app of this.applications) {
        const award: any = app.awardId;
        if (!award || typeof award === 'string') continue;
        if (award._id && award.title && !seen.has(award._id)) {
          seen.set(award._id, award.title);
        }
      }
      return Array.from(seen, ([_id, title]) => ({ _id, title }));
    }

    let list = this.allAwards.slice();

    if (this.fixedPrize) {
      const prizeId = this.fixedPrize._id;
      const filtered = list.filter((a) => awardTypeIdOf(a) === prizeId);
      if (filtered.length > 0) list = filtered;
    }

    const byId = new Map<string, string>();
    for (const a of list) {
      if (a._id && a.title && !byId.has(a._id)) {
        byId.set(a._id, a.title);
      }
    }

    return Array.from(byId, ([_id, title]) => ({ _id, title })).sort((a, b) =>
      a.title.localeCompare(b.title, 'ar'),
    );
  }

  private resetInvalidPrizeSelection(): void {
    if (
      this.selectedPrize !== 'all' &&
      !this.availablePrizes.some((p) => p._id === this.selectedPrize)
    ) {
      this.selectedPrize = 'all';
    }
  }

  private getAwardId(app: AppreciationApplication): string | null {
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
      if (
        this.selectedPrize !== 'all' &&
        this.getAwardId(app) !== this.selectedPrize
      ) {
        return false;
      }
      return !term || this.buildSearchText(app).includes(term);
    });

    this.currentPage = 1;
    this.updatePagination();
    this.cdr.markForCheck();
  }

  private buildSearchText(app: AppreciationApplication): string {
    const applicant = this.getApplicantObj(app);
    return [
      app.referenceCode,
      this.getAwardTitle(app),
      applicant?.fullName,
      applicant?.email,
      applicant?.NID,
      applicant?.phoneNumber,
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
    this.selectedPrize = 'all';
    this.availablePrizes = this.buildAllAwardsOptions();
    this.applyFilters();
  }

  get hasActiveFilters(): boolean {
    return (
      !!this.searchControl.value?.trim() ||
      this.selectedStatus !== 'all' ||
      this.selectedPrize !== 'all'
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
    draft: number;
    pending: number;
    underReview: number;
    evaluated: number;
  } {
    const count = (status: AppreciationStatus) =>
      this.applications.filter((a) => a.status === status).length;

    return {
      total: this.applications.length,
      draft: count('draft'),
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

  private getApplicantObj(
    app: AppreciationApplication,
  ): AppreciationApplicant | null {
    const applicantId = app.applicantId;
    if (applicantId && typeof applicantId === 'object') return applicantId;
    if (typeof applicantId === 'string' && applicantId) {
      return { _id: applicantId };
    }
    return null;
  }

  getApplicantName(app: AppreciationApplication): string {
    const applicant = this.getApplicantObj(app);
    return applicant?.fullName || applicant?.email || 'غير معروف';
  }

  getApplicantEmail(app: AppreciationApplication): string {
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

  getApplicantAffiliation(app: AppreciationApplication): string {
    const applicant: any = this.getApplicantObj(app);
    const refTitle = (v: any): string =>
      v && typeof v === 'object' ? String(v.title || '').trim() : '';
    return [refTitle(applicant?.college), refTitle(applicant?.department), this.getApplicantDegree(app)]
      .filter(Boolean)
      .join(' — ');
  }

  getApplicantDegree(app: AppreciationApplication): string {
    const applicant: any = this.getApplicantObj(app);
    return String(applicant?.scientificDegree || applicant?.degree || '').trim();
  }

  getApplicantInitial(app: AppreciationApplication): string {
    const name = this.getApplicantName(app);
    if (name === 'غير معروف') return '?';
    const clean = name.replace(/^\s*(?:أ\.?\s*د|د|أ|م)\s*[\/.]\s*/, '');
    return (clean || name).charAt(0).toUpperCase();
  }

  getAwardTitle(app: AppreciationApplication): string {
    const award = app.awardId;
    if (!award || typeof award === 'string') return '—';
    return award.title || '—';
  }

  getAppStatusLabel(app: AppreciationApplication): string {
    return APPRECIATION_STATUS_LABELS[app.status] ?? app.status;
  }

  getPublishedWorksCount(app: AppreciationApplication): number {
    return app.scientificActivity?.publishedWorks?.length || 0;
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

  trackByAppId(_: number, app: AppreciationApplication): string {
    return app._id || String(_);
  }

  trackByPrizeId(_: number, prize: { _id: string }): string {
    return prize._id;
  }

  viewDetails(app: AppreciationApplication): void {
    if (!app._id) return;
    this.router.navigateByUrl(appreciationDetailsRoute('judge', app._id));
  }

  judgeApplication(app: AppreciationApplication): void {
    if (!app._id || this.updatingStatusId === app._id) return;

    const goToEvaluate = () =>
      this.router.navigateByUrl(appreciationEvaluationRoute('judge', app._id));

    if (app.status !== 'pending') {
      goToEvaluate();
      return;
    }

    this.updatingStatusId = app._id;
    this.cdr.markForCheck();

    this.service
      .updateApplicationStatus({
        applicationId: app._id,
        status: 'under_review',
      })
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
            this.applications[idx] = {
              ...this.applications[idx],
              status: updated?.status ?? 'under_review',
            };
            this.applyFilters();
          }
          goToEvaluate();
        },
        error: () => goToEvaluate(),
      });
  }
}
