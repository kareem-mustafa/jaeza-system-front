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
