import {
  Component,
  OnInit,
  OnDestroy,
  inject,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
} from '@angular/core';
import { ApplicantNotesStore } from '../../shared/ui/applicant-notes/applicant-notes.store';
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
} from 'rxjs';
import { catchError } from 'rxjs/operators';

import { SuperiorityService } from '../services/superiority.service';
import { SuperiorityHumanService } from '../../superiority-human/services/superiority-human.service';
import { NotificationService } from '../../core/services/notification.service';
import { AwardService } from '../../core/services/award.service';
import { PrizeService } from '../../core/services/prize.service';
import {
  SuperiorityApplication,
  SuperiorityApplicant,
  SuperiorityStatus,
  SUPERIORITY_STATUS_LABELS,
} from '../models/superiority.models';
import { Award } from '../../core/models/award';
import { Prize } from '../../core/models/prize';
import { getComponentErrorMessage } from '../../core/utils/error-presentation';
import { awardTypeIdOf } from '../../core/utils/award-scope';
import {
  superiorityDetailsRoute,
  superiorityEvaluationRoute,
} from '../utils/superiority-routes';
import {
  humanDetailsRoute,
  humanEvaluationRoute,
} from '../../superiority-human/utils/superiority-human-routes';
import {
  HUMAN_STATUS_LABELS,
  HumanSuperiorityApplication,
  HumanSuperiorityStatus,
} from '../../superiority-human/models/superiority-human.models';
import { SearchableSelectOption } from '../../shared/ui/searchable-select/searchable-select.component';

/* 🏛️ قطاعا جائزة التفوق */
export type JudgeSector = 'science' | 'human';

/**
 * صف في قائمة تحكيم المحكّم — طلب من قطاع التطبيق أو العلوم الإنسانية.
 * `__sector` معلّم داخلي في الواجهة الأمامية فقط (غير وارد من الخلفية).
 */
export interface JudgeApplicationRow extends SuperiorityApplication {
  __sector: JudgeSector;
}

@Component({
  selector: 'app-superiority-judge-applications',
  templateUrl: './superiority-judge-applications.component.html',
  styleUrls: ['./superiority-judge-applications.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SuperiorityJudgeApplicationsComponent implements OnInit, OnDestroy {
  private readonly router = inject(Router);
  private readonly applicantNotesStore = inject(ApplicantNotesStore);
  private readonly service = inject(SuperiorityService);
  private readonly humanService = inject(SuperiorityHumanService);
  private readonly awardService = inject(AwardService);
  private readonly prizeService = inject(PrizeService);
  private readonly notificationService = inject(NotificationService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly destroy$ = new Subject<void>();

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

  readonly getStatusLabel = (status: SuperiorityStatus): string =>
    SUPERIORITY_STATUS_LABELS[status];

  // List (كل القطاعات: العلوم + الإنسانية)
  applications: JudgeApplicationRow[] = [];
  filteredApplications: JudgeApplicationRow[] = [];
  paginatedApplications: JudgeApplicationRow[] = [];
  loading = false;
  error: string | null = null;
  updatingStatusId: string | null = null;

  // Filters
  searchControl = new FormControl('');
  selectedStatus: SuperiorityStatus | 'all' = 'all';

  /** 🏛️ فلتر القطاع (العلوم / الإنسانية) */
  selectedSector: JudgeSector | 'all' = 'all';
  readonly sectorOptions: Array<{ value: JudgeSector | 'all'; label: string }> = [
    { value: 'all', label: 'كل القطاعات' },
    { value: 'science', label: 'قطاع العلوم (علوم اساسية وهندسية - علوم زراعية وبيطرية - علوم طبية)' },
    { value: 'human', label: 'قطاع العلوم الإنسانية والتربوية والتجارية' }
  ];

  /** 🏆 فلتر الجائزة (Award) — القائمة المفلترة المعروضة */
  selectedPrize = 'all';
  availablePrizes: Array<{ _id: string; title: string }> = [];

  /** كل الجوائز الخام من الـ API (قبل الفلترة) */
  private allAwards: Award[] = [];

  /** جائزة التفوق الأم */
  fixedPrize: Prize | null = null;

  readonly statusOptions: Array<{
    value: SuperiorityStatus | 'all';
    label: string;
  }> = [
    { value: 'all', label: 'جميع الحالات' },
    { value: 'pending', label: SUPERIORITY_STATUS_LABELS.pending },
    { value: 'under_review', label: SUPERIORITY_STATUS_LABELS.under_review },
    { value: 'evaluated', label: SUPERIORITY_STATUS_LABELS.evaluated },
    { value: 'finished', label: SUPERIORITY_STATUS_LABELS.finished }
  ];

  // Pagination
  currentPage = 1;
  readonly pageSize = 10;
  totalPages = 0;

  get statusSelectOptions(): SearchableSelectOption[] {
    return this.statusOptions
      .filter((o) => o.value !== 'all')
      .map((o) => ({ value: String(o.value), label: o.label }));
  }

  get prizeSelectOptions(): SearchableSelectOption[] {
    return this.availablePrizes.map((prize) => ({ value: prize._id, label: prize.title }));
  }

  get statusSelectFilters(): string[] {
    return this.selectedStatus === 'all' ? [] : [String(this.selectedStatus)];
  }

  get prizeSelectFilters(): string[] {
    return this.selectedPrize === 'all' ? [] : [String(this.selectedPrize)];
  }

  onStatusSelectChange(values: string[]): void {
    this.selectedStatus = (values[values.length - 1] as SuperiorityStatus) || 'all';
    this.onStatusChange();
  }

  onPrizeSelectChange(values: string[]): void {
    this.selectedPrize = values[values.length - 1] || 'all';
    this.onPrizeChange();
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

    this.setupSearchListener();
    this.loadApplications();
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
          return of([] as SuperiorityApplication[]);
        }),
      ),
      // هذا قطاع العلوم فقط — لا ندمج طلبات القطاع الإنساني هنا.
      humanApps: of([] as HumanSuperiorityApplication[]),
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
      .subscribe(({ apps, humanApps, awards, prizes }) => {
        // ✅ ندمج طلبات القطاعين مع معلّم القطاع على كل صف
        const scienceRows = (apps || []).map((a) => this.tagRow(a, 'science'));
        const humanRows = (humanApps || []).map((h) =>
          this.tagRow(h as unknown as SuperiorityApplication, 'human'),
        );
        this.applications = [...scienceRows, ...humanRows];

        this.allAwards = awards?.data || [];

        // ✅ نحدد جائزة التفوق الأم
        this.fixedPrize = this.findSuperiorityPrize(prizes?.data || []);

        // ✅ كل جوائز جائزة التفوق (بدون تكرار)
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

  private findSuperiorityPrize(prizes: Prize[]): Prize | null {
    const exactTitle = 'جائزة الجامعة للتفوق';
    const aliases = [
      'جائزة الجامعة للتفوق',
      'جائزة التفوق',
      'التفوق',
      'جائزة الجامعة للتفوق العلمي',
      'جائزة التفوق العلمي',
    ];
    const fuzzyKeywords = ['تفوق'];

    let found = prizes.find((p) => (p.title || '').trim() === exactTitle);
    if (found) return found;

    found = prizes.find((p) => aliases.includes((p.title || '').trim()));
    if (found) return found;

    found = prizes.find((p) => {
      const t = p.title || '';
      return fuzzyKeywords.every((k) => t.includes(k));
    });

    return found || null;
  }

  /**
   * ✅ بناء قائمة جميع جوائز جائزة التفوق (من الـAPI، وليس من الطلبات).
   */
  private buildAllAwardsOptions(): Array<{ _id: string; title: string }> {
    if (!this.allAwards || this.allAwards.length === 0) {
      // fallback: من الطلبات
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

    // فلترة على جائزة التفوق الأم
    if (this.fixedPrize) {
      const prizeId = this.fixedPrize._id;
      const filtered = list.filter((a) => awardTypeIdOf(a) === prizeId);
      if (filtered.length > 0) list = filtered;
    }

    // dedupe + sort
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

  private getAwardId(app: SuperiorityApplication): string | null {
    const award: any = app.awardId;
    if (!award) return null;
    if (typeof award === 'string') return award;
    return award._id || null;
  }

  applyFilters(): void {
    const term = (this.searchControl.value || '').trim().toLowerCase();

    this.filteredApplications = this.applications.filter((app) => {
      if (this.selectedSector !== 'all' && app.__sector !== this.selectedSector) {
        return false;
      }
      if (this.selectedStatus !== 'all' && app.status !== this.selectedStatus) {
        return false;
      }
      if (this.selectedPrize !== 'all' && this.getAwardId(app) !== this.selectedPrize) {
        return false;
      }
      return !term || this.buildSearchText(app).includes(term);
    });

    this.currentPage = 1;
    this.updatePagination();
    this.cdr.markForCheck();
  }

  private buildSearchText(app: SuperiorityApplication): string {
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

  onSectorChange(): void {
    this.applyFilters();
  }

  onPrizeChange(): void {
    this.applyFilters();
  }

  clearFilters(): void {
    this.searchControl.setValue('', { emitEvent: false });
    this.selectedStatus = 'all';
    this.selectedSector = 'all';
    this.selectedPrize = 'all';
    this.availablePrizes = this.buildAllAwardsOptions();
    this.applyFilters();
  }

  get hasActiveFilters(): boolean {
    return (
      !!this.searchControl.value?.trim() ||
      this.selectedStatus !== 'all' ||
      this.selectedSector !== 'all' ||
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

  get headerPrize(): { title: string } {
    return { title: this.fixedPrize?.title || this.availablePrizes[0]?.title || '' };
  }

  get stats(): {
    total: number;
    draft: number;
    pending: number;
    underReview: number;
    evaluated: number;
  } {
    const count = (status: SuperiorityStatus) =>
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
    cards.push({ label: 'مسودة', value: s.draft, icon: 'fa-file', unit: `من ${s.total}` });
    cards.push({ label: 'معلّق', value: s.pending, icon: 'fa-hourglass-half', unit: `من ${s.total}` });
    cards.push({ label: 'قيد المراجعة', value: s.underReview, icon: 'fa-magnifying-glass', unit: `من ${s.total}` });
    cards.push({ label: 'تم التقييم', value: s.evaluated, icon: 'fa-clipboard-check', unit: `من ${s.total}` });
    return cards;
  }

  // ─────────────────────── Sector helpers ───────────────────────

  /** معلّم القطاع على الصف */
  private tagRow(
    app: SuperiorityApplication,
    sector: JudgeSector,
  ): JudgeApplicationRow {
    return { ...app, __sector: sector } as JudgeApplicationRow;
  }

  getSector(app: JudgeApplicationRow): JudgeSector {
    return app.__sector === 'human' ? 'human' : 'science';
  }

  /** تسمية الحالة حسب قطاع الطلب (الإنسانية فيها مرفوض/مقبول زيادة) */
  getAppStatusLabel(app: JudgeApplicationRow): string {
    const status = app.status as string;
    if (this.getSector(app) === 'human') {
      return (
        HUMAN_STATUS_LABELS[status as HumanSuperiorityStatus] ?? status
      );
    }
    return SUPERIORITY_STATUS_LABELS[status as SuperiorityStatus] ?? status;
  }

  /** تسمية قصيرة للقطاع (تظهر على كارت الطلب) */
  getSectorLabel(app: JudgeApplicationRow): string {
    return this.getSector(app) === 'human'
      ? 'إنسانية وتجارية'
      : 'العلوم (علوم اساسية وهندسية - علوم زراعية وبيطرية - علوم طبية)';
  }

  private getApplicantObj(app: SuperiorityApplication): SuperiorityApplicant | null {
    const applicantId = app.applicantId;
    if (applicantId && typeof applicantId === 'object') return applicantId;
    if (typeof applicantId === 'string' && applicantId) {
      return { _id: applicantId };
    }
    return null;
  }

  getApplicantName(app: SuperiorityApplication): string {
    const applicant = this.getApplicantObj(app);
    return applicant?.fullName || applicant?.email || 'غير معروف';
  }

  getApplicantEmail(app: SuperiorityApplication): string {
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

  getApplicantAffiliation(app: SuperiorityApplication): string {
    const applicant: any = this.getApplicantObj(app);
    const refTitle = (v: any): string =>
      v && typeof v === 'object' ? String(v.title || '').trim() : '';
    return [refTitle(applicant?.college), refTitle(applicant?.department), this.getApplicantDegree(app)]
      .filter(Boolean)
      .join(' — ');
  }

  getApplicantDegree(app: SuperiorityApplication): string {
    const applicant: any = this.getApplicantObj(app);
    return String(applicant?.scientificDegree || applicant?.degree || '').trim();
  }

  getApplicantInitial(app: SuperiorityApplication): string {
    const name = this.getApplicantName(app);
    if (name === 'غير معروف') return '?';
    const clean = name.replace(/^\s*(?:أ\.?\s*د|د|أ|م)\s*[\/.]\s*/, '');
    return (clean || name).charAt(0).toUpperCase();
  }

  getAwardTitle(app: SuperiorityApplication): string {
    const award = app.awardId;
    if (!award || typeof award === 'string') return '—';
    return award.title || '—';
  }

  private getResearches(app: SuperiorityApplication): any[] {
    return Array.isArray(app.internationalResearchEvaluation)
      ? app.internationalResearchEvaluation
      : [];
  }

  getResearchesCount(app: JudgeApplicationRow): number {
    if (this.getSector(app) === 'human') {
      // القطاع الإنساني فيه قائتان: أبحاث المجلس + الأبحاث الدولية
      const council = (app as any).councilApprovedResearch;
      const councilCount = Array.isArray(council) ? council.length : 0;
      return this.getResearches(app).length + councilCount;
    }
    return this.getResearches(app).length;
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

  trackByAppId(_: number, app: SuperiorityApplication): string {
    return app._id || String(_);
  }

  getPublishedWorksCount(app: any): number {
    return app?.scientificActivity?.academicActivities?.publishedWorks?.length ?? 0;
  }

  trackByPrizeId(_: number, prize: { _id: string }): string {
    return prize._id;
  }

  viewDetails(app: JudgeApplicationRow): void {
    if (!app._id) return;
    if (this.getSector(app) === 'human') {
      this.router.navigateByUrl(humanDetailsRoute('judge', app._id));
      return;
    }
    this.router.navigateByUrl(superiorityDetailsRoute('judge', app._id));
  }

  judgeApplication(app: JudgeApplicationRow): void {
    if (!app._id || this.updatingStatusId === app._id) return;

    if (this.getSector(app) === 'human') {
      this.judgeHumanApplication(app);
      return;
    }

    const goToEvaluate = () =>
      this.router.navigateByUrl(superiorityEvaluationRoute('judge', app._id));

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
              __sector: this.getSector(app),
            };
            this.applyFilters();
          }
          goToEvaluate();
        },
        error: () => goToEvaluate(),
      });
  }

  /** بدء التحكيم على طلب القطاع الإنساني (نفس دورة قطاع العلوم) */
  private judgeHumanApplication(app: JudgeApplicationRow): void {
    const goToEvaluate = () =>
      this.router.navigateByUrl(humanEvaluationRoute('judge', app._id));

    if (app.status !== 'pending') {
      goToEvaluate();
      return;
    }

    this.updatingStatusId = app._id;
    this.cdr.markForCheck();

    this.humanService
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
              status: (updated as any)?.status ?? 'under_review',
              __sector: 'human',
            };
            this.applyFilters();
          }
          goToEvaluate();
        },
        error: () => goToEvaluate(),
      });
  }
}
