// applications-management.component.ts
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
  of,
} from 'rxjs';
import { catchError } from 'rxjs/operators';

import {
  Application,
  ApplicationStatus,
  JournalEntry,
  APPLICATION_STATUS,
  APPLICATION_STATUS_LABELS,
  getStatusLabel,
} from '../../../core/models/scientificPublishingFiles';
import { ScientificPublishingService } from '../../../core/services/scientific-publishing.service';
import { AuthService } from '../../../core/services/auth.service';
import { UserRole } from '../../../core/models/auth';
import { getComponentErrorMessage } from '../../../core/utils/error-presentation';
import { NotificationService } from '../../../core/services/notification.service';
import { ConfirmationService } from '../../../core/services/confirmation.service';
import {
  AcademicRefLike,
  academicTitle,
} from '../../../core/models/college-department';

/**
 * ✅ ID النوع الخاص بجائزة "مساهمة تكليف النشر العلمى"
 */
const TARGET_AWARD_TYPE_ID = '6aa204e7e33a70ce12fe093e';

/**
 * ✅ عنوان الجائزة (للعرض في الهيدر بس)
 */
const TARGET_AWARD_TITLE = 'جائزة مساهمة تكليف النشر العلمى';

/** ✅ خيار المحكّم */
export interface JudgeOption {
  _id: string;
  fullName: string;
  email: string;
  college?: AcademicRefLike;
  department?: AcademicRefLike;
  isUnknown?: boolean;
}

@Component({
  selector: 'app-applications-management',
  templateUrl: './applications-management.component.html',
  styleUrls: ['./applications-management.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ApplicationsManagementComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();

  /** يتحطّ في الـtemplate لعرض عنوان الكلية/القسم من الـref */
  readonly academicTitle = academicTitle;

  /** عنوان الجائزة للعرض */
  readonly targetAwardTitle = TARGET_AWARD_TITLE;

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

  private _successMessage: string | null = null;
  get successMessage(): string | null {
    return this._successMessage;
  }

  set successMessage(value: string | null) {
    this._successMessage = value;
    if (value) {
      this.notificationService.showSuccess(value);
    }
  }

  // ============ Filters ============
  searchControl = new FormControl('');

  // ============ Pagination ============
  currentPage = 1;
  readonly pageSize = 10;
  totalPages = 0;

  // ============ ✅ Judges Modal ============
  showJudgeModal = false;
  judgeModalApp: Application | null = null;

  judgesList: JudgeOption[] = [];
  selectedJudgeIds: string[] = [];
  judgesLoading = false;
  judgesError: string | null = null;
  private _judgeAssignmentError: string | null = null;

  get judgeAssignmentError(): string | null {
    return this._judgeAssignmentError;
  }

  set judgeAssignmentError(value: string | null) {
    this._judgeAssignmentError = value;
    if (value) {
      this.notificationService.showError(value, value);
    }
  }
  judgeDropdownOpen = false;
  judgeSearchTerm = '';
  savingJudges = false;

  // ============ Status Options ============
  selectedStatus: ApplicationStatus | 'all' = 'all';
  readonly statusOptions: Array<{
    value: ApplicationStatus | 'all';
    label: string;
  }> = [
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
    private auth: AuthService,
    private router: Router,
    private route: ActivatedRoute,
    private cdr: ChangeDetectorRef,
    private confirmationService: ConfirmationService
  ) {}

  ngOnInit(): void {
    this.applyStatusFromRoute();
    this.setupSearchListener();
    this.loadApplications();
    this.loadJudgesList();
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
     Load Applications
  ============================================================ */
  loadApplications(): void {
    this.loading = true;
    this.error = null;

    this.service
      .getAllApplications()
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.loading = false;
          this.cdr.markForCheck();
        })
      )
      .subscribe({
        next: (apps) => {
          this.applications = (apps || []).filter((app) =>
            this.matchesTargetAward(app)
          );
          this.applyFilters();
        },
        error: (err) => {
          this.error = getComponentErrorMessage(err, 'فشل تحميل الطلبات');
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

  private matchesTargetAward(app: Application): boolean {
    const award: any = (app as any).award || (app as any).awardId;

    if (!award || typeof award === 'string') {
      if (typeof award === 'string' && award === TARGET_AWARD_TYPE_ID) {
        return true;
      }
      return false;
    }

    const typeId =
      typeof award.type === 'object' ? award.type?._id : award.type;

    if (String(typeId) === TARGET_AWARD_TYPE_ID) {
      return true;
    }

    const title = (award.title || '').trim();
    return title === TARGET_AWARD_TITLE;
  }

  /* ============================================================
     Filters
  ============================================================ */
  applyFilters(): void {
    const term = (this.searchControl.value || '').trim().toLowerCase();

    this.filteredApplications = this.applications.filter((app) => {
      if (this.selectedStatus !== 'all' && app.status !== this.selectedStatus) {
        return false;
      }

      if (term) {
        const applicant: any = this.getApplicantObj(app);

        const entries: JournalEntry[] = Array.isArray(
          app.internationalResearchEvaluation
        )
          ? (app.internationalResearchEvaluation as JournalEntry[])
          : ((app.internationalResearchEvaluation as any)?.journals || []);

        const haystack = [
          app.referenceCode,
          applicant?.fullName,
          applicant?.email,
          applicant?.NID,
          applicant?.phoneNumber,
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

  private getApplicantObj(app: any): any {
    if (!app) return null;

    const applicantId = app.applicantId;
    const applicant = app.applicant;

    if (
      applicantId &&
      typeof applicantId === 'object' &&
      applicantId._id
    ) {
      return applicantId;
    }

    if (applicant && typeof applicant === 'object') {
      return applicant;
    }

    if (typeof applicantId === 'string' && applicantId) {
      return { _id: applicantId };
    }

    return null;
  }

  getApplicantName(app: Application): string {
    const applicant = this.getApplicantObj(app);
    const name =
      applicant?.fullName ||
      applicant?.email;

    return name || 'غير معروف';
  }

  getApplicantEmail(app: Application): string {
    const applicant = this.getApplicantObj(app);
    return applicant?.email || '—';
  }

  getApplicantInitial(app: Application): string {
    const name = this.getApplicantName(app);
    if (!name || name === 'غير معروف') return '?';
    return name.charAt(0).toUpperCase();
  }

  getAwardTitle(app: Application): string {
    const award: any = (app as any).award || (app as any).awardId;
    if (!award || typeof award === 'string') return '—';
    return award.title || award.name || '—';
  }

  getJournalsCount(app: Application): number {
    const evalData: any = app.internationalResearchEvaluation;
    if (Array.isArray(evalData)) return evalData.length;
    return evalData?.journals?.length || 0;
  }

  getJudgesCount(app: Application): number {
    const judgmentIds: any = app.judgmentIds;
    if (!Array.isArray(judgmentIds)) return 0;
    return judgmentIds.length;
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

  trackByJudgeId(_: number, judge: JudgeOption): string {
    return judge._id;
  }

  /* ============================================================
     Actions
  ============================================================ */
  viewDetails(app: Application): void {
    if (app._id) {
      this.router.navigate(['/admin/applications', app._id], {
        queryParams: { mode: 'view' },
      });
    }
  }

  /* ============================================================
     ✅ Judges Modal
  ============================================================ */
  openJudgeModal(app: Application): void {
    this.judgeModalApp = app;
    this.selectedJudgeIds = this.extractJudgeIds(app.judgmentIds);
    this.judgeSearchTerm = '';
    this.judgeAssignmentError = null;
    this.judgeDropdownOpen = false;
    this.showJudgeModal = true;
    this.reconcileSelectedJudges();
    this.cdr.markForCheck();
  }

  closeJudgeModal(): void {
    this.showJudgeModal = false;
    this.judgeModalApp = null;
    this.savingJudges = false;
    this.judgeAssignmentError = null;
    this.judgeDropdownOpen = false;
    this.cdr.markForCheck();
  }

  /* ============================================================
     ✅ Load Judges List
  ============================================================ */
  loadJudgesList(): void {
    this.judgesLoading = true;
    this.judgesError = null;

    this.auth
      .getAllUsers(1, 100, 'judge' as UserRole)
      .pipe(
        takeUntil(this.destroy$),
        catchError((err) => {
          this.judgesError = this.getJudgeAssignmentErrorMessage(err);
          return of({ users: [] });
        }),
        finalize(() => {
          this.judgesLoading = false;
          this.cdr.markForCheck();
        })
      )
      .subscribe({
        next: (res: any) => {
          this.judgesList = (res?.users || []).map((u: any) => ({
            _id: u.id || u._id,
            fullName: u.fullName || 'بدون اسم',
            email: u.email,
            college: u.college,
            department: u.department,
            isUnknown: false,
          }));

          this.reconcileSelectedJudges();
        },
      });
  }

  private reconcileSelectedJudges(): void {
    const knownIds = new Set(this.judgesList.map((j) => j._id));
    const additions: JudgeOption[] = [];

    for (const id of this.selectedJudgeIds) {
      if (!knownIds.has(id)) {
        additions.push({
          _id: id,
          fullName: 'محكّم غير معروف',
          email: `ID: ${id}`,
          isUnknown: true,
        });
      }
    }

    if (additions.length) {
      this.judgesList = [...this.judgesList, ...additions];
    }

    this.cdr.markForCheck();
  }

  private extractJudgeIds(judgmentIds: any[] | undefined): string[] {
    if (!judgmentIds) return [];
    return judgmentIds
      .map((j) => {
        if (typeof j === 'string') return j;
        return j?._id || j?.id;
      })
      .filter((id): id is string => !!id);
  }

  /* ============================================================
     ✅ Judge dropdown interactions
  ============================================================ */
  toggleJudgeDropdown(event?: Event): void {
    if (event) event.stopPropagation();
    this.judgeDropdownOpen = !this.judgeDropdownOpen;
    this.cdr.markForCheck();
  }

  closeJudgeDropdown(): void {
    if (this.judgeDropdownOpen) {
      this.judgeDropdownOpen = false;
      this.cdr.markForCheck();
    }
  }

  onJudgeSearchChange(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.judgeSearchTerm = input?.value || '';
    this.cdr.markForCheck();
  }

  toggleJudgeSelection(judge: JudgeOption, event?: Event): void {
    if (event) event.stopPropagation();
    if (judge.isUnknown) return;

    const idx = this.selectedJudgeIds.indexOf(judge._id);
    if (idx >= 0) {
      this.selectedJudgeIds = this.selectedJudgeIds.filter(
        (id) => id !== judge._id
      );
    } else {
      this.selectedJudgeIds = [...this.selectedJudgeIds, judge._id];
    }
    this.cdr.markForCheck();
  }

  isJudgeSelected(judgeId: string): boolean {
    return this.selectedJudgeIds.includes(judgeId);
  }

  removeJudge(judgeId: string, event?: Event): void {
    if (event) event.stopPropagation();
    this.selectedJudgeIds = this.selectedJudgeIds.filter(
      (id) => id !== judgeId
    );
    this.cdr.markForCheck();
  }

  get filteredJudges(): JudgeOption[] {
    const term = this.judgeSearchTerm.trim().toLowerCase();

    const known = this.judgesList.filter((j) => !j.isUnknown);
    const unknown = this.judgesList.filter((j) => j.isUnknown);

    const filteredKnown = term
      ? known.filter((j) => {
          const hay =
            `${j.fullName} ${j.email} ${academicTitle(j.college)} ${academicTitle(j.department)}`.toLowerCase();
          return hay.includes(term);
        })
      : known;

    return [...filteredKnown, ...unknown];
  }

  get selectedJudges(): JudgeOption[] {
    return this.selectedJudgeIds
      .map((id) => this.judgesList.find((j) => j._id === id))
      .filter((j): j is JudgeOption => !!j);
  }

  get unknownJudgesCount(): number {
    return this.selectedJudges.filter((j) => j.isUnknown).length;
  }

  get hasUnknownJudges(): boolean {
    return this.unknownJudgesCount > 0;
  }

  /* ============================================================
     ✅ Save Judges
  ============================================================ */
  private getJudgeAssignmentErrorMessage(err: unknown): string {
    return getComponentErrorMessage(err, 'حدث خطأ');
  }

  async saveJudges(): Promise<void> {
    const app = this.judgeModalApp;
    if (!app?._id) return;

    if (this.hasUnknownJudges) {
      const confirmed = await this.confirmationService.confirm(
        `تحذير: فيه ${this.unknownJudgesCount} محكّم غير معروف في الطلب.\n\n` +
          `هل عايز تكمل؟ هيتشالوا من الطلب.`,
        {
          title: 'تأكيد تعيين المحكّمين',
          confirmText: 'متابعة',
          tone: 'warning',
        }
      );
      if (!confirmed) return;
    }

    this.savingJudges = true;
    this.error = null;
    this.judgeAssignmentError = null;

    this.service
      .assignJudgers({
        applicationId: app._id,
        judgeIds: this.selectedJudgeIds,
      })
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.savingJudges = false;
          this.cdr.markForCheck();
        })
      )
      .subscribe({
        next: (result) => {
          // ✅ حدّث الطلب في القائمة
          const updated = result.application;
          const idx = this.applications.findIndex((a) => a._id === app._id);
          if (idx >= 0) {
            this.applications[idx] = {
              ...this.applications[idx],
              ...(updated as any),
            } as Application;
          }

          this.showSuccess(result.message || 'تم تعيين المحكّمين بنجاح');
          this.closeJudgeModal();
          this.applyFilters();
        },
        error: (err) => {
          this.judgeAssignmentError = this.getJudgeAssignmentErrorMessage(err);
          this.savingJudges = false;
          this.cdr.markForCheck();
        },
      });
  }

  /* ============================================================
     ✅ Success message
  ============================================================ */
  private showSuccess(message: string): void {
    this.successMessage = message;
    this.cdr.markForCheck();
    setTimeout(() => {
      this.successMessage = null;
      this.cdr.markForCheck();
    }, 3000);
  }
}
