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
import { catchError, distinctUntilChanged } from 'rxjs/operators';
import { HttpErrorResponse } from '@angular/common/http';

import { ReportsService } from '../../core/services/reports.service';
import { FileService } from '../../core/services/attachment.service';
import { AttachmentPreviewService } from '../../core/services/attachment-preview.service';
import { PrizeService } from '../../core/services/prize.service';
import { AwardService } from '../../core/services/award.service';
import { SelectedPrizeService } from '../../core/services/selected-prize.service';
import { AuthService } from '../../core/services/auth.service';
import { Report, ReportsResponse } from '../../core/models/reports';
import { Prize } from '../../core/models/prize';
import { User } from '../../core/models/auth';
import { getComponentErrorMessage } from '../../core/utils/error-presentation';
import { getReportViewNotice, REPORT_NOT_CREATED_NOTICE } from '../../core/utils/report-view-message';
import { NotificationService } from '../../core/services/notification.service';
import { ConfirmationService } from '../../core/services/confirmation.service';
import { ExcStatCard } from '../../exceptions/shared/exc-stat-cards.component';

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
   * صفحة «تقاريري» للمحكّم: نفس التصميم تمامًا، لكن البيانات محصورة في
   * طلبات المحكّم كمقدّم والتقارير النهائية الموقّعة من supervisor/admin عليها —
   * بخلاف صفحة التقارير المسندة إليه (منشآته + تقارير supervisor/admin على الطلبات المسندة).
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
  readonly limit = 10;

  // ============ Current Filter ============
  currentFilter: ReportsFilter = { kind: 'all' };
  filterLabel = 'كل التقارير';

  // ============ Filter Inputs ============
  /** بحث نصي حر (اسم المتقدم/البريد/اسم الملف/كود الطلب/صاحب التقرير/الجائزة) */
  searchTerm = '';
  selectedApplicantId = '';
  applicantOptions: OptionItem[] = [];
  /** فلتر «صاحب التقرير» — قيمة منسدلة من أصحاب التقارير المحمّلين (المعرّف أو الاسم) */
  selectedOwnerKey = '';
  ownerOptions: OptionItem[] = [];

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

  /** المتقدم و«تقاريري» (محكّم/متقدم): النهائي الموقّع من supervisor/admin فقط — بلا أصلية. */
  get canSeeOriginals(): boolean { return !this.isApplicant && !this.myReports; }

  /** الحذف للإدارة والمشرف فقط (الباك: allowRoles("admin","supervisor")). */
  get canDeleteReports(): boolean {
    return this.roleArea === 'admin' || this.roleArea === 'supervisor';
  }

  /** رفع الملف الموقّع: الإدارة والمشرف والمحكّم المسند (الباك يسمح للأدوار الثلاثة). */
  get canUploadSigned(): boolean { return !this.isApplicant && !this.myReports; }

  /**
   * فلترة ما بعد الجلب (قبل الربط بالعرض) — دفاع ثانٍ فوق نطاق الباك:
   *  - الإدارة/المشرف: كل التقارير.
   *  - المتقدم، و«تقاريري» للمحكّم: التقرير النهائي الموقّع (upload) من
   *    supervisor/admin على طلب المستخدم كمقدّم فقط.
   *  - المحكّم في صفحة التقارير المسندة: تقارير الطلبات المسندة التي أنشأها/رفعها هو،
   *    أو تقارير supervisor/admin على نفس الطلبات — وتقاريره كمقدّم مكانها «تقاريري».
   *    (الباك يحصرها فعليًا في الطلبات المسندة إليه؛ هنا نطبّق شرط المنشئ/السوبرفايزور)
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
    const uid = String(this.currentUser?.id || '');
    if (!uid) return [];
    const isMinePage = this.myReports || this.isApplicant;
    return unique.filter((r) => {
      if (this.getApplicantId(r) === uid) {
        // طلب المستخدم كمقدّم: «تقاريري» تعرض النهائي الموقّع من supervisor/admin فقط،
        // وصفحة المسندة لا تعرضه أصلًا (مكانه «تقاريري»)
        return isMinePage && r.fileType === 'upload' && this.isSupervisorReport(r);
      }
      if (isMinePage) return false;
      // صفحة المسندة: منشآت المحكّم نفسه أو تقارير supervisor/admin على الطلب
      return this.getReportOwnerId(r) === uid || this.isSupervisorReport(r);
    });
  }

  /** هل التقرير من إنشاء/رفع supervisor/admin؟ (uploaderRole أو دور المنشئ المُpopulate) */
  private isSupervisorReport(report: Report): boolean {
    const r: any = report;
    const owner = this.extractReportOwner(report);
    const values = [r.uploaderRole, r.ownerRole, owner?.role]
      .map((v) => String(v || '').toLowerCase());
    return values.some((v) => v === 'supervisor' || v === 'admin' || v === 'مشرف');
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
        this.selectedSector = this.selectedPrizeService.getSelectedSector();

        if (this.needsUser && !user?.id) return;
        this.loadOptionsThenReports();
      });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  get isScientificPublishingSelected(): boolean {
    const scientificTypeId = this.getScientificTypeId();
    return !!scientificTypeId && this.selectedTypeId === scientificTypeId;
  }

  /** معرّف نوع جائزة النشر العلمي — يُحلّ من قائمة الأنواع المحمّلة مرة واحدة، والمقارنة بعدها بالـid. */
  private getScientificTypeId(): string | null {
    return this.typeOptions.find((t) => t.label === this.SCIENTIFIC_PUBLISHING_TITLE)?.id || null;
  }

  get hasAdvancedFilters(): boolean {
    return !!this.searchTerm.trim() || !!this.selectedApplicantId || !!this.selectedOwnerKey;
  }

  get hasActiveFilters(): boolean {
    return this.currentFilter.kind !== 'all' || this.hasAdvancedFilters;
  }

  get activeFilterLabel(): string {
    const parts: string[] = [];
    if (this.searchTerm.trim()) parts.push(`بحث: ${this.searchTerm.trim()}`);
    if (this.selectedApplicantId) parts.push(`المتقدم: ${this.getApplicantLabel(this.selectedApplicantId)}`);
    if (this.selectedOwnerKey) parts.push(`صاحب التقرير: ${this.getOwnerLabel(this.selectedOwnerKey)}`);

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

  /** كروت إحصاءات البانر — بنفس مكوّن كروت الموقع الموحّد (app-exc-stat-cards) */
  get reportStatCards(): ExcStatCard[] {
    const cards: ExcStatCard[] = [
      { label: 'إجمالي التقارير', value: this.total, icon: 'fa-layer-group' },
    ];
    if (this.canSeeOriginals) {
      cards.push({ label: 'مولّد آليًا', value: this.originalsCount, icon: 'fa-file-lines', tone: 'slate' });
    }
    cards.push({ label: 'موقّع مرفوع', value: this.signedCount, icon: 'fa-file-signature', tone: 'green' });
    cards.push({ label: 'المتقدمون', value: this.applicantsCount, icon: 'fa-users', tone: 'blue' });
    return cards;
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
      // «تقاريري» (محكّم كمقدّم): النهائي الموقّع من supervisor/admin على طلباته فقط
      request$ = this.reportsService.getReportsByUser(this.currentUser!.id, { page: 1, limit: 100, scope: 'mine' });
    } else if (this.isJudge) {
      // التقارير المسندة: طلباته المسندة — ما أنشأه/رفعه هو + تقارير supervisor/admin عليها
      request$ = this.reportsService.getAllReports({ page: 1, limit: 100, scope: 'assigned' });
    } else if (this.isApplicant) {
      // المتقدم («تقاريري»): النهائي الموقّع من supervisor/admin على طلباته فقط
      request$ = this.reportsService.getAllReports({ page: 1, limit: 100, scope: 'mine' });
    } else {
      // الإدارة/المشرف: كل التقارير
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
        this.updateOwnerOptions();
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
    if (this.selectedOwnerKey) filtered = filtered.filter((r) => this.getReportOwnerKey(r) === this.selectedOwnerKey);

    const term = this.searchTerm.trim().toLowerCase();
    if (term) filtered = filtered.filter((r) => this.getReportSearchText(r).includes(term));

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

  /** البحث النصي: فلترة محلية فورية دون إعادة جلب */
  onSearchChange(): void {
    this.onSimpleFilterChange();
  }

  private getReportSearchText(report: Report): string {
    return [
      report.filename,
      this.getApplicantName(report),
      this.getApplicantEmail(report),
      this.getApplicationCode(report),
      this.getReportOwnerName(report),
      this.getAwardTitle(report),
    ].filter(Boolean).join(' ').toLowerCase();
  }

  /** مفتاح فلتر «صاحب التقرير»: معرّف المالك، أو اسمه عند غياب المعرّف في البيانات المحمّلة. */
  getReportOwnerKey(report: Report): string {
    const id = this.getReportOwnerId(report);
    if (id) return id;
    const name = this.getReportOwnerName(report);
    return name && name !== '—' ? `name:${name}` : '';
  }

  private getOwnerLabel(key: string): string {
    return this.ownerOptions.find((o) => o.id === key)?.label || key;
  }

  /** خيارات «صاحب التقرير» من التقارير المحمّلة فعلًا، مع تصفير اختيار لم يعد موجودًا. */
  private updateOwnerOptions(): void {
    const options = new Map<string, string>();
    for (const report of this.allFetchedReports) {
      const key = this.getReportOwnerKey(report);
      const name = this.getReportOwnerName(report);
      if (!key || !name || name === '—') continue;
      if (!options.has(key)) options.set(key, name);
    }
    this.ownerOptions = Array.from(options.entries())
      .map(([id, label]) => ({ id, label }))
      .sort((a, b) => a.label.localeCompare(b.label, 'ar'));
    if (this.selectedOwnerKey && !options.has(this.selectedOwnerKey)) this.selectedOwnerKey = '';
  }

  /* -------- قيم القوائم المنسدلة (اختيار واحد عبر الكومبوننت المشترك) -------- */

  get typeSelectOptions(): Array<{ value: string; label: string }> {
    return this.typeOptions.map((t) => ({ value: t.id, label: t.label }));
  }

  get awardSelectOptions(): Array<{ value: string; label: string }> {
    return this.awardOptions.map((a) => ({ value: a.id, label: a.label }));
  }

  get applicantSelectOptions(): Array<{ value: string; label: string }> {
    return this.applicantOptions.map((a) => ({ value: a.id, label: a.label }));
  }

  get ownerSelectOptions(): Array<{ value: string; label: string }> {
    return this.ownerOptions.map((o) => ({ value: o.id, label: o.label }));
  }

  readonly sortSelectOptions = [
    { value: 'newest', label: 'الأحدث أولًا' },
    { value: 'oldest', label: 'الأقدم أولًا' },
  ];

  private lastSelected(values: string[]): string {
    return values[values.length - 1] || '';
  }

  onTypeSelectChange(values: string[]): void {
    this.selectedTypeId = this.lastSelected(values);
    this.onTypeChange();
  }

  onAwardSelectChange(values: string[]): void {
    this.selectedAwardId = this.lastSelected(values);
    this.onAwardChange();
  }

  onApplicantSelectChange(values: string[]): void {
    this.selectedApplicantId = this.lastSelected(values);
    this.onSimpleFilterChange();
  }

  onOwnerSelectChange(values: string[]): void {
    this.selectedOwnerKey = this.lastSelected(values);
    this.onSimpleFilterChange();
  }

  onSortSelectChange(values: string[]): void {
    const value = this.lastSelected(values);
    this.sortFilter = value === 'oldest' ? 'oldest' : 'newest';
    this.onSortChange();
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
    this.applyClientSideFilters();
    this.cdr.markForCheck();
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
    this.applyClientSideFilters();
    this.cdr.markForCheck();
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

  private handleReportViewError(err: unknown): void {
    this.error = null;
    const notice = getReportViewNotice(err);
    this.notificationService.showWarning(notice.message, notice.title);
  }

  viewReport(report: Report): void {
    if (!report?.filename) {
      this.notificationService.showWarning(
        REPORT_NOT_CREATED_NOTICE.message,
        REPORT_NOT_CREATED_NOTICE.title,
      );
      return;
    }
    if (this.fileLoading[report._id]) return;

    this.fileLoading[report._id] = true;
    this.cdr.markForCheck();

    this.fileService.fetchReportViewBlob({ filename: report.filename }).pipe(
      takeUntil(this.destroy$),
      finalize(() => { this.fileLoading[report._id] = false; this.cdr.markForCheck(); })
    ).subscribe({
      next: (blob) => this.previewService.open(blob, report.filename),
      error: (err) => {
        this.handleReportViewError(err);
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
    this.selectedOwnerKey = '';
    this.selectedAwardId = '';
    this.sortFilter = 'newest';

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
    const scientificTypeId = this.getScientificTypeId();
    if (!scientificTypeId) return false;
    if (this.selectedTypeId === scientificTypeId) return true;
    const typeId = this.extractRefId(this.extractTypeRef(report));
    if (typeId === scientificTypeId) return true;
    const awardId = this.getAwardId(report);
    const award = awardId ? this.allAwardOptions.find((a) => a.id === awardId) : undefined;
    return award?.typeId === scientificTypeId;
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

  /**
   * اسم الجائزة الفرعية والسنة في سطرين منفصلين — السنة من حقل الجائزة
   * أو من لاحقة العنوان بصيغة الباك `${prizeTitle} — ${year}`.
   */
  getAwardNameParts(report: Report): { name: string; year: string } {
    const title = this.getAwardTitle(report);
    const award: any = this.extractAwardRef(report);
    const yearField = award && typeof award === 'object' && award.year ? String(award.year) : '';
    if (yearField) return { name: title, year: yearField };
    const match = title.match(/^(.*\S)\s+—\s+(\d{4})$/);
    if (match) return { name: match[1], year: match[2] };
    return { name: title, year: '' };
  }

  getReportTypeLabel(report: Report): string {
    return report.fileType === 'upload' ? 'موقّع مرفوع' : 'مولّد آليًا';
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

  trackByGroupKey(_: number, g: ReportGroup): string { return g.key; }

  trackByOptionId(_: number, o: OptionItem): string { return o.id; }
}