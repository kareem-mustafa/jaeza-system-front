import {
  Component,
  OnInit,
  OnDestroy,
  inject,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
} from '@angular/core';
import { Router, ActivatedRoute } from '@angular/router';
import { FormControl } from '@angular/forms';
import { Subject, takeUntil, finalize, of, forkJoin } from 'rxjs';
import { loadAllUsers } from '../../core/utils/load-all-users';
import { catchError } from 'rxjs/operators';

import { AuthService } from '../../core/services/auth.service';
import { ExceptionsService } from '../../core/services/exceptions.service';
import { ApplicationNoteItem } from '../../core/models/exceptions';
import { EncouragingService } from '../services/encouraging.service';
import { NotificationService } from '../../core/services/notification.service';
import { ConfirmationService } from '../../core/services/confirmation.service';
import { CategoryService } from '../../core/services/category.service';
import { PrizeService } from '../../core/services/prize.service';
import { AwardService } from '../../core/services/award.service';
import {
  FormRulesService,
  JudgeAssignmentRules,
} from '../../core/services/form-rules.service';
import {
  EncouragingApplication,
  EncouragingStatus,
  EncouragingJudgeOption,
  ENCOURAGING_STATUS_LABELS,
  ENCOURAGING_STATUS_COLORS,
} from '../models/encouraging.models';
import { Category } from '../../core/models/category';
import { Prize } from '../../core/models/prize';
import { Award } from '../../core/models/award';
import { getComponentErrorMessage } from '../../core/utils/error-presentation';
import { statusTone } from '../../core/utils/status-tone';
import { awardTypeIdOf } from '../../core/utils/award-scope';
import { UserRole } from '../../core/models/auth';
import { encouragingDetailsRoute } from '../utils/encouraging-routes';

/** جائزة الجامعة التشجيعية — قطاع العلوم والبحث العلمي التطبيقي */
const PRIZE_TITLE_KEYWORD = 'تشجيعية';

@Component({
  selector: 'app-encouraging-list',
  templateUrl: './encouraging-list.component.html',
  styleUrls: ['./encouraging-list.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EncouragingListComponent implements OnInit, OnDestroy {
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly authService = inject(AuthService);
  private readonly service = inject(EncouragingService);
  private readonly categoryService = inject(CategoryService);
  private readonly prizeService = inject(PrizeService);
  private readonly awardService = inject(AwardService);
  private readonly notificationService = inject(NotificationService);
  private readonly confirmationService = inject(ConfirmationService);
  private readonly formRules = inject(FormRulesService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly exceptionsService = inject(ExceptionsService);
  private readonly destroy$ = new Subject<void>();

  readonly roleArea: 'admin' | 'supervisor' = this.resolveRoleArea();

  readonly prizeName = 'التشجيعية';
  readonly sectorName = 'علمي وإنساني';
  readonly pageHeading = `طلبات ${this.prizeName} — ${this.sectorName}`;
  readonly pageSubheading = `متابعة طلبات ${this.prizeName} وتعيين المحكمين عليها`;

  applications: EncouragingApplication[] = [];
  filteredApplications: EncouragingApplication[] = [];
  loading = false;
  error: string | null = null;

  selectedStatus: EncouragingStatus | 'all' = 'all';
  sortFilter: '' | 'oldest' = '';

  awardControl = new FormControl<string>('all');
  availableAwards: Award[] = [];

  categoryControl = new FormControl<string>('all');
  availableCategories: Category[] = [];

  private allCategories: Category[] = [];
  private allAwards: Award[] = [];

  fixedPrize: Prize | null = null;

  readonly statusOptions: Array<{
    value: EncouragingStatus | 'all';
    label: string;
  }> = [
    { value: 'all', label: 'جميع الحالات' },
    { value: 'draft', label: ENCOURAGING_STATUS_LABELS.draft },
    { value: 'pending', label: ENCOURAGING_STATUS_LABELS.pending },
    { value: 'under_review', label: ENCOURAGING_STATUS_LABELS.under_review },
    { value: 'evaluated', label: ENCOURAGING_STATUS_LABELS.evaluated },
    { value: 'finished', label: ENCOURAGING_STATUS_LABELS.finished },
  ];

  currentPage = 1;
  readonly pageSize = 10;
  totalPages = 0;

  deletingId: string | null = null;
  actionError: string | null = null;

  getStatusLabel(status: string): string {
    return (
      (ENCOURAGING_STATUS_LABELS as Record<string, string>)[status] ?? status
    );
  }

  getStatusColor(status: string): string {
    return (
      (ENCOURAGING_STATUS_COLORS as Record<string, string>)[status] ?? 'gray'
    );
  }

  readonly statusTone = statusTone;

  readonly currentUserRole: UserRole | null =
    this.authService.getCurrentUser()?.role ?? null;

  get pageTitle(): string {
    return 'طلبات الجائزة';
  }

  getJudgesNames(app: any): string {
    const judges = app?.judges ?? app?.assignedJudges ?? [];
    return judges
      .map((j: any) => j?.fullName ?? j?.name ?? '')
      .filter(Boolean)
      .join('، ');
  }

  trackByJudgeId(_: number, judge: any): string {
    return String(judge?.id ?? judge?._id ?? '');
  }

  constructor() {
    this.awardControl.valueChanges
      .pipe(takeUntil(this.destroy$))
      .subscribe(() => this.applyFilters());

    this.categoryControl.valueChanges
      .pipe(takeUntil(this.destroy$))
      .subscribe(() => {
        this.refreshAvailableAwards();
        this.applyFilters();
      });
  }

  ngOnInit(): void {
    this.loadApplications();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private resolveRoleArea(): 'admin' | 'supervisor' {
    const area = this.route.snapshot.data['roleArea'];
    if (area === 'admin' || area === 'supervisor') return area;
    return this.authService.getCurrentUser()?.role === 'supervisor'
      ? 'supervisor'
      : 'admin';
  }

  loadApplications(): void {
    this.loading = true;
    this.error = null;
    this.actionError = null;

    forkJoin({
      apps: this.service.getAllApplications().pipe(
        catchError((err) => {
          this.error = getComponentErrorMessage(
            err,
            `فشل تحميل طلبات جائزة الجامعة ${this.prizeName}`,
          );
          return of([] as EncouragingApplication[]);
        }),
      ),
      categories: this.categoryService.getCategories().pipe(
        catchError(() => of({ success: false, data: [] as Category[] })),
      ),
      prizes: this.prizeService.getPrizes().pipe(
        catchError(() => of({ success: false, data: [] as Prize[] })),
      ),
      awards: this.awardService.getAwards().pipe(
        catchError(() => of({ success: false, data: [] as Award[] })),
      ),
    })
      .pipe(takeUntil(this.destroy$))
      .subscribe(({ apps, categories, prizes, awards }) => {
        this.loading = false;

        this.applications = (apps || []).slice().sort(
          (a, b) => this.toTime(b.createdAt) - this.toTime(a.createdAt),
        );

        this.allCategories = categories?.data || [];
        this.fixedPrize = this.findPrize(prizes?.data || []);
        this.availableCategories = this.filterCategoriesForPrize(
          this.allCategories,
        );
        this.allAwards = this.buildAllAwardsList(awards?.data || []);
        this.refreshAvailableAwards();

        this.applyFilters();
        this.cdr.markForCheck();
      });
  }

  private toTime(value?: string | null): number {
    if (!value) return 0;
    const t = new Date(value).getTime();
    return isNaN(t) ? 0 : t;
  }

  private buildAllAwardsList(apiAwards: Award[]): Award[] {
    const map = new Map<string, Award>();

    for (const app of this.applications) {
      const award = (app.awardId as any) || (app as any).award;
      if (!award || typeof award === 'string') continue;
      if (!map.has(award._id)) {
        map.set(award._id, {
          ...(award as Award),
          _id: award._id,
          title: award.title || award.name || 'جائزة بدون اسم',
        } as Award);
      }
    }

    if (this.fixedPrize) {
      const prizeId = this.fixedPrize._id;
      for (const a of apiAwards || []) {
        if (a?._id && !map.has(a._id) && awardTypeIdOf(a) === prizeId) {
          map.set(a._id, {
            ...a,
            title: a.title || (a as any).name || 'جائزة بدون اسم',
          } as Award);
        }
      }
    }

    return Array.from(map.values()).sort((a, b) =>
      (a.title || '').localeCompare(b.title || '', 'ar'),
    );
  }

  private refreshAvailableAwards(): void {
    const selectedCategoryId = this.categoryControl.value;

    if (!selectedCategoryId || selectedCategoryId === 'all') {
      this.availableAwards = [...this.allAwards];
      this.resetInvalidAward();
      return;
    }

    let filtered = this.allAwards.filter(
      (award) => this.resolveAwardCategoryId(award) === selectedCategoryId,
    );

    if (filtered.length === 0) {
      const awardIdsInCategory = new Set<string>();
      for (const app of this.applications) {
        if (this.resolveCategoryId(app) === selectedCategoryId) {
          const awardId = this.resolveAwardId(app);
          if (awardId) awardIdsInCategory.add(awardId);
        }
      }
      filtered = this.allAwards.filter((a) => awardIdsInCategory.has(a._id));
    }

    this.availableAwards = filtered;
    this.resetInvalidAward();
  }

  private resetInvalidAward(): void {
    const currentAward = this.awardControl.value;
    if (
      currentAward &&
      currentAward !== 'all' &&
      !this.availableAwards.some((a) => a._id === currentAward)
    ) {
      this.awardControl.setValue('all', { emitEvent: false });
    }
  }

  private resolveAwardCategoryId(award: Award): string | null {
    const raw = (award as any).category || (award as any).categoryId;
    if (!raw) return null;
    return typeof raw === 'object' ? raw._id || raw.id : raw;
  }

  private findPrize(prizes: Prize[]): Prize | null {
    return (
      prizes.find((p) => (p.title || '').includes(PRIZE_TITLE_KEYWORD)) || null
    );
  }

  private filterCategoriesForPrize(categories: Category[]): Category[] {
    if (!this.fixedPrize) {
      return this.dedupeCategories(categories);
    }
    const prizeId = this.fixedPrize._id;
    const filtered = categories.filter((cat) => awardTypeIdOf(cat) === prizeId);
    return this.dedupeCategories(filtered);
  }

  private dedupeCategories(categories: Category[]): Category[] {
    const map = new Map<string, Category>();
    for (const cat of categories) {
      const key = (cat.title || '').trim();
      if (key && !map.has(key)) {
        map.set(key, cat);
      }
    }
    return Array.from(map.values());
  }

  get stats() {
    const count = (status: EncouragingStatus) =>
      this.applications.filter((a) => a.status === status).length;

    return {
      total: this.applications.length,
      draft: count('draft'),
      pending: count('pending'),
      underReview: count('under_review'),
      evaluated: count('evaluated'),
    };
  }

  /** نسبة كارت الحالة من الإجمالي لشريط التقدّم (قسم 4.6). */
  statPercent(value: number): number {
    const total = this.stats.total;
    return total > 0 ? Math.round((value / total) * 100) : 0;
  }

  private resolveAwardId(app: EncouragingApplication): string | null {
    const raw = (app as any).awardId || (app as any).award;
    if (!raw) return null;
    return typeof raw === 'object' ? raw._id || raw.id : raw;
  }

  private resolveCategoryId(app: EncouragingApplication): string | null {
    const raw = (app as any).categoryId || (app as any).category;
    if (raw) {
      return typeof raw === 'object' ? raw._id || raw.id : raw;
    }

    const award = (app.awardId as any) || (app as any).award;
    if (award && typeof award === 'object') {
      const awardCat = award.category || award.categoryId;
      if (awardCat) {
        return typeof awardCat === 'object'
          ? awardCat._id || awardCat.id
          : awardCat;
      }
    }

    const applicant = (app.applicantId as any) || (app as any).applicant;
    if (applicant && typeof applicant === 'object') {
      const userCat = applicant.category || applicant.categoryId;
      if (userCat) {
        return typeof userCat === 'object'
          ? userCat._id || userCat.id
          : userCat;
      }
    }

    return null;
  }

  applyFilters(): void {
    const selectedAwardId = this.awardControl.value;
    const selectedCategoryId = this.categoryControl.value;

    const filtered = this.applications.filter((app) => {
      if (this.selectedStatus !== 'all' && app.status !== this.selectedStatus) {
        return false;
      }

      if (selectedAwardId && selectedAwardId !== 'all') {
        if (this.resolveAwardId(app) !== selectedAwardId) return false;
      }

      if (selectedCategoryId && selectedCategoryId !== 'all') {
        if (this.resolveCategoryId(app) !== selectedCategoryId) return false;
      }

      return true;
    });

    const direction = this.sortFilter === 'oldest' ? 1 : -1;
    this.filteredApplications = [...filtered].sort(
      (a, b) => direction * (this.toTime(a.createdAt) - this.toTime(b.createdAt)),
    );

    this.totalPages = Math.max(
      1,
      Math.ceil(this.filteredApplications.length / this.pageSize),
    );
    if (this.currentPage > this.totalPages) {
      this.currentPage = this.totalPages;
    }

    this.cdr.markForCheck();
    this.loadNotesForVisible();
    this.loadCardNotesForVisible();
  }

  /* -------- ملاحظة المحكّم على الكارت (آخر ملاحظة من تقييم الطلب) -------- */

  private latestNoteByApp = new Map<string, string>();
  private notesLoadingFor = new Set<string>();

  getLatestNote(app: EncouragingApplication): string {
    return this.latestNoteByApp.get(app._id) || this.extractNoteFromEvaluations((app as any).evaluations) || '';
  }

  private loadNotesForVisible(): void {
    const missing = this.paginatedApplications.filter(
      (app) =>
        !!app._id &&
        !this.latestNoteByApp.has(app._id) &&
        !this.notesLoadingFor.has(app._id),
    );
    if (!missing.length) return;
    missing.forEach((app) => this.notesLoadingFor.add(app._id));
    forkJoin(
      missing.map((app) =>
        this.service.getEvaluations(app._id).pipe(catchError(() => of(null))),
      ),
    )
      .pipe(takeUntil(this.destroy$))
      .subscribe((results) => {
        missing.forEach((app, index) => {
          this.notesLoadingFor.delete(app._id);
          const res: any = results[index];
          this.latestNoteByApp.set(app._id, this.extractNoteFromEvaluations(res?.evaluations) || '');
        });
        this.cdr.markForCheck();
      });
  }

  /* -------- ملاحظة الكارت — تظهر فقط لجمهورها المقصود -------- */

  private cardNoteByApp = new Map<string, ApplicationNoteItem>();
  private cardNotesLoadedFor = new Set<string>();
  private cardNotesLoadingFor = new Set<string>();

  getCardNote(app: EncouragingApplication): ApplicationNoteItem | null {
    return (app._id ? this.cardNoteByApp.get(app._id) : undefined) || null;
  }

  /* -------- كارت الدور: ملاحظة بوب-أب + بيانات موسومة -------- */

  /** الطلب المفتوحة ملاحظته حاليًا — ملاحظة واحدة في كل مرة. */
  openNoteId: string | null = null;

  hasCardNote(app: any): boolean {
    return !!(this.getCardNote(app)?.body || this.getLatestNote(app));
  }

  isNoteOpen(app: any): boolean {
    return !!app?._id && this.openNoteId === app._id;
  }

  toggleNote(app: any, event?: Event): void {
    event?.stopPropagation();
    this.openNoteId = this.isNoteOpen(app) ? null : app._id || null;
  }

  /** اسم كاتب ملاحظة الإدارة إن وُجد. */
  getCardNoteAuthor(app: any): string {
    return this.getCardNote(app)?.createdBy?.fullName || '';
  }

  /** تقدّم تعيين المحكّمين بصيغة «المُعيَّن من المطلوب» — مثل «0 من 3». */
  getJudgesProgress(app: any): string {
    const required = this.judgeRules.max + ((app as any)?.fourthJudgeEligible ? 1 : 0);
    return `${this.getJudgesCount(app)} من ${required}`;
  }

  /**
   * أهلية التقديم من بيانات الطلب إن أرسلها الباك
   * (`eligibility` / `eligibilityStatus` / `isEligible`) — وإلا '' فلا تظهر الشريحة.
   */
  getEligibilityLabel(app: any): string {
    const raw: any = app as any;
    const value = raw.eligibilityStatus ?? raw.eligibility ?? raw.isEligible;
    if (value === true || value === 'eligible' || value === 'مؤهل' || value === 'active') return 'مؤهل';
    if (value === false || value === 'ineligible' || value === 'ممنوع' || value === 'inactive' || value === 'expired') return 'ممنوع';
    return '';
  }

  /** كلية ودرجة المتقدم من ملفه إن كان مضمّنًا في بيانات الطلب. */
  getApplicantAffiliation(app: any): string {
    const applicant: any = (app as any)?.applicantId || (app as any)?.applicant;
    if (!applicant || typeof applicant === 'string') return '';
    const fmt = (v: any): string =>
      !v ? '' : typeof v === 'string' ? v : v.title || v.name || '';
    return [fmt(applicant.college), fmt(applicant.department), fmt(applicant.scientificDegree) || fmt(applicant.degree)]
      .filter(Boolean)
      .join(' — ');
  }

  /** الخطوة الجاية للطلب حسب حالته — تُعرض كبيان على الكارت. */
  getNextStep(app: any): string {
    switch (app?.status) {
      case 'draft':
        return 'استكمال الطلب وتقديمه';
      case 'pending':
        return this.getJudgesCount(app) === 0 ? 'انتظار تعيين المحكّمين' : 'في انتظار بدء التحكيم';
      case 'under_review':
        return 'قيد التحكيم';
      case 'evaluated':
        return 'بانتظار اعتماد النتيجة';
      case 'grievance':
      case 'grievance_editing':
        return 'قيد نظر التظلم';
      case 'finished':
        return 'اكتمل الطلب';
      default:
        return this.getStatusLabel(app?.status);
    }
  }

  /** عدد الأبحاث في الطلب من حقل الأبحاث كما أرسله الباك. */
  getResearchCount(app: any): number {
    const a: any = app as any;
    const list = a.internationalResearchEvaluation ?? a.internationalPublishing ?? a.researches;
    return Array.isArray(list) ? list.length : 0;
  }


  /** جمهور الملاحظة حسب دور الداخل: المتقدم يرى ملاحظات صاحب الطلب، المحكّم ملاحظات المحكّم، والإدارة ملاحظاتها وملاحظات الطلبات. */
  private get noteAudience(): string[] {
    switch (this.currentUserRole) {
      case 'applicant':
        return ['applicant', 'applicant_and_admin'];
      case 'judge':
        return ['judge'];
      default:
        return ['applicant', 'applicant_and_admin', 'internal', 'admin_only'];
    }
  }

  private isNoteForMe(note: ApplicationNoteItem): boolean {
    const visibility =
      note.visibility || (note.visibleToApplicant ? 'applicant' : 'internal');
    return this.noteAudience.includes(visibility);
  }

  private loadCardNotesForVisible(): void {
    const missing = this.paginatedApplications.filter(
      (app) =>
        !!app._id &&
        !this.cardNotesLoadedFor.has(app._id) &&
        !this.cardNotesLoadingFor.has(app._id),
    );
    if (!missing.length) return;
    missing.forEach((app) => this.cardNotesLoadingFor.add(app._id));
    forkJoin(
      missing.map((app) =>
        this.exceptionsService
          .getNotes({ application: app._id, limit: 20 })
          .pipe(catchError(() => of(null))),
      ),
    )
      .pipe(takeUntil(this.destroy$))
      .subscribe((results) => {
        missing.forEach((app, index) => {
          this.cardNotesLoadingFor.delete(app._id);
          this.cardNotesLoadedFor.add(app._id);
          const res: any = results[index];
          const notes: ApplicationNoteItem[] = (res?.data || [])
            .filter(
              (n: ApplicationNoteItem) =>
                n && n.status !== 'archived' && (n.body || '').trim() && this.isNoteForMe(n),
            )
            .sort(
              (a: ApplicationNoteItem, b: ApplicationNoteItem) =>
                new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime(),
            );
          if (notes.length) {
            this.cardNoteByApp.set(app._id, notes[0]);
          }
        });
        this.cdr.markForCheck();
      });
  }

  private extractNoteFromEvaluations(evaluations: any): string {
    if (!Array.isArray(evaluations) || !evaluations.length) return '';
    const sorted = [...evaluations].sort(
      (a, b) =>
        new Date(b?.updatedAt || b?.createdAt || 0).getTime() -
        new Date(a?.updatedAt || a?.createdAt || 0).getTime(),
    );
    for (const ev of sorted) {
      const raw = ev?.evaluation?.notes ?? ev?.notes ?? null;
      if (Array.isArray(raw)) {
        const texts = raw
          .map((n: any) => String(n?.text || '').trim())
          .filter(Boolean);
        if (texts.length) return texts[texts.length - 1].replace(/\s+/g, ' ').trim();
        continue;
      }
      if (raw && typeof raw === 'object') {
        const texts = Object.values(raw)
          .map((v) => (typeof v === 'string' ? v.trim() : ''))
          .filter(Boolean);
        if (texts.length) return texts[texts.length - 1].replace(/\s+/g, ' ').trim();
      }
    }
    return '';
  }

  onStatusChange(): void {
    this.currentPage = 1;
    this.applyFilters();
  }

  /* -------- قيم القوائم المنسدلة المشتركة (اختيار واحد فوق نفس الـFormControls) -------- */

  get awardSelectOptions(): Array<{ value: string; label: string }> {
    return this.availableAwards.map((a) => ({ value: a._id, label: a.title || '' }));
  }

  get categorySelectOptions(): Array<{ value: string; label: string }> {
    return this.availableCategories.map((c) => ({ value: c._id, label: c.title || '' }));
  }

  get statusSelectOptions(): Array<{ value: string; label: string }> {
    return this.statusOptions
      .filter((o) => o.value !== 'all')
      .map((o) => ({ value: o.value, label: o.label }));
  }

  readonly sortSelectOptions = [{ value: 'oldest', label: 'الأقدم أولًا' }];

  private lastSelected(values: string[]): string {
    return values[values.length - 1] || '';
  }

  onAwardSelectChange(values: string[]): void {
    this.awardControl.setValue(this.lastSelected(values) || 'all');
  }

  onCategorySelectChange(values: string[]): void {
    this.categoryControl.setValue(this.lastSelected(values) || 'all');
  }

  onStatusSelectChange(values: string[]): void {
    const value = this.lastSelected(values);
    this.selectedStatus = (value || 'all') as EncouragingStatus | 'all';
    this.onStatusChange();
  }

  onSortSelectChange(values: string[]): void {
    this.sortFilter = values.includes('oldest') ? 'oldest' : '';
    this.currentPage = 1;
    this.applyFilters();
  }

  onPageChange(page: number): void {
    this.currentPage = page;
    this.loadNotesForVisible();
    this.loadCardNotesForVisible();
  }

  clearFilters(): void {
    this.sortFilter = '';
    this.selectedStatus = 'all';
    this.awardControl.setValue('all', { emitEvent: false });
    this.categoryControl.setValue('all', { emitEvent: false });
    this.refreshAvailableAwards();
    this.currentPage = 1;
    this.applyFilters();
  }

  get paginatedApplications(): EncouragingApplication[] {
    const start = (this.currentPage - 1) * this.pageSize;
    return this.filteredApplications.slice(start, start + this.pageSize);
  }

  get hasActiveFilters(): boolean {
    return (
      this.sortFilter === 'oldest' ||
      this.selectedStatus !== 'all' ||
      (!!this.awardControl.value && this.awardControl.value !== 'all') ||
      (!!this.categoryControl.value && this.categoryControl.value !== 'all')
    );
  }

  viewApplication(app: EncouragingApplication): void {
    if (!app._id) return;
    this.router.navigateByUrl(encouragingDetailsRoute(this.roleArea, app._id));
  }

  canDelete(app: EncouragingApplication): boolean {
    return app.status === 'draft';
  }

  async deleteApplication(app: EncouragingApplication): Promise<void> {
    if (!app._id || !this.canDelete(app) || this.deletingId) return;

    const confirmed = await this.confirmationService.confirm(
      'هل أنت متأكد من حذف هذا الطلب؟ سيُحذف الطلب بكل بياناته ومرفّقاته ولا يمكن التراجع عن ذلك.',
      {
        title: 'حذف الطلب',
        confirmText: 'نعم، احذف',
        cancelText: 'إلغاء',
        tone: 'danger',
      },
    );
    if (!confirmed) return;

    const id = app._id;
    this.actionError = null;
    this.deletingId = id;
    this.cdr.markForCheck();

    this.service
      .deleteApplication(id)
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.deletingId = null;
          this.cdr.markForCheck();
        }),
      )
      .subscribe({
        next: () => {
          this.applications = this.applications.filter((a) => a._id !== id);
          this.refreshAvailableAwards();
          this.applyFilters();
          this.notificationService.showSuccess('تم حذف الطلب بنجاح', 'تم بنجاح');
        },
        error: (err) => {
          this.actionError = getComponentErrorMessage(
            err,
            'فشل حذف الطلب، حاول مرة أخرى',
          );
          this.cdr.markForCheck();
        },
      });
  }

  trackById(_: number, app: EncouragingApplication): string {
    return app._id || String(_);
  }

  trackByString(_: number, value: string): string {
    return value;
  }

  trackByAwardId(_: number, award: Award): string {
    return award._id;
  }

  trackByCategoryId(_: number, category: Category): string {
    return category._id;
  }

  /* ============================================================
     Assign Judges
     ============================================================ */
  showJudgeModal = false;
  judgeModalApp: EncouragingApplication | null = null;
  judgeOptions: EncouragingJudgeOption[] = [];
  judgesLoading = false;
  judgesError: string | null = null;
  judgeSearch = '';
  selectedJudgeIds: string[] = [];
  savingJudges = false;
  judgeAssignmentError: string | null = null;
  originalJudgeIds: string[] = [];

  getJudgesCount(app: EncouragingApplication): number {
    return Array.isArray(app?.judgmentIds) ? app.judgmentIds.length : 0;
  }

  judgesCountLabel(count: number): string {
    if (count === 0) return 'غير معيَّن';
    if (count === 1) return 'محكّم واحد';
    if (count === 2) return 'محكمان';
    return `${count} محكمين`;
  }

  getJudgeNames(app: EncouragingApplication): string {
    const entries = Array.isArray(app?.judgmentIds) ? app.judgmentIds : [];
    const names = entries
      .map((entry) => {
        if (typeof entry === 'string') return this.getJudgeOptionName(entry);
        return entry?.fullName || '';
      })
      .filter((name) => name && name !== 'محكّم');
    return names.length ? names.join('، ') : 'لا يوجد محكمون معيَّنون';
  }

  openJudgeModal(app: EncouragingApplication): void {
    if (!app?._id) return;
    this.judgeModalApp = app;
    this.selectedJudgeIds = this.extractJudgeIds(app.judgmentIds);
    this.originalJudgeIds = [...this.selectedJudgeIds];
    this.judgeSearch = '';
    this.judgeAssignmentError = null;
    this.showJudgeModal = true;
    this.loadJudgesList();
    this.cdr.markForCheck();
  }

  closeJudgeModal(): void {
    this.showJudgeModal = false;
    this.judgeModalApp = null;
    this.savingJudges = false;
    this.judgeAssignmentError = null;
    this.judgeSearch = '';
    this.originalJudgeIds = [];
    this.cdr.markForCheck();
  }

  loadJudgesList(): void {
    this.judgesLoading = true;
    this.judgesError = null;

    loadAllUsers(this.authService, 'judge')
      .pipe(
        takeUntil(this.destroy$),
        catchError((err) => {
          this.judgesError = getComponentErrorMessage(
            err,
            'فشل تحميل قائمة المحكمين',
          );
          return of([] as any[]);
        }),
        finalize(() => {
          this.judgesLoading = false;
          this.cdr.markForCheck();
        }),
      )
      .subscribe((users: any[]) => {
        this.judgeOptions = users
          .map((u): EncouragingJudgeOption | null => {
            const id = u?.id || u?._id;
            if (!id) return null;
            return {
              id: String(id),
              fullName: u.fullName || 'بدون اسم',
              email: u.email || '',
              scientificDegree: u.scientificDegree || null,
              college: u.college?.title || u.college || null,
              department: u.department?.title || u.department || null,
            };
          })
          .filter((j): j is EncouragingJudgeOption => !!j);
        this.cdr.markForCheck();
      });
  }

  private extractJudgeIds(
    entries: EncouragingApplication['judgmentIds'],
  ): string[] {
    if (!Array.isArray(entries)) return [];
    return entries
      .map((entry) => (typeof entry === 'string' ? entry : entry?._id))
      .filter((id): id is string => !!id);
  }

  get filteredJudgeOptions(): EncouragingJudgeOption[] {
    const applicantId = this.judgeModalApplicantId;
    const candidates = this.judgeOptions.filter(
      (j) => String(j.id) !== applicantId,
    );
    const q = (this.judgeSearch || '').trim().toLowerCase();
    if (!q) return candidates;
    return candidates.filter((j) =>
      [j.fullName, j.email, j.college, j.department, j.scientificDegree]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q)),
    );
  }

  isJudgeSelected(judgeId: string): boolean {
    return this.selectedJudgeIds.includes(judgeId);
  }

  get judgeRules(): JudgeAssignmentRules {
    return this.formRules.judgeAssignmentRules('encouraging');
  }

  /** المحكّم الرابع متاح لهذا الطلب (أهلية أو مفعّل) — الحد الأقصى 4 بدل 3. */
  get judgeModalHasFourth(): boolean {
    const app: any = this.judgeModalApp as any;
    return (
      !!app?.fourthJudgeEligible ||
      (app?.judgeProgress || []).some((p: any) => p?.slot === 'fourth')
    );
  }

  /** معرّف مقدّم الطلب المفتوح في نافذة التعيين — لا يُعيَّن محكّمًا على طلبه. */
  get judgeModalApplicantId(): string {
    const applicant: any = (this.judgeModalApp as any)?.applicantId;
    if (!applicant) return '';
    return typeof applicant === 'object'
      ? String(applicant._id || applicant.id || '')
      : String(applicant);
  }

  get requiredJudgesCount(): number {
    return this.judgeRules.max + (this.judgeModalHasFourth ? 1 : 0);
  }

  get minJudgesCount(): number {
    return this.judgeRules.min;
  }

  get judgeCountError(): string {
    return this.judgeModalHasFourth
      ? `قائمة المحكّمين: يلزم من ${this.minJudgesCount} إلى ${this.requiredJudgesCount} محكّم`
      : this.judgeRules.countMessage;
  }

  get isJudgeCountValid(): boolean {
    const count = this.selectedJudgeIds.length;
    return count >= this.minJudgesCount && count <= this.requiredJudgesCount;
  }

  get judgeCountRange(): string {
    return this.judgeRules.isExact
      ? `${this.requiredJudgesCount}`
      : `${this.judgeRules.min} - ${this.requiredJudgesCount}`;
  }

  get isBelowRecommendedCount(): boolean {
    return this.judgeRules.isBelowRecommended(this.selectedJudgeIds.length);
  }

  get judgeCountState(): 'ok' | 'below' | 'over' {
    const count = this.selectedJudgeIds.length;
    if (count > this.requiredJudgesCount) return 'over';
    if (this.isBelowRecommendedCount) return 'below';
    return 'ok';
  }

  toggleJudgeSelection(judgeId: string): void {
    if (String(judgeId) === this.judgeModalApplicantId) {
      this.judgeAssignmentError = 'لا يمكن تعيين مقدّم الطلب محكّمًا على طلبه';
      this.cdr.markForCheck();
      return;
    }
    if (this.isJudgeSelected(judgeId)) {
      this.selectedJudgeIds = this.selectedJudgeIds.filter(
        (id) => id !== judgeId,
      );
      this.judgeAssignmentError = null;
    } else if (this.selectedJudgeIds.length >= this.requiredJudgesCount) {
      this.judgeAssignmentError = this.judgeCountError;
    } else {
      this.selectedJudgeIds = [...this.selectedJudgeIds, judgeId];
      this.judgeAssignmentError = null;
    }
    this.cdr.markForCheck();
  }


  removeSelectedJudge(judgeId: string): void {
    this.selectedJudgeIds = this.selectedJudgeIds.filter(
      (id) => id !== judgeId,
    );
    this.cdr.markForCheck();
  }

  getJudgeOptionName(judgeId: string): string {
    const option = this.judgeOptions.find((j) => j.id === judgeId);
    if (option) return option.fullName;

    const entry = (this.judgeModalApp?.judgmentIds || []).find(
      (e) => (typeof e === 'string' ? e : e?._id) === judgeId,
    );
    if (entry && typeof entry !== 'string') {
      return entry.fullName || 'محكّم';
    }
    return 'محكّم';
  }

  saveJudges(): void {
    const app = this.judgeModalApp;
    if (!app?._id || this.savingJudges) return;

    if (!this.isJudgeCountValid) {
      this.judgeAssignmentError = this.judgeCountError;
      this.cdr.markForCheck();
      return;
    }


    if (this.judgeModalApplicantId && this.selectedJudgeIds.some((id) => String(id) === this.judgeModalApplicantId)) {
      this.judgeAssignmentError = 'لا يمكن تعيين مقدّم الطلب محكّمًا على طلبه';
      this.cdr.markForCheck();
      return;
    }
    this.savingJudges = true;
    this.judgeAssignmentError = null;
    this.cdr.markForCheck();

    this.service
      .assignJudgers({
        applicationId: app._id,
        judgeIds: this.selectedJudgeIds,
      })
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.savingJudges = false;
          this.cdr.markForCheck();
        }),
      )
      .subscribe({
        next: () => {
          this.notificationService.showSuccess(
            'تم تعيين المحكمين بنجاح',
            'تم بنجاح',
          );
          this.closeJudgeModal();
          this.loadApplications();
        },
        error: (err) => {
          this.judgeAssignmentError = getComponentErrorMessage(
            err,
            'فشل تعيين المحكمين',
          );
          this.cdr.markForCheck();
        },
      });
  }

  /* ============================================================
     Row helpers
     ============================================================ */
  getAwardTitle(app: EncouragingApplication): string {
    const award = (app.awardId as any) || (app as any).award;
    if (!award || typeof award === 'string') return 'جائزة بدون اسم';
    return award.title || award.name || 'جائزة بدون اسم';
  }

  getSectorLabel(app: EncouragingApplication): string {
    const id = this.resolveCategoryId(app);
    return this.availableCategories.find((c) => c._id === id)?.title || '';
  }

  getApplicantName(app: EncouragingApplication): string {
    const applicant = (app.applicantId as any) || (app as any).applicant;
    if (!applicant || typeof applicant === 'string') return 'غير معروف';
    return applicant.fullName || applicant.email || 'غير معروف';
  }

  getApplicantEmail(app: EncouragingApplication): string {
    const applicant = (app.applicantId as any) || (app as any).applicant;
    if (!applicant || typeof applicant === 'string') return '—';
    return applicant.email || '—';
  }

  getApplicantInitial(app: EncouragingApplication): string {
    const name = this.getApplicantName(app);
    if (name === 'غير معروف') return '?';
    const clean = name.replace(/^\s*(?:أ\.?\s*د|د|أ|م)\s*[\/.]\s*/, '');
    return (clean || name).charAt(0).toUpperCase();
  }

  getApplicantDegree(app: EncouragingApplication): string {
    const applicant = (app.applicantId as any) || (app as any).applicant;
    if (!applicant || typeof applicant === 'string') return '—';
    return applicant.scientificDegree || '—';
  }

  getHIndex(app: EncouragingApplication): string {
    const value = app.internationalPublishing?.hIndex;
    return value === null || value === undefined ? '—' : String(value);
  }

  getCitations(app: EncouragingApplication): string {
    const value = app.internationalPublishing?.citations;
    return value === null || value === undefined ? '—' : String(value);
  }

  getFinalScore(app: EncouragingApplication): string {
    const score = app.finalAvgScore;
    return score === null || score === undefined ? '—' : String(score);
  }

  formatDateTime(value: string | null, fallback = '—'): string {
    if (!value) return fallback;
    const d = new Date(value);
    if (isNaN(d.getTime())) return fallback;
    return d.toLocaleString('ar-EG', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  formatDate(value: string | null, fallback = '—'): string {
    if (!value) return fallback;
    const d = new Date(value);
    if (isNaN(d.getTime())) return fallback;
    return d.toLocaleDateString('ar-EG', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  }
}
