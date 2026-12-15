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
import { HumanEncouragingService } from '../services/encouraging-human.service';
import { NotificationService } from '../../core/services/notification.service';
import { ConfirmationService } from '../../core/services/confirmation.service';
import { FormRulesService, JudgeAssignmentRules } from '../../core/services/form-rules.service';
import {
  HumanEncouragingApplication,
  HumanEncouragingStatus,
  HumanJudgeOption,
  HUMAN_STATUS_LABELS,
  HUMAN_STATUS_COLORS,
} from '../models/encouraging-human.models';
import { getComponentErrorMessage } from '../../core/utils/error-presentation';
import { statusTone } from '../../core/utils/status-tone';
import { UserRole } from '../../core/models/auth';
import { humanDetailsRoute } from '../utils/encouraging-human-routes';
import { Prize } from '../../core/models/prize';

@Component({
  selector: 'app-encouraging-human-list',
  templateUrl: './encouraging-human-list.component.html',
  styleUrls: ['./encouraging-human-list.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HumanEncouragingListComponent implements OnInit, OnDestroy {
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly authService = inject(AuthService);
  private readonly service = inject(HumanEncouragingService);
  private readonly notificationService = inject(NotificationService);
  private readonly confirmationService = inject(ConfirmationService);
  private readonly formRules = inject(FormRulesService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly exceptionsService = inject(ExceptionsService);
  private readonly destroy$ = new Subject<void>();

  readonly roleArea: 'admin' | 'supervisor' = this.resolveRoleArea();

  /** المصدر الواحد لاسم الجائزة والقطاع في كل الصفحة */
  readonly prizeName = 'التشجيعية';
  readonly sectorName = 'إنساني';

  get pageHeading(): string {
    return `طلبات ${this.prizeName} — ${this.sectorName}`;
  }

  get pageSubheading(): string {
    return `متابعة طلبات ${this.prizeName} وتعيين المحكمين عليها`;
  }

  applications: HumanEncouragingApplication[] = [];
  filteredApplications: HumanEncouragingApplication[] = [];
  loading = false;
  error: string | null = null;

  selectedStatus: HumanEncouragingStatus | 'all' = 'all';

  /** فلتر الفرز — يبدأ فاضيًا (الأحدث أولًا) */
  sortFilter: '' | 'oldest' = '';

  // ✅ دروداون الجوائز
  prizeControl = new FormControl<string>('all');
  availablePrizes: Prize[] = [];

  readonly statusOptions: Array<{
    value: HumanEncouragingStatus | 'all';
    label: string;
  }> = [
    { value: 'all', label: 'جميع الحالات' },
    { value: 'draft', label: HUMAN_STATUS_LABELS.draft },
    { value: 'pending', label: HUMAN_STATUS_LABELS.pending },
    { value: 'under_review', label: HUMAN_STATUS_LABELS.under_review },
    { value: 'evaluated', label: HUMAN_STATUS_LABELS.evaluated },
    { value: 'finished', label: HUMAN_STATUS_LABELS.finished },
  ];

  currentPage = 1;
  readonly pageSize = 10;
  totalPages = 0;

  deletingId: string | null = null;
  actionError: string | null = null;

  getStatusLabel(status: HumanEncouragingStatus): string {
    return HUMAN_STATUS_LABELS[status];
  }

  getStatusColor(status: HumanEncouragingStatus): string {
    return HUMAN_STATUS_COLORS[status];
  }

  readonly statusTone = statusTone;

  readonly currentUserRole: UserRole | null =
    this.authService.getCurrentUser()?.role ?? null;

  constructor() {
    this.prizeControl.valueChanges
      .pipe(takeUntil(this.destroy$))
      .subscribe(() => this.applyFilters());
  }

  ngOnInit(): void {
    this.loadApplications();
    // ✅ ملاحظة: لا نستدعي loadPrizes هنا لأنها تعتمد على applications بعد تحميلها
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

    this.service
      .getAllApplications()
      .pipe(
        takeUntil(this.destroy$),
        catchError((err) => {
          this.loading = false;
          this.error = getComponentErrorMessage(err, `فشل تحميل طلبات ${this.prizeName}`);
          this.cdr.markForCheck();
          return of([] as HumanEncouragingApplication[]);
        }),
      )
      .subscribe((apps) => {
        this.loading = false;
        this.applications = apps || [];
        // ✅ نعيد بناء قائمة الجوائز بعد تحميل الطلبات
        this.availablePrizes = this.extractUniquePrizes(this.applications);
        this.applyFilters();
        this.cdr.markForCheck();
      });
  }

  private toTime(value?: string | null): number {
    if (!value) return 0;
    const t = new Date(value).getTime();
    return isNaN(t) ? 0 : t;
  }

  /**
   * ✅ جلب الجوائز المتاحة للدروداون.
   * نستخرج الـ unique من الطلبات نفسها.
   */
  loadPrizes(): void {
    this.availablePrizes = this.extractUniquePrizes(this.applications);
  }

  private extractUniquePrizes(apps: HumanEncouragingApplication[]): Prize[] {
    const map = new Map<string, Prize>();
    for (const app of apps) {
      const award = (app.awardId as any) || (app as any).award;
      if (!award || typeof award === 'string') continue;
      if (!map.has(award._id)) {
        map.set(award._id, {
          _id: award._id,
          title: award.title || award.name || 'جائزة بدون اسم',
        } as Prize);
      }
    }
    return Array.from(map.values());
  }

  get stats() {
    const count = (status: HumanEncouragingStatus) =>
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

  applyFilters(): void {
    const selectedPrizeId = this.prizeControl.value;

    const filtered = this.applications.filter((app) => {
      // فلتر الحالة
      if (this.selectedStatus !== 'all' && app.status !== this.selectedStatus) {
        return false;
      }

      // ✅ فلتر الجائزة
      if (selectedPrizeId && selectedPrizeId !== 'all') {
        const award = (app.awardId as any) || (app as any).award;
        const awardId =
          award && typeof award === 'object' ? award._id : (award || null);
        if (awardId !== selectedPrizeId) return false;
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

  getLatestNote(app: HumanEncouragingApplication): string {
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

  getCardNote(app: HumanEncouragingApplication): ApplicationNoteItem | null {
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

  get prizeSelectOptions(): Array<{ value: string; label: string }> {
    return this.availablePrizes.map((p) => ({ value: p._id, label: p.title || '' }));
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

  onPrizeSelectChange(values: string[]): void {
    this.prizeControl.setValue(this.lastSelected(values) || 'all');
  }

  onStatusSelectChange(values: string[]): void {
    const value = this.lastSelected(values);
    this.selectedStatus = (value || 'all') as HumanEncouragingStatus | 'all';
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
    this.prizeControl.setValue('all', { emitEvent: false });
    this.currentPage = 1;
    this.applyFilters();
  }

  get paginatedApplications(): HumanEncouragingApplication[] {
    const start = (this.currentPage - 1) * this.pageSize;
    return this.filteredApplications.slice(start, start + this.pageSize);
  }

  get hasActiveFilters(): boolean {
    return (
      this.sortFilter === 'oldest' ||
      this.selectedStatus !== 'all' ||
      (!!this.prizeControl.value && this.prizeControl.value !== 'all')
    );
  }

  viewApplication(app: HumanEncouragingApplication): void {
    if (!app._id) return;
    this.router.navigateByUrl(humanDetailsRoute(this.roleArea, app._id));
  }

  canDelete(app: HumanEncouragingApplication): boolean {
    return app.status === 'draft';
  }

  async deleteApplication(app: HumanEncouragingApplication): Promise<void> {
    if (!app._id || !this.canDelete(app) || this.deletingId) return;

    const confirmed = await this.confirmationService.confirm(
      `هل أنت متأكد من حذف طلب ${this.prizeName} هذا؟ سيُحذف الطلب بكل بياناته ومرفّقاته ولا يمكن التراجع عن ذلك.`,
      {
        title: `حذف طلب ${this.prizeName}`,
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
          // ✅ تحديث قائمة الجوائز بعد الحذف
          this.availablePrizes = this.extractUniquePrizes(this.applications);
          this.applyFilters();
          this.notificationService.showSuccess(`تم حذف طلب ${this.prizeName} بنجاح`, 'تم بنجاح');
        },
        error: (err) => {
          this.actionError = getComponentErrorMessage(
            err,
            'تعذّر حذف الطلب، يُرجى المحاولة مرة أخرى.',
          );
          this.cdr.markForCheck();
        },
      });
  }

  trackById(_: number, app: HumanEncouragingApplication): string {
    return app._id || String(_);
  }

  trackByString(_: number, value: string): string {
    return value;
  }

  // ✅ trackBy لدروب داون الجوائز
  trackByPrizeId(_: number, prize: Prize): string {
    return prize._id;
  }

  /* ============================================================
     Assign Judges
     ============================================================ */
  showJudgeModal = false;
  judgeModalApp: HumanEncouragingApplication | null = null;
  judgeOptions: HumanJudgeOption[] = [];
  judgesLoading = false;
  judgesError: string | null = null;
  judgeSearch = '';
  selectedJudgeIds: string[] = [];
  savingJudges = false;
  judgeAssignmentError: string | null = null;
  originalJudgeIds: string[] = [];

  getJudgesCount(app: HumanEncouragingApplication): number {
    return Array.isArray(app?.judgmentIds) ? app.judgmentIds.length : 0;
  }

  judgesCountLabel(count: number): string {
    if (count === 0) return 'غير معيَّن';
    if (count === 1) return 'محكّم واحد';
    if (count === 2) return 'محكمان';
    return `${count} محكمين`;
  }

  getJudgeNames(app: HumanEncouragingApplication): string {
    const entries = Array.isArray(app?.judgmentIds) ? app.judgmentIds : [];
    const names = entries
      .map((entry) => {
        if (typeof entry === 'string') return this.getJudgeOptionName(entry);
        return entry?.fullName || '';
      })
      .filter((name) => name && name !== 'محكّم');
    return names.length ? names.join('، ') : 'لا يوجد محكمون معيَّنون';
  }

  openJudgeModal(app: HumanEncouragingApplication): void {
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
          this.judgesError = getComponentErrorMessage(err, 'فشل تحميل قائمة المحكمين');
          return of([] as any[]);
        }),
        finalize(() => {
          this.judgesLoading = false;
          this.cdr.markForCheck();
        }),
      )
      .subscribe((users: any[]) => {
        this.judgeOptions = users
          .map((u): HumanJudgeOption | null => {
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
          .filter((j): j is HumanJudgeOption => !!j);
        this.cdr.markForCheck();
      });
  }

  private extractJudgeIds(
    entries: HumanEncouragingApplication['judgmentIds'],
  ): string[] {
    if (!Array.isArray(entries)) return [];
    return entries
      .map((entry) => (typeof entry === 'string' ? entry : entry?._id))
      .filter((id): id is string => !!id);
  }

  get filteredJudgeOptions(): HumanJudgeOption[] {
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

  /**
   * ✅ قواعد تعيين المحكّمين لجائزة التشجيعية — من الخلفية (`judgeAssignment`).
   *    يأتي النطاق من الـmetadata (0 - 3)، ولذا لا يُعد أقل من 3 ممنوعًا.
   */
  get judgeRules(): JudgeAssignmentRules {
    return this.formRules.judgeAssignmentRules('encouraging');
  }

  /** أقصى عدد محكّمين مسموح (العدد الموصى به من الباك). */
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

  /** أقل عدد مسموح. */
  get minJudgesCount(): number {
    return this.judgeRules.min;
  }

  get judgeCountError(): string {
    return this.judgeModalHasFourth
      ? `قائمة المحكّمين: يلزم من ${this.minJudgesCount} إلى ${this.requiredJudgesCount} محكّم`
      : this.judgeRules.countMessage;
  }

  get judgeCountHint(): string {
    return this.judgeModalHasFourth
      ? `قائمة المحكّمين: من ${this.minJudgesCount} إلى ${this.requiredJudgesCount} محكّم (بما فيهم المحكّم الرابع).`
      : this.judgeRules.hint;
  }

  get isJudgeCountValid(): boolean {
    const count = this.selectedJudgeIds.length;
    return count >= this.minJudgesCount && count <= this.requiredJudgesCount;
  }

  /** ✅ المدى المسموح للعرض: "3" لو محدّد، "0 - 3" لو نطاق. */
  get judgeCountRange(): string {
    return this.judgeRules.isExact
      ? `${this.requiredJudgesCount}`
      : `${this.judgeRules.min} - ${this.requiredJudgesCount}`;
  }

  /** ✅ هل العدد الحالي أقل من المستهدف؟ (مسموح، والمطابق للمثالي أنه كامل) */
  get isBelowRecommendedCount(): boolean {
    return this.judgeRules.isBelowRecommended(this.selectedJudgeIds.length);
  }

  /** ✅ حالة العدّاد للستايل. */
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
      this.selectedJudgeIds = this.selectedJudgeIds.filter((id) => id !== judgeId);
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
    this.selectedJudgeIds = this.selectedJudgeIds.filter((id) => id !== judgeId);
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
    const normalizedIds = this.selectedJudgeIds.map((id) => String(id).trim().toLowerCase());
    if (new Set(normalizedIds).size !== normalizedIds.length) {
      this.judgeAssignmentError = 'يُرجى عدم اختيار المحكّم نفسه أكثر من مرة.';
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
          this.notificationService.showSuccess('تم تعيين المحكمين بنجاح', 'تم بنجاح');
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
  getSectorLabel(_app: HumanEncouragingApplication): string {
    return `قطاع ${this.sectorName}`;
  }

  getAwardTitle(app: HumanEncouragingApplication): string {
    const award = (app.awardId as any) || (app as any).award;
    if (!award || typeof award === 'string') return 'جائزة بدون اسم';
    return award.title || award.name || 'جائزة بدون اسم';
  }

  getApplicantName(app: HumanEncouragingApplication): string {
    const applicant = (app.applicantId as any) || (app as any).applicant;
    if (!applicant || typeof applicant === 'string') return 'غير معروف';
    return applicant.fullName || applicant.email || 'غير معروف';
  }

  getApplicantEmail(app: HumanEncouragingApplication): string {
    const applicant = (app.applicantId as any) || (app as any).applicant;
    if (!applicant || typeof applicant === 'string') return '—';
    return applicant.email || '—';
  }

  getApplicantInitial(app: HumanEncouragingApplication): string {
    const name = this.getApplicantName(app);
    if (name === 'غير معروف') return '?';
    const clean = name.replace(/^\s*(?:أ\.?\s*د|د|أ|م)\s*[\/.]\s*/, '');
    return (clean || name).charAt(0).toUpperCase();
  }

  getApplicantDegree(app: HumanEncouragingApplication): string {
    const applicant = (app.applicantId as any) || (app as any).applicant;
    if (!applicant || typeof applicant === 'string') return '—';
    return applicant.scientificDegree || '—';
  }

  getResearchCount(app: HumanEncouragingApplication): number {
    return Array.isArray(app.internationalResearchEvaluation)
      ? app.internationalResearchEvaluation.length
      : 0;
  }

  getFinalScore(app: HumanEncouragingApplication): string {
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