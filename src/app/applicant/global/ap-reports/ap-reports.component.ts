// ap-reports.component.ts
import {
  Component,
  OnInit,
  OnDestroy,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  inject,
} from '@angular/core';
import { Router } from '@angular/router';
import { Subject, takeUntil, finalize, combineLatest, of } from 'rxjs';
import { catchError } from 'rxjs/operators';

import { ReportsService } from '../../../core/services/reports.service';
import { FileService } from '../../../core/services/attachment.service';
import { AttachmentPreviewService } from '../../../core/services/attachment-preview.service';
import { AwardService } from '../../../core/services/award.service';
import { CategoryService } from '../../../core/services/category.service';
import { SelectedPrizeService } from '../../../core/services/selected-prize.service';
import { AuthService } from '../../../core/services/auth.service';

import { Report } from '../../../core/models/reports';
import { Prize } from '../../../core/models/prize';
import { User } from '../../../core/models/auth';
import { getComponentErrorMessage } from '../../../core/utils/error-presentation';
import { NotificationService } from '../../../core/services/notification.service';

interface OptionItem {
  id: string;
  label: string;
}

interface AwardOption extends OptionItem {
  typeId: string | null;
}

/** ✅ أنواع الفلاتر الزمنية — نفس نظام صفحة إدارة التقارير */
type ReportDateFilter = 'all' | 'today' | 'week' | 'month' | 'year' | 'custom';

@Component({
  selector: 'app-ap-reports',
  templateUrl: './ap-reports.component.html',
  styleUrls: ['./ap-reports.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class APReportsComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();

  /* ============================================================
     ✅ ثابت: عنوان جائزة النشر العلمي
     ⚠️ عدّله لو الباك بيرجع عنوان مختلف
  ============================================================ */
  private readonly SCIENTIFIC_PUBLISHING_TITLE =
    'جائزة مساهمة تكليف النشر العلمى';

  // ============ Current User ============
  currentUser: User | null = null;

  // ============ Selected Prize ============
  selectedPrize: Prize | null = null;

  // ============ Data ============
  private allFetchedReports: Report[] = [];
  reports: Report[] = [];

  // ============ UI State ============
  loading = false;

  private readonly notificationService = inject(NotificationService);
  private _error: string | null = null;
  private _successMessage: string | null = null;

  get error(): string | null {
    return this._error;
  }

  set error(value: string | null) {
    this._error = value;
    if (value) {
      this.notificationService.showError(value, value);
    }
  }

  get successMessage(): string | null {
    return this._successMessage;
  }

  set successMessage(value: string | null) {
    this._successMessage = value;
    if (value) {
      this.notificationService.showSuccess(value);
    }
  }

  // ============ File Loading State ============
  fileLoading: Record<string, boolean> = {};

  // ============ Pagination ============
  page = 1;
  pages = 1;
  total = 0;
  readonly limit = 20;

  // ============ Filter Label ============
  filterLabel = 'تقاريري';

  // ============ Search + Date Filters ============
  searchTerm = '';
  dateFilter: ReportDateFilter = 'all';
  fromDate = '';
  toDate = '';
  private searchDebounceTimer: number | null = null;

  // ============ Dropdown Filters ============
  typeOptions: OptionItem[] = [];
  selectedTypeId = '';

  private allAwardOptions: AwardOption[] = [];
  awardOptions: AwardOption[] = [];
  selectedAwardId = '';
  awardsLoading = false;

  private allCategoryOptions: (OptionItem & { typeId: string | null })[] = [];
  categoryOptions: OptionItem[] = [];
  selectedCategoryId = '';
  categoriesLoading = false;

  private isClientSideFiltering = false;

  constructor(
    private reportsService: ReportsService,
    private fileService: FileService,
    private awardService: AwardService,
    private categoryService: CategoryService,
    private selectedPrizeService: SelectedPrizeService,
    private authService: AuthService,
    private router: Router,
    private cdr: ChangeDetectorRef,
    private previewService: AttachmentPreviewService
  ) {}

  ngOnInit(): void {
    combineLatest([
      this.authService.currentUser$,
      this.selectedPrizeService.selectedPrize$,
    ])
      .pipe(takeUntil(this.destroy$))
      .subscribe(([user, prize]) => {
        this.currentUser = user;
        this.selectedPrize = prize;

        if (user?.id) {
          this.loadOptionsThenReports();
        }
      });
  }

  ngOnDestroy(): void {
    if (this.searchDebounceTimer !== null) {
      window.clearTimeout(this.searchDebounceTimer);
    }

    this.destroy$.next();
    this.destroy$.complete();
  }

  /* ============================================================
     ✅ Getters — الفلاتر النشطة
     ============================================================ */
  get hasDateFilter(): boolean {
    return this.dateFilter !== 'all';
  }

  get hasAdvancedFilters(): boolean {
    return !!this.searchTerm.trim() || this.hasDateFilter;
  }

  get hasActiveFilters(): boolean {
    return (
      !!this.selectedTypeId ||
      !!this.selectedAwardId ||
      !!this.selectedCategoryId ||
      this.hasAdvancedFilters
    );
  }

  /** ✅ ملخص الفلاتر النشطة — زي صفحة إدارة التقارير */
  get activeFilterLabel(): string {
    const parts: string[] = [];

    if (this.selectedAwardId) {
      parts.push(`الجائزة: ${this.getAwardLabel(this.selectedAwardId)}`);
    }
    if (this.selectedCategoryId && !this.isScientificPublishing) {
      parts.push(`الفئة: ${this.getCategoryLabel(this.selectedCategoryId)}`);
    }
    if (this.searchTerm.trim()) {
      parts.push(`بحث: ${this.searchTerm.trim()}`);
    }
    if (this.hasDateFilter) {
      parts.push(this.getDateFilterLabel());
    }

    if (parts.length === 0 && this.selectedPrize) {
      return `تقارير ${this.selectedPrize.title}`;
    }
    if (parts.length === 0) {
      return 'تقاريري';
    }
    return parts.join(' — ');
  }

  /* ============================================================
     ✅ Getter موحّد: هل الجائزة الحالية هي "جائزة النشر العلمي"؟
     بيتحقق من:
       1) selectedPrize (الجائزة المختارة من الصفحة الرئيسية)
       2) selectedAwardId (فلتر الجائزة اليدوي)
       3) selectedTypeId (النوع، احتياطيًا)
  ============================================================ */
  get isScientificPublishing(): boolean {
    // 1) الجائزة المختارة
    if (this.selectedPrize?.title === this.SCIENTIFIC_PUBLISHING_TITLE) {
      return true;
    }

    // 2) فلتر الجائزة اليدوي
    if (this.selectedAwardId) {
      const awardLabel = this.getAwardLabel(this.selectedAwardId);
      if (awardLabel === this.SCIENTIFIC_PUBLISHING_TITLE) return true;
    }

    // 3) النوع (احتياطيًا لو الباك بيرجّع الجائزة كـ type)
    if (this.selectedTypeId) {
      const typeLabel = this.getTypeLabel(this.selectedTypeId);
      if (typeLabel === this.SCIENTIFIC_PUBLISHING_TITLE) return true;
    }

    return false;
  }

  /* ============================================================
     Load Options (Awards + Categories) → ثم Reports
  ============================================================ */
  private loadOptionsThenReports(): void {
    this.awardsLoading = true;
    this.categoriesLoading = true;
    this.cdr.markForCheck();

    const awards$ = this.awardService.getAwards().pipe(
      catchError(() => of({ data: [] } as any))
    );

    const categories$ = this.categoryService.getCategories().pipe(
      catchError(() => of({ data: [] } as any))
    );

    combineLatest([awards$, categories$])
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: ([awardsRes, categoriesRes]: any[]) => {
          // ✅ الجوائز
          this.allAwardOptions = (awardsRes?.data || []).map((a: any) => ({
            id: a._id,
            label: a.title || '—',
            typeId: this.extractRefId(a.type),
          }));

          // ✅ الفئات
          this.allCategoryOptions = (categoriesRes?.data || []).map(
            (c: any) => ({
              id: c._id,
              label: c.title || '—',
              typeId: this.extractRefId(c.type),
            })
          );

          this.awardsLoading = false;
          this.categoriesLoading = false;

          // ✅ لو في جائزة مختارة → فلتر تلقائي
          if (this.selectedPrize?._id) {
            this.selectedTypeId = this.selectedPrize._id;
            this.filterAwardsByType();
            this.filterCategoriesByType();

            this.isClientSideFiltering = true;
            this.filterLabel = `تقارير ${this.selectedPrize.title}`;
          } else {
            this.selectedTypeId = '';
            this.selectedAwardId = '';
            this.selectedCategoryId = '';
            this.awardOptions = [...this.allAwardOptions];
            this.categoryOptions = [...this.allCategoryOptions];
            this.isClientSideFiltering = false;
            this.filterLabel = 'تقاريري';
          }

          this.cdr.markForCheck();
          this.loadReports();
        },
        error: () => {
          this.awardsLoading = false;
          this.categoriesLoading = false;
          this.cdr.markForCheck();
          this.loadReports();
        },
      });
  }

  /* ============================================================
     Load Reports — خاص بالمتقدم الحالي فقط
  ============================================================ */
  loadReports(): void {
    if (!this.currentUser?.id) {
      this.error = 'يجب تسجيل الدخول أولاً';
      return;
    }

    this.loading = true;
    this.error = null;
    this.cdr.markForCheck();

    const request$ = this.isClientSideFiltering
      ? this.reportsService.getReportsByUser(this.currentUser.id, {
          page: 1,
          limit: 1000,
        })
      : this.reportsService.getReportsByUser(this.currentUser.id, {
          page: this.page,
          limit: this.limit,
        });

    request$
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.loading = false;
          this.cdr.markForCheck();
        })
      )
      .subscribe({
        next: (res) => {
          this.allFetchedReports = res.data || [];

          if (this.isClientSideFiltering) {
            this.applyClientSideFilters();
          } else {
            this.reports = this.allFetchedReports;
            this.total = res.total || 0;
            this.pages = res.pages || 1;
          }

          this.cdr.markForCheck();
        },
        error: (err) => {
          this.error = getComponentErrorMessage(err, 'فشل تحميل التقارير');
          this.reports = [];
          this.allFetchedReports = [];
          this.total = 0;
          this.pages = 1;
          this.cdr.markForCheck();
        },
      });
  }

  /* ============================================================
     Client-side Filtering
  ============================================================ */
  private applyClientSideFilters(): void {
    let filtered = [...this.allFetchedReports];

    // ✅ نوع الجائزة (المختارة أو اليدوية)
    if (this.selectedTypeId) {
      const allowedAwardIds = new Set(
        this.allAwardOptions
          .filter((a) => a.typeId === this.selectedTypeId)
          .map((a) => a.id)
      );

      filtered = filtered.filter((r) => {
        const awardId = this.getAwardId(r);
        return awardId ? allowedAwardIds.has(awardId) : false;
      });
    }

    // ✅ جائزة محددة
    if (this.selectedAwardId) {
      filtered = filtered.filter(
        (r) => this.getAwardId(r) === this.selectedAwardId
      );
    }

    // ✅ الفئة: بس لو مش جائزة النشر العلمي
    if (this.selectedCategoryId && !this.isScientificPublishing) {
      filtered = filtered.filter(
        (r) => this.getCategoryId(r) === this.selectedCategoryId
      );
    }

    // ✅ البحث النصي
    const searchTerm = this.searchTerm.trim().toLowerCase();
    if (searchTerm) {
      filtered = filtered.filter((r) =>
        this.getReportSearchText(r).includes(searchTerm)
      );
    }

    // ✅ الفلتر الزمني
    if (this.hasDateFilter) {
      filtered = filtered.filter((r) => this.matchesDateFilter(r));
    }

    this.total = filtered.length;
    this.pages = Math.max(1, Math.ceil(this.total / this.limit));

    if (this.page > this.pages) this.page = 1;

    const start = (this.page - 1) * this.limit;
    const end = start + this.limit;
    this.reports = filtered.slice(start, end);
  }

  /* ============================================================
     Search / Date Helpers
     ============================================================ */
  private getReportSearchText(report: Report): string {
    return [
      report._id,
      report.filename,
      this.getTypeTitle(report),
      this.getAwardTitle(report),
      this.getCategoryTitle(report),
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
  }

  private matchesDateFilter(report: Report): boolean {
    if (!this.hasDateFilter) return true;
    if (!report.createdAt) return false;

    const reportDate = new Date(report.createdAt);
    if (Number.isNaN(reportDate.getTime())) return false;

    const reportDay = new Date(
      reportDate.getFullYear(),
      reportDate.getMonth(),
      reportDate.getDate()
    ).getTime();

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
    let start: number = today.getTime();
    let end: number = start;

    switch (this.dateFilter) {
      case 'today':
        end = start + 86_400_000 - 1;
        break;
      case 'week': {
        const weekStart = new Date(today);
        weekStart.setDate(weekStart.getDate() - weekStart.getDay());
        start = weekStart.getTime();
        end = start + 7 * 86_400_000 - 1;
        break;
      }
      case 'month':
        start = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
        end = new Date(now.getFullYear(), now.getMonth() + 1, 1).getTime() - 1;
        break;
      case 'year':
        start = new Date(now.getFullYear(), 0, 1).getTime();
        end = new Date(now.getFullYear() + 1, 0, 1).getTime() - 1;
        break;
      default:
        return true;
    }

    return reportDay >= start && reportDay <= end;
  }

  private parseDateInput(value: string): number | null {
    if (!value) return null;

    const [year, month, day] = value.split('-').map(Number);
    if (!year || !month || !day) return null;

    return new Date(year, month - 1, day).getTime();
  }

  private getDateFilterLabel(): string {
    switch (this.dateFilter) {
      case 'today':
        return 'اليوم';
      case 'week':
        return 'هذا الأسبوع';
      case 'month':
        return 'هذا الشهر';
      case 'year':
        return 'هذا العام';
      case 'custom':
        if (this.fromDate && this.toDate) {
          return `من ${this.fromDate} إلى ${this.toDate}`;
        }
        if (this.fromDate) return `من ${this.fromDate}`;
        if (this.toDate) return `حتى ${this.toDate}`;
        return 'نطاق مخصص';
      default:
        return 'كل التواريخ';
    }
  }

  /* ============================================================
     Advanced Filter Handlers (بحث + تاريخ)
     ============================================================ */
  onSearchChange(): void {
    if (this.searchDebounceTimer !== null) {
      window.clearTimeout(this.searchDebounceTimer);
    }

    this.searchDebounceTimer = window.setTimeout(() => {
      this.searchDebounceTimer = null;
      this.applyAdvancedFilterChange();
    }, 250);

    this.cdr.markForCheck();
  }

  onDateFilterChange(): void {
    if (this.dateFilter !== 'custom') {
      this.fromDate = '';
      this.toDate = '';
    }

    this.applyAdvancedFilterChange();
  }

  onCustomDateChange(): void {
    this.applyAdvancedFilterChange();
  }

  private applyAdvancedFilterChange(): void {
    this.page = 1;
    this.isClientSideFiltering =
      this.hasAdvancedFilters ||
      !!this.selectedTypeId ||
      !!this.selectedAwardId ||
      !!this.selectedCategoryId;
    this.updateFilterLabel();
    this.loadReports();
  }

  /* ============================================================
     Dropdown Handlers
  ============================================================ */
  onAwardChange(): void {
    this.selectedAwardId = this.selectedAwardId || '';

    // ✅ لو الجائزة المختارة نشر علمي → صفّر الفئة
    if (this.isScientificPublishing) {
      this.selectedCategoryId = '';
    }

    this.isClientSideFiltering =
      !!this.selectedTypeId ||
      !!this.selectedAwardId ||
      !!this.selectedCategoryId ||
      this.hasAdvancedFilters;

    this.updateFilterLabel();
    this.page = 1;
    this.loadReports();
  }

  onCategoryChange(): void {
    this.selectedCategoryId = this.selectedCategoryId || '';

    this.isClientSideFiltering =
      !!this.selectedTypeId ||
      !!this.selectedAwardId ||
      !!this.selectedCategoryId ||
      this.hasAdvancedFilters;

    this.updateFilterLabel();
    this.page = 1;
    this.loadReports();
  }

  private updateFilterLabel(): void {
    this.filterLabel = this.activeFilterLabel;
  }

  clearAllFilters(): void {
    this.selectedAwardId = '';
    this.selectedCategoryId = '';
    this.searchTerm = '';
    this.dateFilter = 'all';
    this.fromDate = '';
    this.toDate = '';

    if (this.searchDebounceTimer !== null) {
      window.clearTimeout(this.searchDebounceTimer);
      this.searchDebounceTimer = null;
    }

    if (this.selectedPrize?._id) {
      this.selectedTypeId = this.selectedPrize._id;
      this.filterAwardsByType();
      this.filterCategoriesByType();
      this.isClientSideFiltering = true;
      this.filterLabel = `تقارير ${this.selectedPrize.title}`;
    } else {
      this.selectedTypeId = '';
      this.awardOptions = [...this.allAwardOptions];
      this.categoryOptions = [...this.allCategoryOptions];
      this.isClientSideFiltering = false;
      this.filterLabel = 'تقاريري';
    }

    this.page = 1;
    this.loadReports();
  }

  /* ============================================================
     Filter Helpers
  ============================================================ */
  private filterAwardsByType(): void {
    if (!this.selectedTypeId) {
      this.awardOptions = [...this.allAwardOptions];
      this.cdr.markForCheck();
      return;
    }
    this.awardOptions = this.allAwardOptions.filter(
      (a) => a.typeId === this.selectedTypeId
    );
    this.cdr.markForCheck();
  }

  private filterCategoriesByType(): void {
    // ✅ لو الجائزة/النوع نشر علمي → مفيش فئات
    if (this.isScientificPublishing) {
      this.categoryOptions = [];
      this.selectedCategoryId = '';
      this.cdr.markForCheck();
      return;
    }

    if (!this.selectedTypeId) {
      this.categoryOptions = [...this.allCategoryOptions];
      this.cdr.markForCheck();
      return;
    }

    this.categoryOptions = this.allCategoryOptions.filter(
      (c) => c.typeId === this.selectedTypeId
    );
    this.cdr.markForCheck();
  }

  private getTypeLabel(id: string): string {
    return this.typeOptions.find((t) => t.id === id)?.label || id;
  }

  private getAwardLabel(id: string): string {
    return this.allAwardOptions.find((a) => a.id === id)?.label || id;
  }

  private getCategoryLabel(id: string): string {
    return this.allCategoryOptions.find((c) => c.id === id)?.label || id;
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

  /* ============================================================
     ✅ Extractors — بتدور على البيانات في كل الأماكن المحتملة
  ============================================================ */
  private extractAwardRef(report: Report): any {
    const r: any = report;

    if (r.awardId) return r.awardId;
    if (r.award) return r.award;

    if (r.applicationId && typeof r.applicationId === 'object') {
      return r.applicationId.awardId || r.applicationId.award;
    }

    return null;
  }

  private extractCategoryRef(report: Report): any {
    const r: any = report;

    if (r.category) return r.category;
    if (r.categoryId) return r.categoryId;

    if (r.applicationId && typeof r.applicationId === 'object') {
      return r.applicationId.category || r.applicationId.categoryId;
    }

    return null;
  }

  private extractTypeRef(report: Report): any {
    const r: any = report;

    if (r.type) return r.type;
    if (r.prize) return r.prize;
    if (r.typeId) return r.typeId;

    if (r.applicationId && typeof r.applicationId === 'object') {
      return (
        r.applicationId.type ||
        r.applicationId.prize ||
        r.applicationId.typeId
      );
    }

    return null;
  }

  /* ============================================================
     Report View / Download
  ============================================================ */
  viewReport(report: Report): void {
    if (!report?.filename) {
      this.showError('لا يوجد ملف تقرير لهذا الصف');
      return;
    }

    const key = report._id;
    if (this.fileLoading[key]) return;

    this.fileLoading[key] = true;
    this.error = null;
    this.cdr.markForCheck();

    this.fileService
      .fetchReportViewBlob({ filename: report.filename })
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.fileLoading[key] = false;
          this.cdr.markForCheck();
        })
      )
      .subscribe({
        next: (blob) => {
          // ✅ نعرضه في الـModal المشترك (window.open + location.href
          //   كروم بيتجاهله بصمت → تاب فاضي/ريلود)
          this.previewService.open(blob, report.filename);
        },
        error: async (err) => {
          const msg = await this.fileService.parseBlobError(err);
          this.showError(getComponentErrorMessage(err, msg));
        },
      });
  }

  downloadReport(report: Report): void {
    if (!report?.filename) {
      this.showError('لا يوجد ملف تقرير لهذا الصف');
      return;
    }

    const key = report._id;
    if (this.fileLoading[key]) return;

    this.fileLoading[key] = true;
    this.error = null;
    this.cdr.markForCheck();

    const fallbackName = report.filename || 'report.pdf';

    this.fileService
      .downloadReport({ filename: report.filename }, fallbackName)
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.fileLoading[key] = false;
          this.cdr.markForCheck();
        })
      )
      .subscribe({
        next: () => {
          this.showSuccess('تم تحميل التقرير بنجاح');
        },
        error: async (err) => {
          const msg = await this.fileService.parseBlobError(err);
          this.showError(getComponentErrorMessage(err, msg));
        },
      });
  }

  /* ============================================================
     Pagination
  ============================================================ */
  goToPage(p: number): void {
    if (p < 1 || p > this.pages || p === this.page) return;
    this.page = p;

    if (this.isClientSideFiltering) {
      this.applyClientSideFilters();
      this.cdr.markForCheck();
      return;
    }

    this.loadReports();
  }

  nextPage(): void {
    this.goToPage(this.page + 1);
  }

  prevPage(): void {
    this.goToPage(this.page - 1);
  }

  isFileLoading(report: Report): boolean {
    return !!this.fileLoading[report._id];
  }

  /* ============================================================
     Navigation — عرض الطلب
  ============================================================ */
  viewApplication(report: Report): void {
    // ✅ صفحة تفاصيل الجائزة تعتمد على awardId / categoryId / prizeId
    //    فبنمرّرها من الـ report نفسه بدل id + mode.
    const awardId = this.getAwardId(report);
    const categoryId = this.getCategoryId(report);
    const prizeId = this.extractRefId(this.extractTypeRef(report));

    if (!awardId) return;

    this.router.navigate(['/applicant/award-details'], {
      queryParams: {
        awardId,
        categoryId: categoryId || undefined,
        prizeId: prizeId || undefined,
        mode: 'view',
      },
    });
  }

  getApplicationId(report: Report): string | null {
    const a: any = report.applicationId;
    if (!a) return null;
    if (typeof a === 'string') return a;
    return a._id || a.id || null;
  }

  /* ============================================================
     Display Helpers — Award / Category / Type
  ============================================================ */
  getTypeTitle(report: Report): string {
    const t: any = this.extractTypeRef(report);

    if (t && typeof t === 'object' && t.title) {
      return t.title;
    }

    const typeId = this.extractRefId(t);
    if (typeId) {
      const fromTypes = this.typeOptions.find((o) => o.id === typeId);
      if (fromTypes?.label) return fromTypes.label;
    }

    // fallback: من خلال الجائزة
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

    if (a && typeof a === 'object' && a.title) {
      return a.title;
    }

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

    if (c && typeof c === 'object' && c.title) {
      return c.title;
    }

    const refId = this.extractRefId(c);
    if (refId) {
      const fromOptions = this.allCategoryOptions.find((o) => o.id === refId);
      if (fromOptions?.label) return fromOptions.label;
      return '—';
    }

    if (typeof c === 'string') return c;

    // ✅ لو الجائزة/النوع نشر علمي → مفيش فئة
    const awardTitle = this.getAwardTitle(report);
    const typeTitle = this.getTypeTitle(report);
    if (
      awardTitle === this.SCIENTIFIC_PUBLISHING_TITLE ||
      typeTitle === this.SCIENTIFIC_PUBLISHING_TITLE
    ) {
      return 'لا ينطبق';
    }

    return '—';
  }

  /* ============================================================
     Date Helpers
  ============================================================ */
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

  trackByReportId(_: number, r: Report): string {
    return r._id;
  }

  private showSuccess(message: string): void {
    this.successMessage = message;
    this.cdr.markForCheck();
    setTimeout(() => {
      this.successMessage = null;
      this.cdr.markForCheck();
    }, 3000);
  }

  private showError(message: string): void {
    this.error = message;
    this.cdr.markForCheck();
    setTimeout(() => {
      this.error = null;
      this.cdr.markForCheck();
    }, 5000);
  }
}
