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
import {
  Subject,
  takeUntil,
  finalize,
  of,
} from 'rxjs';
import { catchError } from 'rxjs/operators';

import { AuthService } from '../../core/services/auth.service';
import { SuperiorityService } from '../services/superiority.service';
import { NotificationService } from '../../core/services/notification.service';
import { ConfirmationService } from '../../core/services/confirmation.service';
import {
  SuperiorityApplication,
  SuperiorityStatus,
  SuperiorityJudgeEntry,
  SuperiorityJudgeOption,
  SUPERIORITY_STATUS_LABELS,
  SUPERIORITY_STATUS_COLORS,
} from '../models/superiority.models';
import { getComponentErrorMessage } from '../../core/utils/error-presentation';
import { UserRole } from '../../core/models/auth';
import { superiorityDetailsRoute } from '../utils/superiority-routes';

@Component({
  selector: 'app-superiority-list',
  templateUrl: './superiority-list.component.html',
  styleUrls: ['./superiority-list.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SuperiorityListComponent implements OnInit, OnDestroy {
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly authService = inject(AuthService);
  private readonly service = inject(SuperiorityService);
  private readonly notificationService = inject(NotificationService);
  private readonly confirmationService = inject(ConfirmationService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly destroy$ = new Subject<void>();

  readonly roleArea: 'admin' | 'supervisor' = this.resolveRoleArea();

  applications: SuperiorityApplication[] = [];
  filteredApplications: SuperiorityApplication[] = [];
  loading = false;
  error: string | null = null;

  // Filters
  searchControl = new FormControl('');
  selectedStatus: SuperiorityStatus | 'all' = 'all';

  readonly statusOptions: Array<{
    value: SuperiorityStatus | 'all';
    label: string;
  }> = [
    { value: 'all', label: 'جميع الحالات' },
    { value: 'draft', label: SUPERIORITY_STATUS_LABELS.draft },
    { value: 'pending', label: SUPERIORITY_STATUS_LABELS.pending },
    { value: 'under_review', label: SUPERIORITY_STATUS_LABELS.under_review },
    { value: 'evaluated', label: SUPERIORITY_STATUS_LABELS.evaluated },
  ];

  // Pagination
  currentPage = 1;
  readonly pageSize = 10;
  totalPages = 0;

  // Delete
  deletingId: string | null = null;
  actionError: string | null = null;

  getStatusLabel(status: SuperiorityStatus): string {
    return SUPERIORITY_STATUS_LABELS[status];
  }

  getStatusColor(status: SuperiorityStatus): string {
    return SUPERIORITY_STATUS_COLORS[status];
  }

  readonly currentUserRole: UserRole | null = this.authService
    .getCurrentUser()
    ?.role ?? null;

  constructor() {
    // ✅ takeUntil هنا مهم عشان نمنع الـmemory leak لو الـcomponent اتدمر
    this.searchControl.valueChanges
      .pipe(takeUntil(this.destroy$))
      .subscribe(() => this.applyFilters());
  }

  ngOnInit(): void {
    this.loadApplications();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  /* ============================================================
     Role resolution
     ============================================================ */
  private resolveRoleArea(): 'admin' | 'supervisor' {
    const area = this.route.snapshot.data['roleArea'];
    if (area === 'admin' || area === 'supervisor') return area;
    return this.authService.getCurrentUser()?.role === 'supervisor'
      ? 'supervisor'
      : 'admin';
  }

  /* ============================================================
     Load Applications
     ============================================================ */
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
          this.error = getComponentErrorMessage(
            err,
            'فشل تحميل طلبات التفوق',
          );
          this.cdr.markForCheck();
          return of([] as SuperiorityApplication[]);
        }),
      )
      .subscribe((apps) => {
        this.loading = false;
        this.applications = apps || [];
        this.applyFilters();
        this.cdr.markForCheck();
      });
  }

  /* ============================================================
     Stats (للـStats cards في الـheader)
     ============================================================ */
  get stats() {
    const count = (status: SuperiorityStatus) =>
      this.applications.filter((a) => a.status === status).length;

    return {
      total: this.applications.length,
      draft: count('draft'),
      pending: count('pending'),
      underReview: count('under_review'),
      evaluated: count('evaluated'),
    };
  }

  /* ============================================================
     Filters
     ============================================================ */
  applyFilters(): void {
    const term = (this.searchControl.value || '').trim().toLowerCase();

    this.filteredApplications = this.applications.filter((app) => {
      if (this.selectedStatus !== 'all' && app.status !== this.selectedStatus) {
        return false;
      }

      if (term) {
        const code = (app.referenceCode || '').toLowerCase();
        const awardTitle =
          typeof app.awardId === 'object' && app.awardId
            ? (app.awardId.title || '')
            : '';
        const applicantName =
          typeof app.applicantId === 'object' && app.applicantId
            ? (app.applicantId.fullName || '')
            : '';
        if (
          !code.includes(term) &&
          !awardTitle.toLowerCase().includes(term) &&
          !applicantName.toLowerCase().includes(term)
        ) {
          return false;
        }
      }

      return true;
    });

    this.totalPages = Math.max(
      1,
      Math.ceil(this.filteredApplications.length / this.pageSize),
    );
    if (this.currentPage > this.totalPages) {
      this.currentPage = this.totalPages;
    }

    this.cdr.markForCheck();
  }

  onStatusChange(): void {
    this.currentPage = 1;
    this.applyFilters();
  }

  clearFilters(): void {
    this.searchControl.setValue('', { emitEvent: false });
    this.selectedStatus = 'all';
    this.currentPage = 1;
    this.applyFilters();
  }

  get paginatedApplications(): SuperiorityApplication[] {
    const start = (this.currentPage - 1) * this.pageSize;
    return this.filteredApplications.slice(start, start + this.pageSize);
  }

  get hasActiveFilters(): boolean {
    return (
      !!this.searchControl.value?.trim() || this.selectedStatus !== 'all'
    );
  }

  /* ============================================================
     Actions
     ============================================================ */
  viewApplication(app: SuperiorityApplication): void {
    if (!app._id) return;
    this.router.navigateByUrl(
      superiorityDetailsRoute(this.roleArea, app._id),
    );
  }

  canDelete(app: SuperiorityApplication): boolean {
    // لا يمكن حذف الطلب المقدّم (غير المسودة)
    return app.status === 'draft';
  }

  async deleteApplication(app: SuperiorityApplication): Promise<void> {
    if (!app._id || !this.canDelete(app) || this.deletingId) return;

    const confirmed = await this.confirmationService.confirm(
      'هل أنت متأكد من حذف طلب التفوق هذا؟ سيُحذف الطلب بكل بياناته ومرفّقاته ولا يمكن التراجع عن ذلك.',
      {
        title: 'حذف طلب التفوق',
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
          this.applyFilters();
          this.notificationService.showSuccess(
            'تم حذف طلب التفوق بنجاح',
            'تم بنجاح',
          );
        },
        error: (err) => {
          this.actionError = getComponentErrorMessage(
            err,
            'فشل حذف طلب التفوق، حاول مرة أخرى',
          );
          this.cdr.markForCheck();
        },
      });
  }

  /* ============================================================
     Track by
     ============================================================ */
  trackById(_: number, app: SuperiorityApplication): string {
    return app._id || String(_);
  }

  trackByString(_: number, value: string): string {
    return value;
  }

  /* ============================================================
     Assign Judges (تعيين المحكمين)
     ============================================================ */
  showJudgeModal = false;
  judgeModalApp: SuperiorityApplication | null = null;
  judgeOptions: SuperiorityJudgeOption[] = [];
  judgesLoading = false;
  judgesError: string | null = null;
  judgeSearch = '';
  selectedJudgeIds: string[] = [];
  savingJudges = false;
  judgeAssignmentError: string | null = null;

  /** ✅ عدد المحكمين المعيَّنين على الطلب */
  getJudgesCount(app: SuperiorityApplication): number {
    return Array.isArray(app?.judgmentIds) ? app.judgmentIds.length : 0;
  }

  /** عبارة ودية لعدد المحكمين (0 / 1 / 2 / أكثر) */
  judgesCountLabel(count: number): string {
    if (count === 0) return 'غير معيَّن';
    if (count === 1) return 'محكّم واحد';
    if (count === 2) return 'محكمان';
    return `${count} محكمين`;
  }

  /** أسماء المحكمين — للـtooltip فوق الشريحة */
  getJudgeNames(app: SuperiorityApplication): string {
    const entries = Array.isArray(app?.judgmentIds) ? app.judgmentIds : [];
    const names = entries
      .map((entry) => {
        if (typeof entry === 'string') return this.getJudgeOptionName(entry);
        return entry?.fullName || '';
      })
      .filter((name) => name && name !== 'محكّم');
    return names.length ? names.join('، ') : 'لا يوجد محكمون معيَّنون';
  }

  openJudgeModal(app: SuperiorityApplication): void {
    if (!app?._id) return;
    this.judgeModalApp = app;
    this.selectedJudgeIds = this.extractJudgeIds(app.judgmentIds);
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
    this.cdr.markForCheck();
  }

  loadJudgesList(): void {
    this.judgesLoading = true;
    this.judgesError = null;

    this.authService
      .getAllUsers(1, 100, 'judge' as UserRole)
      .pipe(
        takeUntil(this.destroy$),
        catchError((err) => {
          this.judgesError = getComponentErrorMessage(
            err,
            'فشل تحميل قائمة المحكمين',
          );
          return of({ users: [] });
        }),
        finalize(() => {
          this.judgesLoading = false;
          this.cdr.markForCheck();
        }),
      )
      .subscribe((res: any) => {
        const users: any[] = res?.users || [];
        this.judgeOptions = users
          .map((u): SuperiorityJudgeOption | null => {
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
          .filter((j): j is SuperiorityJudgeOption => !!j);
        this.cdr.markForCheck();
      });
  }

  private extractJudgeIds(
    entries: SuperiorityApplication['judgmentIds'],
  ): string[] {
    if (!Array.isArray(entries)) return [];
    return entries
      .map((entry) => (typeof entry === 'string' ? entry : entry?._id))
      .filter((id): id is string => !!id);
  }

  get filteredJudgeOptions(): SuperiorityJudgeOption[] {
    const q = (this.judgeSearch || '').trim().toLowerCase();
    if (!q) return this.judgeOptions;
    return this.judgeOptions.filter((j) =>
      [j.fullName, j.email, j.college, j.department, j.scientificDegree]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q)),
    );
  }

  isJudgeSelected(judgeId: string): boolean {
    return this.selectedJudgeIds.includes(judgeId);
  }

  toggleJudgeSelection(judgeId: string): void {
    if (this.isJudgeSelected(judgeId)) {
      this.selectedJudgeIds = this.selectedJudgeIds.filter(
        (id) => id !== judgeId,
      );
      this.judgeAssignmentError = null;
    } else if (this.selectedJudgeIds.length >= 3) {
      this.judgeAssignmentError = 'لا يمكن تعيين أكثر من 3 محكمين.';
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

  /** اسم المحكّم في الـchip — من القائمة أو من البيانات المعيَّنة على الطلب */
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

    if (this.selectedJudgeIds.length > 3) {
      this.judgeAssignmentError = 'لا يمكن تعيين أكثر من 3 محكمين.';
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
          /**
           * ⚠️ رد الـPATCH بيرجّع `judgmentIds` ObjectId نصّي (مش متـpopulate)
           *    فبنبني المحكمين من الاختيار الحالي بنفس الأسماء المعروضة.
           */
          const idx = this.applications.findIndex((a) => a._id === app._id);
          if (idx !== -1) {
            this.applications[idx] = {
              ...this.applications[idx],
              judgmentIds: this.buildJudgeEntries(app),
            };
          }
          this.applyFilters();
          this.notificationService.showSuccess(
            'تم تعيين المحكمين بنجاح',
            'تم بنجاح',
          );
          this.closeJudgeModal();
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

  private buildJudgeEntries(
    app: SuperiorityApplication,
  ): SuperiorityJudgeEntry[] {
    const previous = Array.isArray(app.judgmentIds) ? app.judgmentIds : [];
    return this.selectedJudgeIds.map((id) => {
      const existing = previous.find((e) =>
        typeof e === 'string' ? e === id : e?._id === id,
      );
      if (existing) return existing;
      const option = this.judgeOptions.find((o) => o.id === id);
      return {
        _id: id,
        fullName: option?.fullName || 'محكّم',
        email: option?.email || '',
      } as SuperiorityJudgeEntry;
    });
  }

  /* ============================================================
     Row helpers
     ============================================================ */
  getAwardTitle(app: SuperiorityApplication): string {
    const award = (app.awardId as any) || (app as any).award;
    if (!award || typeof award === 'string') return 'جائزة بدون اسم';
    return award.title || award.name || 'جائزة بدون اسم';
  }

  getApplicantName(app: SuperiorityApplication): string {
    const applicant = (app.applicantId as any) || (app as any).applicant;
    if (!applicant || typeof applicant === 'string') return 'غير معروف';
    return applicant.fullName || applicant.email || 'غير معروف';
  }

  /** ✅ إيميل المتقدم — للعرض في الجدول */
  getApplicantEmail(app: SuperiorityApplication): string {
    const applicant = (app.applicantId as any) || (app as any).applicant;
    if (!applicant || typeof applicant === 'string') return '—';
    return applicant.email || '—';
  }

  /** ✅ الحرف الأول من اسم المتقدم — للأفاتار */
  getApplicantInitial(app: SuperiorityApplication): string {
    const name = this.getApplicantName(app);
    if (name === 'غير معروف') return '?';
    // إزالة الألقاب زي "أ.د" و"د" من أول الاسم
    const clean = name.replace(/^\s*(?:أ\.?\s*د|د|أ|م)\s*[\/.]\s*/, '');
    return (clean || name).charAt(0).toUpperCase();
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
