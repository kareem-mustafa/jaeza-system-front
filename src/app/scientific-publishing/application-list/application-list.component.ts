import {
  Component,
  OnInit,
  OnDestroy,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  ElementRef,
  HostListener,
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
  forkJoin,
  of,
} from 'rxjs';
import { loadAllUsers } from '../../core/utils/load-all-users';
import { catchError, map } from 'rxjs/operators';

import {
  Application,
  ApplicationStatus,
  JournalEntry,
  APPLICATION_STATUS,
  APPLICATION_STATUS_LABELS,
  getStatusLabel,
  getStatusColor,
} from '../../core/models/scientificPublishingFiles';
import { ScientificPublishingService } from '../../core/services/scientific-publishing.service';
import { AuthService } from '../../core/services/auth.service';
import { FormRulesService } from '../../core/services/form-rules.service';
import { JudgeAssignmentRules } from '../../core/services/form-rules.service';
import { SelectedPrizeService, SelectedSector } from '../../core/services/selected-prize.service';
import { NotificationService } from '../../core/services/notification.service';
import { ExceptionsService } from '../../core/services/exceptions.service';
import { ApplicationNoteItem } from '../../core/models/exceptions';
import { UserRole } from '../../core/models/auth';
import { Prize } from '../../core/models/prize';
import { getComponentErrorMessage } from '../../core/utils/error-presentation';
import { matchesApplicationScope } from '../../core/utils/award-scope';
import { isScientificPublishingTitle } from '../../core/utils/prize-kind';
import { statusTone } from '../../core/utils/status-tone';
import { OverlayStackService } from '../../core/services/overlay-stack.service';
import { DropdownPortal } from '../../core/utils/dropdown-portal';
import {
  AcademicRefLike,
  academicTitle,
} from '../../core/models/college-department';

type RoleArea = 'admin' | 'supervisor' | 'judge';

export interface JudgeOption {
  _id: string;
  fullName: string;
  email: string;
  college?: AcademicRefLike;
  department?: AcademicRefLike;
  isUnknown?: boolean;
}

@Component({
  selector: 'app-application-list',
  templateUrl: './application-list.component.html',
  styleUrls: ['./application-list.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ApplicationListComponent implements OnInit, OnDestroy {
  private readonly destroy$ = new Subject<void>();
  private readonly service = inject(ScientificPublishingService);
  private readonly auth = inject(AuthService);
  private readonly formRules = inject(FormRulesService);
  private readonly selectedPrizeService = inject(SelectedPrizeService);
  private readonly notificationService = inject(NotificationService);
  private readonly exceptionsService = inject(ExceptionsService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly hostEl = inject(ElementRef<HTMLElement>);
  private readonly overlayStack = inject(OverlayStackService);
  private unregisterJudgeEscape: (() => void) | null = null;

  readonly academicTitle = academicTitle;
  readonly getStatusLabel = getStatusLabel;
  readonly getStatusColor = getStatusColor;
  readonly statusTone = statusTone;

  readonly roleArea: RoleArea = this.resolveRoleArea();
  selectedPrize: Prize | null = null;
  selectedSector: SelectedSector | null = null;
  updatingStatusId: string | null = null;

  // List
  applications: Application[] = [];
  filteredApplications: Application[] = [];
  paginatedApplications: Application[] = [];
  loading = false;
  error: string | null = null;

  // Filters
  searchControl = new FormControl('');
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
    {
      value: APPLICATION_STATUS.GRIEVANCE_EDITING,
      label: APPLICATION_STATUS_LABELS.grievance_editing,
    },
    { value: APPLICATION_STATUS.FINISHED, label: APPLICATION_STATUS_LABELS.finished },
  ];

  // Pagination
  currentPage = 1;
  readonly pageSize = 10;
  totalPages = 0;

  // Judges modal
  showJudgeModal = false;
  showUnknownConfirm = false;
  judgeModalApp: Application | null = null;
  judgesList: JudgeOption[] = [];
  selectedJudgeIds: string[] = [];
  judgesLoading = false;
  judgesError: string | null = null;
  judgeDropdownOpen = false;
  judgeSearchTerm = '';
  savingJudges = false;
  private _judgeAssignmentError: string | null = null;

  // ✅ getters/setters كي تعمل مع FormRulesService
  set judgeAssignmentError(value: string | null) {
    this._judgeAssignmentError = value;
    this.cdr.markForCheck();
  }

  get judgeAssignmentError(): string | null {
    return this._judgeAssignmentError;
  }

  ngOnInit(): void {
    this.applyStatusFromRoute();
    this.setupSearchListener();

    // نطاق الاختيار (الجائزة + القطاع) — يؤثر على الفلترة لكل الأدوار،
    // لا المحكّم وحده. يحدّث القائمة عند تغيّره.
    const scope$ = combineLatest([
      this.selectedPrizeService.selectedPrize$,
      this.selectedPrizeService.selectedSector$,
    ]).pipe(
      map(([prize, sector]) => ({
        prize,
        sector,
        key: `${prize?._id ?? ''}|${sector?._id ?? ''}`,
      })),
      distinctUntilChanged((a, b) => a.key === b.key)
    );

    if (this.roleArea === 'judge') {
      combineLatest([this.auth.currentUser$, scope$])
        .pipe(takeUntil(this.destroy$))
        .subscribe(([user, scope]) => {
          this.selectedPrize = scope.prize;
          this.selectedSector = scope.sector;
          if (user?.id) this.loadApplications();
        });
      return;
    }

    scope$
      .pipe(takeUntil(this.destroy$))
      .subscribe((scope) => {
        this.selectedPrize = scope.prize;
        this.selectedSector = scope.sector;
        this.loadApplications();
      });

    this.loadJudgesList();
  }

  ngOnDestroy(): void {
    this.unregisterJudgeEscape?.();
    this._judgeMenuPortal?.destroy();
    this.destroy$.next();
    this.destroy$.complete();
  }

  private resolveRoleArea(): RoleArea {
    const area = this.route.snapshot.data['roleArea'];
    return area === 'supervisor' || area === 'judge' ? area : 'admin';
  }

  private applyStatusFromRoute(): void {
    const status = this.route.snapshot.queryParamMap.get('status');
    if (status && this.statusOptions.some((o) => o.value === status)) {
      this.selectedStatus = status as ApplicationStatus;
    }
  }

  private setupSearchListener(): void {
    this.searchControl.valueChanges
      .pipe(debounceTime(300), distinctUntilChanged(), takeUntil(this.destroy$))
      .subscribe(() => this.applyFilters());
  }

  private showError(message: string): void {
    this.notificationService.showError(message, message);
  }

  /* ===== Applications ===== */
  loadApplications(): void {
    this.loading = true;
    this.error = null;

    const source$ =
      this.roleArea === 'judge'
        ? this.service.getJudgeApplications()
        : this.service.getAllApplications();

    source$
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.loading = false;
          this.cdr.markForCheck();
        })
      )
      .subscribe({
        next: (apps) => {
          this.applications = (apps || []).filter((app) => {
            const inBaseScope =
              this.roleArea === 'judge'
                ? this.matchesSelectedPrize(app)
                : this.matchesTargetAward(app);

            return inBaseScope && this.matchesSelectedSector(app);
          });
          this.applyFilters();
        },
        error: (err) => {
          this.error = getComponentErrorMessage(err, 'فشل تحميل الطلبات');
          this.showError(this.error);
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

  private matchesSelectedPrize(app: Application): boolean {
    const prizeId = this.selectedPrize?._id;
    if (!prizeId) return true;

    return matchesApplicationScope(app, { prizeId });
  }

  /** القطاع المختار — يُطبَّق بعد فلترة الجائزة، وإذا لم يُختر قطاع فالكل. */
  private matchesSelectedSector(app: Application): boolean {
    const sectorId = this.selectedSector?._id;
    if (!sectorId) return true;

    return matchesApplicationScope(app, { categoryId: sectorId });
  }

  private matchesTargetAward(app: Application): boolean {
    const award = this.getAward(app);
    if (!award || typeof award === 'string') return false;

    return isScientificPublishingTitle(award.title);
  }

  /* ===== Filters ===== */
  applyFilters(): void {
    const term = (this.searchControl.value || '').trim().toLowerCase();

    this.filteredApplications = this.applications.filter((app) => {
      if (this.selectedStatus !== 'all' && app.status !== this.selectedStatus) {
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
    const journals = this.getJournals(app);

    return [
      app.referenceCode,
      applicant?.fullName,
      applicant?.email,
      applicant?.NID,
      applicant?.phoneNumber,
      academicTitle(applicant?.college),
      academicTitle(applicant?.department),
      ...journals.map((j) => j.researchTitle),
      ...journals.map((j) => j.journalTitle),
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
  }

  onStatusChange(): void {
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

  /* ===== Pagination ===== */
  updatePagination(): void {
    this.totalPages = Math.ceil(this.filteredApplications.length / this.pageSize);
    this.currentPage = Math.min(this.currentPage, Math.max(1, this.totalPages));

    const start = (this.currentPage - 1) * this.pageSize;
    this.paginatedApplications = this.filteredApplications.slice(
      start,
      start + this.pageSize
    );
    this.loadCardNotesForVisible();
  }

  goToPage(page: number): void {
    if (page < 1 || page > this.totalPages || page === this.currentPage) return;
    this.currentPage = page;
    this.updatePagination();
    this.cdr.markForCheck();
  }

  /* ===== Stats ===== */
  get stats() {
    const count = (status: ApplicationStatus) =>
      this.applications.filter((a) => a.status === status).length;

    return {
      total: this.applications.length,
      draft: count(APPLICATION_STATUS.DRAFT),
      pending: count(APPLICATION_STATUS.PENDING),
      underReview: count(APPLICATION_STATUS.UNDER_REVIEW),
      evaluated: count(APPLICATION_STATUS.EVALUATED),
      grievance: count(APPLICATION_STATUS.GRIEVANCE),
      finished: count(APPLICATION_STATUS.FINISHED),
    };
  }

  /* ===== Row helpers ===== */
  private getAward(app: Application): any {
    return (app as any).award || (app as any).awardId;
  }

  private getApplicantObj(app: any): any {
    if (!app) return null;

    const { applicantId, applicant } = app;
    if (applicantId && typeof applicantId === 'object' && applicantId._id) {
      return applicantId;
    }
    if (applicant && typeof applicant === 'object') return applicant;
    if (typeof applicantId === 'string' && applicantId) return { _id: applicantId };
    return null;
  }

  private getJournals(app: Application): JournalEntry[] {
    const data: any = app.internationalResearchEvaluation;
    if (Array.isArray(data)) return data;
    return data?.journals || [];
  }

  getApplicantName(app: Application): string {
    const applicant = this.getApplicantObj(app);
    return applicant?.fullName || applicant?.email || 'غير معروف';
  }

  getApplicantEmail(app: Application): string {
    return this.getApplicantObj(app)?.email || '—';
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

  getJournalsCount(app: Application): number {
    return this.getJournals(app).length;
  }

  getJudgesCount(app: Application): number {
    const ids: any = app.judgmentIds;
    return Array.isArray(ids) ? ids.length : 0;
  }

  formatDate(date?: string | null): string {
    if (!date) return '-';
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

  formatDateTime(date?: string | null): string {
    if (!date) return '-';
    try {
      return new Intl.DateTimeFormat('ar-EG', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(date));
    } catch {
      return '—';
    }
  }

  /** كلية/قسم المتقدم كما وردا في ملفه — يُعرض كبيان إضافي على الكارت. */
  getApplicantAffiliation(app: Application): string {
    const applicant = this.getApplicantObj(app);
    const college = academicTitle(applicant?.college);
    const department = academicTitle(applicant?.department);
    const degreeRaw: any = (applicant as any)?.scientificDegree || (applicant as any)?.degree;
    const degree = typeof degreeRaw === 'string' ? degreeRaw.trim() : academicTitle(degreeRaw);
    return [college, department, degree].filter(Boolean).join(' — ');
  }

  /** تقدّم تعيين المحكّمين بصيغة «المُعيَّن من المطلوب» — مثل «0 من 3». */
  getJudgesProgress(app: Application): string {
    return `${this.getJudgesCount(app)} من ${this.requiredJudgesCount}`;
  }

  /** الخطوة الجاية للطلب حسب حالته — تُعرض كبيان على الكارت. */
  getNextStep(app: Application): string {
    switch (app.status) {
      case 'draft':
        return 'استكمال الطلب وتقديمه';
      case 'pending':
        return this.getJudgesCount(app) === 0 ? 'انتظار تعيين المحكّمين' : 'في انتظار بدء التحكيم';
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
        return this.getStatusLabel(app.status);
    }
  }

  /* -------- ملاحظة الكارت — زرار «يرجى فتح الملاحظة» + بوب-أب -------- */

  /** الطلب المفتوحة ملاحظته حاليًا — ملاحظة واحدة في كل مرة. */
  openNoteId: string | null = null;

  hasCardNote(app: Application): boolean {
    return !!(this.getCardNote(app)?.body || this.getLatestNote(app));
  }

  isNoteOpen(app: Application): boolean {
    return !!app._id && this.openNoteId === app._id;
  }

  toggleNote(app: Application, event?: Event): void {
    event?.stopPropagation();
    this.openNoteId = this.isNoteOpen(app) ? null : app._id || null;
  }

  /**
   * أهلية التقديم من بيانات الطلب إن أرسلها الباك
   * (`eligibility` / `eligibilityStatus` / `isEligible`) — وإلا '' فلا تظهر الشريحة.
   */
  getEligibilityLabel(app: Application): string {
    const raw: any = app as any;
    const value = raw.eligibilityStatus ?? raw.eligibility ?? raw.isEligible;
    if (value === true || value === 'eligible' || value === 'مؤهل' || value === 'active') return 'مؤهل';
    if (value === false || value === 'ineligible' || value === 'ممنوع' || value === 'inactive' || value === 'expired') return 'ممنوع';
    return '';
  }

  /** اسم كاتب ملاحظة الإدارة إن وُجد. */
  getCardNoteAuthor(app: Application): string {
    return this.getCardNote(app)?.createdBy?.fullName || '';
  }

  /* -------- ملاحظة الكارت — مثل صفحات السوبر فايزور لبقية الجوائز -------- */

  private cardNoteByApp = new Map<string, ApplicationNoteItem>();
  private cardNotesLoadedFor = new Set<string>();
  private cardNotesLoadingFor = new Set<string>();

  getCardNote(app: Application): ApplicationNoteItem | null {
    return (app._id ? this.cardNoteByApp.get(app._id) : undefined) || null;
  }

  /** آخر ملاحظة محكّم من تقييمات الطلب إن كانت مضمّنة في بياناته. */
  getLatestNote(app: Application): string {
    return this.extractNoteFromEvaluations((app as any).evaluations);
  }

  private isNoteForMe(note: ApplicationNoteItem): boolean {
    const visibility =
      note.visibility || (note.visibleToApplicant ? 'applicant' : 'internal');
    const audience =
      this.roleArea === 'judge'
        ? ['judge']
        : ['applicant', 'applicant_and_admin', 'internal', 'admin_only'];
    return audience.includes(visibility);
  }

  private loadCardNotesForVisible(): void {
    // وضع المحكّم يعرض ملاحظاته عبر app-applicant-notes (endpoint المحكّم) بدل
    // endpoint الإدارة، فلا حاجة لتحميل ملاحظات الكارت هنا.
    if (this.roleArea === 'judge') return;
    const missing = this.paginatedApplications.filter(
      (app) =>
        !!app._id &&
        !this.cardNotesLoadedFor.has(app._id) &&
        !this.cardNotesLoadingFor.has(app._id),
    );
    if (!missing.length) return;
    missing.forEach((app) => this.cardNotesLoadingFor.add(app._id!));
    forkJoin(
      missing.map((app) =>
        this.exceptionsService
          .getNotes({ application: app._id, limit: 20 })
          .pipe(catchError(() => of(null))),
      ),
    )
      .pipe(takeUntil(this.destroy$))
      .subscribe((results) => {
        missing.forEach((app, index) => {
          this.cardNotesLoadingFor.delete(app._id!);
          this.cardNotesLoadedFor.add(app._id!);
          const res: any = results[index];
          const notes: ApplicationNoteItem[] = (res?.data || [])
            .filter(
              (n: ApplicationNoteItem) =>
                n && n.status !== 'archived' && (n.body || '').trim() && this.isNoteForMe(n),
            )
            .sort(
              (a: ApplicationNoteItem, b: ApplicationNoteItem) =>
                new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime(),
            );
          if (notes.length) {
            this.cardNoteByApp.set(app._id!, notes[0]);
          }
        });
        this.cdr.markForCheck();
      });
  }

  private extractNoteFromEvaluations(evaluations: any): string {
    if (!Array.isArray(evaluations) || !evaluations.length) return '';
    const sorted = [...evaluations].sort(
      (a, b) =>
        new Date(b?.updatedAt || b?.createdAt || 0).getTime() -
        new Date(a?.updatedAt || a?.createdAt || 0).getTime(),
    );
    for (const ev of sorted) {
      const raw = ev?.evaluation?.notes ?? ev?.notes ?? null;
      if (Array.isArray(raw)) {
        const texts = raw
          .map((n: any) => String(n?.text || '').trim())
          .filter(Boolean);
        if (texts.length) return texts[texts.length - 1].replace(/\s+/g, ' ').trim();
        continue;
      }
      if (raw && typeof raw === 'object') {
        const texts = Object.values(raw)
          .map((v) => (typeof v === 'string' ? v.trim() : ''))
          .filter(Boolean);
        if (texts.length) return texts[texts.length - 1].replace(/\s+/g, ' ').trim();
      }
    }
    return '';
  }

  trackByAppId(_: number, app: Application): string {
    return app._id || '';
  }

  trackByJudgeId(_: number, judge: JudgeOption): string {
    return judge._id;
  }

  viewDetails(app: Application): void {
    if (!app._id) return;
    this.router.navigate([`/${this.roleArea}/applications`, app._id], {
      queryParams: this.roleArea === 'judge' ? {} : { mode: 'view' },
    });
  }

  /** Pending → under_review، وبعدها صفحة المراجعة. */
  judgeApplication(app: Application): void {
    if (!app._id || this.updatingStatusId === app._id) return;

    const goToReview = () =>
      this.router.navigate(['/judge/applications', app._id], {
        queryParams: { mode: 'review' },
      });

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
        })
      )
      .subscribe({
        next: (updated) => {
          const idx = this.applications.findIndex((a) => a._id === app._id);
          if (idx !== -1) {
            this.applications[idx] = { ...this.applications[idx], status: updated.status };
            this.applyFilters();
          }
          goToReview();
        },
        error: () => goToReview(),
      });
  }

  /* ===== Judges modal ===== */
  openJudgeModal(app: Application): void {
    this.judgeModalApp = app;
    this.selectedJudgeIds = this.extractJudgeIds(app.judgmentIds);
    this.judgeSearchTerm = '';
    this.closeJudgeDropdown();
    this.showJudgeModal = true;
    this.reconcileSelectedJudges();
    this.cdr.markForCheck();
  }

  closeJudgeModal(): void {
    this.showJudgeModal = false;
    this.showUnknownConfirm = false;
    this.judgeModalApp = null;
    this.savingJudges = false;
    this.closeJudgeDropdown();
    this.cdr.markForCheck();
  }

  loadJudgesList(): void {
    this.judgesLoading = true;
    this.judgesError = null;

    loadAllUsers(this.auth, 'judge')
      .pipe(
        takeUntil(this.destroy$),
        catchError((err) => {
          this.judgesError = getComponentErrorMessage(err, 'حدث خطأ');
          return of([] as any[]);
        }),
        finalize(() => {
          this.judgesLoading = false;
          this.cdr.markForCheck();
        })
      )
      .subscribe((users: any[]) => {
        this.judgesList = users.map((u: any) => ({
          _id: u.id || u._id,
          fullName: u.fullName || 'بدون اسم',
          email: u.email,
          college: u.college,
          department: u.department,
          isUnknown: false,
        }));
        this.reconcileSelectedJudges();
      });
  }

  /** بيضيف placeholder للمحكّمين المعيّنين وغير الموجودين في القائمة. */
  private reconcileSelectedJudges(): void {
    const known = this.judgesList.filter(
      (j) => !j.isUnknown && String(j._id) !== this.judgeModalApplicantId,
    );
    const knownIds = new Set(known.map((j) => j._id));

    const unknown: JudgeOption[] = this.selectedJudgeIds
      .filter((id) => !knownIds.has(id))
      .map((id) => ({
        _id: id,
        fullName: 'محكّم غير معروف',
        email: `ID: ${id}`,
        isUnknown: true,
      }));

    this.judgesList = [...known, ...unknown];
    this.cdr.markForCheck();
  }

  private extractJudgeIds(judgmentIds: any[] | undefined): string[] {
    return (judgmentIds || [])
      .map((j) => (typeof j === 'string' ? j : j?._id || j?.id))
      .filter((id): id is string => !!id);
  }

  /* قائمة المحكّمين تُنقل لـ <body> (portal) تحت الزر مباشرة وفوق المودال
     والفوتر فلا تُقصّ بـ overflow الـmodal-body ولا تُدفن تحت أي عنصر. */
  private _judgeMenuPortal: DropdownPortal | null = null;

  private get judgeMenuPortal(): DropdownPortal {
    return (this._judgeMenuPortal ??= new DropdownPortal(
      this.hostEl.nativeElement,
      '.judge-dropdown-menu',
      { ancestorClass: 'admin-apps', maxHeight: 360 },
    ));
  }

  toggleJudgeDropdown(event?: Event): void {
    event?.stopPropagation();
    if (this.judgeDropdownOpen) {
      this.closeJudgeDropdown();
      return;
    }
    this.judgeDropdownOpen = true;
    this.cdr.markForCheck();
    this.judgeMenuPortal.schedule();
    this.unregisterJudgeEscape?.();
    this.unregisterJudgeEscape = this.overlayStack.register(() => this.closeJudgeDropdown());
  }

  closeJudgeDropdown(): void {
    this.unregisterJudgeEscape?.();
    this.unregisterJudgeEscape = null;
    this.judgeMenuPortal.detach();
    if (this.judgeDropdownOpen || this.judgeSearchTerm) {
      this.judgeDropdownOpen = false;
      this.judgeSearchTerm = '';
      this.cdr.markForCheck();
    }
  }

  @HostListener('document:click', ['$event'])
  onJudgeDropdownDocumentClick(event: MouseEvent): void {
    if (!this.judgeDropdownOpen) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest('.judge-dropdown-menu')) return;
    if (this.judgeMenuPortal.containsTarget(target)) return;
    if (target?.closest('.judge-dropdown')) return;
    this.closeJudgeDropdown();
  }

  @HostListener('document:keydown.escape')
  onJudgeDropdownEscape(): void {
    if (this.judgeDropdownOpen) this.closeJudgeDropdown();
  }

  onJudgeSearchChange(event: Event): void {
    this.judgeSearchTerm = (event.target as HTMLInputElement)?.value || '';
    this.cdr.markForCheck();
  }

  toggleJudgeSelection(judge: JudgeOption, event?: Event): void {
    event?.stopPropagation();
    if (String(judge._id) === this.judgeModalApplicantId) {
      this.judgeAssignmentError = 'لا يمكن تعيين مقدّم الطلب محكّمًا على طلبه';
      this.cdr.markForCheck();
      return;
    }
    if (judge.isUnknown) return;

    if (this.isJudgeSelected(judge._id)) {
      this.selectedJudgeIds = this.selectedJudgeIds.filter((id) => id !== judge._id);
    } else if (this.selectedJudgeIds.length >= this.requiredJudgesCount) {
      // ✅ بلوغ الحد المسموح — لا نسمح بالزيادة.
      this.judgeAssignmentError = this.judgeCountError;
      this.cdr.markForCheck();
      return;
    } else {
      this.selectedJudgeIds = [...this.selectedJudgeIds, judge._id];
    }
    // الاختيار الناجح يُغلق القائمة فورًا — وتُفتح من الزر لإضافة/إزالة اختيارات أخرى
    this.closeJudgeDropdown();
  }

  isJudgeSelected(judgeId: string): boolean {
    return this.selectedJudgeIds.includes(judgeId);
  }

  removeJudge(judgeId: string, event?: Event): void {
    event?.stopPropagation();
    this.selectedJudgeIds = this.selectedJudgeIds.filter((id) => id !== judgeId);
    this.cdr.markForCheck();
  }

  get filteredJudges(): JudgeOption[] {
    const term = this.judgeSearchTerm.trim().toLowerCase();
    const known = this.judgesList.filter((j) => !j.isUnknown);
    const unknown = this.judgesList.filter((j) => j.isUnknown);

    const matches = term
      ? known.filter((j) =>
          `${j.fullName} ${j.email} ${academicTitle(j.college)} ${academicTitle(j.department)}`
            .toLowerCase()
            .includes(term)
        )
      : known;

    return [...matches, ...unknown];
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

  /**
   * ✅ قواعد تعيين المحكّمين لنظام النشر العلمي — من الباك
   *    (`scientificPublishingJudgeAssignment`): محكّم واحد ثابت.
   *    الـgetter وليس field لأن القواعد تأتي من الـAPI بعد بناء الـcomponent
   *    — فتبقى محدّثة أول ما تصل.
   */
  get judgeRules(): JudgeAssignmentRules {
    return this.formRules.judgeAssignmentRules('scientificPublishing');
  }

  /** أقصى عدد محكّمين مسموح (العدد المطلوب من الباك). */
  /** معرّف مقدّم الطلب المفتوح في نافذة التعيين — لا يُعيَّن محكّمًا على طلبه. */
  get judgeModalApplicantId(): string {
    const applicant: any = (this.judgeModalApp as any)?.applicantId;
    if (!applicant) return '';
    return typeof applicant === 'object'
      ? String(applicant._id || applicant.id || '')
      : String(applicant);
  }

  get requiredJudgesCount(): number {
    return this.judgeRules.max;
  }

  /** أقل عدد مسموح. */
  get minJudgesCount(): number {
    return this.judgeRules.min;
  }

  /** رسالة الباك إذا لم يكن العدد صحيحًا. */
  get judgeCountError(): string {
    return this.judgeRules.countMessage;
  }

  /** تلميح الباك للعدد المطلوب. */
  get judgeCountHint(): string {
    return this.judgeRules.hint;
  }

  /** هل العدد الحالي صحيح؟ */
  get isJudgeCountValid(): boolean {
    const count = this.selectedJudgeIds.length;
    return count >= this.minJudgesCount && count <= this.requiredJudgesCount;
  }

  /** ✅ العنوان: مفرد إذا كان المحكّم واحدًا، جمع إذا زاد. */
  get selectedJudgesTitle(): string {
    return this.requiredJudgesCount === 1 ? 'المحكّم المختار' : 'المحكّمون المختارون';
  }

  /** ✅ المدى المسموح للعرض: "1" إذا كان محدّدًا، "0 - 3" إن كان نطاقًا. */
  get judgeCountRange(): string {
    return this.judgeRules.isExact
      ? `${this.judgeRules.max}`
      : `${this.judgeRules.min} - ${this.judgeRules.max}`;
  }

  /** ✅ هل العدد الحالي أقل من المستهدف؟ (مسموح، لكنه أقل من المثالي) */
  get isBelowRecommendedCount(): boolean {
    return this.judgeRules.isBelowRecommended(this.selectedJudgeIds.length);
  }

  /** ✅ حالة العدّاد للستايل. */
  get judgeCountState(): 'ok' | 'below' | 'over' {
    const count = this.selectedJudgeIds.length;
    if (count > this.requiredJudgesCount) return 'over';
    if (this.isBelowRecommendedCount) return 'below';
    return 'ok';
  }

  saveJudges(): void {
    if (this.savingJudges) return;

    // ✅ العدد المطلوب من الباك — يُرسل الخطأ كما يرسله الباك.
    if (!this.isJudgeCountValid) {
      this.judgeAssignmentError = this.judgeCountError;
      this.cdr.markForCheck();
      return;
    }

    if (this.hasUnknownJudges) {
      this.showUnknownConfirm = true;
      this.cdr.markForCheck();
      return;
    }
    this.submitJudges();
  }

  confirmUnknownSave(): void {
    this.showUnknownConfirm = false;
    this.submitJudges();
  }

  cancelUnknownConfirm(): void {
    this.showUnknownConfirm = false;
    this.cdr.markForCheck();
  }

  private submitJudges(): void {
    const app = this.judgeModalApp;
    if (!app?._id) return;

    if (this.judgeModalApplicantId && this.selectedJudgeIds.some((id) => String(id) === this.judgeModalApplicantId)) {
      this.judgeAssignmentError = 'لا يمكن تعيين مقدّم الطلب محكّمًا على طلبه';
      this.cdr.markForCheck();
      return;
    }
    this.savingJudges = true;
    this.cdr.markForCheck();

    this.service
      .assignJudgers({ applicationId: app._id, judgeIds: this.selectedJudgeIds })
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.savingJudges = false;
          this.cdr.markForCheck();
        })
      )
      .subscribe({
        next: (result) => {
          const idx = this.applications.findIndex((a) => a._id === app._id);
          if (idx >= 0) {
            this.applications[idx] = {
              ...this.applications[idx],
              ...(result.application as any),
            } as Application;
          }

          this.notificationService.showSuccess(
            result.message || 'تم تعيين المحكّمين بنجاح'
          );
          this.closeJudgeModal();
          this.applyFilters();
        },
        error: (err) => this.showError(getComponentErrorMessage(err, 'حدث خطأ')),
      });
  }
}