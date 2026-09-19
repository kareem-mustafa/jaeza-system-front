// ju-reports.component.ts
import {
  Component,
  OnInit,
  OnDestroy,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
} from '@angular/core';
import { Router } from '@angular/router';
import { Subject, takeUntil, finalize, combineLatest, of } from 'rxjs';
import { catchError } from 'rxjs/operators';

import { ReportsService } from '../../../core/services/reports.service';
import { FileService } from '../../../core/services/attachment.service';
import { AwardService } from '../../../core/services/award.service';
import { CategoryService } from '../../../core/services/category.service';
import { SelectedPrizeService } from '../../../core/services/selected-prize.service';
import { AuthService } from '../../../core/services/auth.service';

import { Report } from '../../../core/models/reports';
import { Prize } from '../../../core/models/prize';
import { User } from '../../../core/models/auth';

interface OptionItem {
  id: string;
  label: string;
}

interface AwardOption extends OptionItem {
  typeId: string | null;
}

@Component({
  selector: 'app-ju-reports',
  templateUrl: './ju-reports.component.html',
  styleUrls: ['./ju-reports.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class JuReportsComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();

  // ============ Current User ============
  currentUser: User | null = null;

  // ============ Selected Prize ============
  selectedPrize: Prize | null = null;

  // ============ Data ============
  private allFetchedReports: Report[] = [];
  reports: Report[] = [];

  // ============ UI State ============
  loading = false;
  error: string | null = null;
  successMessage: string | null = null;

  // ============ File Loading State ============
  fileLoading: Record<string, boolean> = {};

  // ============ Pagination ============
  page = 1;
  pages = 1;
  total = 0;
  readonly limit = 20;

  // ============ Filter Label ============
  filterLabel = 'تقارير الطلبات المسندة إليّ';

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
    private cdr: ChangeDetectorRef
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
    this.destroy$.next();
    this.destroy$.complete();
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
          this.allCategoryOptions = (categoriesRes?.data || []).map((c: any) => ({
            id: c._id,
            label: c.title || '—',
            typeId: this.extractRefId(c.type),
          }));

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
            this.filterLabel = 'تقارير الطلبات المسندة إليّ';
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
     Load Reports — خاصة بالمحكّم الحالي فقط
  ============================================================ */
  loadReports(): void {
    if (!this.currentUser?.id) {
      this.error = 'يجب تسجيل الدخول أولاً';
      return;
    }

    this.loading = true;
    this.error = null;
    this.cdr.markForCheck();

    // ✅ نجيب تقارير المحكّم من الـ endpoint المخصص
    const request$ = this.isClientSideFiltering
      ? this.reportsService.getReportsByJudge(this.currentUser.id, {
          page: 1,
          limit: 1000,
        })
      : this.reportsService.getReportsByJudge(this.currentUser.id, {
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
          this.error = err?.error?.message || 'فشل تحميل التقارير';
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

    // ✅ فئة محددة
    if (this.selectedCategoryId) {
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
     Dropdown Handlers
  ============================================================ */
  onAwardChange(): void {
    this.selectedAwardId = this.selectedAwardId || '';

    this.isClientSideFiltering =
      !!this.selectedTypeId || !!this.selectedAwardId || !!this.selectedCategoryId;

    this.updateFilterLabel();
    this.page = 1;
    this.loadReports();
  }

  onCategoryChange(): void {
    this.selectedCategoryId = this.selectedCategoryId || '';

    this.isClientSideFiltering =
      !!this.selectedTypeId || !!this.selectedAwardId || !!this.selectedCategoryId;

    this.updateFilterLabel();
    this.page = 1;
    this.loadReports();
  }

  private updateFilterLabel(): void {
    const parts: string[] = [];

    if (this.selectedAwardId) {
      parts.push(`الجائزة: ${this.getAwardLabel(this.selectedAwardId)}`);
    }
    if (this.selectedCategoryId) {
      parts.push(`الفئة: ${this.getCategoryLabel(this.selectedCategoryId)}`);
    }

    if (parts.length === 0 && this.selectedPrize) {
      this.filterLabel = `تقارير ${this.selectedPrize.title}`;
    } else if (parts.length === 0) {
      this.filterLabel = 'تقارير الطلبات المسندة إليّ';
    } else {
      this.filterLabel = parts.join(' — ');
    }
  }

  clearAllFilters(): void {
    this.selectedAwardId = '';
    this.selectedCategoryId = '';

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
      this.filterLabel = 'تقارير الطلبات المسندة إليّ';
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
      return;
    }
    this.awardOptions = this.allAwardOptions.filter(
      (a) => a.typeId === this.selectedTypeId
    );
  }

  private filterCategoriesByType(): void {
    if (!this.selectedTypeId) {
      this.categoryOptions = [...this.allCategoryOptions];
      return;
    }
    this.categoryOptions = this.allCategoryOptions.filter(
      (c) => c.typeId === this.selectedTypeId
    );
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
    return this.extractRefId((report as any).awardId);
  }

  private getCategoryId(report: Report): string | null {
    return this.extractRefId((report as any).category);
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
        next: (blob) => {
          const objectUrl = URL.createObjectURL(blob);

          if (newWindow) {
            newWindow.location.href = objectUrl;
          } else {
            window.open(objectUrl, '_blank');
          }

          setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
        },
        error: async (err) => {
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
        error: async (err) => {
          const msg = await this.fileService.parseBlobError(err);
          this.showError(msg);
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

  nextPage(): void { this.goToPage(this.page + 1); }
  prevPage(): void { this.goToPage(this.page - 1); }

  get visiblePages(): number[] {
    const total = this.pages;
    const current = this.page;
    const delta = 2;
    const range: number[] = [];
    for (let i = Math.max(1, current - delta); i <= Math.min(total, current + delta); i++) {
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

  isFileLoading(report: Report): boolean {
    return !!this.fileLoading[report._id];
  }

  /* ============================================================
     Navigation — عرض الطلب
  ============================================================ */
  viewApplication(report: Report): void {
    const appId = this.getApplicationId(report);
    if (!appId) return;

    this.router.navigate(['/judge/scientific-publishing', appId, 'edit'], {
      queryParams: { mode: 'view' },
    });
  }

  getApplicationId(report: Report): string | null {
    const a: any = report.applicationId;
    if (!a) return null;
    if (typeof a === 'string') return a;
    return a._id || null;
  }

  /* ============================================================
     Display Helpers
  ============================================================ */
  getApplicantName(report: Report): string {
    const a: any = report.applicantId;
    if (!a) return '—';
    if (typeof a === 'string') return a;
    return a.fullName || a.email || '—';
  }

  getApplicantEmail(report: Report): string {
    const a: any = report.applicantId;
    if (!a || typeof a === 'string') return '—';
    return a.email || '—';
  }

  getApplicantInitial(report: Report): string {
    const name = this.getApplicantName(report);
    if (!name || name === '—') return '?';
    return name.charAt(0).toUpperCase();
  }

  getAwardTitle(report: Report): string {
    const a: any = (report as any).awardId;

    if (a && typeof a === 'object' && a.title) return a.title;

    const refId = this.extractRefId(a);
    if (refId) {
      const found = this.allAwardOptions.find((o) => o.id === refId);
      if (found?.label) return found.label;
    }

    if (typeof a === 'string') return a;
    return '—';
  }

  getCategoryTitle(report: Report): string {
    const c: any = (report as any).category;

    if (c && typeof c === 'object' && c.title) return c.title;

    const refId = this.extractRefId(c);
    if (refId) {
      const found = this.allCategoryOptions.find((o) => o.id === refId);
      if (found?.label) return found.label;
    }

    if (typeof c === 'string') return c;
    return '—';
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
