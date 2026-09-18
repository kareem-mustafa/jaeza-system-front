// application-details.component.ts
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
import { FileService } from '../../../core/services/attachment.service';
import { UserRole } from '../../../core/models/auth';

type PageMode = 'view' | 'edit' | 'judges' | 'status';

export interface JudgeOption {
  _id: string;
  fullName: string;
  email: string;
  college?: string;
  department?: string;
  isUnknown?: boolean;
}

export interface EnrichedApplicant {
  _id?: string;
  fullName?: string;
  email?: string;
  username?: string;
  phoneNumber?: string;
  nationalId?: string;
  college?: string;
  department?: string;
}

export type JournalEntryStatus = 'pending' | 'approved' | 'rejected';

@Component({
  selector: 'app-application-details',
  templateUrl: './application-details.component.html',
  styleUrls: ['./application-details.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ApplicationDetailsComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();

  // ============ Data ============
  application: Application | null = null;
  applicationId: string | null = null;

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

  // ============ Journal Status Modal ============
  showJournalStatusModal = false;
  journalStatusTarget: JournalEntry | null = null;
  journalNewStatus: JournalEntryStatus = 'pending';
  journalStatusReason = '';
  savingJournalStatus = false;

  // ============ Delete Journal ============
  showDeleteJournalConfirm = false;
  journalDeleteTarget: JournalEntry | null = null;
  deletingJournal = false;

  showDeleteConfirm = false;
  deleting = false;

  // ============ Attachment Viewer ============
  attachmentLoading: Record<string, boolean> = {};
  attachmentError: string | null = null;

  // ============ PDF Report ============
  reportLoading = false;

  // ============ Options ============
  readonly statusOptions: Array<{ value: ApplicationStatus; label: string }> = [
    { value: 'draft', label: APPLICATION_STATUS_LABELS.draft },
    { value: 'pending', label: APPLICATION_STATUS_LABELS.pending },
    { value: 'under_review', label: APPLICATION_STATUS_LABELS.under_review },
    { value: 'evaluated', label: APPLICATION_STATUS_LABELS.evaluated },
    { value: 'rejected', label: APPLICATION_STATUS_LABELS.rejected },
    { value: 'accepted', label: APPLICATION_STATUS_LABELS.accepted },
  ];

  readonly journalStatusOptions: Array<{
    value: JournalEntryStatus;
    label: string;
  }> = [
    { value: 'pending', label: 'معلّق' },
    { value: 'approved', label: 'مقبول' },
    { value: 'rejected', label: 'مرفوض' },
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
    private fileService: FileService,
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
          this.extractEnrichedApplicant(app);

          if (this.showJudgeModal) {
            this.selectedJudgeIds = this.extractJudgeIds(app.judgmentIds);
            this.reconcileSelectedJudges();
          }
          if (this.showStatusModal) {
            this.newStatus = app.status || 'pending';
            this.statusReason = app.statusReason || '';
          }

          this.cdr.markForCheck();
        },
        error: (err) => {
          this.error = err?.error?.message || 'فشل تحميل تفاصيل الطلب';
        },
      });
  }

  /* =========================================================
     Normalize Application
  ========================================================= */
  private normalizeApplication(app: any): Application {
    if (!app) return app;

    const normalized: any = { ...app };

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

    const rawEval = app.internationalResearchEvaluation;
    normalized.internationalResearchEvaluation = Array.isArray(rawEval)
      ? rawEval
      : [];

    normalized.attachments = Array.isArray(app.attachments)
      ? app.attachments
      : [];

    if (!Array.isArray(normalized.judgmentIds)) {
      normalized.judgmentIds = normalized.judgmentIds
        ? [normalized.judgmentIds]
        : [];
    }

    return normalized as Application;
  }

  /* =========================================================
     Extract Enriched Applicant
  ========================================================= */
  private extractEnrichedApplicant(app: any): void {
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
      };

      if (!this.hasFullApplicantData()) {
        this.fetchFullApplicant(this.enrichedApplicant._id!);
      }
    } else if (typeof applicantAny === 'string') {
      this.fetchFullApplicant(applicantAny);
    }
  }

  private hasFullApplicantData(): boolean {
    const a = this.enrichedApplicant;
    return !!(
      a?.fullName &&
      (a?.nationalId || a?.phoneNumber) &&
      a?.college &&
      a?.department
    );
  }

  private fetchFullApplicant(applicantId: string): void {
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
          if (!user) return;

          this.enrichedApplicant = {
            _id: user._id || user.id || applicantId,
            email: user.email || this.enrichedApplicant?.email,
            fullName:
              user.fullName ||
              user.username ||
              this.enrichedApplicant?.fullName,
            username: user.username,
            phoneNumber:
              user.phoneNumber || this.enrichedApplicant?.phoneNumber,
            nationalId:
              user.NID ||
              user.nationalId ||
              user.nationalID ||
              user.nid ||
              this.enrichedApplicant?.nationalId,
            college: user.college || this.enrichedApplicant?.college,
            department: user.department || this.enrichedApplicant?.department,
          };

          this.cdr.markForCheck();
        },
      });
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

    this.auth
      .getAllUsers(1, 100, 'judge' as UserRole)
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
    return judgmentIds
      .map((j) => {
        if (typeof j === 'string') return j;
        return j?._id || j?.id;
      })
      .filter((id): id is string => !!id);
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
     Journal Status Modal
  ========================================================= */
  openJournalStatusModal(entry: JournalEntry): void {
    if (!entry._id) return;

    this.journalStatusTarget = entry;
    this.journalNewStatus =
      (entry.status as JournalEntryStatus) || 'pending';
    this.journalStatusReason =
      entry.rejectionReason || entry.reviewReason || '';
    this.showJournalStatusModal = true;
    this.cdr.markForCheck();
  }

  closeJournalStatusModal(): void {
    this.showJournalStatusModal = false;
    this.journalStatusTarget = null;
    this.journalNewStatus = 'pending';
    this.journalStatusReason = '';
    this.savingJournalStatus = false;
    this.cdr.markForCheck();
  }

  saveJournalStatus(): void {
    const target = this.journalStatusTarget;
    if (!this.applicationId || !target?._id) return;

    if (
      this.journalNewStatus === 'rejected' &&
      !this.journalStatusReason.trim()
    ) {
      this.error = 'يجب إدخال سبب الرفض';
      return;
    }

    this.savingJournalStatus = true;

    this.service
      .updateJournalEntryStatus({
        applicationId: this.applicationId,
        journalId: target._id,
        status: this.journalNewStatus,
        reason: this.journalStatusReason.trim() || undefined,
      })
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.savingJournalStatus = false;
          this.cdr.markForCheck();
        })
      )
      .subscribe({
        next: (app) => {
          this.application = this.normalizeApplication(app);
          this.closeJournalStatusModal();
        },
        error: (err) => {
          this.error = err?.error?.message || 'فشل تحديث حالة البحث';
          this.savingJournalStatus = false;
          this.cdr.markForCheck();
        },
      });
  }

  /* =========================================================
     Delete Journal Modal
  ========================================================= */
  openDeleteJournalConfirm(entry: JournalEntry): void {
    if (!entry._id) return;

    this.journalDeleteTarget = entry;
    this.showDeleteJournalConfirm = true;
    this.cdr.markForCheck();
  }

  cancelDeleteJournal(): void {
    this.showDeleteJournalConfirm = false;
    this.journalDeleteTarget = null;
    this.deletingJournal = false;
    this.cdr.markForCheck();
  }

  executeDeleteJournal(): void {
    const target = this.journalDeleteTarget;
    if (!this.applicationId || !target?._id) return;

    this.deletingJournal = true;

    this.service
      .deleteJournalEntry({
        applicationId: this.applicationId,
        journalId: target._id,
      })
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.deletingJournal = false;
          this.cdr.markForCheck();
        })
      )
      .subscribe({
        next: (app) => {
          this.application = this.normalizeApplication(app);
          this.cancelDeleteJournal();
        },
        error: (err) => {
          this.error = err?.error?.message || 'فشل حذف البحث';
          this.deletingJournal = false;
          this.cdr.markForCheck();
        },
      });
  }

  /* =========================================================
     ✅ PDF Report — إنشاء تقرير
  ========================================================= */
  downloadReport(): void {
    if (!this.applicationId || this.reportLoading) return;

    this.reportLoading = true;
    this.attachmentError = null;
    this.cdr.markForCheck();

    this.service
      .generateApplicationReportPDF(this.applicationId)
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.reportLoading = false;
          this.cdr.markForCheck();
        })
      )
      .subscribe({
        next: (blob: Blob) => {
          const fileName = this.buildReportFileName();

          const objectUrl = URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = objectUrl;
          link.download = fileName;
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);

          setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);

          this.cdr.markForCheck();
        },
        error: async (err) => {
          this.attachmentError = await this.fileService.parseBlobError(err);
          this.cdr.markForCheck();
        },
      });
  }

  private buildReportFileName(): string {
    const code =
      this.application?.referenceCode ||
      this.applicationId ||
      'application';
    return `application-${code}.pdf`;
  }

  /* =========================================================
     Attachment Viewer / Downloader
  ========================================================= */
  viewAttachment(att: any): void {
    if (!att?._id && !att?.url) return;

    const key = att._id || att.url;

    const newWindow = window.open('', '_blank');

    this.attachmentLoading[key] = true;
    this.attachmentError = null;
    this.cdr.markForCheck();

    const params = att._id ? { id: att._id } : { url: att.url };

    this.fileService.fetchAttachmentViewBlob(params).subscribe({
      next: (blob) => {
        const objectUrl = URL.createObjectURL(blob);

        if (newWindow) {
          newWindow.location.href = objectUrl;
        } else {
          window.open(objectUrl, '_blank');
        }

        setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
        this.attachmentLoading[key] = false;
        this.cdr.markForCheck();
      },
      error: async (err) => {
        if (newWindow) newWindow.close();
        this.attachmentLoading[key] = false;
        this.attachmentError = await this.fileService.parseBlobError(err);
        this.cdr.markForCheck();
      },
    });
  }

  downloadAttachment(att: any): void {
    if (!att?._id && !att?.url) return;

    const key = att._id || att.url;
    this.attachmentLoading[key] = true;
    this.attachmentError = null;
    this.cdr.markForCheck();

    const params = att._id ? { id: att._id } : { url: att.url };
    const fallbackName =
      att.originalName || this.getCategoryLabel(att.category) || 'attachment';

    this.fileService.downloadAttachment(params, fallbackName).subscribe({
      next: () => {
        this.attachmentLoading[key] = false;
        this.cdr.markForCheck();
      },
      error: async (err) => {
        this.attachmentLoading[key] = false;
        this.attachmentError = await this.fileService.parseBlobError(err);
        this.cdr.markForCheck();
      },
    });
  }

  isAttachmentLoading(att: any): boolean {
    const key = att?._id || att?.url;
    return !!(key && this.attachmentLoading[key]);
  }

  isImage(mimeType?: string): boolean {
    return !!mimeType?.startsWith('image/');
  }

  isPdf(mimeType?: string): boolean {
    return mimeType === 'application/pdf';
  }

  /* =========================================================
     Helpers — Applicant
  ========================================================= */
  readonly getStatusLabel = getStatusLabel;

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

  getApplicantUsername(): string {
    return this.enrichedApplicant?.username || '—';
  }

  getApplicantInitial(): string {
    const name = this.getApplicantName();
    return name ? name.charAt(0).toUpperCase() : '?';
  }

  /* =========================================================
     Helpers — Award
  ========================================================= */
  getAwardTitle(): string {
    const award: any =
      this.application?.award || (this.application as any)?.awardId;
    if (!award || typeof award === 'string') return '—';
    return award.title || '—';
  }

  getAwardDescription(): string {
    const award: any =
      this.application?.award || (this.application as any)?.awardId;
    if (!award || typeof award === 'string') return '';
    return award.description || '';
  }

  getAwardStartDate(): string {
    const award: any =
      this.application?.award || (this.application as any)?.awardId;
    if (!award || typeof award === 'string') return '—';
    return this.formatDate(award.startDate);
  }

  getAwardEndDate(): string {
    const award: any =
      this.application?.award || (this.application as any)?.awardId;
    if (!award || typeof award === 'string') return '—';
    return this.formatDate(award.endDate);
  }

  /* =========================================================
     Helpers — Journals
  ========================================================= */
  getJournalsCount(): number {
    const evalData: any = this.application?.internationalResearchEvaluation;
    if (Array.isArray(evalData)) return evalData.length;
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

  /* =========================================================
     Helpers — Attachments
  ========================================================= */
  getAttachments(): any[] {
    return (this.application as any)?.attachments || [];
  }

  getAttachmentsCount(): number {
    return this.getAttachments().length;
  }

  getAttachmentsForEntry(entryIndex: number): any[] {
    return this.getAttachments().filter(
      (a: any) => a.entryIndex === entryIndex
    );
  }

  getEntryAttachments(
    entry: JournalEntry
  ): Array<{ category: string; url: string }> {
    const att = (entry as any)?.attachments;
    if (!att || typeof att !== 'object') return [];

    return Object.entries(att)
      .filter(([_, url]) => typeof url === 'string' && url)
      .map(([category, url]) => ({ category, url: url as string }));
  }

  getCategoryLabel(category: string): string {
    const labels: Record<string, string> = {
      invoiceFile: 'الفاتورة',
      confirmationFile: 'تأكيد الفاتورة',
      declarationFile: 'الإقرار',
      other: 'أخرى',
    };
    return labels[category] || category;
  }

  /* =========================================================
     Helpers — Financial Details
  ========================================================= */
  hasFinancialDetails(journal: JournalEntry): boolean {
    const fd: any = (journal as any)?.financialDetails;
    if (!fd) return false;

    if (fd.isPaidByApplicant === true) return true;

    const p = fd.payment;
    if (!p || typeof p !== 'object') return false;

    return !!(
      p.valueNumber != null ||
      (typeof p.valueWords === 'string' && p.valueWords.trim()) ||
      (typeof p.name === 'string' && p.name.trim()) ||
      (typeof p.method === 'string' && p.method.trim()) ||
      (typeof p.receiptNumber === 'string' && p.receiptNumber.trim()) ||
      p.date ||
      (typeof p.currency === 'string' && p.currency.trim())
    );
  }

  getPaymentMethodLabel(method?: string | null): string {
    if (!method) return '—';
    return method;
  }

  /* =========================================================
     Helpers — Journal Status
  ========================================================= */
  getJournalStatusLabel(status?: string): string {
    switch (status) {
      case 'approved':
        return 'مقبول';
      case 'rejected':
        return 'مرفوض';
      default:
        return 'معلّق';
    }
  }

  getJournalStatusColor(status?: string): string {
    switch (status) {
      case 'approved':
        return 'approved';
      case 'rejected':
        return 'rejected';
      default:
        return 'pending';
    }
  }

  /* =========================================================
     Format Helpers
  ========================================================= */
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
    return `${value.toLocaleString('ar-EG')} ${currency || ''}`.trim();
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
     Actions
  ========================================================= */
  goBack(): void {
    this.router.navigate(['/admin/applications']);
  }

  editApplication(): void {
    if (!this.applicationId) return;

    this.router.navigate([
      '/admin/scientific-publishing',
      this.applicationId,
      'edit',
    ]);
  }

  /* =========================================================
     Delete Application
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
          this.router.navigate(['/admin/applications']);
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
