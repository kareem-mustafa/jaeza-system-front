// judge-assigned-applications-component.component.ts
import {
  Component,
  OnInit,
  OnDestroy,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  inject,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { FormControl } from '@angular/forms';
import {
  Subject,
  takeUntil,
  finalize,
  debounceTime,
  distinctUntilChanged,
  combineLatest,
} from 'rxjs';

import {
  Application,
  ApplicationStatus,
  APPLICATION_STATUS,
  APPLICATION_STATUS_LABELS,
  getStatusLabel,
} from '../../../core/models/scientificPublishingFiles';
import { ScientificPublishingService } from '../../../core/services/scientific-publishing.service';
import { SelectedPrizeService } from '../../../core/services/selected-prize.service';
import { AuthService } from '../../../core/services/auth.service';
import { User } from '../../../core/models/auth';
import { Prize } from '../../../core/models/prize';
import { getComponentErrorMessage } from '../../../core/utils/error-presentation';
import { NotificationService } from '../../../core/services/notification.service';
import { academicTitle } from '../../../core/models/college-department';

@Component({
  selector: 'app-judge-assigned-applications-component',
  templateUrl: './judge-assigned-applications-component.component.html',
  styleUrls: ['./judge-assigned-applications-component.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class JudgeAssignedApplicationsComponentComponent
  implements OnInit, OnDestroy
{
  private destroy$ = new Subject<void>();

  // ============ Current User + Selected Prize ============
  currentUser: User | null = null;
  selectedPrize: Prize | null = null;

  // ============ Data ============
  applications: Application[] = [];
  filteredApplications: Application[] = [];
  paginatedApplications: Application[] = [];

  // ============ UI State ============
  loading = false;
  private readonly notificationService = inject(NotificationService);
  private _error: string | null = null;

  get error(): string | null {
    return this._error;
  }

  set error(value: string | null) {
    this._error = value;
    if (value) {
      this.notificationService.showError(value, value);
    }
  }
  updatingStatusId: string | null = null; // ✅ الطلب اللي بيتغير حالته حالياً

  // ============ Filters ============
  searchControl = new FormControl('');
  selectedStatus: ApplicationStatus | 'all' = 'all';

  // ============ Pagination ============
  currentPage = 1;
  readonly pageSize = 10;
  totalPages = 0;

  // ============ Status Options ============
  readonly statusOptions: Array<{ value: ApplicationStatus | 'all'; label: string }> = [
    { value: 'all', label: 'جميع الحالات' },
    { value: APPLICATION_STATUS.DRAFT, label: APPLICATION_STATUS_LABELS.draft },
    { value: APPLICATION_STATUS.PENDING, label: APPLICATION_STATUS_LABELS.pending },
    { value: APPLICATION_STATUS.UNDER_REVIEW, label: APPLICATION_STATUS_LABELS.under_review },
    { value: APPLICATION_STATUS.EVALUATED, label: APPLICATION_STATUS_LABELS.evaluated },
    { value: APPLICATION_STATUS.GRIEVANCE, label: APPLICATION_STATUS_LABELS.grievance },
    { value: APPLICATION_STATUS.FINISHED, label: APPLICATION_STATUS_LABELS.finished },
  ];

  constructor(
    private service: ScientificPublishingService,
    private selectedPrizeService: SelectedPrizeService,
    private authService: AuthService,
    private router: Router,
    private route: ActivatedRoute,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.applyStatusFromRoute();

    // ✅ نستمع للـ user + prize مع بعض
    combineLatest([
      this.authService.currentUser$,
      this.selectedPrizeService.selectedPrize$,
    ])
      .pipe(takeUntil(this.destroy$))
      .subscribe(([user, prize]) => {
        this.currentUser = user;
        this.selectedPrize = prize;

        if (user?.id) {
          this.loadApplications();
        }
      });

    this.setupSearchListener();
  }

  /** ✅ فلتر الحالة من query param — روابط الداشبورد (?status=...) */
  private applyStatusFromRoute(): void {
    const status = this.route.snapshot.queryParamMap.get('status');
    if (status && this.statusOptions.some((o) => o.value === status)) {
      this.selectedStatus = status as ApplicationStatus;
    }
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  /* ============================================================
     Setup
  ============================================================ */
  private setupSearchListener(): void {
    this.searchControl.valueChanges
      .pipe(debounceTime(300), distinctUntilChanged(), takeUntil(this.destroy$))
      .subscribe(() => {
        this.currentPage = 1;
        this.applyFilters();
      });
  }

  /* ============================================================
     Load — الطلبات المسندة للمحكّم الحالي
  ============================================================ */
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
        })
      )
      .subscribe({
        next: (apps) => {
          // ✅ فلترة إضافية: بس الطلبات اللي ليها علاقة بالمحكّم + الجائزة المختارة (لو موجودة)
          let filtered = apps || [];

          // فلترة حسب الجائزة المختارة (لو موجودة)
          if (this.selectedPrize?._id) {
            filtered = filtered.filter((app) => {
              const awardTypeId = this.extractAwardTypeId(app);
              return awardTypeId === this.selectedPrize!._id;
            });
          }

          this.applications = filtered;
          this.applyFilters();
        },
        error: (err) => {
          this.error = getComponentErrorMessage(
            err,
            'فشل تحميل الطلبات المسندة'
          );
          this.applications = [];
          this.filteredApplications = [];
          this.paginatedApplications = [];
          this.cdr.markForCheck();
        },
      });
  }

  refresh(): void {
    this.loadApplications();
  }

  private extractAwardTypeId(app: Application): string | null {
    const award: any = app.award;
    if (!award) return null;

    const typeRef = award.type;
    if (!typeRef) return null;
    if (typeof typeRef === 'string') return typeRef;
    return typeRef._id || null;
  }

  /* ============================================================
     Filters
  ============================================================ */
  applyFilters(): void {
    const term = (this.searchControl.value || '').trim().toLowerCase();

    this.filteredApplications = this.applications.filter((app) => {
      // فلتر الحالة
      if (this.selectedStatus !== 'all' && app.status !== this.selectedStatus) {
        return false;
      }

      // فلتر البحث
      if (term) {
        const entries = app.internationalResearchEvaluation || [];
        const applicant: any = app.applicant;

        const haystack = [
          app.referenceCode,
          applicant?.fullName,
          applicant?.email,
          academicTitle(applicant?.college),
          academicTitle(applicant?.department),
          ...entries.map((j) => j.researchTitle),
          ...entries.map((j) => j.journalTitle),
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();

        if (!haystack.includes(term)) return false;
      }

      return true;
    });

    this.currentPage = 1;
    this.updatePagination();
    this.cdr.markForCheck();
  }

  onStatusChange(): void {
    this.currentPage = 1;
    this.applyFilters();
  }

  clearFilters(): void {
    this.searchControl.setValue('', { emitEvent: false });
    this.selectedStatus = 'all';
    this.applyFilters();
  }

  get hasActiveFilters(): boolean {
    return !!this.searchControl.value || this.selectedStatus !== 'all';
  }

  /* ============================================================
     Pagination
  ============================================================ */
  updatePagination(): void {
    this.totalPages = Math.ceil(this.filteredApplications.length / this.pageSize);
    if (this.currentPage > this.totalPages) {
      this.currentPage = Math.max(1, this.totalPages);
    }

    const start = (this.currentPage - 1) * this.pageSize;
    const end = start + this.pageSize;
    this.paginatedApplications = this.filteredApplications.slice(start, end);
  }

  goToPage(page: number): void {
    if (page < 1 || page > this.totalPages || page === this.currentPage) return;
    this.currentPage = page;
    this.updatePagination();
    this.cdr.markForCheck();
  }

  nextPage(): void {
    this.goToPage(this.currentPage + 1);
  }

  prevPage(): void {
    this.goToPage(this.currentPage - 1);
  }

  /* ============================================================
     Stats
  ============================================================ */
  get stats() {
    return {
      total: this.applications.length,
      draft: this.countByStatus(APPLICATION_STATUS.DRAFT),
      pending: this.countByStatus(APPLICATION_STATUS.PENDING),
      underReview: this.countByStatus(APPLICATION_STATUS.UNDER_REVIEW),
  evaluated: this.countByStatus(APPLICATION_STATUS.EVALUATED),
  grievance: this.countByStatus(APPLICATION_STATUS.GRIEVANCE),
  finished: this.countByStatus(APPLICATION_STATUS.FINISHED),
    };
  }

  private countByStatus(status: ApplicationStatus): number {
    return this.applications.filter((a) => a.status === status).length;
  }

  /* ============================================================
     Helpers
  ============================================================ */
  readonly getStatusLabel = getStatusLabel;

  getApplicantName(app: Application): string {
    const applicant: any = app.applicant;
    return (
      applicant?.fullName ||
      applicant?.email ||
      'غير معروف'
    );
  }

  getApplicantEmail(app: Application): string {
    const applicant: any = app.applicant;
    return applicant?.email || '—';
  }

  getApplicantInitial(app: Application): string {
    const name = this.getApplicantName(app);
    return name ? name.charAt(0).toUpperCase() : '?';
  }

  getAwardTitle(app: Application): string {
    return (app as any).award?.title || '—';
  }

  getJournalsCount(app: Application): number {
    const evalData: any = app.internationalResearchEvaluation;
    if (Array.isArray(evalData)) return evalData.length;
    return evalData?.journals?.length || 0;
  }

  formatDate(date?: string | null): string {
    if (!date) return '—';
    try {
      return new Intl.DateTimeFormat('ar-EG', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      }).format(new Date(date));
    } catch {
      return '—';
    }
  }

  trackByAppId(_: number, app: Application): string {
    return app._id || '';
  }

  /* ============================================================
     Actions — التحكيم / عرض التفاصيل
  ============================================================ */

  /**
   * ✅ فتح تفاصيل الطلب للتحكيم
   */
  viewDetails(app: Application): void {
    if (app._id) {
      this.router.navigate(['/judge/applications', app._id]);
    }
  }

  /**
   * ✅ التحكيم المباشر: يغيّر الحالة لـ under_review ثم يفتح صفحة التحكيم
   */
  /**
   * ✅ بدء التحكيم: يغيّر الحالة لـ under_review فقط لو كانت pending،
   * أي حالة تانية تتساب زي ما هي ويفتح صفحة التحكيم مباشرة
   */
  judgeApplication(app: Application): void {
    if (!app._id || this.updatingStatusId === app._id) return;

    const navigate = () => {
      this.router.navigate(['/judge/applications', app._id], {
        queryParams: { mode: 'review' },
      });
    };

    // لو الحالة مش pending → ما نغيّرش حاجة، روح مباشرة
    if (app.status !== APPLICATION_STATUS.PENDING) {
      navigate();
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
        })
      )
      .subscribe({
        next: (updated) => {
          // ✅ تحديث الحالة في الـ list محلياً بدون reload
          const idx = this.applications.findIndex((a) => a._id === app._id);
          if (idx !== -1) {
            this.applications[idx] = { ...this.applications[idx], status: updated.status };
            this.applyFilters();
          }
          navigate();
        },
        error: () => {
          // لو فشل التحديث، نفتح الصفحة بدونه
          navigate();
        },
      });
  }
}
