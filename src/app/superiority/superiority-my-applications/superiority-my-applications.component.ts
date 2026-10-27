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
import { catchError } from 'rxjs/operators';

import { AuthService } from '../../core/services/auth.service';
import { SuperiorityService } from '../services/superiority.service';
import { SuperiorityHumanService } from '../../superiority-human/services/superiority-human.service';
import { NotificationService } from '../../core/services/notification.service';
import { ConfirmationService } from '../../core/services/confirmation.service';
import {
  SuperiorityApplication,
  SuperiorityStatus,
  SUPERIORITY_STATUS_LABELS,
  SUPERIORITY_STATUS_COLORS,
} from '../models/superiority.models';
import {
  HUMAN_STATUS_LABELS,
  HUMAN_STATUS_COLORS,
  HumanSuperiorityApplication,
  HumanSuperiorityStatus,
} from '../../superiority-human/models/superiority-human.models';
import { getComponentErrorMessage } from '../../core/utils/error-presentation';
import { statusTone } from '../../core/utils/status-tone';
import {
  superiorityDetailsRoute,
  SuperiorityRoleArea,
} from '../utils/superiority-routes';
import { humanDetailsRoute } from '../../superiority-human/utils/superiority-human-routes';
import { Subject, takeUntil, finalize, of, forkJoin } from 'rxjs';

/* 🏛️ قطاعا جائزة التفوق */
export type JudgeSector = 'applied' | 'human';

/**
 * صف في قائمة «طلباتي في التفوق» — طلب من قطاع التطبيق أو العلوم الإنسانية.
 * `__sector` معلّم داخلي في الواجهة الأمامية فقط (غير وارد من الخلفية).
 */
export interface MyApplicationRow extends SuperiorityApplication {
  __sector: JudgeSector;
}

/* حالات القطاعين مجتمعة (الإنسانية فيها مرفوض/مقبول) */
export type MyStatusFilter = SuperiorityStatus | 'rejected' | 'accepted' | 'all';

@Component({
  selector: 'app-superiority-my-applications',
  templateUrl: './superiority-my-applications.component.html',
  styleUrls: ['./superiority-my-applications.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SuperiorityMyApplicationsComponent implements OnInit, OnDestroy {
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly authService = inject(AuthService);
  private readonly service = inject(SuperiorityService);
  private readonly humanService = inject(SuperiorityHumanService);
  private readonly notificationService = inject(NotificationService);
  private readonly confirmationService = inject(ConfirmationService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly destroy$ = new Subject<void>();

  readonly roleArea: SuperiorityRoleArea =
    this.route.snapshot.data['roleArea'] === 'judge' ? 'judge' : 'applicant';

  // ✅ طلبات القطاعين مع معدرة (التطبيقي + الإنسانية)
  applications: MyApplicationRow[] = [];
  filteredApplications: MyApplicationRow[] = [];
  loading = false;
  error: string | null = null;

  searchControl = new FormControl('');
  selectedStatus: MyStatusFilter = 'all';

  /** 🏛️ فلتر القطاع (التطبيقي / الإنسانية) */
  selectedSector: JudgeSector | 'all' = 'all';
  readonly sectorOptions: Array<{ value: JudgeSector | 'all'; label: string }> = [
    { value: 'all', label: 'كل القطاعات' },
    { value: 'applied', label: 'قطاع العلوم التطبيقية' },
    { value: 'human', label: 'قطاع العلوم الإنسانية والتربوية والتجارية' },
  ];

  readonly statusOptions: Array<{
    value: MyStatusFilter;
    label: string;
  }> = [
    { value: 'all', label: 'جميع الحالات' },
    { value: 'draft', label: 'مسودة' },
    { value: 'pending', label: 'معلّق' },
    { value: 'under_review', label: 'قيد المراجعة' },
    { value: 'evaluated', label: 'تم التقييم' },
    { value: 'rejected', label: 'مرفوض' },
    { value: 'accepted', label: 'مقبول' },
  ];

  currentPage = 1;
  readonly pageSize = 10;
  totalPages = 0;

  deletingId: string | null = null;
  actionError: string | null = null;

  getStatusLabel(status: MyStatusFilter): string {
    if (status === 'rejected') return 'مرفوض';
    if (status === 'accepted') return 'مقبول';
    if (status === 'all') return 'جميع الحالات';
    return SUPERIORITY_STATUS_LABELS[status] ?? status;
  }

  getStatusColor(status: MyStatusFilter): string {
    if (status === 'rejected') return 'red';
    if (status === 'accepted') return 'green';
    if (status === 'all') return 'gray';
    return SUPERIORITY_STATUS_COLORS[status] ?? 'gray';
  }

  /** تسمية الحالة حسب قطاع الطلب (الإنسانية فيها مرفوض/مقبول) */
  getAppStatusLabel(app: MyApplicationRow): string {
    const status = app.status as string;
    if (this.getSector(app) === 'human') {
      return HUMAN_STATUS_LABELS[status as HumanSuperiorityStatus] ?? status;
    }
    return SUPERIORITY_STATUS_LABELS[status as SuperiorityStatus] ?? status;
  }

  getAppStatusColor(app: MyApplicationRow): string {
    const status = app.status as string;
    if (this.getSector(app) === 'human') {
      return HUMAN_STATUS_COLORS[status as HumanSuperiorityStatus] ?? 'gray';
    }
    return SUPERIORITY_STATUS_COLORS[status as SuperiorityStatus] ?? 'gray';
  }

  readonly statusTone = statusTone;

  constructor() {
    this.searchControl.valueChanges.subscribe(() => this.applyFilters());
  }

  ngOnInit(): void {
    this.loadApplications();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private get currentUserId(): string | null {
    return this.authService.getUserId();
  }

  loadApplications(): void {
    const userId = this.currentUserId;
    if (!userId) {
      this.error = 'لم يتم التعرف على المستخدم الحالي';
      this.loading = false;
      return;
    }

    this.loading = true;
    this.error = null;
    this.actionError = null;

    forkJoin({
      apps: this.service.getApplicationsByUserId(userId).pipe(
        catchError((err) => {
          this.error = getComponentErrorMessage(
            err,
            'فشل تحميل طلبات التفوق الخاصة بك',
          );
          this.cdr.markForCheck();
          return of([] as SuperiorityApplication[]);
        }),
      ),
      // لا نُفشل الصفحة كلها لو فشل القطاع الإنساني — بنسيبه فاضي
      humanApps: this.humanService.getApplicationsByUserId(userId).pipe(
        catchError(() => of([] as HumanSuperiorityApplication[])),
      ),
    })
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.loading = false;
          this.cdr.markForCheck();
        }),
      )
      .subscribe(({ apps, humanApps }) => {
        // ✅ ندمج طلبات القطاعين مع معلّم القطاع على كل صف
        const appliedRows = (apps || []).map((a) => this.tagRow(a, 'applied'));
        const humanRows = (humanApps || []).map((h) =>
          this.tagRow(h as unknown as SuperiorityApplication, 'human'),
        );
        this.applications = [...appliedRows, ...humanRows];
        this.applyFilters();
        this.cdr.markForCheck();
      });
  }

  // ─────────────────────── Sector helpers ───────────────────────

  /** معلّم القطاع على الصف */
  private tagRow(
    app: SuperiorityApplication,
    sector: JudgeSector,
  ): MyApplicationRow {
    return { ...app, __sector: sector } as MyApplicationRow;
  }

  getSector(app: MyApplicationRow): JudgeSector {
    return app.__sector === 'human' ? 'human' : 'applied';
  }

  /** تسمية قصيرة للقطاع (تظهر على كارت الطلب) */
  getSectorLabel(app: MyApplicationRow): string {
    return this.getSector(app) === 'human'
      ? 'إنسانية وتجارية'
      : 'علوم تطبيقية';
  }

  applyFilters(): void {
    const term = (this.searchControl.value || '').trim().toLowerCase();

    this.filteredApplications = this.applications.filter((app) => {
      if (this.selectedSector !== 'all' && app.__sector !== this.selectedSector) {
        return false;
      }
      if (this.selectedStatus !== 'all' && app.status !== this.selectedStatus) {
        return false;
      }

      if (term) {
        const code = (app.referenceCode || '').toLowerCase();
        const awardTitle =
          typeof app.awardId === 'object' && app.awardId
            ? (app.awardId.title || '')
            : '';
        if (!code.includes(term) && !awardTitle.includes(term)) {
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
  }

  onStatusChange(): void {
    this.currentPage = 1;
    this.applyFilters();
  }

  onSectorChange(): void {
    this.currentPage = 1;
    this.applyFilters();
  }

  clearFilters(): void {
    this.searchControl.setValue('');
    this.selectedStatus = 'all';
    this.selectedSector = 'all';
    this.currentPage = 1;
    this.applyFilters();
  }

  get paginatedApplications(): MyApplicationRow[] {
    const start = (this.currentPage - 1) * this.pageSize;
    return this.filteredApplications.slice(start, start + this.pageSize);
  }

  get hasActiveFilters(): boolean {
    return (
      !!this.searchControl.value?.trim() ||
      this.selectedStatus !== 'all' ||
      this.selectedSector !== 'all'
    );
  }

  viewApplication(app: MyApplicationRow): void {
    if (!app._id) return;
    if (this.getSector(app) === 'human') {
      this.router.navigateByUrl(humanDetailsRoute(this.roleArea, app._id));
      return;
    }
    this.router.navigateByUrl(superiorityDetailsRoute(this.roleArea, app._id));
  }

  createNewApplication(): void {
    const base =
      this.roleArea === 'judge'
        ? `/${this.roleArea}/select-award`
        : `/${this.roleArea}/select-award`;
    this.router.navigate([base]);
  }

  canDelete(app: MyApplicationRow): boolean {
    return app.status === 'draft';
  }

  async deleteApplication(app: MyApplicationRow): Promise<void> {
    if (!app._id || !this.canDelete(app) || this.deletingId) return;

    const confirmed = await this.confirmationService.confirm(
      'هل أنت متأكد من حذف طلب التفوق هذا المسودة؟ سيُحذف الطلب بكل بياناته ومرفّقاته ولا يمكن التراجع عن ذلك.',
      {
        title: 'حذف مسودة طلب التفوق',
        confirmText: 'نعم، احذف',
        cancelText: 'إلغاء',
        tone: 'danger',
      },
    );
    if (!confirmed) return;

    const id = app._id;
    this.actionError = null;
    this.deletingId = id;

    const isHuman = this.getSector(app) === 'human';

    (isHuman
      ? this.humanService.deleteApplication(id)
      : this.service.deleteApplication(id)
    )
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.deletingId = null;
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
        },
      });
  }

  retry(): void {
    this.loadApplications();
  }

  trackById(_: number, app: MyApplicationRow): string {
    return app._id || String(_);
  }

  getAwardTitle(app: MyApplicationRow): string {
    const award =
      (app.awardId as any) || (app as any).award;
    if (!award || typeof award === 'string') return 'جائزة بدون اسم';
    return award.title || award.name || 'جائزة بدون اسم';
  }

  /**
   * 📚 عدد الأبحاث المسجّلة في الطلب.
   * القطاع الإنساني فيه قائتان: أبحاث المجلس + الأبحاث الدولية.
   */
  getResearchCount(app: MyApplicationRow): number {
    const international = Array.isArray(app.internationalResearchEvaluation)
      ? app.internationalResearchEvaluation.length
      : 0;
    if (this.getSector(app) === 'human') {
      const council = (app as any).councilApprovedResearch;
      return international + (Array.isArray(council) ? council.length : 0);
    }
    return international;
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
