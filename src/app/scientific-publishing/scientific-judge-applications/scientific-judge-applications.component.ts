import {
  Component,
  OnInit,
  OnDestroy,
  inject,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
} from '@angular/core';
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
  private readonly route = inject(ActivatedRoute);
  private readonly service = inject(ScientificPublishingService);
  private readonly notificationService = inject(NotificationService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly destroy$ = new Subject<void>();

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
  selectedStatus: ApplicationStatus | 'all' = 'all';
  /** 🏆 فلتر الجائزة: 'all' أو _id الجائزة */
  selectedPrize = 'all';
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
    },
  ];

  // Pagination
  currentPage = 1;
  readonly pageSize = 10;
  totalPages = 0;

  ngOnInit(): void {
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
    if (status && this.statusOptions.some((o) => o.value === status)) {
      this.selectedStatus = status as ApplicationStatus;
    }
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

    // لو الجائزة المختارة مبقتش موجودة بعد التحديث، نرجع لـ "الكل"
    if (this.selectedPrize !== 'all' && !seen.has(this.selectedPrize)) {
      this.selectedPrize = 'all';
    }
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