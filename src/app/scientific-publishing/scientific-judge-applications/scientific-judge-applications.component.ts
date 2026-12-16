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
import { Router, ActivatedRoute } from '@angular/router';
import { FormControl } from '@angular/forms';
import {
  Subject,
  takeUntil,
  finalize,
  debounceTime,
  distinctUntilChanged,
  of,
} from 'rxjs';
import { catchError } from 'rxjs/operators';

import { ScientificPublishingService } from '../../core/services/scientific-publishing.service';
import { NotificationService } from '../../core/services/notification.service';
import {
  Application,
  ApplicationStatus,
  JournalEntry,
  APPLICATION_STATUS,
  APPLICATION_STATUS_LABELS,
} from '../../core/models/scientificPublishingFiles';
import { getComponentErrorMessage } from '../../core/utils/error-presentation';
import { SearchableSelectOption } from '../../shared/ui/searchable-select/searchable-select.component';

/**
 * ✅ ScientificJudgeApplicationsComponent — الطلبات المسندة للمحكّم (النشر العلمي)
 * ==================================================================
 * ✅ نفس سلوك `SuperiorityJudgeApplicationsComponent` لكن لنظام النشر العلمي:
 *    • كارتات مضغوطة (ليست جدولًا) + إحصائيات + فلاتر (بحث / حالة / جائزة)
 *    • "بدء التحكيم": pending → under_review (PATCH /:id/status) وبعدين
 *      يفتح صفحة المراجعة `/judge/applications/:id`
 *    • "عرض التفاصيل": يفتح نفس صفحة المراجعة
 *
 * ⚠️ الفرق الوحيد: الـAPI هو `GET /scientific-publishing/judge`
 *    (`ScientificPublishingService.getJudgeApplications()`) بدل Superiority API.
 */
@Component({
  selector: 'app-scientific-judge-applications',
  templateUrl: './scientific-judge-applications.component.html',
  styleUrls: ['./scientific-judge-applications.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ScientificJudgeApplicationsComponent implements OnInit, OnDestroy {
  private readonly router = inject(Router);
  private readonly applicantNotesStore = inject(ApplicantNotesStore);
  private readonly route = inject(ActivatedRoute);
  private readonly service = inject(ScientificPublishingService);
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

  readonly getStatusLabel = (status: ApplicationStatus): string =>
    APPLICATION_STATUS_LABELS[status] ?? status;

  // List
  applications: Application[] = [];
  filteredApplications: Application[] = [];
  paginatedApplications: Application[] = [];
  loading = false;
  error: string | null = null;
  updatingStatusId: string | null = null;

  // Filters
  searchControl = new FormControl('');
  statusFilters: string[] = [];
  /** 🏆 فلتر الجائزة: قيم _id الجوائز المختارة */
  prizeFilters: string[] = [];
  /** الجوائز الموجودة فعلاً في الطلبات المسندة (بدون تكرار) */
  availablePrizes: Array<{ _id: string; title: string }> = [];

  readonly statusOptions: Array<{
    value: ApplicationStatus | 'all';
    label: string;
  }> = [
    { value: 'all', label: 'جميع الحالات' },
    { value: APPLICATION_STATUS.PENDING, label: APPLICATION_STATUS_LABELS.pending },
    {
      value: APPLICATION_STATUS.UNDER_REVIEW,
      label: APPLICATION_STATUS_LABELS.under_review,
    },
    {
      value: APPLICATION_STATUS.EVALUATED,
      label: APPLICATION_STATUS_LABELS.evaluated,
    },
    {
      value: APPLICATION_STATUS.GRIEVANCE,
      label: APPLICATION_STATUS_LABELS.grievance,
    },
    {
      value: APPLICATION_STATUS.GRIEVANCE_EDITING,
      label: APPLICATION_STATUS_LABELS.grievance_editing,
    },
    {
      value: APPLICATION_STATUS.FINISHED,
      label: APPLICATION_STATUS_LABELS.finished,
    }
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

    this.applyStatusFromRoute();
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

    this.service
      .getJudgeApplications()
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
          return of([] as Application[]);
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

  /**
   * ✅ فلتر الحالة من الـquery string — كروت لوحة المحكّم ترسل إلينا
   *    `?status=pending` لفتح القائمة على الحالة المطلوبة.
   */
  private applyStatusFromRoute(): void {
    const status = this.route.snapshot.queryParamMap.get('status');
    if (status && status !== 'all' && this.statusOptions.some((o) => o.value === status)) {
      this.statusFilters = [status];
    }
  }

  get statusSelectOptions(): SearchableSelectOption[] {
    return this.statusOptions
      .filter((o) => o.value !== 'all')
      .map((o) => ({ value: o.value, label: o.label }));
  }

  get prizeSelectOptions(): SearchableSelectOption[] {
    return this.availablePrizes.map((p) => ({ value: p._id, label: p.title }));
  }

  onStatusSelectionChange(values: string[]): void {
    this.statusFilters = values;
    this.applyFilters();
  }

  onPrizeSelectionChange(values: string[]): void {
    this.prizeFilters = values;
    this.applyFilters();
  }

  /** يستخرج قائمة الجوائز من الطلبات نفسها (لا بد أن تكون الجائزة populated ولها عنوان). */
  private buildPrizeOptions(): void {
    const seen = new Map<string, string>();

    for (const app of this.applications) {
      const award = this.getAward(app);
      if (!award || typeof award === 'string') continue;
      if (award._id && award.title && !seen.has(award._id)) {
        seen.set(award._id, award.title);
      }
    }

    this.availablePrizes = Array.from(seen, ([_id, title]) => ({ _id, title }));

    // لو جائزة مختارة مبقتش موجودة بعد التحديث، تُحذف من التحديد
    this.prizeFilters = this.prizeFilters.filter((id) => seen.has(id));
  }

  private getAward(app: Application): any {
    return (app as any).award || (app as any).awardId;
  }

  private getAwardId(app: Application): string | null {
    const award = this.getAward(app);
    if (!award) return null;
    if (typeof award === 'string') return award;
    return award._id || null;
  }

  // pending-backend: prize, status, search — filtering client-side until the API accepts it
  applyFilters(): void {
    const term = (this.searchControl.value || '').trim().toLowerCase();

    this.filteredApplications = this.applications.filter((app) => {
      if (this.statusFilters.length && !this.statusFilters.includes(app.status)) {
        return false;
      }
      if (
        this.prizeFilters.length &&
        !this.prizeFilters.includes(this.getAwardId(app) || '')
      ) {
        return false;
      }
      return !term || this.buildSearchText(app).includes(term);
    });

    this.currentPage = 1;
    this.updatePagination();
    this.cdr.markForCheck();
  }

  private buildSearchText(app: Application): string {
    const applicant = this.getApplicantObj(app);
    const researches = this.getResearches(app);

    return [
      app.referenceCode,
      this.getAwardTitle(app),
      applicant?.fullName,
      applicant?.fullNameAr,
      applicant?.name,
      applicant?.username,
      applicant?.email,
      applicant?.NID,
      applicant?.phoneNumber,
      ...researches.map((r: JournalEntry) => r?.researchTitle),
      ...researches.map((r: JournalEntry) => r?.journalTitle),
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
  }

  clearFilters(): void {
    this.searchControl.setValue('', { emitEvent: false });
    this.statusFilters = [];
    this.prizeFilters = [];
    this.applyFilters();
  }

  get hasActiveFilters(): boolean {
    return (
      !!this.searchControl.value?.trim() ||
      this.statusFilters.length > 0 ||
      this.prizeFilters.length > 0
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
    finished: number;
    grievance: number;
    grievanceEditing: number;
  } {
    const count = (status: ApplicationStatus) =>
      this.applications.filter((a) => a.status === status).length;

    return {
      total: this.applications.length,
      pending: count(APPLICATION_STATUS.PENDING),
      underReview: count(APPLICATION_STATUS.UNDER_REVIEW),
      evaluated: count(APPLICATION_STATUS.EVALUATED),
      finished: count(APPLICATION_STATUS.FINISHED),
      grievance: count(APPLICATION_STATUS.GRIEVANCE),
      grievanceEditing: count(APPLICATION_STATUS.GRIEVANCE_EDITING),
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
    cards.push({ label: 'مُنجز', value: s.finished, icon: 'fa-check-double', unit: `من ${s.total}` });
    return cards;
  }

  /**
   * ✅ بيجيب كائن مقدّم الطلب من أي مسار محتمل في الـresponse.
   *    نظام النشر العلمي بيرجّع بيانات المقدّم في حقول مختلفة عن Superiority،
   *    فندوّر في كل الأماكن المحتملة (مباشرة أو داخل internationalResearchEvaluation).
   */
  private getApplicantObj(app: Application): any {
    const raw = app as any;

    const candidates = [
      // 1) الحقول المباشرة المعتادة
      raw.applicantId,
      raw.applicant,
      raw.userId,
      raw.user,
      raw.researcher,
      raw.researcherId,
      raw.submittedBy,
      raw.owner,
      raw.createdBy,
      // 2) داخل internationalResearchEvaluation (لأنها populated غالبًا)
      raw.internationalResearchEvaluation?.applicantId,
      raw.internationalResearchEvaluation?.applicant,
      raw.internationalResearchEvaluation?.userId,
      raw.internationalResearchEvaluation?.user,
      raw.internationalResearchEvaluation?.researcher,
      // 3) إذا كان بها array من الأبحاث وفيه researcher
      Array.isArray(raw.internationalResearchEvaluation?.journals)
        ? raw.internationalResearchEvaluation.journals[0]?.researcher
        : null,
    ];

    for (const c of candidates) {
      if (!c) continue;
      if (typeof c === 'object' && Object.keys(c).length > 0) return c;
      // لو string (ID غير populated) — منفعش نجيب منه اسم، نكمل بحث
    }

    return null;
  }

  getApplicantName(app: Application): string {
    const applicant = this.getApplicantObj(app);
    const name =
      applicant?.fullName ||
      applicant?.fullNameAr ||
      applicant?.name ||
      applicant?.username ||
      applicant?.email;
    return name || 'غير معروف';
  }

  getApplicantEmail(app: Application): string {
    const applicant = this.getApplicantObj(app);
    return applicant?.email || '—';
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

  getApplicantAffiliation(app: Application): string {
    const applicant: any = this.getApplicantObj(app);
    const refTitle = (v: any): string =>
      v && typeof v === 'object' ? String(v.title || '').trim() : '';
    return [refTitle(applicant?.college), refTitle(applicant?.department), this.getApplicantDegree(app)]
      .filter(Boolean)
      .join(' — ');
  }

  getApplicantDegree(app: Application): string {
    const applicant: any = this.getApplicantObj(app);
    return String(applicant?.scientificDegree || applicant?.degree || '').trim();
  }

  getApplicantInitial(app: Application): string {
    const name = this.getApplicantName(app);
    if (name === 'غير معروف') return '?';
    const clean = name.replace(/^\s*(?:أ\.?\s*د|د|أ|م)\s*[\/.]\s*/, '');
    return (clean || name).charAt(0).toUpperCase();
  }

  getAwardTitle(app: Application): string {
    const award = this.getAward(app);
    if (!award || typeof award === 'string') return '—';
    return award.title || award.name || '—';
  }

  private getResearches(app: Application): JournalEntry[] {
    const data: any = app.internationalResearchEvaluation;
    if (Array.isArray(data)) return data;
    return data?.journals || [];
  }

  getResearchesCount(app: Application): number {
    return this.getResearches(app).length;
  }

  formatDate(value: string | null | undefined, fallback = '—'): string {
    if (!value) return fallback;
    const d = new Date(value);
    if (isNaN(d.getTime())) return fallback;
    return d.toLocaleDateString('ar-EG', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  }

  trackByAppId(_: number, app: Application): string {
    return app._id || String(_);
  }

  trackByPrizeId(_: number, prize: { _id: string }): string {
    return prize._id;
  }

  /** ✅ صفحة المراجعة/التفاصيل للمحكّم في نظام النشر العلمي. */
  viewDetails(app: Application): void {
    if (!app._id) return;
    this.router.navigate(['/judge/applications', app._id]);
  }

  /** pending → under_review، وبعدها صفحة المراجعة. */
  judgeApplication(app: Application): void {
    if (!app._id || this.updatingStatusId === app._id) return;

    const goToReview = () => this.viewDetails(app);

    if (app.status !== APPLICATION_STATUS.PENDING) {
      goToReview();
      return;
    }

    this.updatingStatusId = app._id;
    this.cdr.markForCheck();

    this.service
      .updateApplicationStatus({
        applicationId: app._id,
        status: APPLICATION_STATUS.UNDER_REVIEW,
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
              status: updated?.status ?? APPLICATION_STATUS.UNDER_REVIEW,
            };
            this.applyFilters();
          }
          goToReview();
        },
        error: () => goToReview(),
      });
  }
}