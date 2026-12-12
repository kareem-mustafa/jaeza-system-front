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
import { Subject, takeUntil, finalize, of } from 'rxjs';
import { catchError } from 'rxjs/operators';

import { AuthService } from '../../core/services/auth.service';
import { SuperiorityService } from '../services/superiority.service';
import { NotificationService } from '../../core/services/notification.service';
import { ConfirmationService } from '../../core/services/confirmation.service';
import {
  SuperiorityApplication,
  SuperiorityStatus,
  SUPERIORITY_STATUS_LABELS,
  SUPERIORITY_STATUS_COLORS,
} from '../models/superiority.models';
import { getComponentErrorMessage } from '../../core/utils/error-presentation';
import { statusTone } from '../../core/utils/status-tone';
import {
  superiorityDetailsRoute,
  superiorityEditRoute,
  superiorityNewRoute,
  SuperiorityRoleArea,
} from '../utils/superiority-routes';
import {
  AWARD_KIND_META,
  AwardKind,
  filterByKind,
  isApplicationAwardClosed,
} from '../../core/utils/award-kind';

/**
 * «طلباتي في التفوق» — القطاع التطبيقي فقط.
 * طلبات القطاع الإنساني لها صفحتها المستقلة
 * `/applicant/superiority-human-applications`.
 */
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
  private readonly notificationService = inject(NotificationService);
  private readonly confirmationService = inject(ConfirmationService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly destroy$ = new Subject<void>();

  readonly roleArea: SuperiorityRoleArea =
    this.route.snapshot.data['roleArea'] === 'judge' ? 'judge' : 'applicant';

  readonly awardKind: AwardKind = 'superiority-applied';
  readonly meta = AWARD_KIND_META['superiority-applied'];

  applications: SuperiorityApplication[] = [];
  filteredApplications: SuperiorityApplication[] = [];
  loading = false;
  error: string | null = null;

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
    { value: 'finished', label: SUPERIORITY_STATUS_LABELS.finished },
  ];

  currentPage = 1;
  readonly pageSize = 10;
  totalPages = 0;

  deletingId: string | null = null;
  actionError: string | null = null;

  getStatusLabel(status: SuperiorityStatus): string {
    return SUPERIORITY_STATUS_LABELS[status] ?? status;
  }

  getStatusColor(status: SuperiorityStatus): string {
    return SUPERIORITY_STATUS_COLORS[status] ?? 'gray';
  }

  getAppStatusLabel(app: SuperiorityApplication): string {
    return this.getStatusLabel(app.status);
  }

  getAppStatusColor(app: SuperiorityApplication): string {
    return this.getStatusColor(app.status);
  }

  readonly statusTone = statusTone;

  sortBy = 'newest';

  readonly sortOptions: Array<{ value: string; label: string }> = [
    { value: 'newest', label: 'الأحدث' },
    { value: 'oldest', label: 'الأقدم' },
  ];

  readonly quickFilters: Array<{ value: string; label: string }> = [
    { value: 'all', label: 'الكل' },
    { value: 'draft', label: 'مسودة' },
    { value: 'pending', label: 'قيد الانتظار' },
    { value: 'under_review', label: 'قيد المراجعة' },
    { value: 'evaluated', label: 'تم التقييم' },
    { value: 'finished', label: 'مُنجز' },
  ];

  selectQuickFilter(value: string): void {
    this.selectedStatus = value as any;
    this.onStatusChange();
  }

  statusCount(value: string): number {
    return this.applications.filter((app) => value === 'all' || app.status === value).length;
  }

  onSortChange(): void {
    this.applyFilters();
    const dir = this.sortBy === 'oldest' ? 1 : -1;
    this.filteredApplications = [...this.filteredApplications].sort(
      (a, b) => dir * (new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()),
    );
    this.cdr.markForCheck();
  }

  onPageChange(page: number): void {
    if (page < 1 || page > this.totalPages) return;
    this.currentPage = page;
    this.cdr.markForCheck();
  }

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

    this.service
      .getApplicationsByUserId(userId)
      .pipe(
        takeUntil(this.destroy$),
        catchError((err) => {
          this.error = getComponentErrorMessage(
            err,
            'فشل تحميل طلبات التفوق الخاصة بك',
          );
          return of([] as SuperiorityApplication[]);
        }),
        finalize(() => {
          this.loading = false;
          this.cdr.markForCheck();
        }),
      )
      .subscribe((apps) => {
        this.applications = filterByKind(apps || [], this.awardKind)
          .slice()
          .sort((a, b) => this.toTime(b.createdAt) - this.toTime(a.createdAt));
        this.applyFilters();
        this.cdr.markForCheck();
      });
  }

  private toTime(value?: string | null): number {
    if (!value) return 0;
    const t = new Date(value).getTime();
    return isNaN(t) ? 0 : t;
  }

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

  clearFilters(): void {
    this.searchControl.setValue('');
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

  /** الجائزة مغلقة → عرض فقط حتى لو الطلب مسودة. */
  isAwardClosed(app: SuperiorityApplication): boolean {
    return isApplicationAwardClosed(app);
  }

  viewApplication(app: SuperiorityApplication): void {
    if (!app._id) return;
    if (app.status === 'draft' && !this.isAwardClosed(app)) {
      this.router.navigateByUrl(superiorityEditRoute(this.roleArea, app._id));
      return;
    }
    this.router.navigateByUrl(
      superiorityDetailsRoute(this.roleArea, app._id),
    );
  }

  createNewApplication(): void {
    if (this.roleArea !== 'applicant') {
      this.router.navigate([`/${this.roleArea}/select-award`]);
      return;
    }
    this.router.navigateByUrl(this.meta.applicantNewRoute);
  }

  canDelete(app: SuperiorityApplication): boolean {
    return app.status === 'draft' && !this.isAwardClosed(app);
  }

  async deleteApplication(app: SuperiorityApplication): Promise<void> {
    if (!app._id || !this.canDelete(app) || this.deletingId) return;

    const confirmed = await this.confirmationService.confirm(
      'هل أنت متأكد من حذف هذا الطلب المسودة؟ سيُحذف الطلب بكل بياناته ومرفّقاته ولا يمكن التراجع عن ذلك.',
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

  retry(): void {
    this.loadApplications();
  }

  trackById(_: number, app: SuperiorityApplication): string {
    return app._id || String(_);
  }

  getAwardTitle(app: SuperiorityApplication): string {
    const award = (app.awardId as any) || (app as any).award;
    if (!award || typeof award === 'string') return 'جائزة بدون اسم';
    return award.title || award.name || 'جائزة بدون اسم';
  }

  /** 📚 عدد الأبحاث المسجّلة في الطلب. */
  getResearchCount(app: SuperiorityApplication): number {
    return Array.isArray(app.internationalResearchEvaluation)
      ? app.internationalResearchEvaluation.length
      : 0;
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
