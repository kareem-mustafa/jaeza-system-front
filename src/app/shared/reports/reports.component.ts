import {
  Component,
  OnInit,
  OnDestroy,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  HostListener,
  inject,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { Subject, takeUntil, finalize, forkJoin, of, combineLatest } from 'rxjs';
import { catchError, map } from 'rxjs/operators';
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

/** كارت متقدم واحد — التقارير مجمّعة حسب صاحب الطلب */
interface ReportGroup {
  key: string;
  name: string;
  email: string;
  initial: string;
  code: string;
  awardTitle: string;
  count: number;
  originals: Report[];
  signed: Report[];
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
  /**
   * صفحة «التقارير الخاصة بي» للمحكّم: نفس التصميم تمامًا، لكن
   * البيانات محصورة في تقارير المحكّم الشخصية بدل تقارير الطلبات المسندة إليه.
   */
  readonly myReports: boolean;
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
  /** إحصاءات شريط البانر (المجموعة المفلترة كاملة) */
  originalsCount = 0;
  signedCount = 0;
  applicantsCount = 0;
  readonly limit = 20;

  // ============ Current Filter ============
  currentFilter: ReportsFilter = { kind: 'all' };
  filterLabel = 'كل التقارير';

  // ============ Search Inputs ============
  searchTerm = '';
  /** فلتر اسم من أنشأ أو رفع الملف */
  uploaderFilter = '';
  selectedApplicantId = '';
  applicantOptions: OptionItem[] = [];
  dateFilter: ReportDateFilter = 'all';
  fromDate = '';
  toDate = '';
  private searchDebounceTimer: number | null = null;

  // ============ فلاتر إضافية ============
  /** نوع الملف: '' (الكل) | 'generated' (مولّد آليًا) | 'upload' (موقّع مرفوع) */
  fileTypeFilter: '' | 'generated' | 'upload' = '';
  /** الكلية / القسم / الدرجة العلمية — من بيانات المتقدم المُpopulate */
  collegeFilter = '';
  departmentFilter = '';
  scientificDegreeFilter = '';
  /** القطاع — قائمة يدوية تظهر فقط حين لا توجد جائزة مختارة مسبقًا */
  categoryFilter = '';

  collegeOptions: OptionItem[] = [];
  departmentOptions: OptionItem[] = [];
  scientificDegreeOptions: OptionItem[] = [];
  categoryOptions: OptionItem[] = [];

  /** الفرز: الأحدث / الأقدم */
  sortFilter: 'newest' | 'oldest' = 'newest';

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
    this.myReports = route.snapshot.data['myReports'] === true;
  }

  get isApplicant(): boolean { return this.roleArea === 'applicant'; }
  get isJudge(): boolean { return this.roleArea === 'judge'; }
  private get needsUser(): boolean { return this.isApplicant || this.isJudge; }

  /**
   * الفلترة دايمًا على العميل: نجلب دفعة واحدة مُpopulate بالكامل من
   * GET /reports (الباك يحدّها حسب الدور) ثم نطبّق كل الفلاتر محليًا —
   * الفلترة على السيرفر كانت ترجع نتائج غير مُpopulate (أسماء تظهر كـid) والفلاتر لا تتنطبق.
   */
  private get useClientSide(): boolean { return true; }

  /* ============================================================
     الصلاحيات — تُطبَّق على مستوى الاستعلام قبل العرض
     ============================================================ */

  /** المتقدم لا يرى التقارير الأصلية إطلاقًا (الموقّع من رئيس اللجنة فقط). */
  get canSeeOriginals(): boolean { return !this.isApplicant; }

  /** الحذف للإدارة والمشرف فقط (الباك: allowRoles("admin","supervisor")). */
  get canDeleteReports(): boolean {
    return this.roleArea === 'admin' || this.roleArea === 'supervisor';
  }

  /** رفع الملف الموقّع: الإدارة والمشرف والمحكّم المسند (الباك يسمح للأدوار الثلاثة). */
  get canUploadSigned(): boolean { return !this.isApplicant && !this.myReports; }

  /**
   * فلترة ما بعد الجلب (قبل الربط بالعرض):
   *  - الإدارة/المشرف: كل التقارير.
   *  - المتقدم/المحكّم بصفته متقدمًا: التقرير الموقّع من رئيس اللجنة فقط.
   *  - المحكّم على الطلبات المسندة إليه: التقارير التي رفعها هو فقط (uploaded_by).
   */
  private filterReportsForRole(fetched: Report[]): Report[] {
    // إزالة المكرر (نفس التقرير قد يرجع من أكثر من مسار)
    const seen = new Set<string>();
    const unique = fetched.filter((r) => {
      if (!r?._id || seen.has(r._id)) return false;
      seen.add(r._id);
      return true;
    });
    if (this.roleArea === 'admin' || this.roleArea === 'supervisor') return unique;
    // صفحة «تقاريري»: الباك يرجّع تقارير المحكّم الشخصية فقط — نعرضها كما هي
    if (this.myReports) return unique;
    const uid = String(this.currentUser?.id || '');
    return unique.filter((r) => {
      if (this.getApplicantId(r) === uid) return r.fileType === 'upload';
      return !!uid && this.getReportOwnerId(r) === uid;
    });
  }

  /* ============================================================
     التجميع حسب المتقدم
     ============================================================ */

  get reportGroups(): ReportGroup[] {
    const groups = new Map<string, ReportGroup>();
    for (const report of this.reports) {
      const key = this.getApplicantId(report) || 'unknown';
      let group = groups.get(key);
      if (!group) {
        const name = this.getApplicantName(report);
        group = {
          key,
          name,
          email: this.getApplicantEmail(report),
          initial: (!name || name === '—') ? '?' : name.trim().charAt(0).toUpperCase(),
          code: this.getApplicationCode(report),
          awardTitle: this.getAwardTitle(report),
          count: 0,
          originals: [],
          signed: [],
        };
        groups.set(key, group);
      }
      if (report.fileType === 'upload') group.signed.push(report);
      else group.originals.push(report);
      group.count++;
      if (group.awardTitle === '—') group.awardTitle = this.getAwardTitle(report);
    }
    return Array.from(groups.values());
  }

  /** كود الطلب — referenceCode فقط؛ بدونها لا نعرض ObjectId خام. */
  getApplicationCode(report: Report): string {
    const a: any = report.applicationId;
    if (a && typeof a === 'object' && a.referenceCode) return String(a.referenceCode);
    return '';
  }

  /* ============================================================
     صاحب التقرير ودوره (مشرف / محكّم)
     ============================================================ */

  private extractReportOwner(report: Report): any {
    const r: any = report;
    // صاحب التقرير = من أنشأه أو رفعه (createdBy من الباك، مع توافق قديم)
    if (r.createdBy && typeof r.createdBy === 'object') return r.createdBy;
    if (r.uploadedBy && typeof r.uploadedBy === 'object') return r.uploadedBy;
    const ref = this.extractRefId(r.createdBy ?? r.uploadedBy ?? r.uploaded_by);
    return ref ? { _id: ref } : null;
  }

  /** رقم الجائزة المرجعي (مثل AHA-0001) من الطلب المرتبط بالتقرير */
  getReportRefCode(report: Report): string {
    const r: any = report;
    const app = r.applicationId;
    return app && typeof app === 'object' ? String(app.referenceCode || '') : '';
  }

  /** معرّف المستخدم الذي رفع/ولّد التقرير (uploaded_by) — null عند غيابه. */
  getReportOwnerId(report: Report): string | null {
    const owner = this.extractReportOwner(report);
    if (owner && typeof owner === 'object') {
      return this.extractRefId(owner._id ?? owner.id);
    }
    const r: any = report;
    return this.extractRefId(r.uploadedBy ?? r.uploaded_by) || null;
  }

  getReportOwnerName(report: Report): string {
    const owner = this.extractReportOwner(report);
    const name =
      owner && typeof owner === 'object'
        ? owner.fullName || owner.name || owner.email || ''
        : '';
    if (name) return name;
    // بدون بيانات صاحب: التقرير المولّد آليًا يُنسب لمقدم الطلب
    return this.getApplicantName(report);
  }

  getReportOwnerRole(report: Report): 'supervisor' | 'judge' | null {
    const r: any = report;
    const owner = this.extractReportOwner(report);
    const raw = r.ownerRole || r.reportOwnerRole || owner?.role || null;
    const value = String(raw || '').toLowerCase();
    if (value === 'supervisor' || value === 'مشرف') return 'supervisor';
    if (value === 'judge' || value === 'محكم' || value === 'محكّم') return 'judge';
    return null;
  }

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
    return (
      !!this.searchTerm.trim() ||
      !!this.selectedApplicantId ||
      this.hasDateFilter ||
      !!this.fileTypeFilter ||
      !!this.collegeFilter ||
      !!this.departmentFilter ||
      !!this.scientificDegreeFilter ||
      !!this.categoryFilter
    );
  }

  get hasActiveFilters(): boolean {
    return this.currentFilter.kind !== 'all' || this.hasAdvancedFilters;
  }

  get activeFilterLabel(): string {
    const parts: string[] = [];
    if (this.searchTerm.trim()) parts.push(`بحث: ${this.searchTerm.trim()}`);
    if (this.selectedApplicantId) parts.push(`المتقدم: ${this.getApplicantLabel(this.selectedApplicantId)}`);
    if (this.hasDateFilter) parts.push(this.getDateFilterLabel());
    if (this.fileTypeFilter) {
      parts.push(this.fileTypeFilter === 'upload' ? 'التقارير الموقّعة' : 'التقارير الأصلية');
    }
    if (this.collegeFilter) parts.push(`الكلية: ${this.collegeFilter}`);
    if (this.departmentFilter) parts.push(`القسم: ${this.departmentFilter}`);
    if (this.scientificDegreeFilter) parts.push(`الدرجة العلمية: ${this.scientificDegreeFilter}`);
    if (this.categoryFilter) parts.push(`القطاع: ${this.categoryFilter}`);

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

    const clientSide = this.useClientSide;

    let request$: ReturnType<ReportsService['getAllReports']>;
    if (this.myReports) {
      // «تقاريري»: تقارير المحكّم نفسه فقط (ما أنشأه أو رفعه)
      request$ = this.reportsService.getReportsByUser(this.currentUser!.id, { page: 1, limit: 100 });
    } else if (this.isJudge) {
      // المحكّم: تقارير تطبيقاته من /reports (populate كامل) + تقاريره بصفته متقدمًا
      request$ = forkJoin([
        this.reportsService.getAllReports({ page: 1, limit: 100 }),
        this.reportsService.getReportsByUser(this.currentUser!.id, { page: 1, limit: 100 }),
      ]).pipe(
        map(([assigned, own]) => ({
          ...assigned,
          data: [...(assigned.data || []), ...(own.data || [])],
          total: (assigned.total || 0) + (own.total || 0),
        }))
      );
    } else {
      // الإدارة/المشرف: كل التقارير — المتقدم: الباك يرجّع تقاريره هو فقط
      request$ = this.reportsService.getAllReports({ page: 1, limit: 100 });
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
        this.allFetchedReports = this.filterReportsForRole(fetched);
        this.updateApplicantOptions();
        this.updateFilterOptions();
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

    // البحث باسم من أنشأ أو رفع الملف
    const uploaderFilter = this.uploaderFilter.trim().toLowerCase();
    if (uploaderFilter) {
      filtered = filtered.filter((r) => this.getReportOwnerName(r).toLowerCase().includes(uploaderFilter));
    }

    if (this.hasDateFilter) filtered = filtered.filter((r) => this.matchesDateFilter(r));

    // نوع التقرير: مولّد آليًا / موقّع مرفوع
    if (this.fileTypeFilter) {
      filtered = filtered.filter((r) =>
        this.fileTypeFilter === 'upload' ? r.fileType === 'upload' : r.fileType !== 'upload',
      );
    }

    // بيانات المتقدم: الكلية / القسم / الدرجة العلمية
    if (this.collegeFilter) {
      filtered = filtered.filter((r) => this.getApplicantField(r, 'college') === this.collegeFilter);
    }
    if (this.departmentFilter) {
      filtered = filtered.filter((r) => this.getApplicantField(r, 'department') === this.departmentFilter);
    }
    if (this.scientificDegreeFilter) {
      filtered = filtered.filter((r) => this.getApplicantField(r, 'scientificDegree') === this.scientificDegreeFilter);
    }

    // القطاع (القائمة اليدوية — تظهر حين لا توجد جائزة مختارة)
    if (this.categoryFilter) {
      filtered = filtered.filter((r) => this.getCategoryTitle(r) === this.categoryFilter);
    }

    // الفرز — قبل الإحصاءات والتقسيم لصفحات
    this.sortReports(filtered);

    this.total = filtered.length;
    this.pages = Math.max(1, Math.ceil(this.total / this.limit));
    if (this.page > this.pages) this.page = 1;

    // إحصاءات شريط البانر — على المجموعة المفلترة كاملة قبل التقسيم لصفحات
    this.originalsCount = filtered.filter((r) => r.fileType !== 'upload').length;
    this.signedCount = filtered.filter((r) => r.fileType === 'upload').length;
    this.applicantsCount = new Set(filtered.map((r) => this.getApplicantId(r) || 'unknown')).size;

    const start = (this.page - 1) * this.limit;
    this.reports = filtered.slice(start, start + this.limit);
  }

  /**
   * فرز التقارير حسب الاختيار — المجموعات (الكروت المجمّعة) تظهر بالترتيب
   * نفسه لأنها تُبنى من ترتيب هذه القائمة.
   */
  private sortReports(reports: Report[]): void {
    const byDateDesc = (a: Report, b: Report) =>
      new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();

    if (this.sortFilter === 'oldest') reports.sort((a, b) => -byDateDesc(a, b));
    else reports.sort(byDateDesc);
  }

  /** معالج موحّد للفلاتر المنسدلة الجديدة — كلها فلترة محلية فورية دون إعادة جلب */
  onSimpleFilterChange(): void {
    this.page = 1;
    this.isClientSideFiltering = true;
    this.applyClientSideFilters();
    this.cdr.markForCheck();
  }

  onSortChange(): void {
    this.onSimpleFilterChange();
  }

  private getReportSearchText(report: Report): string {
    return [
      report._id,
      report.filename,
      this.getApplicantName(report),
      this.getApplicantEmail(report),
      this.getApplicationId(report) || '',
      this.getReportOwnerName(report),
      this.getReportRefCode(report),
      this.getAwardTitle(report) || '',
    ].filter(Boolean).join(' ').toLowerCase();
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

  /**
   * خيارات فلاتر الكلية/القسم/الدرجة/القطاع — القيم الموجودة فعلًا في
   * التقارير المجلوبة (بعد فلترة الدور) مرتبة أبجديًا، مع تصفير أي فلتر
   * مختار لم يعد موجودًا بعد تحديث البيانات.
   */
  private updateFilterOptions(): void {
    const distinct = (extractor: (r: Report) => string): string[] => {
      const set = new Set<string>();
      for (const r of this.allFetchedReports) {
        const value = (extractor(r) || '').trim();
        if (value) set.add(value);
      }
      return Array.from(set).sort((a, b) => a.localeCompare(b, 'ar'));
    };

    const colleges = distinct((r) => this.getApplicantField(r, 'college'));
    const departments = distinct((r) => this.getApplicantField(r, 'department'));
    const degrees = distinct((r) => this.getApplicantField(r, 'scientificDegree'));
    const categories = distinct((r) => this.getCategoryTitle(r));

    this.collegeOptions = colleges.map((v) => ({ id: v, label: v }));
    this.departmentOptions = departments.map((v) => ({ id: v, label: v }));
    this.scientificDegreeOptions = degrees.map((v) => ({ id: v, label: v }));
    this.categoryOptions = categories.map((v) => ({ id: v, label: v }));

    if (this.collegeFilter && !colleges.includes(this.collegeFilter)) this.collegeFilter = '';
    if (this.departmentFilter && !departments.includes(this.departmentFilter)) this.departmentFilter = '';
    if (this.scientificDegreeFilter && !degrees.includes(this.scientificDegreeFilter)) this.scientificDegreeFilter = '';
    if (this.categoryFilter && !categories.includes(this.categoryFilter)) this.categoryFilter = '';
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
    this.uploaderFilter = '';
    this.selectedApplicantId = '';
    this.dateFilter = 'all';
    this.fromDate = '';
    this.toDate = '';
    this.selectedAwardId = '';
    this.awardSearchTerm = '';
    this.awardDropdownOpen = false;
    this.fileTypeFilter = '';
    this.collegeFilter = '';
    this.departmentFilter = '';
    this.scientificDegreeFilter = '';
    this.categoryFilter = '';
    this.sortFilter = 'newest';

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
    // «تقاريري»: تقارير النشر العلمي تُفتح في محرّر النشر العلمي كما كان قبلًا
    if (this.myReports && this.isScientificReport(report)) {
      this.router.navigate(['/judge/scientific-publishing', appId, 'edit'], { queryParams: { mode: 'view' } });
      return;
    }
    this.router.navigate([`/${this.roleArea}/applications`, appId], { queryParams: { mode: 'view' } });
  }

  private isScientificReport(report: Report): boolean {
    const scientific = this.SCIENTIFIC_PUBLISHING_TITLE;
    return (
      this.getAwardTitle(report) === scientific ||
      this.getTypeTitle(report) === scientific ||
      (!!this.selectedTypeId && this.getTypeLabel(this.selectedTypeId) === scientific)
    );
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

  /** حقل من بيانات المتقدم المُpopulate (college / department / scientificDegree...)
   *  — قد يكون نصًا أو مرجعًا مُpopulate ({ _id, title }) */
  private getApplicantField(report: Report, field: string): string {
    const applicant: any = this.extractApplicant(report);
    const value = applicant ? applicant[field] : '';
    if (!value) return '';
    if (typeof value === 'string') return value;
    if (typeof value === 'object') {
      const ref: any = value;
      return String(ref.title || ref.name || ref._id || '');
    }
    return String(value);
  }

  /** عنوان القطاع (Category) المُpopulate على التقرير */
  getCategoryTitle(report: Report): string {
    const category: any = this.extractCategoryRef(report);
    if (category && typeof category === 'object' && category.title) {
      return String(category.title);
    }
    return '';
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

  /* ============================================================
     قايمة الجوائز المنسدلة (بخانة بحث)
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

  onAwardSelect(awardId: string): void {
    this.selectedAwardId = awardId;
    this.awardDropdownOpen = false;
    this.awardSearchTerm = '';
    this.onAwardChange();
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: Event): void {
    if (!this.awardDropdownOpen) return;
    const target = event.target as HTMLElement | null;
    if (!target?.closest('.award-combo')) this.awardDropdownOpen = false;
  }

  trackByReportId(_: number, r: Report): string { return r._id; }

  trackByGroupKey(_: number, g: ReportGroup): string { return g.key; }

  trackByOptionId(_: number, o: OptionItem): string { return o.id; }
}