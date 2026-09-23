// admin-reports.component.ts

import {
  Component,
  OnInit,
  OnDestroy,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
} from '@angular/core';
import { Router } from '@angular/router';
import { Subject, takeUntil, finalize, forkJoin, of, combineLatest } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { HttpErrorResponse } from '@angular/common/http';

import { ReportsService } from '../../../core/services/reports.service';
import { FileService } from '../../../core/services/attachment.service';
import { PrizeService } from '../../../core/services/prize.service';
import { AwardService } from '../../../core/services/award.service';
import { CategoryService } from '../../../core/services/category.service';
import { SelectedPrizeService } from '../../../core/services/selected-prize.service';
import { Report, ReportsResponse } from '../../../core/models/reports';
import { Prize } from '../../../core/models/prize';

/* ============================================================
   Filter type
============================================================ */
type ReportsFilter =
  | { kind: 'all' }
  | { kind: 'user'; userId: string }
  | { kind: 'judge'; judgeId: string }
  | { kind: 'application'; applicationId: string }
  | { kind: 'award'; awardId: string }
  | { kind: 'type'; typeId: string };

interface OptionItem {
  id: string;
  label: string;
}

interface AwardOption extends OptionItem {
  typeId: string | null;
}

@Component({
  selector: 'app-admin-reports',
  templateUrl: './admin-reports.component.html',
  styleUrls: ['./admin-reports.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminReportsComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();

  /* ============================================================
     ✅ ثابت: عنوان جائزة النشر العلمي
     ⚠️ عدّله لو الباك بيرجع عنوان مختلف
  ============================================================ */
  private readonly SCIENTIFIC_PUBLISHING_TITLE =
    'جائزة مساهمة تكليف النشر العلمى';

  // ============ Data ============
  private allFetchedReports: Report[] = [];
  reports: Report[] = [];

  // ============ ✅ Selected Prize ============
  selectedPrize: Prize | null = null;

  // ============ UI State ============
  loading = false;
  error: string | null = null;
  successMessage: string | null = null;

  // ============ Report File Loading State ============
  fileLoading: Record<string, boolean> = {};

  // ============ Pagination ============
  page = 1;
  pages = 1;
  total = 0;
  readonly limit = 20;

  // ============ Current Filter ============
  currentFilter: ReportsFilter = { kind: 'all' };
  filterLabel = 'كل التقارير';

  // ============ Search Inputs ============
  userSearchId = '';
  judgeSearchId = '';
  applicationSearchId = '';
  awardSearchId = '';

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

  private isClientSideFiltering = false;

  constructor(
    private reportsService: ReportsService,
    private fileService: FileService,
    private prizeService: PrizeService,
    private awardService: AwardService,
    private categoryService: CategoryService,
    private selectedPrizeService: SelectedPrizeService,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    combineLatest([this.selectedPrizeService.selectedPrize$])
      .pipe(takeUntil(this.destroy$))
      .subscribe(([prize]) => {
        this.selectedPrize = prize;
        this.loadOptionsThenReports();
      });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  /* ============================================================
     ✅ Getters — للتحقق من جائزة النشر العلمي
  ============================================================ */

  /**
   * ✅ هل النوع المختار حاليًا هو "النشر العلمي"؟
   */
  get isScientificPublishingSelected(): boolean {
    if (!this.selectedTypeId) return false;
    const typeLabel = this.getTypeLabel(this.selectedTypeId);
    return typeLabel === this.SCIENTIFIC_PUBLISHING_TITLE;
  }

  /**
   * ✅ هل الجائزة المختارة حاليًا هي "النشر العلمي"؟
   */
  get isScientificPublishingAward(): boolean {
    if (!this.selectedAwardId) return false;
    const awardLabel = this.getAwardLabel(this.selectedAwardId);
    return awardLabel === this.SCIENTIFIC_PUBLISHING_TITLE;
  }

  /* ============================================================
     ✅ Load Options → ثم Reports
  ============================================================ */
  private loadOptionsThenReports(): void {
    this.typesLoading = true;
    this.awardsLoading = true;
    this.categoriesLoading = true;
    this.cdr.markForCheck();

    const types$ = this.prizeService.getPrizes().pipe(
      catchError(() => of({ success: true, data: [] } as any))
    );

    const awards$ = this.awardService.getAwards().pipe(
      catchError(() => of({ success: true, data: [] } as any))
    );

    const categories$ = this.categoryService.getCategories().pipe(
      catchError(() => of({ success: true, data: [] } as any))
    );

    forkJoin([types$, awards$, categories$])
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: ([typesRes, awardsRes, categoriesRes]: any[]) => {
          // ✅ أنواع الجوائز (Prizes)
          this.typeOptions = (typesRes?.data || []).map((p: any) => ({
            id: p._id,
            label: p.title || '—',
          }));

          // ✅ الجوائز (Awards)
          this.allAwardOptions = (awardsRes?.data || []).map((a: any) => ({
            id: a._id,
            label: a.title || '—',
            typeId: this.extractRefId(a.type),
          }));

          // ✅ الفئات (Categories)
          this.allCategoryOptions = (categoriesRes?.data || []).map(
            (c: any) => ({
              id: c._id,
              label: c.title || '—',
              typeId: this.extractRefId(c.type),
            })
          );

          this.typesLoading = false;
          this.awardsLoading = false;
          this.categoriesLoading = false;

          // ✅ لو في جائزة مختارة → فلتر تلقائي
          if (this.selectedPrize?._id) {
            this.selectedTypeId = this.selectedPrize._id;
            this.filterAwardsByType();
            this.filterCategoriesByType();

            this.isClientSideFiltering = true;
            this.currentFilter = { kind: 'type', typeId: this.selectedTypeId };
            this.filterLabel = `نوع الجائزة: ${this.selectedPrize.title}`;
            this.page = 1;
          } else {
            this.selectedTypeId = '';
            this.selectedAwardId = '';
            this.selectedCategoryId = '';
            this.awardOptions = [...this.allAwardOptions];
            this.categoryOptions = [...this.allCategoryOptions];
            this.isClientSideFiltering = false;
            this.currentFilter = { kind: 'all' };
            this.filterLabel = 'كل التقارير';
          }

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

  /* ============================================================
     Load Reports
  ============================================================ */
  loadReports(): void {
    this.loading = true;
    this.error = null;
    this.cdr.markForCheck();

    const params = { page: this.page, limit: this.limit };

    const request$ = this.isClientSideFiltering
      ? this.reportsService.getAllReports({ page: 1, limit: 1000 })
      : this.getRequestObservable(params);

    request$
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.loading = false;
          this.cdr.markForCheck();
        })
      )
      .subscribe({
        next: (res: ReportsResponse) => {
          this.allFetchedReports = res.data || [];

          if (this.isClientSideFiltering) {
            this.applyClientSideFilters();
          } else {
            this.reports = this.allFetchedReports;
            this.total = res.total ?? this.allFetchedReports.length;
            this.pages = res.pages ?? 1;
          }

          this.cdr.markForCheck();
        },
        error: (err: HttpErrorResponse | { message?: string }) => {
          this.error =
            (err as any)?.error?.message ||
            (err as any)?.message ||
            'فشل تحميل التقارير';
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
      case 'user':
        return this.reportsService.getReportsByUser(f.userId, params);
      case 'judge':
        return this.reportsService.getReportsByJudge(f.judgeId, params);
      case 'application':
        return this.reportsService.getReportsByApplication(
          f.applicationId,
          params
        );
      case 'award':
        return this.reportsService.getReportsByAward(f.awardId, params);
      case 'type':
        return this.reportsService.getAllReports({ page: 1, limit: 1000 });
      case 'all':
      default:
        return this.reportsService.getAllReports(params);
    }
  }

  /* ============================================================
     Client-side Filtering
  ============================================================ */
  private applyClientSideFilters(): void {
    let filtered = [...this.allFetchedReports];

    // ✅ نوع الجائزة المختارة (أو اليدوي)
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

    if (this.selectedAwardId) {
      filtered = filtered.filter(
        (r) => this.getAwardId(r) === this.selectedAwardId
      );
    }

    // ✅ الفئة: بس لو مش جائزة النشر العلمي
    if (this.selectedCategoryId && !this.isScientificPublishingSelected) {
      filtered = filtered.filter(
        (r) => this.getCategoryId(r) === this.selectedCategoryId
      );
    }

    this.total = filtered.length;
    this.pages = Math.max(1, Math.ceil(this.total / this.limit));

    if (this.page > this.pages) this.page = 1;

    const start = (this.page - 1) * this.limit;
    const end = start + this.limit;
    this.reports = filtered.slice(start, end);
  }

  /* ============================================================
     Dropdown Filters Handlers
  ============================================================ */
  onTypeChange(): void {
    this.selectedTypeId = this.selectedTypeId || '';
    this.selectedAwardId = '';
    this.selectedCategoryId = '';

    this.filterAwardsByType();
    this.filterCategoriesByType();

    if (this.selectedTypeId) {
      this.isClientSideFiltering = true;
      this.currentFilter = { kind: 'type', typeId: this.selectedTypeId };
      this.filterLabel = `نوع الجائزة: ${this.getTypeLabel(this.selectedTypeId)}`;
    } else {
      this.isClientSideFiltering = false;
      this.currentFilter = { kind: 'all' };
      this.filterLabel = 'كل التقارير';
    }

    this.page = 1;
    this.loadReports();
  }

  onAwardChange(): void {
    this.selectedAwardId = this.selectedAwardId || '';

    if (this.selectedAwardId) {
      this.isClientSideFiltering = false;
      this.currentFilter = { kind: 'award', awardId: this.selectedAwardId };
      this.filterLabel = `الجائزة: ${this.getAwardLabel(this.selectedAwardId)}`;
      this.page = 1;
      this.loadReports();
      return;
    }

    if (this.selectedTypeId) {
      this.isClientSideFiltering = true;
      this.currentFilter = { kind: 'type', typeId: this.selectedTypeId };
      this.filterLabel = `نوع الجائزة: ${this.getTypeLabel(this.selectedTypeId)}`;
    } else {
      this.isClientSideFiltering = false;
      this.currentFilter = { kind: 'all' };
      this.filterLabel = 'كل التقارير';
    }

    this.page = 1;
    this.loadReports();
  }

  onCategoryChange(): void {
    this.selectedCategoryId = this.selectedCategoryId || '';

    this.isClientSideFiltering =
      !!this.selectedTypeId || !!this.selectedCategoryId;

    if (this.isClientSideFiltering) {
      const parts: string[] = [];
      if (this.selectedTypeId) {
        parts.push(`النوع: ${this.getTypeLabel(this.selectedTypeId)}`);
      }
      if (this.selectedCategoryId) {
        parts.push(`الفئة: ${this.getCategoryLabel(this.selectedCategoryId)}`);
      }
      this.filterLabel = parts.join(' — ') || 'كل التقارير';
    } else {
      this.filterLabel = 'كل التقارير';
    }

    this.page = 1;
    this.loadReports();
  }

  /* ============================================================
     Helpers — label lookups
  ============================================================ */
  private getTypeLabel(id: string): string {
    return this.typeOptions.find((t) => t.id === id)?.label || id;
  }
  private getAwardLabel(id: string): string {
    return this.allAwardOptions.find((a) => a.id === id)?.label || id;
  }
  private getCategoryLabel(id: string): string {
    return this.allCategoryOptions.find((c) => c.id === id)?.label || id;
  }

  /* ============================================================
     ✅ فلترة الجوائز حسب النوع المختار (client-side)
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

  /* ============================================================
     ✅ فلترة الفئات حسب النوع (مع استثناء النشر العلمي)
  ============================================================ */
  private filterCategoriesByType(): void {
    // ✅ لو النوع المختار نشر علمي → مفيش فئات
    if (this.isScientificPublishingSelected) {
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

  /* ============================================================
     helpers لفك الـ ref
  ============================================================ */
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

    const newWindow = window.open('', '_blank');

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
        next: (blob: Blob) => {
          const objectUrl = URL.createObjectURL(blob);

          if (newWindow) {
            newWindow.location.href = objectUrl;
          } else {
            window.open(objectUrl, '_blank');
          }

          setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
        },
        error: async (err: unknown) => {
          if (newWindow) newWindow.close();
          const msg = await this.fileService.parseBlobError(err);
          this.showError(msg);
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
        error: async (err: unknown) => {
          const msg = await this.fileService.parseBlobError(err);
          this.showError(msg);
        },
      });
  }

  /* ============================================================
     Manual Filters (IDs)
  ============================================================ */
  applyUserFilter(): void {
    const id = this.userSearchId.trim();
    if (!id) return;

    this.resetDropdownFilters();
    this.currentFilter = { kind: 'user', userId: id };
    this.filterLabel = `تقارير المستخدم: ${id}`;
    this.resetAndLoad();
  }

  applyJudgeFilter(): void {
    const id = this.judgeSearchId.trim();
    if (!id) return;

    this.resetDropdownFilters();
    this.currentFilter = { kind: 'judge', judgeId: id };
    this.filterLabel = `تقارير المحكّم: ${id}`;
    this.resetAndLoad();
  }

  applyApplicationFilter(): void {
    const id = this.applicationSearchId.trim();
    if (!id) return;

    this.resetDropdownFilters();
    this.currentFilter = { kind: 'application', applicationId: id };
    this.filterLabel = `تقارير الطلب: ${id}`;
    this.resetAndLoad();
  }

  applyAwardFilter(): void {
    const id = this.awardSearchId.trim();
    if (!id) return;

    this.resetDropdownFilters();
    this.currentFilter = { kind: 'award', awardId: id };
    this.filterLabel = `تقارير الجائزة: ${id}`;
    this.resetAndLoad();
  }

  private resetDropdownFilters(): void {
    this.selectedAwardId = '';
    this.selectedCategoryId = '';
    this.isClientSideFiltering = false;

    // ✅ لو في جائزة مختارة → رجّعها تلقائي
    if (this.selectedPrize?._id) {
      this.selectedTypeId = this.selectedPrize._id;
      this.filterAwardsByType();
      this.filterCategoriesByType();
    } else {
      this.selectedTypeId = '';
      this.awardOptions = [...this.allAwardOptions];
      this.categoryOptions = [...this.allCategoryOptions];
    }
  }

  clearAllFilters(): void {
    this.userSearchId = '';
    this.judgeSearchId = '';
    this.applicationSearchId = '';
    this.awardSearchId = '';

    this.selectedAwardId = '';
    this.selectedCategoryId = '';

    // ✅ لو في جائزة مختارة → فلتر عليها
    if (this.selectedPrize?._id) {
      this.selectedTypeId = this.selectedPrize._id;
      this.filterAwardsByType();
      this.filterCategoriesByType();
      this.isClientSideFiltering = true;
      this.currentFilter = { kind: 'type', typeId: this.selectedTypeId };
      this.filterLabel = `نوع الجائزة: ${this.selectedPrize.title}`;
    } else {
      this.selectedTypeId = '';
      this.awardOptions = [...this.allAwardOptions];
      this.categoryOptions = [...this.allCategoryOptions];
      this.isClientSideFiltering = false;
      this.currentFilter = { kind: 'all' };
      this.filterLabel = 'كل التقارير';
    }

    this.resetAndLoad();
  }

  private resetAndLoad(): void {
    this.page = 1;
    this.loadReports();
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

  get visiblePages(): number[] {
    const total = this.pages;
    const current = this.page;
    const delta = 2;
    const range: number[] = [];

    for (
      let i = Math.max(1, current - delta);
      i <= Math.min(total, current + delta);
      i++
    ) {
      range.push(i);
    }
    return range;
  }

  get paginationInfo(): string {
    if (this.total === 0) return '';
    const start = (this.page - 1) * this.limit + 1;
    const end = Math.min(this.page * this.limit, this.total);
    return `عرض ${start} - ${end} من ${this.total}`;
  }

  /* ============================================================
     Actions
  ============================================================ */
  refresh(): void {
    this.loadReports();
  }

  viewApplication(report: Report): void {
    const appId = this.getApplicationId(report);
    if (!appId) return;

    this.router.navigate(['/admin/applications', appId], {
      queryParams: { mode: 'view' },
    });
  }

  isFileLoading(report: Report): boolean {
    return !!this.fileLoading[report._id];
  }

  /* ============================================================
     ✅ Extractors — بتدور على البيانات في كل الأماكن المحتملة
  ============================================================ */

  private extractApplicant(report: Report): any {
    const r: any = report;

    if (r.applicantId && typeof r.applicantId === 'object') {
      return r.applicantId;
    }

    if (
      r.applicationId &&
      typeof r.applicationId === 'object' &&
      r.applicationId.applicantId &&
      typeof r.applicationId.applicantId === 'object'
    ) {
      return r.applicationId.applicantId;
    }

    if (r.userId && typeof r.userId === 'object') {
      return r.userId;
    }

    if (
      r.applicationId &&
      typeof r.applicationId === 'object' &&
      r.applicationId.userId &&
      typeof r.applicationId.userId === 'object'
    ) {
      return r.applicationId.userId;
    }

    return null;
  }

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
     Display Helpers — Applicant
  ============================================================ */

  getApplicantName(report: Report): string {
    const a = this.extractApplicant(report);
    if (!a) return '—';

    return (
      a.fullName ||
      a.name ||
      a.username ||
      a.fullNameAr ||
      a.email ||
      '—'
    );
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

  getApplicationId(report: Report): string | null {
    const a: any = report.applicationId;
    if (!a) return null;
    if (typeof a === 'string') return a;
    return a._id || a.id || null;
  }

  /* ============================================================
     Date Helpers
  ============================================================ */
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
