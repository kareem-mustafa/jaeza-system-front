// my-reports.component.ts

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
import { HttpErrorResponse } from '@angular/common/http';

import { ScientificPublishingService } from '../../../core/services/scientific-publishing.service';
import { FileService } from '../../../core/services/attachment.service';
import { AwardService } from '../../../core/services/award.service';
import { CategoryService } from '../../../core/services/category.service';
import { SelectedPrizeService } from '../../../core/services/selected-prize.service';
import { AuthService } from '../../../core/services/auth.service';

import { Application } from '../../../core/models/scientificPublishingFiles';
import { Prize } from '../../../core/models/prize';
import { User } from '../../../core/models/auth';
import { getComponentErrorMessage } from '../../../core/utils/error-presentation';

interface OptionItem {
  id: string;
  label: string;
}

interface AwardOption extends OptionItem {
  typeId: string | null;
}

@Component({
  selector: 'app-my-reports',
  templateUrl: './my-reports.component.html',
  styleUrls: ['./my-reports.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MyReportsComponent implements OnInit, OnDestroy {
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
  private allFetchedApplications: Application[] = [];
  applications: Application[] = [];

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
  filterLabel = 'تقارير طلباتي';

  // ============ Search + Status Filter ============
  searchTerm = '';
  statusFilter = 'all';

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
    private scientificService: ScientificPublishingService,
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

        const userId = this.getUserId(user);
        if (userId) {
          this.loadOptionsThenApplications(userId);
        }
      });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  /* ============================================================
     ✅ Getters — للتحقق من جائزة النشر العلمي
  ============================================================ */

  get isScientificPublishingSelected(): boolean {
    if (!this.selectedTypeId) return false;
    const typeLabel = this.getTypeLabel(this.selectedTypeId);
    return typeLabel === this.SCIENTIFIC_PUBLISHING_TITLE;
  }

  get isScientificPublishingAward(): boolean {
    if (!this.selectedAwardId) return false;
    const awardLabel = this.getAwardLabel(this.selectedAwardId);
    return awardLabel === this.SCIENTIFIC_PUBLISHING_TITLE;
  }

  /* ============================================================
     Load Options (Awards + Categories) → ثم Applications
  ============================================================ */
  private loadOptionsThenApplications(userId: string): void {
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
            this.filterLabel = 'تقارير طلباتي';
          }

          this.cdr.markForCheck();
          this.loadApplications(userId);
        },
        error: () => {
          this.awardsLoading = false;
          this.categoriesLoading = false;
          this.cdr.markForCheck();
          this.loadApplications(userId);
        },
      });
  }

  /* ============================================================
     Load Applications (الطلبات اللي المحكّم قدّمها بنفسه)
  ============================================================ */
  loadApplications(userId: string): void {
    this.loading = true;
    this.error = null;
    this.cdr.markForCheck();

    this.scientificService
      .getApplicationsByUserId(userId)
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.loading = false;
          this.cdr.markForCheck();
        })
      )
      .subscribe({
        next: (apps) => {
          // ✅ فلترة للتأكد إن الطلبات دي مقدّمة من المستخدم نفسه
          const mine = (apps || []).filter((app: any) => {
            const ownerId =
              app.createdBy ||
              app.ownerId ||
              app.userId ||
              app.applicantId;
            const resolvedOwner = this.extractRefId(ownerId);
            return !resolvedOwner || resolvedOwner === userId;
          });

          this.allFetchedApplications = mine;
          this.applyFilters();
          this.cdr.markForCheck();
        },
        error: (err: HttpErrorResponse | { message?: string }) => {
          this.error = getComponentErrorMessage(
            err,
            'فشل تحميل التقارير'
          );
          this.applications = [];
          this.allFetchedApplications = [];
          this.total = 0;
          this.pages = 1;
          this.cdr.markForCheck();
        },
      });
  }

  /* ============================================================
     Client-side Filtering
  ============================================================ */
  private applyFilters(): void {
    let filtered = [...this.allFetchedApplications];

    // ✅ بحث
    const term = this.searchTerm.trim().toLowerCase();
    if (term) {
      filtered = filtered.filter((a: any) => {
        const title =
          a.title || a.name || a.applicationTitle || a.projectTitle || '';
        const id = a._id || '';
        return (
          title.toLowerCase().includes(term) ||
          id.toLowerCase().includes(term)
        );
      });
    }

    // ✅ الحالة
    if (this.statusFilter && this.statusFilter !== 'all') {
      filtered = filtered.filter((a: any) => a.status === this.statusFilter);
    }

    // ✅ نوع الجائزة (المختارة أو اليدوية)
    if (this.selectedTypeId) {
      const allowedAwardIds = new Set(
        this.allAwardOptions
          .filter((a) => a.typeId === this.selectedTypeId)
          .map((a) => a.id)
      );

      filtered = filtered.filter((a: any) => {
        const awardId = this.extractRefId(this.extractAwardRef(a));
        return awardId ? allowedAwardIds.has(awardId) : false;
      });
    }

    // ✅ جائزة محددة
    if (this.selectedAwardId) {
      filtered = filtered.filter(
        (a: any) =>
          this.extractRefId(this.extractAwardRef(a)) === this.selectedAwardId
      );
    }

    // ✅ الفئة: بس لو مش جائزة النشر العلمي
    if (this.selectedCategoryId && !this.isScientificPublishingSelected) {
      filtered = filtered.filter(
        (a: any) =>
          this.extractRefId(this.extractCategoryRef(a)) ===
          this.selectedCategoryId
      );
    }

    this.total = filtered.length;
    this.pages = Math.max(1, Math.ceil(this.total / this.limit));

    if (this.page > this.pages) this.page = 1;

    const start = (this.page - 1) * this.limit;
    const end = start + this.limit;
    this.applications = filtered.slice(start, end);

    this.cdr.markForCheck();
  }

  /* ============================================================
     Search / Status / Dropdown Handlers
  ============================================================ */
  onSearchChange(value: string): void {
    this.searchTerm = value;
    this.page = 1;
    this.applyFilters();
  }

  onStatusFilterChange(value: string): void {
    this.statusFilter = value;
    this.page = 1;
    this.applyFilters();
  }

  onAwardChange(): void {
    this.selectedAwardId = this.selectedAwardId || '';

    this.isClientSideFiltering =
      !!this.selectedTypeId ||
      !!this.selectedAwardId ||
      !!this.selectedCategoryId;

    this.updateFilterLabel();
    this.page = 1;
    this.applyFilters();
  }

  onCategoryChange(): void {
    this.selectedCategoryId = this.selectedCategoryId || '';

    this.isClientSideFiltering =
      !!this.selectedTypeId ||
      !!this.selectedAwardId ||
      !!this.selectedCategoryId;

    this.updateFilterLabel();
    this.page = 1;
    this.applyFilters();
  }

  private updateFilterLabel(): void {
    const parts: string[] = [];

    if (this.selectedAwardId) {
      parts.push(`الجائزة: ${this.getAwardLabel(this.selectedAwardId)}`);
    }
    if (this.selectedCategoryId && !this.isScientificPublishingSelected) {
      parts.push(`الفئة: ${this.getCategoryLabel(this.selectedCategoryId)}`);
    }

    if (parts.length === 0 && this.selectedPrize) {
      this.filterLabel = `تقارير ${this.selectedPrize.title}`;
    } else if (parts.length === 0) {
      this.filterLabel = 'تقارير طلباتي';
    } else {
      this.filterLabel = parts.join(' — ');
    }
  }

  clearAllFilters(): void {
    this.searchTerm = '';
    this.statusFilter = 'all';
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
      this.filterLabel = 'تقارير طلباتي';
    }

    this.page = 1;
    this.applyFilters();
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

  /* ============================================================
     ✅ Extractors — بتدور على البيانات في كل الأماكن المحتملة
  ============================================================ */
  private extractAwardRef(app: any): any {
    if (!app) return null;
    if (app.awardId) return app.awardId;
    if (app.award) return app.award;

    if (app.applicationId && typeof app.applicationId === 'object') {
      return app.applicationId.awardId || app.applicationId.award;
    }
    return null;
  }

  private extractCategoryRef(app: any): any {
    if (!app) return null;
    if (app.category) return app.category;
    if (app.categoryId) return app.categoryId;

    if (app.applicationId && typeof app.applicationId === 'object') {
      return app.applicationId.category || app.applicationId.categoryId;
    }
    return null;
  }

  private extractTypeRef(app: any): any {
    if (!app) return null;
    if (app.type) return app.type;
    if (app.prize) return app.prize;
    if (app.typeId) return app.typeId;

    if (app.applicationId && typeof app.applicationId === 'object') {
      return (
        app.applicationId.type ||
        app.applicationId.prize ||
        app.applicationId.typeId
      );
    }
    return null;
  }

  /* ============================================================
     Report Download / View
  ============================================================ */
  downloadReport(app: Application): void {
    const key = app?._id;
    if (!key) return;

    if (this.fileLoading[key]) return;

    this.fileLoading[key] = true;
    this.error = null;
    this.cdr.markForCheck();

    this.scientificService
      .generateApplicationReportPDF(key)
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.fileLoading[key] = false;
          this.cdr.markForCheck();
        })
      )
      .subscribe({
        next: (blob) => {
          const url = window.URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `report-${key}.pdf`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          window.URL.revokeObjectURL(url);
          this.showSuccess('تم تحميل التقرير بنجاح');
        },
        error: (err) => {
          console.error('Error downloading report:', err);
          this.showError(
            getComponentErrorMessage(
              err,
              'تعذّر تحميل التقرير، حاول مرة أخرى'
            )
          );
        },
      });
  }

  viewReport(app: Application): void {
    const key = app?._id;
    if (!key) return;

    if (this.fileLoading[key]) return;

    this.fileLoading[key] = true;
    this.error = null;
    this.cdr.markForCheck();

    const newWindow = window.open('', '_blank');

    this.scientificService
      .generateApplicationReportPDF(key)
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
        error: (err) => {
          if (newWindow) newWindow.close();
          console.error('Error viewing report:', err);
          this.showError(
            getComponentErrorMessage(err, 'تعذّر عرض التقرير، حاول مرة أخرى')
          );
        },
      });
  }

  /* ============================================================
     Navigation — عرض الطلب
  ============================================================ */
  viewApplication(app: Application): void {
    const id = app?._id;
    if (!id) return;

    // ✅ لو جائزة النشر العلمي → مسار مختلف
    if (
      this.isScientificPublishingSelected ||
      this.isScientificPublishingAward
    ) {
      this.router.navigate(['/judge/scientific-publishing', id, 'edit'], {
        queryParams: { mode: 'view' },
      });
      return;
    }

    this.router.navigate(['/judge/applications', id], {
      queryParams: { mode: 'view' },
    });
  }

  /* ============================================================
     Pagination
  ============================================================ */
  goToPage(p: number): void {
    if (p < 1 || p > this.pages || p === this.page) return;
    this.page = p;
    this.applyFilters();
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

  isFileLoading(app: Application): boolean {
    const id = app?._id;
    return id ? !!this.fileLoading[id] : false;
  }

  /* ============================================================
     Display Helpers — Applicant / Award / Category / Type
  ============================================================ */
  getAppTitle(app: any): string {
    return (
      app?.title ||
      app?.name ||
      app?.applicationTitle ||
      app?.projectTitle ||
      'بدون عنوان'
    );
  }

  getTypeTitle(app: any): string {
    const t: any = this.extractTypeRef(app);

    if (t && typeof t === 'object' && t.title) {
      return t.title;
    }

    const typeId = this.extractRefId(t);
    if (typeId) {
      const fromTypes = this.typeOptions.find((o) => o.id === typeId);
      if (fromTypes?.label) return fromTypes.label;
    }

    // fallback: من خلال الجائزة
    const awardId = this.extractRefId(this.extractAwardRef(app));
    if (awardId) {
      const award = this.allAwardOptions.find((a) => a.id === awardId);
      if (award?.typeId) {
        const fromTypes = this.typeOptions.find((o) => o.id === award.typeId);
        if (fromTypes?.label) return fromTypes.label;
      }
    }

    return '—';
  }

  getAwardTitle(app: any): string {
    const a: any = this.extractAwardRef(app);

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

  getCategoryTitle(app: any): string {
    const c: any = this.extractCategoryRef(app);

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
    const awardTitle = this.getAwardTitle(app);
    const typeTitle = this.getTypeTitle(app);
    if (
      awardTitle === this.SCIENTIFIC_PUBLISHING_TITLE ||
      typeTitle === this.SCIENTIFIC_PUBLISHING_TITLE
    ) {
      return 'لا ينطبق';
    }

    return '—';
  }

  /* ============================================================
     Status Helpers
  ============================================================ */
  getStatusLabel(status?: string): string {
    const map: Record<string, string> = {
      draft: 'مسودّة',
      pending: 'قيد المراجعة',
      approved: 'مقبول',
      rejected: 'مرفوض',
    };
    return status ? map[status] || status : '—';
  }

  getStatusClass(status?: string): string {
    const map: Record<string, string> = {
      draft: 'status-draft',
      pending: 'status-pending',
      approved: 'status-approved',
      rejected: 'status-rejected',
    };
    return status ? map[status] || '' : '';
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

  // ✅ الحماية: index كـ fallback لو _id مش موجود
  trackById(index: number, app: Application): string {
    return app?._id || index.toString();
  }

  private getUserId(user: User | null): string | null {
    if (!user) return null;
    return (user as any).id || (user as any)._id || null;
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
