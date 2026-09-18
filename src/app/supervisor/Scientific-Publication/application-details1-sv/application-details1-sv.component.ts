// application-details1-sv.component.ts
import {
  Component,
  OnInit,
  OnDestroy,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { Subject, takeUntil, finalize, combineLatest, of } from 'rxjs';
import { catchError } from 'rxjs/operators';

import {
  Application,
  ApplicationStatus,
  JournalEntry,
  getStatusLabel,
  APPLICATION_STATUS_LABELS,
} from '../../../core/models/scientificPublishingFiles';
import { ScientificPublishingService } from '../../../core/services/scientific-publishing.service';
import { AuthService } from '../../../core/services/auth.service';

type PageMode = 'view' | 'edit' | 'judges' | 'status';

export interface JudgeOption {
  _id: string;
  fullName: string;
  email: string;
  college?: string;
  department?: string;
  isUnknown?: boolean;
}

/** بيانات المتقدم المُثراة (بعد ما نجيبها من الـ API) */
export interface EnrichedApplicant {
  _id?: string;
  fullName?: string;
  email?: string;
  username?: string;
  phoneNumber?: string;
  nationalId?: string;
  college?: string;
  department?: string;
  academicRank?: string;
  specialization?: string;
}

@Component({
  selector: 'app-application-details1-sv',
  templateUrl: './application-details1-sv.component.html',
  styleUrls: ['./application-details1-sv.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ApplicationDetails1SVComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();

  // ============ Data ============
  application: Application | null = null;
  applicationId: string | null = null;

  /** بيانات المتقدم المُثراة */
  enrichedApplicant: EnrichedApplicant | null = null;
  applicantLoading = false;

  // ============ UI State ============
  loading = false;
  error: string | null = null;
  activeTab: 'overview' | 'personal' | 'journals' = 'overview';

  // ============ Judges Modal ============
  showJudgeModal = false;
  judgesList: JudgeOption[] = [];
  selectedJudgeIds: string[] = [];
  judgesLoading = false;
  judgesError: string | null = null;
  judgeDropdownOpen = false;
  judgeSearchTerm = '';
  savingJudges = false;

  // ============ Status Modal ============
  showStatusModal = false;
  newStatus: ApplicationStatus = 'pending';
  statusReason = '';
  savingStatus = false;

  showDeleteConfirm = false;
  deleting = false;

  // ============ Options ============
  readonly statusOptions: Array<{ value: ApplicationStatus; label: string }> = [
    { value: 'draft', label: APPLICATION_STATUS_LABELS.draft },
    { value: 'pending', label: APPLICATION_STATUS_LABELS.pending },
    { value: 'under_review', label: APPLICATION_STATUS_LABELS.under_review },
    { value: 'evaluated', label: APPLICATION_STATUS_LABELS.evaluated },
    { value: 'rejected', label: APPLICATION_STATUS_LABELS.rejected },
    { value: 'accepted', label: APPLICATION_STATUS_LABELS.accepted },
  ];

  readonly tabs = [
    { key: 'overview', label: 'نظرة عامة', icon: 'fa-solid fa-chart-pie' },
    { key: 'personal', label: 'البيانات الشخصية', icon: 'fa-solid fa-user' },
    { key: 'journals', label: 'الأبحاث والمجلات', icon: 'fa-solid fa-book-open' },
  ] as const;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private service: ScientificPublishingService,
    private auth: AuthService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    combineLatest([this.route.paramMap, this.route.queryParamMap])
      .pipe(takeUntil(this.destroy$))
      .subscribe(([params, query]) => {
        const id = params.get('id');

        if (id && id !== this.applicationId) {
          this.applicationId = id;
          this.loadApplication();
        } else if (!id) {
          this.error = 'معرّف الطلب غير موجود';
        }

        const mode = (query.get('mode') as PageMode) || 'view';
        this.applyMode(mode);
      });

    this.loadJudgesList();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  /* =========================================================
     Mode handling
  ========================================================= */
  private applyMode(mode: PageMode): void {
    this.showJudgeModal = false;
    this.showStatusModal = false;

    switch (mode) {
      case 'judges':
        this.openJudgeModalInternal();
        break;
      case 'status':
        this.openStatusModalInternal();
        break;
      case 'edit':
        this.editApplication();
        break;
      default:
        break;
    }

    this.cdr.markForCheck();
  }

  private resetModeInUrl(): void {
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { mode: 'view' },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  /* =========================================================
     Load Application
  ========================================================= */
  loadApplication(): void {
    if (!this.applicationId) return;

    this.loading = true;
    this.error = null;

    this.service
      .getApplication(this.applicationId)
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.loading = false;
          this.cdr.markForCheck();
        })
      )
      .subscribe({
        next: (app: any) => {
          this.application = this.normalizeApplication(app);

          // ✅ الباك بيرجع applicantId كـ populated (object)
          // مع fullName, email, NID, phoneNumber, college, department
          const applicantAny = app?.applicantId;
          if (applicantAny && typeof applicantAny === 'object') {
            this.enrichedApplicant = {
              _id: applicantAny._id,
              email: applicantAny.email,
              fullName: applicantAny.fullName || applicantAny.username,
              username: applicantAny.username,
              phoneNumber: applicantAny.phoneNumber,
              nationalId:
                applicantAny.NID ||
                applicantAny.nationalId ||
                applicantAny.nationalID ||
                applicantAny.nid,
              college: applicantAny.college,
              department: applicantAny.department,
              academicRank: applicantAny.academicRank,
              specialization: applicantAny.specialization,
            };
          }

          if (this.showJudgeModal) {
            this.selectedJudgeIds = this.extractJudgeIds(app.judgmentIds);
            this.reconcileSelectedJudges();
          }
          if (this.showStatusModal) {
            this.newStatus = app.status || 'pending';
            this.statusReason = app.statusReason || '';
          }

          this.enrichApplicant();
        },
        error: (err) => {
          this.error = err?.error?.message || 'فشل تحميل تفاصيل الطلب';
        },
      });
  }

  /* =========================================================
     Normalize Application — مطابق للباك
  ========================================================= */
  private normalizeApplication(app: any): Application {
    if (!app) return app;

    const normalized: any = { ...app };

    // 1) applicant — من applicantId (populated)
    if (!normalized.applicant && app.applicantId) {
      normalized.applicant =
        typeof app.applicantId === 'object'
          ? {
              _id: app.applicantId._id,
              email: app.applicantId.email,
              fullName: app.applicantId.fullName || app.applicantId.username,
              phoneNumber: app.applicantId.phoneNumber,
              NID: app.applicantId.NID,
              college: app.applicantId.college,
              department: app.applicantId.department,
            }
          : { _id: app.applicantId };
    }

    // ✅ الباك بيرجع internationalResearchEvaluation كـ array مباشر
    // (مش object فيه journals)
    const rawEval = app.internationalResearchEvaluation;
    normalized.internationalResearchEvaluation = Array.isArray(rawEval)
      ? rawEval
      : [];

    // 3) تجميع المرفقات من كل المصادر
    const collectedAttachments: any[] = [];

    // من الـ application.attachments (الباك بيرجعها flat array)
    if (Array.isArray(app.attachments)) {
      collectedAttachments.push(...app.attachments);
    }

    // ✅ ملاحظة: الباك بيخزن entry.attachments كـ object { category: url }
    // مش ككائنات! المرفقات التفصيلية موجودة بس في application.attachments

    normalized.attachments = collectedAttachments;

    // 4) judgmentIds
    if (!Array.isArray(normalized.judgmentIds)) {
      normalized.judgmentIds = normalized.judgmentIds
        ? [normalized.judgmentIds]
        : [];
    }

    // ✅ الباك مش بيرجع scientificActivities — شيلناها
    // (لو محتاجها، لازم تعديل في الباك)

    return normalized as Application;
  }

  /* =========================================================
     Enrich Applicant
  ========================================================= */
  private enrichApplicant(): void {
    const applicantId = this.getRawApplicantId();
    const applicant: any = this.application?.applicant;

    // ✅ لو مفيش applicantId أصلاً
    if (!applicantId) {
      this.enrichedApplicant = {
        _id: applicant?._id,
        email: applicant?.email,
        fullName: applicant?.fullName || applicant?.username,
        phoneNumber: applicant?.phoneNumber,
        nationalId: applicant?.NID || applicant?.nationalId,
        college: applicant?.college,
        department: applicant?.department,
        academicRank: applicant?.academicRank,
        specialization: applicant?.specialization,
      };
      this.cdr.markForCheck();
      return;
    }

    // ✅ لو الـ applicant object فيه بيانات كافية، استخدمها
    const hasFullData =
      applicant?.fullName &&
      (applicant?.NID || applicant?.nationalId) &&
      applicant?.college &&
      applicant?.department;

    if (hasFullData) {
      this.enrichedApplicant = {
        _id: applicantId,
        email: applicant.email,
        fullName: applicant.fullName,
        username: applicant.username,
        phoneNumber: applicant.phoneNumber,
        nationalId: applicant.NID || applicant.nationalId,
        college: applicant.college,
        department: applicant.department,
        academicRank: applicant.academicRank,
        specialization: applicant.specialization,
      };
      this.cdr.markForCheck();
      return;
    }

    // ✅ fallback: نجيب بيانات المستخدم من API
    this.applicantLoading = true;

    this.auth
      .getUserById(applicantId)
      .pipe(
        takeUntil(this.destroy$),
        catchError(() => of(null)),
        finalize(() => {
          this.applicantLoading = false;
          this.cdr.markForCheck();
        })
      )
      .subscribe({
        next: (res: any) => {
          const user = res?.user || res?.data || res;

          this.enrichedApplicant = {
            _id: user?._id || user?.id || applicantId,
            email: user?.email || applicant?.email,
            fullName:
              user?.fullName ||
              user?.username ||
              applicant?.fullName ||
              applicant?.username,
            username: user?.username || applicant?.username,
            phoneNumber: user?.phoneNumber || applicant?.phoneNumber,
            nationalId:
              user?.NID ||
              user?.nationalId ||
              user?.nationalID ||
              user?.nid ||
              applicant?.NID,
            college: user?.college || applicant?.college,
            department: user?.department || applicant?.department,
            academicRank: user?.academicRank || applicant?.academicRank,
            specialization: user?.specialization || applicant?.specialization,
          };

          this.cdr.markForCheck();
        },
      });
  }

  private getRawApplicantId(): string | null {
    const anyApp: any = this.application;
    if (!anyApp) return null;

    if (typeof anyApp.applicantId === 'string') return anyApp.applicantId;
    if (anyApp.applicantId?._id) return anyApp.applicantId._id;
    if (typeof anyApp.applicant === 'string') return anyApp.applicant;
    if (anyApp.applicant?._id) return anyApp.applicant._id;

    return null;
  }

  refresh(): void {
    this.loadApplication();
  }

  /* =========================================================
     Judges
  ========================================================= */
  loadJudgesList(): void {
    this.judgesLoading = true;
    this.judgesError = null;

    // ✅ signature الصح: getAllUsers(page, limit, role as UserRole)
    this.auth
      .getAllUsers(1, 100, 'judge')
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.judgesLoading = false;
          this.cdr.markForCheck();
        })
      )
      .subscribe({
        next: (res: any) => {
          this.judgesList = (res.users || []).map((u: any) => ({
            _id: u.id || u._id,
            fullName: u.fullName || u.username || 'بدون اسم',
            email: u.email,
            college: u.college,
            department: u.department,
            isUnknown: false,
          }));

          this.reconcileSelectedJudges();
        },
        error: (err) => {
          this.judgesError = err?.error?.message || 'فشل تحميل قائمة المحكّمين';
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
    return judgmentIds.map((j) => {
      if (typeof j === 'string') return j;
      return j?._id || j?.id;
    }).filter(Boolean);
  }

  /* =========================================================
     Tabs
  ========================================================= */
  setTab(tab: typeof this.activeTab): void {
    this.activeTab = tab;
    this.cdr.markForCheck();
  }

  /* =========================================================
     Judges Modal
  ========================================================= */
  openJudgeModal(): void {
    this.openJudgeModalInternal();
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { mode: 'judges' },
      queryParamsHandling: 'merge',
    });
  }

  private openJudgeModalInternal(): void {
    this.selectedJudgeIds = this.extractJudgeIds(
      this.application?.judgmentIds
    );
    this.judgeSearchTerm = '';
    this.judgeDropdownOpen = false;
    this.showJudgeModal = true;
    this.reconcileSelectedJudges();
  }

  closeJudgeModal(): void {
    this.showJudgeModal = false;
    this.savingJudges = false;
    this.judgeDropdownOpen = false;
    this.resetModeInUrl();
  }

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
            `${j.fullName} ${j.email} ${j.college || ''} ${j.department || ''}`.toLowerCase();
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

  saveJudges(): void {
    if (!this.applicationId) return;

    if (this.hasUnknownJudges) {
      const confirmed = window.confirm(
        `تحذير: فيه ${this.unknownJudgesCount} محكّم غير معروف في الطلب.\n\n` +
          `هل عايز تكمل؟ هيتشالوا من الطلب.`
      );
      if (!confirmed) return;
    }

    this.savingJudges = true;

    this.service
      .assignJudgers({
        applicationId: this.applicationId,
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
        next: (app) => {
          this.application = this.normalizeApplication(app);
          this.showJudgeModal = false;
          this.resetModeInUrl();
        },
        error: (err) => {
          this.error = err?.error?.message || 'فشل تعيين المحكّمين';
        },
      });
  }

  /* =========================================================
     Status Modal
  ========================================================= */
  openStatusModal(): void {
    this.openStatusModalInternal();
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { mode: 'status' },
      queryParamsHandling: 'merge',
    });
  }

  private openStatusModalInternal(): void {
    this.newStatus = this.application?.status || 'pending';
    this.statusReason = this.application?.statusReason || '';
    this.showStatusModal = true;
  }

  closeStatusModal(): void {
    this.showStatusModal = false;
    this.savingStatus = false;
    this.resetModeInUrl();
  }

  saveStatus(): void {
    if (!this.applicationId) return;

    this.savingStatus = true;

    this.service
      .updateApplicationStatus({
        applicationId: this.applicationId,
        status: this.newStatus,
        reason: this.statusReason || undefined,
      })
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.savingStatus = false;
          this.cdr.markForCheck();
        })
      )
      .subscribe({
        next: (app) => {
          this.application = this.normalizeApplication(app);
          this.showStatusModal = false;
          this.resetModeInUrl();
        },
        error: (err) => {
          this.error = err?.error?.message || 'فشل تحديث الحالة';
        },
      });
  }

  /* =========================================================
     Helpers
  ========================================================= */
  readonly getStatusLabel = getStatusLabel;

  /**
   * ✅ الباك بيرجع applicant (populated)
   * مفيش personalData
   */
  getApplicantName(): string {
    return (
      this.enrichedApplicant?.fullName ||
      (this.application?.applicant as any)?.fullName ||
      (this.application?.applicant as any)?.email ||
      'غير معروف'
    );
  }

  getApplicantEmail(): string {
    return (
      this.enrichedApplicant?.email ||
      (this.application?.applicant as any)?.email ||
      '—'
    );
  }

  getApplicantPhone(): string {
    return this.enrichedApplicant?.phoneNumber || '—';
  }

  getApplicantNationalId(): string {
    return this.enrichedApplicant?.nationalId || '—';
  }

  getApplicantCollege(): string {
    return this.enrichedApplicant?.college || '—';
  }

  getApplicantDepartment(): string {
    return this.enrichedApplicant?.department || '—';
  }

  getApplicantAcademicRank(): string {
    return this.enrichedApplicant?.academicRank || '—';
  }

  getApplicantSpecialization(): string {
    return this.enrichedApplicant?.specialization || '—';
  }

  getApplicantUsername(): string {
    return this.enrichedApplicant?.username || '—';
  }

  getApplicantInitial(): string {
    const name = this.getApplicantName();
    return name ? name.charAt(0).toUpperCase() : '?';
  }

  getAwardTitle(): string {
    const award =
      this.application?.award || (this.application as any)?.awardId;
    return award?.title || '—';
  }

  getAwardDescription(): string {
    const award =
      this.application?.award || (this.application as any)?.awardId;
    return award?.description || '';
  }

  getAwardStartDate(): string {
    const award =
      this.application?.award || (this.application as any)?.awardId;
    return this.formatDate(award?.startDate);
  }

  getAwardEndDate(): string {
    const award =
      this.application?.award || (this.application as any)?.awardId;
    return this.formatDate(award?.endDate);
  }

  /**
   * ✅ الباك بيرجع internationalResearchEvaluation كـ array مباشر
   */
  getJournalsCount(): number {
    const evalData: any = this.application?.internationalResearchEvaluation;
    if (Array.isArray(evalData)) return evalData.length;
    // fallback قديم
    return evalData?.journals?.length || 0;
  }

  getJournals(): JournalEntry[] {
    const evalData: any = this.application?.internationalResearchEvaluation;
    if (Array.isArray(evalData)) return evalData;
    return evalData?.journals || [];
  }

  getJudgesCount(): number {
    return this.application?.judgmentIds?.length || 0;
  }

  getAttachments(): any[] {
    return (this.application as any)?.attachments || [];
  }

  getAttachmentsCount(): number {
    return this.getAttachments().length;
  }

  /**
   * ✅ تجميع مرفقات الـ entry (الباك بيخزنهم كـ {cat: url})
   * بيرجع [{ category, url }]
   */
  getEntryAttachments(entry: JournalEntry): Array<{ category: string; url: string }> {
    const att = (entry as any)?.attachments;
    if (!att || typeof att !== 'object') return [];

    return Object.entries(att)
      .filter(([_, url]) => typeof url === 'string' && url)
      .map(([category, url]) => ({ category, url: url as string }));
  }

  formatDate(date?: string | null): string {
    if (!date) return '—';
    try {
      return new Intl.DateTimeFormat('ar-EG', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      }).format(new Date(date));
    } catch {
      return '—';
    }
  }

  formatDateTime(date?: string | null): string {
    if (!date) return '—';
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

  formatCurrency(
    value: number | null | undefined,
    currency?: string | null
  ): string {
    if (value == null) return '—';
    return `${value.toLocaleString('ar-EG')} ${currency || ''}`;
  }

  getFileIcon(mimeType: string): string {
    if (mimeType?.includes('pdf')) return 'fa-solid fa-file-pdf';
    if (mimeType?.includes('image')) return 'fa-solid fa-file-image';
    if (mimeType?.includes('word')) return 'fa-solid fa-file-word';
    return 'fa-solid fa-file';
  }

  formatFileSize(bytes: number): string {
    if (!bytes) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${(bytes / Math.pow(k, i)).toFixed(1)} ${sizes[i]}`;
  }

  /* =========================================================
     Actions — Supervisor Routes
  ========================================================= */
  goBack(): void {
    this.router.navigate(['/supervisor/applications']);
  }

  editApplication(): void {
    if (this.applicationId) {
      this.router.navigate([
        '/supervisor/applications',
        this.applicationId,
        'edit',
      ]);
    }
  }

  /* =========================================================
     Delete
  ========================================================= */
  openDeleteConfirm(): void {
    this.showDeleteConfirm = true;
    this.cdr.markForCheck();
  }

  cancelDelete(): void {
    this.showDeleteConfirm = false;
    this.deleting = false;
  }

  executeDelete(): void {
    if (!this.applicationId) return;

    this.deleting = true;

    this.service
      .deleteApplication(this.applicationId)
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.deleting = false;
          this.cdr.markForCheck();
        })
      )
      .subscribe({
        next: () => {
          this.router.navigate(['/supervisor/applications']);
        },
        error: (err) => {
          this.error = err?.error?.message || 'فشل حذف الطلب';
          this.showDeleteConfirm = false;
        },
      });
  }

  /* =========================================================
     Track By
  ========================================================= */
  trackByIndex(index: number): number {
    return index;
  }

  trackByJournalId(_: number, j: JournalEntry): string {
    return j._id || j.journalId || String(_);
  }

  trackByFileId(_: number, f: any): string {
    return f._id || f.url || String(_);
  }

  trackByJudgeId(_: number, j: JudgeOption): string {
    return j._id;
  }
}
