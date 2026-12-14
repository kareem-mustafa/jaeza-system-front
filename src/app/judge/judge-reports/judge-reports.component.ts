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
import { Router } from '@angular/router';
import { Subject, takeUntil, finalize, combineLatest, forkJoin, of } from 'rxjs';
import { catchError, distinctUntilChanged } from 'rxjs/operators';
import { HttpErrorResponse } from '@angular/common/http';

import { ReportsService } from '../../core/services/reports.service';
import { FileService } from '../../core/services/attachment.service';
import { AttachmentPreviewService } from '../../core/services/attachment-preview.service';
import { PrizeService } from '../../core/services/prize.service';
import { AwardService } from '../../core/services/award.service';
import { CategoryService } from '../../core/services/category.service';
import { SelectedPrizeService } from '../../core/services/selected-prize.service';
import { AuthService } from '../../core/services/auth.service';

import { Report, DeleteReportResponse } from '../../core/models/reports';
import { Prize } from '../../core/models/prize';
import { User } from '../../core/models/auth';
import { getComponentErrorMessage } from '../../core/utils/error-presentation';
import { NotificationService } from '../../core/services/notification.service';
import { ConfirmationService } from '../../core/services/confirmation.service';
import { DropdownPortal } from '../../core/utils/dropdown-portal';

type ReportDateFilter = 'all' | 'today' | 'week' | 'month' | 'year' | 'custom';

interface OptionItem {
  id: string;
  label: string;
}

interface AwardOption extends OptionItem {
  typeId: string | null;
}

@Component({
  selector: 'app-judge-reports',
  templateUrl: './judge-reports.component.html',
  styleUrls: [
    '../../shared/reports/reports.component.css',
    './judge-reports.component.css',
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class JudgeReportsComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();

  private readonly SCIENTIFIC_PUBLISHING_TITLE = 'جائزة مساهمة تكليف النشر العلمى';

  // ============ Current User & Prize ============
  private currentUser: User | null = null;
  selectedPrize: Prize | null = null;
  selectedSector: any | null = null; // ✅ إضافة القطاع للبانر

  readonly isApplicant = true;

  // ============ Data ============
  private allFetchedReports: Report[] = [];
  reports: Report[] = [];

  get generatedReports(): Report[] {
    return this.reports.filter((r) => r.fileType !== 'upload');
  }

  get signedReports(): Report[] {
    return this.reports.filter((r) => r.fileType === 'upload');
  }

  // ============ UI State ============
  loading = false;

  private readonly notificationService = inject(NotificationService);
  private _error: string | null = null;
  private _successMessage: string | null = null;

  get error(): string | null { return this._error; }
  set error(value: string | null) {
    this._error = value;
    if (value) this.notificationService.showError(value, value);
  }

  get successMessage(): string | null { return this._successMessage; }
  set successMessage(value: string | null) {
    this._successMessage = value;
    if (value) this.notificationService.showSuccess(value);
  }

  fileLoading: Record<string, boolean> = {};
  deletingReportId: string | null = null;

  // ============ Pagination ============
  page = 1;
  pages = 1;
  total = 0;
  readonly limit = 20;

  // ============ Table Filters ============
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

  private allCategoryOptions: (OptionItem & { typeId: string | null })[] = [];
  categoryOptions: OptionItem[] = [];
  selectedCategoryId = '';
  categoriesLoading = false;

  constructor(
    private reportsService: ReportsService,
    private fileService: FileService,
    private prizeService: PrizeService,
    private awardService: AwardService,
    private categoryService: CategoryService,
    private selectedPrizeService: SelectedPrizeService,
    private authService: AuthService,
    private router: Router,
    private cdr: ChangeDetectorRef,
    private previewService: AttachmentPreviewService,
    private confirmationService: ConfirmationService,
    private hostEl: ElementRef<HTMLElement>
  ) {}

  ngOnInit(): void {
    combineLatest([
      this.authService.currentUser$,
      this.selectedPrizeService.selectedPrize$,
    ])
      .pipe(
        distinctUntilChanged(
          ([prevUser, prevPrize], [user, prize]) =>
            String(prevUser?.id ?? '') === String(user?.id ?? '') &&
            String(prevPrize?._id ?? '') === String(prize?._id ?? ''),
        ),
        takeUntil(this.destroy$),
      )
      .subscribe(([user, prize]) => {
        this.currentUser = user;
        this.selectedPrize = prize;
        
        // ✅ جلب القطاع من اللوكال ستورج
        this.selectedSector = this.selectedPrizeService.getSelectedSector();

        if (user?.id) {
          this.loadOptionsThenReports();
        }
      });
  }

  ngOnDestroy(): void {
    this._awardMenuPortal?.destroy();
    if (this.searchDebounceTimer !== null) {
      window.clearTimeout(this.searchDebounceTimer);
    }
    this.destroy$.next();
    this.destroy$.complete();
  }

  // ============ Getters ============
  get isScientificPublishingSelected(): boolean {
    if (!this.selectedTypeId) return false;
    return this.getTypeLabel(this.selectedTypeId) === this.SCIENTIFIC_PUBLISHING_TITLE;
  }

  get isScientificPublishingAward(): boolean {
    if (!this.selectedAwardId) return false;
    return this.getAwardLabel(this.selectedAwardId) === this.SCIENTIFIC_PUBLISHING_TITLE;
  }

  get hasDateFilter(): boolean {
    return this.dateFilter !== 'all';
  }

  get hasActiveFilters(): boolean {
    return (
      !!this.searchTerm.trim() ||
      this.hasDateFilter ||
      !!this.selectedTypeId ||
      !!this.selectedAwardId ||
      !!this.selectedCategoryId
    );
  }

  get activeFilterLabel(): string {
    const parts: string[] = [];
    if (this.searchTerm.trim()) parts.push(`بحث: ${this.searchTerm.trim()}`);
    if (this.hasDateFilter) parts.push(this.getDateFilterLabel());
    if (this.selectedTypeId) parts.push(`النوع: ${this.getTypeLabel(this.selectedTypeId)}`);
    if (this.selectedAwardId) parts.push(`الجائزة: ${this.getAwardLabel(this.selectedAwardId)}`);
    if (this.selectedCategoryId && !this.isScientificPublishingSelected) {
      parts.push(`الفئة: ${this.getCategoryLabel(this.selectedCategoryId)}`);
    }
    return parts.join(' — ') || 'كل التقارير';
  }

  get displayAwardColumn(): boolean {
    const uniqueTypes = new Set(
      this.reports.map((r) => this.getTypeTitle(r)).filter((t) => t !== '—')
    );
    return uniqueTypes.size > 1;
  }

  getDisplayFilename(filename?: string | null): string {
    if (!filename) return '—';
    const parts = filename.split('/');
    const lastPart = parts[parts.length - 1] || filename;
    if (lastPart.length > 30) {
      const ext = lastPart.includes('.') ? lastPart.split('.').pop() : '';
      const nameWithoutExt = ext ? lastPart.slice(0, -(ext.length + 1)) : lastPart;
      const shortName = nameWithoutExt.slice(0, 25);
      return ext ? `${shortName}...${ext}` : `${shortName}...`;
    }
    return lastPart;
  }

  isSameAsAward(report: Report): boolean {
    const typeTitle = this.getTypeTitle(report);
    const awardTitle = this.getAwardTitle(report);
    return typeTitle === awardTitle && typeTitle !== '—';
  }

  private isMyOwnReport(report: Report): boolean {
    const uid = this.currentUser?.id;
    const applicantId = this.getApplicantId(report);
    if (!uid || !applicantId) return true;
    return applicantId === uid;
  }

  // ============ Load Options → Reports ============
  private loadOptionsThenReports(): void {
    this.typesLoading = true;
    this.awardsLoading = true;
    this.categoriesLoading = true;
    this.cdr.markForCheck();

    const types$ = this.prizeService.getPrizes().pipe(catchError(() => of({ data: [] } as any)));
    const awards$ = this.awardService.getAwards().pipe(catchError(() => of({ data: [] } as any)));
    const categories$ = this.categoryService.getCategories().pipe(catchError(() => of({ data: [] } as any)));

    forkJoin([types$, awards$, categories$])
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: ([typesRes, awardsRes, categoriesRes]: any[]) => {
          this.typeOptions = (typesRes?.data || []).map((p: any) => ({ id: p._id, label: p.title || '—' }));
          this.allAwardOptions = (awardsRes?.data || []).map((a: any) => ({ id: a._id, label: a.title || '—', typeId: this.extractRefId(a.type) }));
          this.allCategoryOptions = (categoriesRes?.data || []).map((c: any) => ({ id: c._id, label: c.title || '—', typeId: this.extractRefId(c.type) }));

          this.typesLoading = false;
          this.awardsLoading = false;
          this.categoriesLoading = false;

          if (this.selectedPrize?._id) {
            this.selectedTypeId = this.selectedPrize._id;
            this.filterAwardsByType();
            this.filterCategoriesByType();

            const sector = this.selectedPrizeService.getSelectedSector();
            this.selectedCategoryId = sector && String(sector.typeId) === String(this.selectedPrize._id) ? sector._id : '';
          } else {
            this.selectedTypeId = '';
            this.selectedAwardId = '';
            this.selectedCategoryId = '';
            this.awardOptions = [...this.allAwardOptions];
            this.categoryOptions = [...this.allCategoryOptions];
          }

          this.page = 1;
          this.cdr.markForCheck();
          this.loadReports();
        },
        error: () => {
          this.typesLoading = false;
          this.awardsLoading = false;
          this.categoriesLoading = false;
          this.cdr.markForCheck();
          this.loadReports();
        },
      });
  }

  // ============ Load Reports ============
  loadReports(): void {
    if (!this.currentUser?.id) {
      this.error = 'يجب تسجيل الدخول أولاً';
      return;
    }

    this.loading = true;
    this.error = null;
    this.cdr.markForCheck();

    this.reportsService
      .getReportsByUser(this.currentUser.id, { page: 1, limit: 100 })
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.loading = false;
          this.cdr.markForCheck();
        })
      )
      .subscribe({
        next: (res) => {
          // الباك يعيد للمحكّم: ما أنشأه أو رفعه هو + تقرير مشرف طلبه الشخصي الموقّع
          this.allFetchedReports = res.data || [];
          this.updateApplicantOptions();
          this.applyClientSideFilters();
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

  // ============ Client-side Filtering ============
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
    if (this.selectedCategoryId && !this.isScientificPublishingSelected) filtered = filtered.filter((r) => this.getCategoryId(r) === this.selectedCategoryId);
    if (this.selectedApplicantId) filtered = filtered.filter((r) => this.getApplicantId(r) === this.selectedApplicantId);

    const term = this.searchTerm.trim().toLowerCase();
    if (term) filtered = filtered.filter((r) => this.getReportSearchText(r).includes(term));

    // البحث باسم من أنشأ أو رفع الملف
    const uploaderFilter = this.uploaderFilter.trim().toLowerCase();
    if (uploaderFilter) {
      filtered = filtered.filter((r) => this.getReportOwnerName(r).toLowerCase().includes(uploaderFilter));
    }

    if (this.hasDateFilter) filtered = filtered.filter((r) => this.matchesDateFilter(r));

    this.total = filtered.length;
    this.pages = Math.max(1, Math.ceil(this.total / this.limit));
    if (this.page > this.pages) this.page = 1;

    const start = (this.page - 1) * this.limit;
    this.reports = filtered.slice(start, start + this.limit);
  }

  private getReportSearchText(report: Report): string {
    return [
      report._id,
      report.filename,
      this.getApplicantName(report),
      this.getApplicantEmail(report),
      this.getApplicationId(report) || '',
      this.getReportRefCode(report),
      this.getReportOwnerName(report),
    ].filter(Boolean).join(' ').toLowerCase();
  }

  /** رقم الجائزة المرجعي (مثل AHA-0001) */
  getReportRefCode(report: Report): string {
    const r: any = report;
    const app = r.applicationId;
    return app && typeof app === 'object' ? String(app.referenceCode || '') : '';
  }

  /** صاحب التقرير: من أنشأه أو رفعه — لا صاحب الطلب */
  getReportOwnerName(report: Report): string {
    const r: any = report;
    const owner = r.createdBy && typeof r.createdBy === 'object' ? r.createdBy : null;
    return owner ? String(owner.fullName || owner.name || owner.email || '') : this.getApplicantName(report);
  }

  /** فلتر اسم صاحب التقرير */
  uploaderFilter = '';

  /* ============================================================
     قايمة الجوائز المنسدلة بخانة بحث (البحث باسم الجائزة)
     ============================================================ */

  awardSearchTerm = '';
  awardDropdownOpen = false;

  get selectedAwardLabel(): string {
    return this.awardOptions.find((a) => a.id === this.selectedAwardId)?.label || '';
  }

  get filteredAwardOptions(): AwardOption[] {
    const term = this.awardSearchTerm.trim().toLowerCase();
    if (!term) return this.awardOptions;
    return this.awardOptions.filter((a) => a.label.toLowerCase().includes(term));
  }

  /* القائمة المنسدلة تُنقل لـ <body> (portal) تحت الزر مباشرة وفوق كل العناصر */
  private _awardMenuPortal: DropdownPortal | null = null;

  private get awardMenuPortal(): DropdownPortal {
    return (this._awardMenuPortal ??= new DropdownPortal(
      this.hostEl.nativeElement,
      '.combo-panel',
      { ancestorClass: 'admin-reports', minWidth: 240, maxWidth: 420, maxHeight: 300 },
    ));
  }

  toggleAwardDropdown(): void {
    if (this.awardDropdownOpen) {
      this.closeAwardDropdown();
      return;
    }
    this.awardDropdownOpen = true;
    this.cdr.markForCheck();
    this.awardMenuPortal.schedule();
  }

  closeAwardDropdown(): void {
    this.awardMenuPortal.detach();
    this.awardDropdownOpen = false;
    this.awardSearchTerm = '';
    this.cdr.markForCheck();
  }

  onAwardSelect(awardId: string): void {
    this.selectedAwardId = awardId;
    this.closeAwardDropdown();
    this.onAwardChange();
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: Event): void {
    if (!this.awardDropdownOpen) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest('.combo-panel')) return;
    if (this.awardMenuPortal.containsTarget(target)) return;
    if (!target?.closest('.award-combo')) this.closeAwardDropdown();
  }

  @HostListener('document:keydown.escape')
  onAwardDropdownEscape(): void {
    if (this.awardDropdownOpen) this.closeAwardDropdown();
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

  // ============ Filter Handlers ============
  onSearchChange(): void {
    if (this.searchDebounceTimer !== null) window.clearTimeout(this.searchDebounceTimer);
    this.searchDebounceTimer = window.setTimeout(() => {
      this.searchDebounceTimer = null;
      this.refilter();
    }, 250);
    this.cdr.markForCheck();
  }

  onDateFilterChange(): void {
    if (this.dateFilter !== 'custom') { this.fromDate = ''; this.toDate = ''; }
    this.refilter();
  }

  onCustomDateChange(): void { this.refilter(); }

  onApplicantChange(): void {
    this.selectedApplicantId = this.selectedApplicantId || '';
    this.refilter();
  }

  onTypeChange(): void {
    this.selectedTypeId = this.selectedTypeId || '';
    this.selectedAwardId = '';
    this.selectedCategoryId = '';
    this.filterAwardsByType();
    this.filterCategoriesByType();
    this.refilter();
  }

  onAwardChange(): void {
    this.selectedAwardId = this.selectedAwardId || '';
    this.refilter();
  }

  onCategoryChange(): void {
    this.selectedCategoryId = this.selectedCategoryId || '';
    this.refilter();
  }

  private refilter(): void {
    this.page = 1;
    this.applyClientSideFilters();
    this.cdr.markForCheck();
  }

  clearAllFilters(): void {
    this.searchTerm = '';
    this.selectedApplicantId = '';
    this.dateFilter = 'all';
    this.fromDate = '';
    this.toDate = '';
    this.selectedAwardId = '';
    this.selectedCategoryId = '';
    this.closeAwardDropdown();

    if (this.searchDebounceTimer !== null) {
      window.clearTimeout(this.searchDebounceTimer);
      this.searchDebounceTimer = null;
    }

    if (this.selectedPrize?._id) {
      this.selectedTypeId = this.selectedPrize._id;
      const sector = this.selectedPrizeService.getSelectedSector();
      this.selectedCategoryId = sector && String(sector.typeId) === String(this.selectedPrize._id) ? sector._id : '';
    } else {
      this.selectedTypeId = '';
    }

    this.filterAwardsByType();
    this.filterCategoriesByType();
    this.refilter();
  }

  // ============ Filter Helpers ============
  private getTypeLabel(id: string): string {
    const fromOptions = this.typeOptions.find((t) => t.id === id)?.label;
    if (fromOptions) return fromOptions;
    if (this.selectedPrize?._id === id) return this.selectedPrize.title;
    return id;
  }

  private getAwardLabel(id: string): string {
    return this.allAwardOptions.find((a) => a.id === id)?.label || id;
  }

  private getCategoryLabel(id: string): string {
    return this.allCategoryOptions.find((c) => c.id === id)?.label || id;
  }

  private filterAwardsByType(): void {
    if (!this.selectedTypeId) {
      this.awardOptions = [...this.allAwardOptions];
    } else {
      this.awardOptions = this.allAwardOptions.filter((a) => a.typeId === this.selectedTypeId);
    }
    this.cdr.markForCheck();
  }

  private filterCategoriesByType(): void {
    if (this.isScientificPublishingSelected) {
      this.categoryOptions = [];
      this.selectedCategoryId = '';
    } else if (!this.selectedTypeId) {
      this.categoryOptions = [...this.allCategoryOptions];
    } else {
      this.categoryOptions = this.allCategoryOptions.filter((c) => c.typeId === this.selectedTypeId);
    }
    this.cdr.markForCheck();
  }

  extractRefId(ref: any): string | null {
    if (!ref) return null;
    if (typeof ref === 'string') return ref;
    return ref._id || ref.id || null;
  }

  private getAwardId(report: Report): string | null {
    return this.extractRefId(this.extractAwardRef(report));
  }

  private getCategoryId(report: Report): string | null {
    return this.extractRefId(this.extractCategoryRef(report));
  }

  // ============ Report View / Download ============
  viewReport(report: Report): void {
    if (!report?.filename) { this.showError('لا يوجد ملف تقرير لهذا الصف'); return; }
    const key = report._id;
    if (this.fileLoading[key]) return;

    this.fileLoading[key] = true;
    this.error = null;
    this.cdr.markForCheck();

    this.fileService.fetchReportViewBlob({ filename: report.filename }).pipe(
      takeUntil(this.destroy$),
      finalize(() => { this.fileLoading[key] = false; this.cdr.markForCheck(); })
    ).subscribe({
      next: (blob: Blob) => this.previewService.open(blob, report.filename),
      error: async (err: unknown) => {
        const msg = await this.fileService.parseBlobError(err);
        this.showError(getComponentErrorMessage(err, msg));
      },
    });
  }

  downloadReport(report: Report): void {
    if (!report?.filename) { this.showError('لا يوجد ملف تقرير لهذا الصف'); return; }
    const key = report._id;
    if (this.fileLoading[key]) return;

    this.fileLoading[key] = true;
    this.error = null;
    this.cdr.markForCheck();

    const fallbackName = report.filename || 'report.pdf';

    this.fileService.downloadReport({ filename: report.filename }, fallbackName).pipe(
      takeUntil(this.destroy$),
      finalize(() => { this.fileLoading[key] = false; this.cdr.markForCheck(); })
    ).subscribe({
      next: () => this.showSuccess('تم تحميل التقرير بنجاح'),
      error: async (err: unknown) => {
        const msg = await this.fileService.parseBlobError(err);
        this.showError(getComponentErrorMessage(err, msg));
      },
    });
  }

  // ============ Pagination ============
  goToPage(p: number): void {
    if (p < 1 || p > this.pages || p === this.page) return;
    this.page = p;
    this.applyClientSideFilters();
    this.cdr.markForCheck();
  }

  isFileLoading(report: Report): boolean { return !!this.fileLoading[report._id]; }

  // ============ Delete ============
  deleteReport(report: Report): void {
    if (!report?._id || this.deletingReportId) return;

    this.confirmationService.confirm(
      `هل أنت متأكد من حذف التقرير "${report.filename || report._id}"؟ لا يمكن التراجع عن هذا الإجراء.`,
      { title: 'حذف التقرير', confirmText: 'حذف', cancelText: 'إلغاء', tone: 'danger' }
    ).then((confirmed) => {
      if (!confirmed) return;

      this.deletingReportId = report._id;
      this.error = null;
      this.cdr.markForCheck();

      this.reportsService.deleteReportById(report._id).pipe(
        takeUntil(this.destroy$),
        finalize(() => { this.deletingReportId = null; this.cdr.markForCheck(); })
      ).subscribe({
        next: (res: DeleteReportResponse) => {
          this.showSuccess(res.message || 'تم حذف التقرير بنجاح');
          this.loadReports();
        },
        error: (err) => { this.showError(getComponentErrorMessage(err, 'فشل حذف التقرير')); },
      });
    });
  }

  // ============ Navigation ============
  viewApplication(report: Report): void {
    const appId = this.getApplicationId(report);
    if (!appId) return;

    const isScientific =
      this.isScientificPublishingSelected ||
      this.isScientificPublishingAward ||
      this.getAwardTitle(report) === this.SCIENTIFIC_PUBLISHING_TITLE ||
      this.getTypeTitle(report) === this.SCIENTIFIC_PUBLISHING_TITLE;

    if (isScientific) {
      this.router.navigate(['/judge/scientific-publishing', appId, 'edit'], { queryParams: { mode: 'view' } });
      return;
    }

    this.router.navigate(['/judge/applications', appId], { queryParams: { mode: 'view' } });
  }

  getApplicationId(report: Report): string | null {
    const a: any = report.applicationId;
    if (!a) return null;
    if (typeof a === 'string') return a;
    return a._id || a.id || null;
  }

  // ============ Extractors ============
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

  // ============ Display Helpers — Applicant ============
  getApplicantName(report: Report): string {
    const a = this.extractApplicant(report);
    if (!a) return '—';
    return a.fullName || a.name || a.fullNameAr || a.email || '—';
  }

  getApplicantEmail(report: Report): string {
    const a = this.extractApplicant(report);
    if (!a) return '—';
    return a.email || a.emailAddress || '—';
  }

  getApplicantInitial(report: Report): string {
    const name = this.getApplicantName(report);
    if (!name || name === '—') return '?';
    return name.trim().charAt(0).toUpperCase();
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

  // ============ Display Helpers — Award / Category / Type ============
  getTypeTitle(report: Report): string {
    const t: any = this.extractTypeRef(report);
    if (t && typeof t === 'object' && t.title) return t.title;
    const typeId = this.extractRefId(t);
    if (typeId) {
      const fromTypes = this.typeOptions.find((o) => o.id === typeId);
      if (fromTypes?.label) return fromTypes.label;
    }
    const awardId = this.getAwardId(report);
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

  getCategoryTitle(report: Report): string {
    const c: any = this.extractCategoryRef(report);
    if (c && typeof c === 'object' && c.title) return c.title;
    const refId = this.extractRefId(c);
    if (refId) {
      const fromOptions = this.allCategoryOptions.find((o) => o.id === refId);
      if (fromOptions?.label) return fromOptions.label;
      return '—';
    }
    if (typeof c === 'string') return c;

    const awardTitle = this.getAwardTitle(report);
    const typeTitle = this.getTypeTitle(report);
    if (awardTitle === this.SCIENTIFIC_PUBLISHING_TITLE || typeTitle === this.SCIENTIFIC_PUBLISHING_TITLE) {
      return 'لا ينطبق';
    }
    return '—';
  }

  // ============ Date Helpers ============
  formatDateTime(date?: string | null): string {
    if (!date) return '—';
    try {
      const d = new Date(date);
      if (isNaN(d.getTime())) return '—';
      const dateStr = new Intl.DateTimeFormat('ar-EG', { day: 'numeric', month: 'short', year: 'numeric' }).format(d);
      const timeStr = new Intl.DateTimeFormat('ar-EG', { hour: '2-digit', minute: '2-digit' }).format(d);
      return `${dateStr} — ${timeStr}`;
    } catch { return '—'; }
  }

  trackByReportId(_: number, r: Report): string { return r._id; }

  trackByOptionId(_: number, o: OptionItem): string { return o.id; }

  // ============ Notifications ============
  private showSuccess(message: string): void {
    this.successMessage = message;
    this.cdr.markForCheck();
    setTimeout(() => { this.successMessage = null; this.cdr.markForCheck(); }, 3000);
  }

  private showError(message: string): void {
    this.error = message;
    this.cdr.markForCheck();
    setTimeout(() => { this.error = null; this.cdr.markForCheck(); }, 5000);
  }
}