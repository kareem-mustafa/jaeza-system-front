import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { Router } from '@angular/router';
import { Subject, takeUntil } from 'rxjs';
import { ExceptionsService } from '../../core/services/exceptions.service';
import { NotificationService } from '../../core/services/notification.service';
import {
  AuditMovement,
  ExceptionApplicationOption,
} from '../../core/models/exceptions';
import { getComponentErrorMessage } from '../../core/utils/error-presentation';
import { PrizeService } from '../../core/services/prize.service';
import { CategoryService } from '../../core/services/category.service';
import { Prize } from '../../core/models/prize';
import { Category } from '../../core/models/category';
import {
  APPLICATION_STATUS_LABELS,
  APPLICATION_STATUS_COLORS,
  ApplicationStatus,
} from '../../core/models/scientificPublishingFiles';
import { SearchableSelectOption } from '../../shared/ui/searchable-select/searchable-select.component';
import { formatDdMmYyyy } from '../../core/utils/date-input';
import { AuthService } from '../../core/services/auth.service';
import { User } from '../../core/models/auth';
import { ExcStatCard } from '../shared/exc-stat-cards.component';
import { AuditMovementChange, groupAuditRows } from '../shared/audit-field-labels';

@Component({
  selector: 'app-exception-applications',
  templateUrl: './exception-applications.component.html',
  styleUrls: ['./exception-applications.component.css'],
})
export class ExceptionApplicationsComponent implements OnInit, OnDestroy {
  applications: ExceptionApplicationOption[] = [];
  prizes: Prize[] = [];
  categories: Category[] = [];
  isLoading = false;

  readonly pageSize = 4;
  page = 1;
  total = 0;
  pages = 1;

  applicants: User[] = [];
  applicantFilters: string[] = [];
  prizeFilters: string[] = [];
  sectorFilters: string[] = [];
  sortFilter: '' | 'oldest' = '';

  countsCards: ExcStatCard[] = [];

  readonly sortSelectOptions: SearchableSelectOption[] = [
    { value: 'oldest', label: 'الأقدم أولًا' },
  ];

  drawerVisible = false;
  drawerLoading = false;
  drawerTitle = '';
  drawerSubtitle = '';
  drawerMeta = '';
  drawerMovements: AuditMovement[] = [];
  drawerApplicationId = '';

  basePath = '/admin/exceptions';
  private readonly notificationService = inject(NotificationService);
  private destroy$ = new Subject<void>();

  constructor(
    private router: Router,
    private exceptionsService: ExceptionsService,
    private prizeService: PrizeService,
    private categoryService: CategoryService,
    private authService: AuthService,
  ) {}

  ngOnInit(): void {
    this.basePath = this.router.url.startsWith('/supervisor')
      ? '/supervisor/exceptions'
      : '/admin/exceptions';
    this.loadPrizes();
    this.loadCategories();
    this.loadApplicants();
    this.loadCounts();
    this.loadApplications();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  get hasFilters(): boolean {
    return (
      this.applicantFilters.length > 0 ||
      this.prizeFilters.length > 0 ||
      this.sectorFilters.length > 0 ||
      this.sortFilter === 'oldest'
    );
  }

  get filterSectors(): Category[] {
    if (this.prizeFilters.length !== 1) return this.categories;
    return this.categories.filter((c) => {
      const type: unknown = c.type;
      const typeId = typeof type === 'string' ? type : String((type as Prize)?._id || '');
      return typeId === this.prizeFilters[0];
    });
  }

  get prizeOptions(): SearchableSelectOption[] {
    return this.prizes.map((prize) => ({ value: prize._id, label: prize.title }));
  }

  get sectorOptions(): SearchableSelectOption[] {
    return this.filterSectors.map((sector) => ({ value: sector._id, label: sector.title }));
  }

  /** قيم فلتر «المتقدم» — من المتقدمين المحمّلين للشاشة */
  get applicantOptions(): SearchableSelectOption[] {
    return this.applicants.map((user) => ({
      value: user.id,
      label: [user.fullName, user.email].filter(Boolean).join(' — '),
    }));
  }

  onSortChange(values: string[]): void {
    this.sortFilter = values.includes('oldest') ? 'oldest' : '';
    this.reloadFromFirstPage();
  }

  private loadApplicants(): void {
    const loadPage = (page: number, collected: User[]): void => {
      this.authService
        .getAllUsers(page, 100, 'applicant')
        .pipe(takeUntil(this.destroy$))
        .subscribe({
          next: (res) => {
            const users = res.users || [];
            collected.push(...users);
            this.applicants = collected;
            if (users.length === 100 && page < 10 && page < (res.pages || 1)) {
              loadPage(page + 1, collected);
            }
          },
          error: () => {},
        });
    };
    loadPage(1, []);
  }

  onPrizeSelectionChange(values: string[]): void {
    this.prizeFilters = values;
    const allowed = new Set(this.sectorOptions.map((o) => o.value));
    this.sectorFilters = this.sectorFilters.filter((v) => allowed.has(v));
    this.reloadFromFirstPage();
  }

  statusLabel(status: string | null | undefined): string {
    if (!status) return '—';
    return APPLICATION_STATUS_LABELS[status as ApplicationStatus] || status;
  }

  statusChipClass(status: string | null | undefined): string {
    const color = status ? APPLICATION_STATUS_COLORS[status as ApplicationStatus] : undefined;
    return `status-chip status-${color || 'gray'}`;
  }

  applicantInitial(item: ExceptionApplicationOption): string {
    return (item.applicant?.fullName || '؟').trim().charAt(0) || '؟';
  }

  formatDate(value: string | null | undefined): string {
    return formatDdMmYyyy(value);
  }

  /* --------------------------------- Data --------------------------------- */

  private loadCounts(): void {
    this.exceptionsService
      .getCounts()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          const byState = res.data?.byState?.applications;
          const total = byState?.total ?? res.data?.applications ?? 0;
          const evaluated = (byState?.['evaluated'] ?? 0) + (byState?.['finished'] ?? 0);
          const pending = Math.max(0, total - evaluated);
          this.countsCards = [
            { label: 'إجمالي الطلبات', value: total, icon: 'fa-file-lines', percent: 100 },
            { label: 'تم تقييمها أو مُنجزة', value: evaluated, icon: 'fa-clipboard-check' },
            { label: 'معلقة أو قيد المراجعة', value: pending, icon: 'fa-hourglass-half' },
          ];
        },
        error: () => {},
      });
  }

  private loadPrizes(): void {
    this.prizeService
      .getPrizes()
      .pipe(takeUntil(this.destroy$))
      .subscribe({ next: (res) => (this.prizes = res.data || []), error: () => {} });
  }

  private loadCategories(): void {
    this.categoryService
      .getCategories()
      .pipe(takeUntil(this.destroy$))
      .subscribe({ next: (res) => (this.categories = res.data || []), error: () => {} });
  }

  private buildParams(): Record<string, string | number | undefined> {
    const params: Record<string, string | number | undefined> = {
      page: this.page,
      limit: this.pageSize,
    };
    if (this.applicantFilters.length) params['applicant'] = this.applicantFilters.join(',');
    if (this.prizeFilters.length) params['prize'] = this.prizeFilters.join(',');
    if (this.sectorFilters.length) params['sector'] = this.sectorFilters.join(',');
    if (this.sortFilter === 'oldest') params['sort'] = 'oldest';
    return params;
  }

  loadApplications(): void {
    this.isLoading = true;
    this.exceptionsService
      .getApplications(this.buildParams())
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          this.applications = res.data || [];
          this.total = res.total ?? this.applications.length;
          this.pages = res.pages ?? 1;
          this.page = res.page ?? this.page;
          this.isLoading = false;
        },
        error: (err) => {
          this.isLoading = false;
          this.notificationService.showError(err, getComponentErrorMessage(err, 'تحميل الطلبات'));
        },
      });
  }

  reloadFromFirstPage(): void {
    this.page = 1;
    this.loadApplications();
  }

  onFilterChange(): void {
    this.reloadFromFirstPage();
  }

  onPageChange(page: number): void {
    this.page = page;
    this.loadApplications();
  }

  clearFilters(): void {
    this.applicantFilters = [];
    this.prizeFilters = [];
    this.sectorFilters = [];
    this.sortFilter = '';
    this.reloadFromFirstPage();
  }

  /* --------------------------------- Drawer --------------------------------- */

  openHistory(item: ExceptionApplicationOption, event?: MouseEvent): void {
    if (event && (event.target as HTMLElement).closest('button')) return;
    this.drawerApplicationId = item.applicationId;
    this.drawerTitle = item.applicant?.fullName || 'طلب';
    this.drawerSubtitle = item.referenceCode || '';
    this.drawerMeta = [item.prize?.title, item.sector?.title].filter(Boolean).join(' · ');
    this.drawerMovements = [];
    this.drawerVisible = true;
    this.drawerLoading = true;
    this.exceptionsService
      .getHistory('application', item.applicationId)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          this.drawerLoading = false;
          this.drawerMovements = (res.movements?.length
            ? (res.movements as unknown as AuditMovement[])
            : groupAuditRows(res.data || []));
        },
        error: (err) => {
          this.drawerLoading = false;
          this.notificationService.showError(err, getComponentErrorMessage(err, 'تحميل سجل الطلب'));
        },
      });
  }

  closeDrawer(): void {
    this.drawerVisible = false;
  }

  onRestoreRequested(_change: AuditMovementChange): void {
    // سجلات الطلبات للعرض فقط — لا استرجاع مباشر من الدروّار.
  }

  trackByApplicationId(_index: number, item: ExceptionApplicationOption): string {
    return item.applicationId;
  }
}
