import {
  Component,
  OnInit,
  OnDestroy,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  inject,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { Subject, takeUntil, finalize, forkJoin, of, combineLatest } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { HttpErrorResponse } from '@angular/common/http';

import { ReportsService } from '../../core/services/reports.service';
import { FileService } from '../../core/services/attachment.service';
import { AttachmentPreviewService } from '../../core/services/attachment-preview.service';
import { PrizeService } from '../../core/services/prize.service';
import { AwardService } from '../../core/services/award.service';
import { SelectedPrizeService } from '../../core/services/selected-prize.service';
import { AuthService } from '../../core/services/auth.service';
import { Report, ReportsResponse, DeleteReportResponse } from '../../core/models/reports';
import { Prize } from '../../core/models/prize';
import { User } from '../../core/models/auth';
import { getComponentErrorMessage } from '../../core/utils/error-presentation';
import { NotificationService } from '../../core/services/notification.service';
import { ConfirmationService } from '../../core/services/confirmation.service';

type ReportsFilter =
  | { kind: 'all' }
  | { kind: 'user'; userId: string }
  | { kind: 'judge'; judgeId: string }
  | { kind: 'application'; applicationId: string }
  | { kind: 'award'; awardId: string }
  | { kind: 'type'; typeId: string };

type ReportDateFilter = 'all' | 'today' | 'week' | 'month' | 'year' | 'custom';

interface OptionItem {
  id: string;
  label: string;
}

interface AwardOption extends OptionItem {
  typeId: string | null;
}

@Component({
  selector: 'app-reports',
  templateUrl: './reports.component.html',
  styleUrls: ['./reports.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReportsComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();

  readonly roleArea: 'admin' | 'supervisor' | 'applicant' | 'judge';
  private currentUser: User | null = null;

  private readonly SCIENTIFIC_PUBLISHING_TITLE = 'جائزة مساهمة تكليف النشر العلمى';

  // ============ Data ============
  private allFetchedReports: Report[] = [];
  reports: Report[] = [];

  get generatedReports(): Report[] {
    return this.reports.filter((r) => r.fileType !== 'upload');
  }

  get signedReports(): Report[] {
    return this.reports.filter((r) => r.fileType === 'upload');
  }

  selectedPrize: Prize | null = null;
  selectedSector: any | null = null;

  // ============ UI State ============
  loading = false;

  private readonly notificationService = inject(NotificationService);
  private _error: string | null = null;

  get error(): string | null {
    return this._error;
  }

  set error(value: string | null) {
    this._error = value;
    if (value) this.notificationService.showError(value, value);
  }

  fileLoading: Record<string, boolean> = {};
  deletingReportId: string | null = null;

  // ============ Pagination ============
  page = 1;
  pages = 1;
  total = 0;
  readonly limit = 20;

  // ============ Current Filter ============
  currentFilter: ReportsFilter = { kind: 'all' };
  filterLabel = 'كل التقارير';

  // ============ Search Inputs ============
  searchTerm = '';
  selectedApplicantId = '';
  applicantOptions: OptionItem[] = [];
  dateFilter: ReportDateFilter = 'all';
  fromDate = '';
  toDate = '';
  private searchDebounceTimer: number | null = null;

  // ============ Dropdown Filters ============
  typeOptions: OptionItem[] = [];
  selectedTypeId = '';
  typesLoading = false;

  private allAwardOptions: AwardOption[] = [];
  awardOptions: AwardOption[] = [];
  selectedAwardId = '';
  awardsLoading = false;

  private selectedCategoryId = '';
  private isClientSideFiltering = false;

  constructor(
    route: ActivatedRoute,
    private reportsService: ReportsService,
    private fileService: FileService,
    private prizeService: PrizeService,
    private awardService: AwardService,
    private selectedPrizeService: SelectedPrizeService,
    private authService: AuthService,
    private router: Router,
    private cdr: ChangeDetectorRef,
    private previewService: AttachmentPreviewService,
    private confirmationService: ConfirmationService
  ) {
    const ra = route.snapshot.data['roleArea'];
    this.roleArea = ra === 'supervisor' || ra === 'applicant' || ra === 'judge' ? ra : 'admin';
  }

  get isApplicant(): boolean { return this.roleArea === 'applicant'; }
  get isJudge(): boolean { return this.roleArea === 'judge'; }
  private get needsUser(): boolean { return this.isApplicant || this.isJudge; }
  private get useClientSide(): boolean { return this.isClientSideFiltering || this.isJudge; }

  ngOnInit(): void {
    const user$ = this.needsUser ? this.authService.currentUser$ : of(null);

    combineLatest([user$, this.selectedPrizeService.selectedPrize$])
      .pipe(takeUntil(this.destroy$))
      .subscribe(([user, prize]) => {
        this.currentUser = user;
        this.selectedPrize = prize;
        this.selectedSector = this.selectedPrizeService.getSelectedSector();

        if (this.needsUser && !user?.id) return;
        this.loadOptionsThenReports();
      });
  }

  ngOnDestroy(): void {
    if (this.searchDebounceTimer !== null) window.clearTimeout(this.searchDebounceTimer);
    this.destroy$.next();
    this.destroy$.complete();
  }

  get isScientificPublishingSelected(): boolean {
    if (!this.selectedTypeId) return false;
    return this.getTypeLabel(this.selectedTypeId) === this.SCIENTIFIC_PUBLISHING_TITLE;
  }

  get hasDateFilter(): boolean {
    return this.dateFilter !== 'all';
  }

  get hasAdvancedFilters(): boolean {
    return !!this.searchTerm.trim() || !!this.selectedApplicantId || this.hasDateFilter;
  }

  get hasActiveFilters(): boolean {
    return this.currentFilter.kind !== 'all' || this.hasAdvancedFilters;
  }

  get activeFilterLabel(): string {
    const parts: string[] = [];
    if (this.searchTerm.trim()) parts.push(`بحث: ${this.searchTerm.trim()}`);
    if (this.selectedApplicantId) parts.push(`المتقدم: ${this.getApplicantLabel(this.selectedApplicantId)}`);
    if (this.hasDateFilter) parts.push(this.getDateFilterLabel());

    if (!this.selectedPrize && (this.selectedTypeId || this.selectedAwardId)) {
      if (this.selectedTypeId) parts.push(`النوع: ${this.getTypeLabel(this.selectedTypeId)}`);
      if (this.selectedAwardId) parts.push(`الجائزة: ${this.getAwardLabel(this.selectedAwardId)}`);
    }

    return parts.join(' — ') || 'كل التقارير';
  }

  get displayAwardColumn(): boolean {
    const uniqueTypes = new Set(this.reports.map((r) => this.getTypeTitle(r)).filter((t) => t !== '—'));
    return uniqueTypes.size > 1;
  }

  getDisplayFilename(filename?: string | null): string {
    if (!filename) return '—';
    const parts = filename.split('/');
    const lastPart = parts[parts.length - 1] || filename;
    if (lastPart.length > 30) {
      const ext = lastPart.includes('.') ? lastPart.split('.').pop() : '';
      const shortName = lastPart.slice(0, 25);
      return ext ? `${shortName}...${ext}` : `${shortName}...`;
    }
    return lastPart;
  }

  private isOwnReport(report: Report): boolean {
    const uid = this.currentUser?.id;
    const applicantId = this.getApplicantId(report);
    return !!uid && !!applicantId && applicantId === uid;
  }

  private loadOptionsThenReports(): void {
    this.typesLoading = true;
    this.awardsLoading = true;
    this.cdr.markForCheck();

    const types$ = this.prizeService.getPrizes().pipe(catchError(() => of({ success: true, data: [] } as any)));
    const awards$ = this.awardService.getAwards().pipe(catchError(() => of({ success: true, data: [] } as any)));

    forkJoin([types$, awards$]).pipe(takeUntil(this.destroy$)).subscribe({
      next: ([typesRes, awardsRes]: any[]) => {
        this.typeOptions = (typesRes?.data || []).map((p: any) => ({ id: p._id, label: p.title || '—' }));
        this.allAwardOptions = (awardsRes?.data || []).map((a: any) => ({ id: a._id, label: a.title || '—', typeId: this.extractRefId(a.type) }));
        
        this.typesLoading = false;
        this.awardsLoading = false;

        if (this.selectedPrize?._id) {
          this.selectedTypeId = this.selectedPrize._id;
          this.filterAwardsByType();
          this.selectedCategoryId = this.selectedSector ? this.selectedSector._id : '';
          this.isClientSideFiltering = true;
          this.currentFilter = { kind: 'type', typeId: this.selectedTypeId };
          this.filterLabel = `نوع الجائزة: ${this.selectedPrize.title}`;
        } else {
          this.selectedTypeId = '';
          this.selectedAwardId = '';
          this.selectedCategoryId = '';
          this.awardOptions = [...this.allAwardOptions];
          this.isClientSideFiltering = false;
          this.currentFilter = { kind: 'all' };
          this.filterLabel = 'كل التقارير';
        }
        this.page = 1;
        this.loadReports();
      },
      error: () => {
        this.typesLoading = false;
        this.awardsLoading = false;
        this.loadReports();
      },
    });
  }

  loadReports(): void {
    if (this.needsUser && !this.currentUser?.id) {
      this.error = 'يجب تسجيل الدخول أولاً';
      return;
    }

    this.loading = true;
    this.error = null;
    this.cdr.markForCheck();

    const params = { page: this.page, limit: this.limit };
    const clientSide = this.useClientSide;

    let request$: ReturnType<ReportsService['getAllReports']>;
    if (this.isApplicant) {
      const uid = this.currentUser!.id;
      request$ = clientSide ? this.reportsService.getReportsByUser(uid, { page: 1, limit: 100 }) : this.reportsService.getReportsByUser(uid, params);
    } else if (this.isJudge) {
      request$ = this.reportsService.getReportsByJudge(this.currentUser!.id, { page: 1, limit: 100 });
    } else {
      request$ = clientSide ? this.reportsService.getAllReports({ page: 1, limit: 100 }) : this.getRequestObservable(params);
    }

    request$.pipe(
      takeUntil(this.destroy$),
      finalize(() => {
        this.loading = false;
        this.cdr.markForCheck();
      })
    ).subscribe({
      next: (res: ReportsResponse) => {
        const fetched = res.data || [];
        this.allFetchedReports = this.isJudge ? fetched.filter((r) => !this.isOwnReport(r)) : fetched;
        this.updateApplicantOptions();
        if (clientSide) {
          this.applyClientSideFilters();
        } else {
          this.reports = this.allFetchedReports;
          this.total = res.total ?? this.allFetchedReports.length;
          this.pages = res.pages ?? 1;
        }
        this.cdr.markForCheck();
      },
      error: (err: HttpErrorResponse | { message?: string }) => {
        this.error = getComponentErrorMessage(err, 'فشل تحميل التقارير');
        this.reports = [];
        this.allFetchedReports = [];
        this.total = 0;
        this.pages = 1;
        this.cdr.markForCheck();
      },
    });
  }

  private getRequestObservable(params: { page: number; limit: number }) {
    const f = this.currentFilter;
    switch (f.kind) {
      case 'user': return this.reportsService.getReportsByUser(f.userId, params);
      case 'judge': return this.reportsService.getReportsByJudge(f.judgeId, params);
      case 'application': return this.reportsService.getReportsByApplication(f.applicationId, params);
      case 'award': return this.reportsService.getReportsByAward(f.awardId, params);
      case 'type': return this.reportsService.getAllReports({ page: 1, limit: 1000 });
      default: return this.reportsService.getAllReports(params);
    }
  }

  private applyClientSideFilters(): void {
    let filtered = [...this.allFetchedReports];

    if (this.selectedTypeId) {
      const allowedAwardIds = new Set(this.allAwardOptions.filter((a) => a.typeId === this.selectedTypeId).map((a) => a.id));
      filtered = filtered.filter((r) => {
        const awardId = this.getAwardId(r);
        return awardId ? allowedAwardIds.has(awardId) : false;
      });
    }

    if (this.selectedAwardId) filtered = filtered.filter((r) => this.getAwardId(r) === this.selectedAwardId);
    if (this.selectedCategoryId) filtered = filtered.filter((r) => this.getCategoryId(r) === this.selectedCategoryId);
    if (this.selectedApplicantId) filtered = filtered.filter((r) => this.getApplicantId(r) === this.selectedApplicantId);

    const searchTerm = this.searchTerm.trim().toLowerCase();
    if (searchTerm) filtered = filtered.filter((r) => this.getReportSearchText(r).includes(searchTerm));
    if (this.hasDateFilter) filtered = filtered.filter((r) => this.matchesDateFilter(r));

    this.total = filtered.length;
    this.pages = Math.max(1, Math.ceil(this.total / this.limit));
    if (this.page > this.pages) this.page = 1;

    const start = (this.page - 1) * this.limit;
    this.reports = filtered.slice(start, start + this.limit);
  }

  private getReportSearchText(report: Report): string {
    return [report._id, report.filename, this.getApplicantName(report), this.getApplicantEmail(report), this.getApplicationId(report) || ''].filter(Boolean).join(' ').toLowerCase();
  }

  private matchesDateFilter(report: Report): boolean {
    if (!this.hasDateFilter) return true;
    if (!report.createdAt) return false;
    const reportDate = new Date(report.createdAt);
    if (Number.isNaN(reportDate.getTime())) return false;
    const reportDay = new Date(reportDate.getFullYear(), reportDate.getMonth(), reportDate.getDate()).getTime();

    if (this.dateFilter === 'custom') {
      const from = this.parseDateInput(this.fromDate);
      const to = this.parseDateInput(this.toDate);
      if (from === null && to === null) return true;
      if (from !== null && reportDay < from) return false;
      if (to !== null && reportDay > to) return false;
      return true;
    }

    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    let start = today.getTime();
    let end = start;

    switch (this.dateFilter) {
      case 'today': end = start + 86_400_000 - 1; break;
      case 'week': {
        const weekStart = new Date(today);
        weekStart.setDate(weekStart.getDate() - weekStart.getDay());
        start = weekStart.getTime();
        end = start + 7 * 86_400_000 - 1;
        break;
      }
      case 'month': start = new Date(now.getFullYear(), now.getMonth(), 1).getTime(); end = new Date(now.getFullYear(), now.getMonth() + 1, 1).getTime() - 1; break;
      case 'year': start = new Date(now.getFullYear(), 0, 1).getTime(); end = new Date(now.getFullYear() + 1, 0, 1).getTime() - 1; break;
      default: return true;
    }
    return reportDay >= start && reportDay <= end;
  }

  private parseDateInput(value: string): number | null {
    if (!value) return null;
    const [year, month, day] = value.split('-').map(Number);
    return (!year || !month || !day) ? null : new Date(year, month - 1, day).getTime();
  }

  private getDateFilterLabel(): string {
    switch (this.dateFilter) {
      case 'today': return 'اليوم';
      case 'week': return 'هذا الأسبوع';
      case 'month': return 'هذا الشهر';
      case 'year': return 'هذا العام';
      case 'custom':
        if (this.fromDate && this.toDate) return `من ${this.fromDate} إلى ${this.toDate}`;
        if (this.fromDate) return `من ${this.fromDate}`;
        if (this.toDate) return `حتى ${this.toDate}`;
        return 'نطاق مخصص';
      default: return 'كل التواريخ';
    }
  }

  private getApplicantLabel(id: string): string {
    return this.applicantOptions.find((u) => u.id === id)?.label || id;
  }

  private updateApplicantOptions(): void {
    const options = new Map<string, string>();
    for (const report of this.allFetchedReports) {
      const id = this.getApplicantId(report);
      const name = this.getApplicantName(report);
      if (!id || name === '—') continue;
      const email = this.getApplicantEmail(report);
      options.set(id, email !== '—' ? `${name} — ${email}` : name);
    }
    this.applicantOptions = Array.from(options.entries()).map(([id, label]) => ({ id, label }));
  }

  onSearchChange(): void {
    if (this.searchDebounceTimer !== null) window.clearTimeout(this.searchDebounceTimer);
    this.searchDebounceTimer = window.setTimeout(() => {
      this.searchDebounceTimer = null;
      this.applyAdvancedFilterChange();
    }, 250);
    this.cdr.markForCheck();
  }

  onDateFilterChange(): void {
    if (this.dateFilter !== 'custom') { this.fromDate = ''; this.toDate = ''; }
    this.applyAdvancedFilterChange();
  }

  onCustomDateChange(): void { this.applyAdvancedFilterChange(); }

  onApplicantChange(): void {
    this.selectedApplicantId = this.selectedApplicantId || '';
    this.page = 1;
    this.isClientSideFiltering = this.hasAdvancedFilters || !!this.selectedTypeId;
    this.loadReports();
  }

  private applyAdvancedFilterChange(): void {
    this.page = 1;
    this.isClientSideFiltering = this.hasAdvancedFilters || !!this.selectedTypeId;
    this.loadReports();
  }

  onTypeChange(): void {
    this.selectedTypeId = this.selectedTypeId || '';
    this.selectedAwardId = '';
    this.filterAwardsByType();
    if (this.selectedTypeId) {
      this.isClientSideFiltering = true;
      this.currentFilter = { kind: 'type', typeId: this.selectedTypeId };
    } else {
      this.isClientSideFiltering = this.hasAdvancedFilters;
      this.currentFilter = { kind: 'all' };
    }
    this.page = 1;
    this.loadReports();
  }

  onAwardChange(): void {
    this.selectedAwardId = this.selectedAwardId || '';
    if (this.selectedAwardId) {
      this.isClientSideFiltering = this.hasAdvancedFilters;
      this.currentFilter = { kind: 'award', awardId: this.selectedAwardId };
    } else {
      this.isClientSideFiltering = this.hasAdvancedFilters || !!this.selectedTypeId;
      this.currentFilter = this.selectedTypeId ? { kind: 'type', typeId: this.selectedTypeId } : { kind: 'all' };
    }
    this.page = 1;
    this.loadReports();
  }

  private getTypeLabel(id: string): string { return this.typeOptions.find((t) => t.id === id)?.label || id; }
  private getAwardLabel(id: string): string { return this.allAwardOptions.find((a) => a.id === id)?.label || id; }

  private filterAwardsByType(): void {
    this.awardOptions = !this.selectedTypeId ? [...this.allAwardOptions] : this.allAwardOptions.filter((a) => a.typeId === this.selectedTypeId);
    this.cdr.markForCheck();
  }

  extractRefId(ref: any): string | null {
    if (!ref) return null;
    if (typeof ref === 'string') return ref;
    return ref._id || ref.id || null;
  }

  private getAwardId(report: Report): string | null { return this.extractRefId(this.extractAwardRef(report)); }
  private getCategoryId(report: Report): string | null { return this.extractRefId(this.extractCategoryRef(report)); }

  viewReport(report: Report): void {
    if (!report?.filename) { this.error = 'لا يوجد ملف تقرير'; return; }
    if (this.fileLoading[report._id]) return;

    this.fileLoading[report._id] = true;
    this.cdr.markForCheck();

    this.fileService.fetchReportViewBlob({ filename: report.filename }).pipe(
      takeUntil(this.destroy$),
      finalize(() => { this.fileLoading[report._id] = false; this.cdr.markForCheck(); })
    ).subscribe({
      next: (blob) => this.previewService.open(blob, report.filename),
      error: async (err) => {
        const msg = await this.fileService.parseBlobError(err);
        this.error = getComponentErrorMessage(err, msg);
      },
    });
  }

  downloadReport(report: Report): void {
    if (!report?.filename) { this.error = 'لا يوجد ملف تقرير'; return; }
    if (this.fileLoading[report._id]) return;

    this.fileLoading[report._id] = true;
    this.cdr.markForCheck();

    this.fileService.downloadReport({ filename: report.filename }, report.filename || 'report.pdf').pipe(
      takeUntil(this.destroy$),
      finalize(() => { this.fileLoading[report._id] = false; this.cdr.markForCheck(); })
    ).subscribe({
      next: () => this.notificationService.showSuccess('تم تحميل التقرير بنجاح'),
      error: async (err) => {
        const msg = await this.fileService.parseBlobError(err);
        this.error = getComponentErrorMessage(err, msg);
      },
    });
  }

  clearAllFilters(): void {
    this.searchTerm = '';
    this.selectedApplicantId = '';
    this.dateFilter = 'all';
    this.fromDate = '';
    this.toDate = '';
    this.selectedAwardId = '';

    if (this.searchDebounceTimer !== null) { window.clearTimeout(this.searchDebounceTimer); this.searchDebounceTimer = null; }

    if (this.selectedPrize?._id) {
      this.selectedTypeId = this.selectedPrize._id;
      this.filterAwardsByType();
      this.selectedCategoryId = this.selectedSector ? this.selectedSector._id : '';
      this.isClientSideFiltering = true;
      this.currentFilter = { kind: 'type', typeId: this.selectedTypeId };
    } else {
      this.selectedTypeId = '';
      this.selectedCategoryId = '';
      this.awardOptions = [...this.allAwardOptions];
      this.isClientSideFiltering = false;
      this.currentFilter = { kind: 'all' };
    }
    this.page = 1;
    this.loadReports();
  }

  goToPage(p: number): void {
    if (p < 1 || p > this.pages || p === this.page) return;
    this.page = p;
    if (this.useClientSide) { this.applyClientSideFilters(); this.cdr.markForCheck(); } 
    else { this.loadReports(); }
  }

  viewApplication(report: Report): void {
    if (this.isApplicant) {
      const awardId = this.getAwardId(report);
      if (!awardId) return;
      this.router.navigate(['/applicant/award-details'], {
        queryParams: { awardId, categoryId: this.getCategoryId(report) || undefined, prizeId: this.extractRefId(this.extractTypeRef(report)) || undefined, mode: 'view' },
      });
      return;
    }
    const appId = this.getApplicationId(report);
    if (!appId) return;
    this.router.navigate([`/${this.roleArea}/applications`, appId], { queryParams: { mode: 'view' } });
  }

  isFileLoading(report: Report): boolean { return !!this.fileLoading[report._id]; }

  deleteReport(report: Report): void {
    if (!report?._id || this.deletingReportId) return;
    this.confirmationService.confirmAction('deleteReport').then((confirmed) => {
      if (!confirmed) return;
      this.deletingReportId = report._id;
      this.cdr.markForCheck();
      this.reportsService.deleteReportById(report._id).pipe(
        takeUntil(this.destroy$),
        finalize(() => { this.deletingReportId = null; this.cdr.markForCheck(); })
      ).subscribe({
        next: (res) => { this.notificationService.showSuccess(res.message || 'تم الحذف'); this.loadReports(); },
        error: (err) => { this.error = getComponentErrorMessage(err, 'فشل الحذف'); },
      });
    });
  }

  // ======== Extractors & Display Helpers ========
  private extractApplicant(report: Report): any {
    const r: any = report;
    if (r.applicantId && typeof r.applicantId === 'object') return r.applicantId;
    if (r.applicationId?.applicantId && typeof r.applicationId.applicantId === 'object') return r.applicationId.applicantId;
    if (r.userId && typeof r.userId === 'object') return r.userId;
    if (r.applicationId?.userId && typeof r.applicationId.userId === 'object') return r.applicationId.userId;
    return null;
  }

  private extractAwardRef(report: Report): any {
    const r: any = report;
    if (r.awardId) return r.awardId;
    if (r.award) return r.award;
    if (r.applicationId && typeof r.applicationId === 'object') return r.applicationId.awardId || r.applicationId.award;
    return null;
  }

  private extractCategoryRef(report: Report): any {
    const r: any = report;
    if (r.category) return r.category;
    if (r.categoryId) return r.categoryId;
    if (r.applicationId && typeof r.applicationId === 'object') return r.applicationId.category || r.applicationId.categoryId;
    return null;
  }

  private extractTypeRef(report: Report): any {
    const r: any = report;
    if (r.type) return r.type;
    if (r.prize) return r.prize;
    if (r.typeId) return r.typeId;
    if (r.applicationId && typeof r.applicationId === 'object') return r.applicationId.type || r.applicationId.prize || r.applicationId.typeId;
    return null;
  }

  getApplicantName(report: Report): string {
    const a = this.extractApplicant(report);
    return a ? (a.fullName || a.name || a.fullNameAr || a.email || '—') : '—';
  }

  getApplicantEmail(report: Report): string {
    const a = this.extractApplicant(report);
    return a ? (a.email || a.emailAddress || '—') : '—';
  }

  getApplicantInitial(report: Report): string {
    const name = this.getApplicantName(report);
    return (!name || name === '—') ? '?' : name.trim().charAt(0).toUpperCase();
  }

  getApplicantId(report: Report): string | null {
    const r: any = report;
    const direct = this.extractRefId(r.applicantId);
    if (direct) return direct;
    if (r.applicationId && typeof r.applicationId === 'object') {
      const fromApp = this.extractRefId(r.applicationId.applicantId);
      if (fromApp) return fromApp;
      const fromUser = this.extractRefId(r.applicationId.userId);
      if (fromUser) return fromUser;
    }
    return this.extractRefId(r.userId);
  }

  getTypeTitle(report: Report): string {
    const t: any = this.extractTypeRef(report);
    if (t && typeof t === 'object' && t.title) return t.title;
    const typeId = this.extractRefId(t);
    if (typeId) {
      const fromTypes = this.typeOptions.find((o) => o.id === typeId);
      if (fromTypes?.label) return fromTypes.label;
    }
    const awardId = this.extractRefId(this.extractAwardRef(report));
    if (awardId) {
      const award = this.allAwardOptions.find((a) => a.id === awardId);
      if (award?.typeId) {
        const fromTypes = this.typeOptions.find((o) => o.id === award.typeId);
        if (fromTypes?.label) return fromTypes.label;
      }
    }
    return '—';
  }

  getAwardTitle(report: Report): string {
    const a: any = this.extractAwardRef(report);
    if (a && typeof a === 'object' && a.title) return a.title;
    const refId = this.extractRefId(a);
    if (refId) {
      const fromOptions = this.allAwardOptions.find((o) => o.id === refId);
      if (fromOptions?.label) return fromOptions.label;
      return '—';
    }
    if (typeof a === 'string') return a;
    return '—';
  }

  getApplicationId(report: Report): string | null {
    const a: any = report.applicationId;
    if (!a) return null;
    if (typeof a === 'string') return a;
    return a._id || a.id || null;
  }

  trackByReportId(_: number, r: Report): string { return r._id; }
}