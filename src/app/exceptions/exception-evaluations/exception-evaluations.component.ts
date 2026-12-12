import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { Router } from '@angular/router';
import { Subject, takeUntil } from 'rxjs';
import { ExceptionsService } from '../../core/services/exceptions.service';
import { PrizeService } from '../../core/services/prize.service';
import { CategoryService } from '../../core/services/category.service';
import { NotificationService } from '../../core/services/notification.service';
import { Prize } from '../../core/models/prize';
import { Category } from '../../core/models/category';
import {
  AuditLogRow,
  ExceptionEvaluationListItem,
} from '../../core/models/exceptions';
import { getComponentErrorMessage } from '../../core/utils/error-presentation';

@Component({
  selector: 'app-exception-evaluations',
  templateUrl: './exception-evaluations.component.html',
  styleUrls: ['./exception-evaluations.component.css'],
})
export class ExceptionEvaluationsComponent implements OnInit, OnDestroy {
  evaluations: ExceptionEvaluationListItem[] = [];
  historyRows: AuditLogRow[] = [];
  prizes: Prize[] = [];
  categories: Category[] = [];
  isLoading = false;

  searchTerm = '';
  prizeFilter = '';
  sectorFilter = '';
  judgingFilter = '';

  restoreRow: AuditLogRow | null = null;
  showRestoreConfirm = false;
  busyRestoreId: string | null = null;

  basePath = '/admin/exceptions';
  private searchTimer: ReturnType<typeof setTimeout> | null = null;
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
    this.loadPrizes();
    this.loadCategories();
    this.loadEvaluations();
    this.loadHistory();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
    if (this.searchTimer) clearTimeout(this.searchTimer);
  }

  get filterSectors(): Category[] {
    if (!this.prizeFilter) return this.categories;
    return this.categories.filter((c) => {
      const type: unknown = c.type;
      const typeId = typeof type === 'string' ? type : String((type as Prize)?._id || '');
      return typeId === this.prizeFilter;
    });
  }

  get hasFilters(): boolean {
    return !!this.searchTerm || !!this.prizeFilter || !!this.sectorFilter || !!this.judgingFilter;
  }

  judgingLabel(status?: string | null): string {
    switch (status) {
      case 'started':
        return 'بدأ التحكيم';
      case 'finished':
        return 'أنهى التحكيم';
      case 'not_started':
        return 'لم يبدأ التحكيم';
      default:
        return status || '—';
    }
  }

  judgingClass(status?: string | null): string {
    return `judging-chip judging-${status || 'not_started'}`;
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

  loadEvaluations(): void {
    this.isLoading = true;
    this.exceptionsService
      .getEvaluations({
        search: this.searchTerm.trim() || undefined,
        prizeId: this.prizeFilter || undefined,
        sectorId: this.sectorFilter || undefined,
        judgingStatus: this.judgingFilter || undefined,
      })
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          this.evaluations = res.data || [];
          this.isLoading = false;
        },
        error: (err) => {
          this.isLoading = false;
          this.notificationService.showError(err, getComponentErrorMessage(err, 'تحميل التحكيمات'));
        },
      });
  }

  loadHistory(): void {
    this.exceptionsService
      .getRecentHistory('evaluation', 50)
      .pipe(takeUntil(this.destroy$))
      .subscribe({ next: (res) => (this.historyRows = res.data || []), error: () => {} });
  }

  refreshAll(): void {
    this.loadEvaluations();
    this.loadHistory();
  }

  onSearchInput(event: Event): void {
    this.searchTerm = (event.target as HTMLInputElement).value;
    if (this.searchTimer) clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => this.loadEvaluations(), 350);
  }

  onPrizeFilterChange(): void {
    this.sectorFilter = '';
    this.loadEvaluations();
  }

  clearFilters(): void {
    this.searchTerm = '';
    this.prizeFilter = '';
    this.sectorFilter = '';
    this.judgingFilter = '';
    this.loadEvaluations();
  }

  openDetail(item: ExceptionEvaluationListItem, event?: MouseEvent): void {
    if (event && (event.target as HTMLElement).closest('button')) return;
    this.router.navigate([`${this.basePath}/evaluations/${item.evaluationId}`]);
  }

  onRestoreRequested(row: AuditLogRow): void {
    this.restoreRow = row;
    this.showRestoreConfirm = true;
  }

  cancelRestore(): void {
    this.showRestoreConfirm = false;
    this.restoreRow = null;
  }

  confirmRestore(): void {
    if (!this.restoreRow) return;
    this.busyRestoreId = this.restoreRow._id;
    this.exceptionsService
      .restoreHistory(this.restoreRow._id)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: () => {
          this.busyRestoreId = null;
          this.cancelRestore();
          this.notificationService.showSuccess('تم استرجاع القيمة السابقة');
          this.refreshAll();
        },
        error: (err) => {
          this.busyRestoreId = null;
          this.cancelRestore();
          this.notificationService.showError(err, getComponentErrorMessage(err, 'استرجاع القيمة'));
        },
      });
  }

  trackByEvaluationId(_index: number, item: ExceptionEvaluationListItem): string {
    return item.evaluationId;
  }
}
