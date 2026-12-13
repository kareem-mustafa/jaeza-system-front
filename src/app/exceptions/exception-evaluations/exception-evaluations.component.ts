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
  AuditMovement,
  ExceptionEvaluationDetail,
  ExceptionEvaluationListItem,
} from '../../core/models/exceptions';
import { getComponentErrorMessage } from '../../core/utils/error-presentation';
import { SearchableSelectOption } from '../../shared/ui/searchable-select/searchable-select.component';
import { formatDdMmYyyy } from '../../core/utils/date-input';
import { ExcSearchSuggestion } from '../shared/exc-search.component';
import { ExcStatCard } from '../shared/exc-stat-cards.component';
import {
  AuditMovementChange,
  groupAuditRows,
} from '../shared/audit-field-labels';
import { ExcFinishConfirm, ExcFinishLine } from '../shared/exc-finish-modal.component';

@Component({
  selector: 'app-exception-evaluations',
  templateUrl: './exception-evaluations.component.html',
  styleUrls: ['./exception-evaluations.component.css'],
})
export class ExceptionEvaluationsComponent implements OnInit, OnDestroy {
  evaluations: ExceptionEvaluationListItem[] = [];
  prizes: Prize[] = [];
  categories: Category[] = [];
  isLoading = false;

  readonly pageSize = 4;
  page = 1;
  total = 0;
  pages = 1;

  searchText = '';
  appliedSearch = '';
  suggestions: ExcSearchSuggestion[] = [];
  loadingSuggestions = false;

  prizeFilters: string[] = [];
  sectorFilters: string[] = [];
  judgingFilters: string[] = [];
  judgeFilters: string[] = [];
  verdictFilters: string[] = [];
  dateFrom = '';
  dateTo = '';

  countsCards: ExcStatCard[] = [];

  readonly judgingOptions: SearchableSelectOption[] = [
    { value: 'not_started', label: 'لم يبدأ التحكيم' },
    { value: 'started', label: 'بدأ التحكيم' },
    { value: 'finished', label: 'أنهى التحكيم' }
  ];

  readonly verdictOptions: SearchableSelectOption[] = [
    { value: 'قيد المراجعة', label: 'قيد المراجعة' },
    { value: 'مقبول', label: 'مقبول' },
    { value: 'مرفوض', label: 'مرفوض' },
    { value: 'مستبدل', label: 'مستبدل' }
  ];

  drawerVisible = false;
  drawerLoading = false;
  drawerTitle = '';
  drawerSubtitle = '';
  drawerMeta = '';
  drawerMovements: AuditMovement[] = [];
  drawerEvaluationId = '';

  finishVisible = false;
  finishBusy = false;
  finishFinalScore: number | string | null = null;
  finishLines: ExcFinishLine[] = [];
  finishStatusLabel = 'بدأ التحكيم';
  finishDetail: ExceptionEvaluationDetail | null = null;
  finishItem: ExceptionEvaluationListItem | null = null;

  restoreChange: AuditMovementChange | null = null;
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
    this.loadCounts();
    this.loadEvaluations();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
    if (this.searchTimer) clearTimeout(this.searchTimer);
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

  get judgeOptions(): SearchableSelectOption[] {
    const seen = new Map<string, string>();
    for (const item of this.evaluations) {
      const id = item.judge?._id;
      if (id && item.judge?.fullName && !seen.has(id)) seen.set(id, item.judge.fullName);
    }
    return Array.from(seen, ([value, label]) => ({ value, label }));
  }

  onPrizeSelectionChange(values: string[]): void {
    this.prizeFilters = values;
    const allowed = new Set(this.sectorOptions.map((o) => o.value));
    this.sectorFilters = this.sectorFilters.filter((v) => allowed.has(v));
    this.reloadFromFirstPage();
  }

  get hasFilters(): boolean {
    return (
      !!this.appliedSearch ||
      this.prizeFilters.length > 0 ||
      this.sectorFilters.length > 0 ||
      this.judgingFilters.length > 0 ||
      this.judgeFilters.length > 0 ||
      this.verdictFilters.length > 0 ||
      !!this.dateFrom ||
      !!this.dateTo
    );
  }

  formatDate(value: string | null | undefined): string {
    return formatDdMmYyyy(value);
  }

  applicantInitial(item: ExceptionEvaluationListItem): string {
    return (item.applicant?.fullName || '؟').trim().charAt(0) || '؟';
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

  /* --------------------------------- Data --------------------------------- */

  private loadCounts(): void {
    this.exceptionsService
      .getCounts()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          const byState = res.data?.byState?.evaluations;
          const total = byState?.total ?? res.data?.evaluations ?? 0;
          const finished = byState?.finished ?? 0;
          const pending = byState?.pending ?? Math.max(0, total - finished);
          this.countsCards = [
            { label: 'إجمالي التحكيمات', value: total, icon: 'fa-gavel', percent: 100 },
            { label: 'أنهى التحكيم', value: finished, icon: 'fa-clipboard-check' },
            { label: 'بدأ أو لم يبدأ', value: pending, icon: 'fa-hourglass-half' },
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
    if (this.appliedSearch) params['search'] = this.appliedSearch;
    if (this.prizeFilters.length) params['prize'] = this.prizeFilters.join(',');
    if (this.sectorFilters.length) params['sector'] = this.sectorFilters.join(',');
    if (this.judgingFilters.length) params['judgingStatus'] = this.judgingFilters.join(',');
    if (this.judgeFilters.length) params['judge'] = this.judgeFilters.join(',');
    if (this.verdictFilters.length) params['verdict'] = this.verdictFilters.join(',');
    if (this.dateFrom) params['from'] = this.dateFrom;
    if (this.dateTo) params['to'] = this.dateTo;
    return params;
  }

  loadEvaluations(): void {
    this.isLoading = true;
    this.exceptionsService
      .getEvaluations(this.buildParams())
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          this.evaluations = res.data || [];
          this.total = res.total ?? this.evaluations.length;
          this.pages = res.pages ?? 1;
          this.page = res.page ?? this.page;
          this.isLoading = false;
        },
        error: (err) => {
          this.isLoading = false;
          this.notificationService.showError(err, getComponentErrorMessage(err, 'تحميل التحكيمات'));
        },
      });
  }

  reloadFromFirstPage(): void {
    this.page = 1;
    this.loadEvaluations();
  }

  onFilterChange(): void {
    this.reloadFromFirstPage();
  }

  onPageChange(page: number): void {
    this.page = page;
    this.loadEvaluations();
  }

  /* --------------------------------- Search --------------------------------- */

  onSearchQuery(text: string): void {
    this.searchText = text;
    if (this.searchTimer) clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => {
      const term = text.trim();
      this.appliedSearch = term.length >= 2 ? term : '';
      this.reloadFromFirstPage();
      if (term.length >= 2) this.loadSuggestions(term);
      else this.suggestions = [];
    }, 250);
  }

  onSuggestionSelected(suggestion: ExcSearchSuggestion): void {
    this.searchText = suggestion.value;
    this.appliedSearch = suggestion.value;
    this.suggestions = [];
    this.reloadFromFirstPage();
  }

  private loadSuggestions(term: string): void {
    this.loadingSuggestions = true;
    this.exceptionsService
      .getEvaluations({ search: term, page: 1, limit: 20 })
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          this.loadingSuggestions = false;
          const seen = new Map<string, ExcSearchSuggestion>();
          for (const item of res.data || []) {
            const name = item.applicant?.fullName || item.applicant?.email;
            if (name && !seen.has(name)) {
              seen.set(name, { label: name, sub: item.applicant?.email || item.referenceCode || null, value: name });
            }
            if (item.referenceCode && !seen.has(item.referenceCode)) {
              seen.set(item.referenceCode, {
                label: item.referenceCode,
                sub: name || null,
                value: item.referenceCode,
              });
            }
          }
          this.suggestions = Array.from(seen.values());
        },
        error: () => {
          this.loadingSuggestions = false;
          this.suggestions = [];
        },
      });
  }

  clearFilters(): void {
    this.searchText = '';
    this.appliedSearch = '';
    this.suggestions = [];
    this.prizeFilters = [];
    this.sectorFilters = [];
    this.judgingFilters = [];
    this.judgeFilters = [];
    this.verdictFilters = [];
    this.dateFrom = '';
    this.dateTo = '';
    this.reloadFromFirstPage();
  }

  openDetail(item: ExceptionEvaluationListItem, event?: MouseEvent): void {
    if (event && (event.target as HTMLElement).closest('button')) return;
    this.router.navigate([`${this.basePath}/evaluations/${item.evaluationId}`]);
  }

  /* --------------------------------- Drawer --------------------------------- */

  openHistory(item: ExceptionEvaluationListItem): void {
    this.drawerEvaluationId = item.evaluationId;
    this.drawerTitle = item.applicant?.fullName || 'تحكيم';
    this.drawerSubtitle = item.referenceCode || '';
    this.drawerMeta = [item.prize?.title, item.sector?.title, item.judge?.fullName].filter(Boolean).join(' · ');
    this.drawerMovements = [];
    this.drawerVisible = true;
    this.drawerLoading = true;
    this.exceptionsService
      .getHistory('evaluation', item.evaluationId)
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
          this.notificationService.showError(err, getComponentErrorMessage(err, 'تحميل سجل التحكيم'));
        },
      });
  }

  closeDrawer(): void {
    this.drawerVisible = false;
  }

  /* ------------------------------ Finish modal ------------------------------ */

  openFinish(item: ExceptionEvaluationListItem): void {
    this.finishItem = item;
    this.finishDetail = null;
    this.finishFinalScore = item.finalScore ?? null;
    this.finishLines = [];
    this.finishStatusLabel = this.judgingLabel(item.judgingStatus);
    this.finishBusy = true;
    this.finishVisible = true;
    this.exceptionsService
      .getEvaluation(item.evaluationId)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          this.finishBusy = false;
          this.finishDetail = res.data;
          this.finishFinalScore = res.data.finalScore ?? item.finalScore ?? null;
          this.finishStatusLabel = this.judgingLabel(res.data.judgingStatus);
          this.finishLines = this.buildFinishLines(res.data);
        },
        error: (err) => {
          this.finishBusy = false;
          this.notificationService.showError(err, getComponentErrorMessage(err, 'تحميل تفاصيل التحكيم'));
        },
      });
  }

  private buildFinishLines(detail: ExceptionEvaluationDetail): ExcFinishLine[] {
    const lines: ExcFinishLine[] = [];
    for (const group of detail.groups || []) {
      if (group.kind === 'object') {
        for (const item of group.items || []) {
          lines.push({
            label: item.label,
            value: item.max != null ? `${item.value ?? '—'} / ${item.max}` : `${item.value ?? '—'}`,
          });
        }
      } else if (group.kind === 'scalar') {
        lines.push({
          label: group.label,
          value: group.max != null ? `${group.value ?? '—'} / ${group.max}` : `${group.value ?? '—'}`,
        });
      } else if (group.kind === 'researchRows') {
        for (const row of group.rows || []) {
          lines.push({
            label: `${group.label} — بحث ${String(row.researchId).slice(0, 8)}`,
            value: `${row.rowTotal ?? '—'}`,
          });
        }
      }
    }
    return lines;
  }

  closeFinish(): void {
    this.finishVisible = false;
  }

  confirmFinish(confirm: ExcFinishConfirm): void {
    if (!this.finishItem) return;
    this.finishBusy = true;
    this.exceptionsService
      .updateEvaluation(this.finishItem.evaluationId, {
        evaluation: this.finishDetail?.evaluation || {},
        judgingStatus: 'finished',
        statusOfJudgment: confirm.verdict,
        reason: confirm.reason,
      })
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: () => {
          this.finishBusy = false;
          this.finishVisible = false;
          this.notificationService.showSuccess('تم إنهاء التحكيم بنجاح');
          this.loadCounts();
          this.loadEvaluations();
        },
        error: (err) => {
          this.finishBusy = false;
          this.notificationService.showError(err, getComponentErrorMessage(err, 'إنهاء التحكيم'));
        },
      });
  }

  /* -------------------------------- Restore -------------------------------- */

  onRestoreRequested(change: AuditMovementChange): void {
    this.restoreChange = change;
    this.showRestoreConfirm = true;
  }

  cancelRestore(): void {
    this.showRestoreConfirm = false;
    this.restoreChange = null;
  }

  confirmRestore(): void {
    if (!this.restoreChange?._id) return;
    this.busyRestoreId = this.restoreChange._id;
    this.exceptionsService
      .restoreHistory(this.restoreChange._id)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: () => {
          this.busyRestoreId = null;
          this.cancelRestore();
          this.notificationService.showSuccess('تم استرجاع القيمة السابقة');
          this.loadEvaluations();
          const item = this.evaluations.find((e) => e.evaluationId === this.drawerEvaluationId);
          if (item) this.openHistory(item);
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
