import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { Router } from '@angular/router';
import { forkJoin, Subject, takeUntil } from 'rxjs';
import { ExceptionsService } from '../../core/services/exceptions.service';
import { settled } from '../shared/exc-data-load';
import { NotificationService } from '../../core/services/notification.service';
import {
  ExceptionApplicationOption,
  ExceptionsCounts,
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
import { ExcStatCard } from '../shared/exc-stat-cards.component';
import { plural } from '../../core/utils/plural';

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

  readonly pageSize = 10;
  page = 1;
  total = 0;
  pages = 1;

  prizeFilters: string[] = [];
  sectorFilters: string[] = [];
  statusFilters: string[] = [];
  sortFilter: '' | 'oldest' = '';

  countsCards: ExcStatCard[] = [];

  readonly sortSelectOptions: SearchableSelectOption[] = [
    { value: 'oldest', label: 'الأقدم أولًا' },
  ];

  readonly statusOptions: SearchableSelectOption[] = (
    Object.entries(APPLICATION_STATUS_LABELS) as Array<[string, string]>
  ).map(([value, label]) => ({ value, label }));

  basePath = '/admin/exceptions';
  private readonly notificationService = inject(NotificationService);
  private destroy$ = new Subject<void>();

  constructor(
    private router: Router,
    private exceptionsService: ExceptionsService,
    private prizeService: PrizeService,
    private categoryService: CategoryService,
  ) {}

  ngOnInit(): void {
    this.basePath = this.router.url.startsWith('/supervisor')
      ? '/supervisor/exceptions'
      : '/admin/exceptions';
    this.loadInitial();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  get hasFilters(): boolean {
    return (
      this.prizeFilters.length > 0 ||
      this.sectorFilters.length > 0 ||
      this.statusFilters.length > 0 ||
      this.sortFilter === 'oldest'
    );
  }

  /** ملخص المدى المطبق في فوتر الفلاتر (قسم 5.5). */
  get appliedRangeLabel(): string {
    const parts: string[] = [];
    if (this.prizeFilters.length) {
      parts.push(
        ...this.prizeFilters.map(
          (id) => this.prizes.find((p) => p._id === id)?.title || id,
        ),
      );
    }
    if (this.sectorFilters.length) {
      parts.push(
        ...this.sectorFilters.map(
          (id) => this.categories.find((c) => c._id === id)?.title || id,
        ),
      );
    }
    if (this.statusFilters.length) {
      parts.push(
        ...this.statusFilters.map((s) => this.statusLabel(s)),
      );
    }
    if (this.sortFilter === 'oldest') parts.push('الأقدم أولًا');
    return parts.length ? parts.join(' · ') : 'كل الطلبات';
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

  onSortChange(values: string[]): void {
    this.sortFilter = values.includes('oldest') ? 'oldest' : '';
    this.reloadFromFirstPage();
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

  /* --------------------------------- Data --------------------------------- */

  /**
   * التحميل الأولي كتلة واحدة بالتوازي (قائمة + أعداد + جوائز + قطاعات) —
   * لا عرض إلا بعد اكتمالها كلها.
   */
  private loadInitial(): void {
    this.isLoading = true;
    forkJoin({
      applications: settled(this.exceptionsService.getApplications(this.buildParams()), null),
      counts: settled(this.exceptionsService.getCounts(), null),
      prizes: settled(this.prizeService.getPrizes(), null),
      categories: settled(this.categoryService.getCategories(), null),
    })
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (bundle) => {
          if (bundle.prizes) this.prizes = bundle.prizes.data || [];
          if (bundle.categories) this.categories = bundle.categories.data || [];
          this.applyCounts(bundle.counts?.data);
          if (bundle.applications) {
            this.applications = bundle.applications.data || [];
            this.total = bundle.applications.total ?? this.applications.length;
            this.pages = bundle.applications.pages ?? 1;
            this.page = bundle.applications.page ?? this.page;
          } else {
            this.notificationService.showError(null, getComponentErrorMessage(null, 'تحميل الطلبات'));
          }
          this.isLoading = false;
        },
        error: (err) => {
          this.isLoading = false;
          this.notificationService.showError(err, getComponentErrorMessage(err, 'تحميل الطلبات'));
        },
      });
  }

  /**
   * أربع كروت إحصاء ثابتة من اليمين للشمال: إجمالي الطلبات →
   * معلّق → قيد المراجعة → تم التقييم.
   */
  private applyCounts(counts: ExceptionsCounts | null | undefined): void {
    if (!counts) return;
    const byState = counts.byState?.applications;
    const total = byState?.total ?? counts.applications ?? 0;
    const pending = byState?.['pending'] ?? 0;
    const underReview = byState?.['under_review'] ?? 0;
    const evaluated = byState?.['evaluated'] ?? 0;
    const cards: ExcStatCard[] = [
      {
        label: 'إجمالي الطلبات',
        value: total,
        icon: 'fa-file-lines',
        percent: 100,
        unit: plural(total),
        foot: 'كل الطلبات · 100%',
      },
    ];
    const statusCard = (label: string, value: number, icon: string): void => {
      cards.push({ label, value, icon, unit: `من ${total}` });
    };
    statusCard('معلّق', pending, 'fa-hourglass-half');
    statusCard('قيد المراجعة', underReview, 'fa-magnifying-glass');
    statusCard('تم التقييم', evaluated, 'fa-clipboard-check');
    this.countsCards = cards;
  }

  private buildParams(): Record<string, string | number | undefined> {
    const params: Record<string, string | number | undefined> = {
      page: this.page,
      limit: this.pageSize,
    };
    if (this.prizeFilters.length) params['prize'] = this.prizeFilters.join(',');
    if (this.sectorFilters.length) params['sector'] = this.sectorFilters.join(',');
    if (this.statusFilters.length) params['status'] = this.statusFilters.join(',');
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
    this.prizeFilters = [];
    this.sectorFilters = [];
    this.statusFilters = [];
    this.sortFilter = '';
    this.reloadFromFirstPage();
  }

  /* السجل صفحة لوحده براوت — لا يوجد درج ولا مودال هنا. */
  openHistory(item: ExceptionApplicationOption): void {
    this.router.navigate([`${this.basePath}/applications`, item.applicationId]);
  }

  trackByApplicationId(_index: number, item: ExceptionApplicationOption): string {
    return item.applicationId;
  }
}
