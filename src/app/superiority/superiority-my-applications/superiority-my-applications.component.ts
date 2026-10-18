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
  SUPERIORITY_STATUS_LABELS,
  SUPERIORITY_STATUS_COLORS,
} from '../models/superiority.models';
import { getComponentErrorMessage } from '../../core/utils/error-presentation';
import {
  superiorityDetailsRoute,
  SuperiorityRoleArea,
} from '../utils/superiority-routes';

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

  /**
   * ✅ الدور من `data.roleArea` — "طلبـاتي" مشتركة بين المتقدم والمحكّم
   *    (المحكّم بيقدّم طلبات تفوق برضه). بتحدّد مسارات التفاصيل/الجديد.
   */
  readonly roleArea: SuperiorityRoleArea =
    this.route.snapshot.data['roleArea'] === 'judge' ? 'judge' : 'applicant';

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

  /* ============================================================
     Load Applications (by current user)
     ============================================================ */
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
          this.loading = false;
          this.error = getComponentErrorMessage(
            err,
            'فشل تحميل طلبات التفوق الخاصة بك',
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

  /* ============================================================
     Actions
     ============================================================ */
  viewApplication(app: SuperiorityApplication): void {
    if (!app._id) return;
    // ✅ applicant → الـform (`:id/edit`) لأنه مالوش صفحة تفاصيل
    //    judge → صفحة التفاصيل
    this.router.navigateByUrl(superiorityDetailsRoute(this.roleArea, app._id));
  }

  createNewApplication(): void {
    // ✅ المتقدم: `/applicant/superiority-applications/new`
    //    المحكّم: `/judge/superiority/new` (المسار المتاح في الـrouting)
    const base =
      this.roleArea === 'judge'
        ? `/${this.roleArea}/superiority/new`
        : `/${this.roleArea}/superiority-applications/new`;
    this.router.navigate([base]);
  }

  canDelete(app: SuperiorityApplication): boolean {
    return app.status === 'draft';
  }

  async deleteApplication(app: SuperiorityApplication): Promise<void> {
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

    this.service
      .deleteApplication(id)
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

  trackById(_: number, app: SuperiorityApplication): string {
    return app._id || String(_);
  }

  getAwardTitle(app: SuperiorityApplication): string {
    const award =
      (app.awardId as any) || (app as any).award;
    if (!award || typeof award === 'string') return 'جائزة بدون اسم';
    return award.title || award.name || 'جائزة بدون اسم';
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
