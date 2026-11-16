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
import { HumanAppreciationService } from '../services/appreciation-human.service';
import { NotificationService } from '../../core/services/notification.service';
import { ConfirmationService } from '../../core/services/confirmation.service';
import {
  HumanAppreciationApplication,
  HumanAppreciationStatus,
  HUMAN_STATUS_LABELS,
  HUMAN_STATUS_COLORS,
} from '../models/appreciation-human.models';
import { getComponentErrorMessage } from '../../core/utils/error-presentation';
import { statusTone } from '../../core/utils/status-tone';
import {
  humanDetailsRoute,
  humanEditRoute,
  humanNewRoute,
  HumanRoleArea,
} from '../utils/appreciation-human-routes';
import {
  AWARD_KIND_META,
  AwardKind,
  filterByKind,
  isApplicationAwardClosed,
} from '../../core/utils/award-kind';

@Component({
  selector: 'app-appreciation-human-my-applications',
  templateUrl: './appreciation-human-my-applications.component.html',
  styleUrls: ['./appreciation-human-my-applications.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HumanAppreciationMyApplicationsComponent implements OnInit, OnDestroy {
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly authService = inject(AuthService);
  private readonly service = inject(HumanAppreciationService);
  private readonly notificationService = inject(NotificationService);
  private readonly confirmationService = inject(ConfirmationService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly destroy$ = new Subject<void>();

  readonly roleArea: HumanRoleArea =
    this.route.snapshot.data['roleArea'] === 'judge' ? 'judge' : 'applicant';

  readonly awardKind: AwardKind = 'appreciation-human';
  readonly meta = AWARD_KIND_META['appreciation-human'];

  applications: HumanAppreciationApplication[] = [];
  filteredApplications: HumanAppreciationApplication[] = [];
  loading = false;
  error: string | null = null;

  searchControl = new FormControl('');
  selectedStatus: HumanAppreciationStatus | 'all' = 'all';

  readonly statusOptions: Array<{
    value: HumanAppreciationStatus | 'all';
    label: string;
  }> = [
    { value: 'all', label: 'جميع الحالات' },
    { value: 'draft', label: HUMAN_STATUS_LABELS.draft },
    { value: 'pending', label: HUMAN_STATUS_LABELS.pending },
    { value: 'under_review', label: HUMAN_STATUS_LABELS.under_review },
    { value: 'evaluated', label: HUMAN_STATUS_LABELS.evaluated },
  ];

  currentPage = 1;
  readonly pageSize = 10;
  totalPages = 0;

  deletingId: string | null = null;
  actionError: string | null = null;

  getStatusLabel(status: HumanAppreciationStatus): string {
    return HUMAN_STATUS_LABELS[status];
  }

  getStatusColor(status: HumanAppreciationStatus): string {
    return HUMAN_STATUS_COLORS[status];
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

    this.service
      .getApplicationsByUserId(userId)
      .pipe(
        takeUntil(this.destroy$),
        catchError((err) => {
          this.loading = false;
          this.error = getComponentErrorMessage(
            err,
            'فشل تحميل طلبات التقديرية الخاصة بك',
          );
          this.cdr.markForCheck();
          return of([] as HumanAppreciationApplication[]);
        }),
      )
      .subscribe((apps) => {
        this.loading = false;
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

  get paginatedApplications(): HumanAppreciationApplication[] {
    const start = (this.currentPage - 1) * this.pageSize;
    return this.filteredApplications.slice(start, start + this.pageSize);
  }

  get hasActiveFilters(): boolean {
    return (
      !!this.searchControl.value?.trim() || this.selectedStatus !== 'all'
    );
  }

  /** الجائزة مغلقة → عرض فقط حتى لو الطلب مسودة. */
  isAwardClosed(app: HumanAppreciationApplication): boolean {
    return isApplicationAwardClosed(app);
  }

  viewApplication(app: HumanAppreciationApplication): void {
    if (!app._id) return;
    if (app.status === 'draft' && !this.isAwardClosed(app)) {
      this.router.navigateByUrl(humanEditRoute(this.roleArea, app._id));
      return;
    }
    this.router.navigateByUrl(humanDetailsRoute(this.roleArea, app._id));
  }

  createNewApplication(): void {
    if (this.roleArea !== 'applicant') {
      this.router.navigate([`/${this.roleArea}/select-award`]);
      return;
    }
    this.router.navigateByUrl(humanNewRoute(this.roleArea));
  }

  canDelete(app: HumanAppreciationApplication): boolean {
    return app.status === 'draft' && !this.isAwardClosed(app);
  }

  async deleteApplication(app: HumanAppreciationApplication): Promise<void> {
    if (!app._id || !this.canDelete(app) || this.deletingId) return;

    const confirmed = await this.confirmationService.confirm(
      'هل أنت متأكد من حذف طلب التقديرية هذا المسودة؟ سيُحذف الطلب بكل بياناته ومرفّقاته ولا يمكن التراجع عن ذلك.',
      {
        title: 'حذف مسودة طلب التقديرية',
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
            'تم حذف طلب التقديرية بنجاح',
            'تم بنجاح',
          );
        },
        error: (err) => {
          this.actionError = getComponentErrorMessage(
            err,
            'فشل حذف طلب التقديرية، حاول مرة أخرى',
          );
        },
      });
  }

  retry(): void {
    this.loadApplications();
  }

  trackById(_: number, app: HumanAppreciationApplication): string {
    return app._id || String(_);
  }

  getAwardTitle(app: HumanAppreciationApplication): string {
    const award =
      (app.awardId as any) || (app as any).award;
    if (!award || typeof award === 'string') return 'جائزة بدون اسم';
    return award.title || award.name || 'جائزة بدون اسم';
  }

  /** 📚 عدد الأبحاث الدولية المسجّلة في الطلب. */
  getResearchCount(app: HumanAppreciationApplication): number {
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