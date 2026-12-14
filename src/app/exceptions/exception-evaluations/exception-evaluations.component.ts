import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { Router } from '@angular/router';
import { forkJoin, Subject, takeUntil } from 'rxjs';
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
  ExceptionsCounts,
} from '../../core/models/exceptions';
import { loadAllUsers, settled } from '../shared/exc-data-load';
import { getComponentErrorMessage } from '../../core/utils/error-presentation';
import { SearchableSelectOption } from '../../shared/ui/searchable-select/searchable-select.component';
import { formatDdMmYyyy } from '../../core/utils/date-input';
import { AuthService } from '../../core/services/auth.service';
import { User } from '../../core/models/auth';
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
  loadError = '';

  readonly pageSize = 10;
  page = 1;
  total = 0;
  pages = 1;

  applicants: User[] = [];
  applicantFilters: string[] = [];
  prizeFilters: string[] = [];
  sectorFilters: string[] = [];
  judgingFilters: string[] = [];
  sortFilter: '' | 'oldest' = '';

  countsCards: ExcStatCard[] = [];

  readonly sortSelectOptions: SearchableSelectOption[] = [
    { value: 'oldest', label: 'الأقدم أولًا' },
  ];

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

  historyVisible = false;
  historyLoading = false;
  historyTitle = '';
  historySubtitle = '';
  historyMeta = '';
  historyMovements: AuditMovement[] = [];
  historyEvaluationId = '';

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

  reopenItem: ExceptionEvaluationListItem | null = null;
  showReopenConfirm = false;
  reopenBusy = false;

  startItem: ExceptionEvaluationListItem | null = null;
  showStartConfirm = false;
  startBusyId: string | null = null;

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
    this.loadInitial();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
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

  onPrizeSelectionChange(values: string[]): void {
    this.prizeFilters = values;
    const allowed = new Set(this.sectorOptions.map((o) => o.value));
    this.sectorFilters = this.sectorFilters.filter((v) => allowed.has(v));
    this.reloadFromFirstPage();
  }

  get hasFilters(): boolean {
    return (
      this.applicantFilters.length > 0 ||
      this.prizeFilters.length > 0 ||
      this.sectorFilters.length > 0 ||
      this.judgingFilters.length > 0 ||
      this.sortFilter === 'oldest'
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
        return status ? 'حالة تحكيم غير معروفة' : '—';
    }
  }

  judgingChipClass(status?: string | null): string {
    switch (status) {
      case 'finished':
        return 'exc-state-chip exc-state-chip--green';
      case 'started':
        return 'exc-state-chip exc-state-chip--amber';
      default:
        return 'exc-state-chip exc-state-chip--gray';
    }
  }

  verdictChipClass(verdict?: string | null): string {
    switch (verdict) {
      case 'مقبول':
        return 'exc-state-chip exc-state-chip--green';
      case 'قيد المراجعة':
        return 'exc-state-chip exc-state-chip--amber';
      case 'مرفوض':
        return 'exc-state-chip exc-state-chip--red';
      default:
        return 'exc-state-chip exc-state-chip--gray';
    }
  }

  /* --------------------------------- Data --------------------------------- */

  /**
   * التحميل الأولي كتلة واحدة بالتوازي (قائمة + أعداد + جوائز + قطاعات +
   * متقدمون) — لا عرض ولا إخفاء لمؤشر التحميل إلا بعد اكتمالها كلها.
   */
  private loadInitial(): void {
    this.isLoading = true;
    this.loadError = '';
    forkJoin({
      evaluations: settled(this.exceptionsService.getEvaluations(this.buildParams()), null),
      counts: settled(this.exceptionsService.getCounts(), null),
      prizes: settled(this.prizeService.getPrizes(), null),
      categories: settled(this.categoryService.getCategories(), null),
      applicants: loadAllUsers(this.authService, 'applicant'),
    })
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (bundle) => {
          if (bundle.prizes) this.prizes = bundle.prizes.data || [];
          if (bundle.categories) this.categories = bundle.categories.data || [];
          this.applicants = bundle.applicants || [];
          this.applyCounts(bundle.counts?.data);
          if (bundle.evaluations) {
            this.evaluations = bundle.evaluations.data || [];
            this.total = bundle.evaluations.total ?? this.evaluations.length;
            this.pages = bundle.evaluations.pages ?? 1;
            this.page = bundle.evaluations.page ?? this.page;
          } else {
            this.loadError = getComponentErrorMessage(null, 'تحميل التحكيمات');
            this.notificationService.showError(null, this.loadError);
          }
          this.isLoading = false;
        },
        error: (err) => {
          this.isLoading = false;
          this.loadError = getComponentErrorMessage(err, 'تحميل التحكيمات');
          this.notificationService.showError(err, this.loadError);
        },
      });
  }

  /** تحديث القائمة + الأعداد معًا بعد أي تعديل — نتيجة كاملة دفعة واحدة. */
  private reloadData(): void {
    this.isLoading = true;
    this.loadError = '';
    forkJoin({
      evaluations: this.exceptionsService.getEvaluations(this.buildParams()),
      counts: settled(this.exceptionsService.getCounts(), null),
    })
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (bundle) => {
          this.evaluations = bundle.evaluations.data || [];
          this.total = bundle.evaluations.total ?? this.evaluations.length;
          this.pages = bundle.evaluations.pages ?? 1;
          this.page = bundle.evaluations.page ?? this.page;
          this.applyCounts(bundle.counts?.data);
          this.isLoading = false;
        },
        error: (err) => {
          this.isLoading = false;
          this.loadError = getComponentErrorMessage(err, 'تحميل التحكيمات');
          this.notificationService.showError(err, this.loadError);
        },
      });
  }

  private applyCounts(counts: ExceptionsCounts | null | undefined): void {
    if (!counts) return;
    const byState = counts.byState?.evaluations;
    const total = byState?.total ?? counts.evaluations ?? 0;
    const finished = byState?.finished ?? 0;
    const started = byState?.started ?? 0;
    const notStarted = byState?.not_started ?? 0;
    this.countsCards = [
      { label: 'إجمالي التحكيمات', value: total, icon: 'fa-gavel', percent: 100 },
      { label: 'أنهى التحكيم', value: finished, icon: 'fa-clipboard-check' },
      { label: 'بدأ التحكيم', value: started, icon: 'fa-hourglass-half' },
      { label: 'لم يبدأ التحكيم', value: notStarted, icon: 'fa-circle-pause' },
    ];
  }

  private buildParams(): Record<string, string | number | undefined> {
    const params: Record<string, string | number | undefined> = {
      page: this.page,
      limit: this.pageSize,
    };
    if (this.applicantFilters.length) params['applicant'] = this.applicantFilters.join(',');
    if (this.prizeFilters.length) params['prize'] = this.prizeFilters.join(',');
    if (this.sectorFilters.length) params['sector'] = this.sectorFilters.join(',');
    if (this.judgingFilters.length) params['judgingStatus'] = this.judgingFilters.join(',');
    if (this.sortFilter === 'oldest') params['sort'] = 'oldest';
    return params;
  }

  loadEvaluations(): void {
    this.isLoading = true;
    this.loadError = '';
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
          this.loadError = getComponentErrorMessage(err, 'تحميل التحكيمات');
          this.notificationService.showError(err, this.loadError);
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

  clearFilters(): void {
    this.applicantFilters = [];
    this.prizeFilters = [];
    this.sectorFilters = [];
    this.judgingFilters = [];
    this.sortFilter = '';
    this.reloadFromFirstPage();
  }

  openDetail(item: ExceptionEvaluationListItem, event?: MouseEvent): void {
    if (event && (event.target as HTMLElement).closest('button')) return;
    this.router.navigate([`${this.basePath}/evaluations/${item.evaluationId}`]);
  }

  /* --------------------------------- HistoryModal --------------------------------- */

  openHistory(item: ExceptionEvaluationListItem): void {
    this.historyEvaluationId = item.evaluationId;
    this.historyTitle = item.applicant?.fullName || 'تحكيم';
    this.historySubtitle = item.referenceCode || '';
    this.historyMeta = [item.prize?.title, item.sector?.title, item.judge?.fullName].filter(Boolean).join(' · ');
    this.historyMovements = [];
    this.historyVisible = true;
    this.historyLoading = true;
    this.exceptionsService
      .getHistory('evaluation', item.evaluationId)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          this.historyLoading = false;
          this.historyMovements = (res.movements?.length
            ? (res.movements as unknown as AuditMovement[])
            : groupAuditRows(res.data || []));
        },
        error: (err) => {
          this.historyLoading = false;
          this.notificationService.showError(err, getComponentErrorMessage(err, 'تحميل سجل التحكيم'));
        },
      });
  }

  closeHistory(): void {
    this.historyVisible = false;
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
            label: `${group.label} · بحث ${String(row.researchId).slice(0, 8)}`,
            value: `بحث ${row.researchScore ?? '—'} + دور الباحث ${row.researcherRoleScore ?? '—'} = ${row.rowTotal ?? '—'}`,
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
          this.reloadData();
        },
        error: (err) => {
          this.finishBusy = false;
          this.notificationService.showError(err, getComponentErrorMessage(err, 'إنهاء التحكيم'));
        },
      });
  }

  /* ------------------------------ Reopen (إرجاع للتحكيم) ------------------------------ */

  askReopen(item: ExceptionEvaluationListItem): void {
    this.reopenItem = item;
    this.showReopenConfirm = true;
  }

  cancelReopen(): void {
    this.showReopenConfirm = false;
    this.reopenItem = null;
  }

  confirmReopen(): void {
    const item = this.reopenItem;
    if (!item || this.reopenBusy) return;
    this.reopenBusy = true;
    this.exceptionsService
      .getEvaluation(item.evaluationId)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          this.exceptionsService
            .updateEvaluation(item.evaluationId, {
              evaluation: res.data.evaluation || {},
              judgingStatus: 'started',
              statusOfJudgment: res.data.statusOfJudgment || null,
              // تغيير الحالة يستلزم سببًا (يُسجَّل في السجل) حتى من القائمة.
              reason: 'إرجاع للتحكيم من قائمة التحكيمات',
            })
            .pipe(takeUntil(this.destroy$))
            .subscribe({
              next: () => {
                this.reopenBusy = false;
                this.cancelReopen();
                this.notificationService.showSuccess('تم إرجاع التحكيم للتحكيم بنجاح');
                this.reloadData();
              },
              error: (err) => {
                this.reopenBusy = false;
                this.cancelReopen();
                this.notificationService.showError(err, getComponentErrorMessage(err, 'إرجاع التحكيم'));
              },
            });
        },
        error: (err) => {
          this.reopenBusy = false;
          this.cancelReopen();
          this.notificationService.showError(err, getComponentErrorMessage(err, 'إرجاع التحكيم'));
        },
      });
  }

  /* ------------------------------ Start (بدء التحكيم) ------------------------------ */

  askStart(item: ExceptionEvaluationListItem): void {
    this.startItem = item;
    this.showStartConfirm = true;
  }

  cancelStart(): void {
    this.showStartConfirm = false;
    this.startItem = null;
  }

  confirmStart(): void {
    const item = this.startItem;
    if (!item || this.startBusyId) return;
    this.startBusyId = item.evaluationId;
    this.exceptionsService
      .getEvaluation(item.evaluationId)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          this.exceptionsService
            .updateEvaluation(item.evaluationId, {
              evaluation: res.data.evaluation || {},
              judgingStatus: 'started',
              statusOfJudgment: res.data.statusOfJudgment || null,
              reason: 'بدء التحكيم من قائمة التحكيمات',
            })
            .pipe(takeUntil(this.destroy$))
            .subscribe({
              next: () => {
                this.startBusyId = null;
                this.cancelStart();
                this.notificationService.showSuccess('تم بدء التحكيم بنجاح');
                this.reloadData();
              },
              error: (err) => {
                this.startBusyId = null;
                this.cancelStart();
                this.notificationService.showError(err, getComponentErrorMessage(err, 'بدء التحكيم'));
              },
            });
        },
        error: (err) => {
          this.startBusyId = null;
          this.cancelStart();
          this.notificationService.showError(err, getComponentErrorMessage(err, 'بدء التحكيم'));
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
          this.reloadData();
          const item = this.evaluations.find((e) => e.evaluationId === this.historyEvaluationId);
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
