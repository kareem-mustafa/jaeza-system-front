// ju-reports.component.ts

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
import { HttpErrorResponse } from '@angular/common/http';

import { ReportsService } from '../../../core/services/reports.service';
import { FileService } from '../../../core/services/attachment.service';
import { AttachmentPreviewService } from '../../../core/services/attachment-preview.service';
import { AwardService } from '../../../core/services/award.service';
import { CategoryService } from '../../../core/services/category.service';
import { SelectedPrizeService } from '../../../core/services/selected-prize.service';
import { AuthService } from '../../../core/services/auth.service';

import { Report, DeleteReportResponse } from '../../../core/models/reports';
import { Prize } from '../../../core/models/prize';
import { User } from '../../../core/models/auth';
import { getComponentErrorMessage } from '../../../core/utils/error-presentation';
import { NotificationService } from '../../../core/services/notification.service';
import { ConfirmationService } from '../../../core/services/confirmation.service';

/* ============================================================
   Interfaces
============================================================ */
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

  /** ✅ التقارير المولّدة آليًا — الجدول الرئيسي (بدون الموقّعة) */
  get generatedReports(): Report[] {
    return this.reports.filter((r) => r.fileType !== 'upload');
  }

  /** ✅ التقارير الموقّعة المرفوعة بعد الإمضاء — قسم منفصل تحت الجدول */
  get signedReports(): Report[] {
    return this.reports.filter((r) => r.fileType === 'upload');
  }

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

  // ============ Delete State ============
  deletingReportId: string | null = null;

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
    private cdr: ChangeDetectorRef,
    private previewService: AttachmentPreviewService,
    private confirmationService: ConfirmationService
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
        error: (err: HttpErrorResponse | { message?: string }) => {
          this.error = getComponentErrorMessage(
            err,
            'فشل تحميل التقارير'
          );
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
     Dropdown Handlers
  ============================================================ */
  onAwardChange(): void {
    this.selectedAwardId = this.selectedAwardId || '';

    this.isClientSideFiltering =
      !!this.selectedTypeId ||
      !!this.selectedAwardId ||
      !!this.selectedCategoryId;

    this.updateFilterLabel();
    this.page = 1;
    this.loadReports();
  }

  onCategoryChange(): void {
    this.selectedCategoryId = this.selectedCategoryId || '';

    this.isClientSideFiltering =
      !!this.selectedTypeId ||
      !!this.selectedAwardId ||
      !!this.selectedCategoryId;

    this.updateFilterLabel();
    this.page = 1;
    this.loadReports();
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
          // ✅ نعرضه في الـModal المشترك (window.open + location.href
          //   كروم بيتجاهله بصمت → تاب فاضي/ريلود)
          this.previewService.open(blob, report.filename);
        },
        error: async (err: unknown) => {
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
        error: async (err: unknown) => {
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

  deleteReport(report: Report): void {
    if (!report?._id || this.deletingReportId) return;

    this.confirmationService
      .confirm(
        `هل أنت متأكد من حذف التقرير "${report.filename || report._id}"؟ لا يمكن التراجع عن هذا الإجراء.`,
        {
          title: 'حذف التقرير',
          confirmText: 'حذف',
          cancelText: 'إلغاء',
          tone: 'danger',
        }
      )
      .then((confirmed) => {
        if (!confirmed) return;

        this.deletingReportId = report._id;
        this.error = null;
        this.cdr.markForCheck();

        this.reportsService
          .deleteReportById(report._id)
          .pipe(
            takeUntil(this.destroy$),
            finalize(() => {
              this.deletingReportId = null;
              this.cdr.markForCheck();
            })
          )
          .subscribe({
            next: (res: DeleteReportResponse) => {
              this.showSuccess(res.message || 'تم حذف التقرير بنجاح');
              this.loadReports();
            },
            error: (err) => {
              this.showError(getComponentErrorMessage(err, 'فشل حذف التقرير'));
            },
          });
      });
  }

  /* ============================================================
     Navigation — عرض الطلب
  ============================================================ */
  viewApplication(report: Report): void {
    const appId = this.getApplicationId(report);
    if (!appId) return;

    // ✅ لو جائزة النشر العلمي → مسار مختلف
    if (
      this.isScientificPublishingSelected ||
      this.isScientificPublishingAward
    ) {
      this.router.navigate(
        ['/judge/scientific-publishing', appId, 'edit'],
        { queryParams: { mode: 'view' } }
      );
      return;
    }

    this.router.navigate(['/judge/applications', appId], {
      queryParams: { mode: 'view' },
    });
  }

  getApplicationId(report: Report): string | null {
    const a: any = report.applicationId;
    if (!a) return null;
    if (typeof a === 'string') return a;
    return a._id || a.id || null;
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
