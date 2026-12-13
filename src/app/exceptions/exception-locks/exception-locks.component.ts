import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { Subject, takeUntil } from 'rxjs';
import { ExceptionsService } from '../../core/services/exceptions.service';
import { AuthService } from '../../core/services/auth.service';
import { PrizeService } from '../../core/services/prize.service';
import { CategoryService } from '../../core/services/category.service';
import { NotificationService } from '../../core/services/notification.service';
import { Prize, isScientificPublishingPrize } from '../../core/models/prize';
import { Category } from '../../core/models/category';
import { User } from '../../core/models/auth';
import {
  AuditMovement,
  ExceptionLock,
  ExceptionLockPayload,
} from '../../core/models/exceptions';
import { getComponentErrorMessage } from '../../core/utils/error-presentation';
import { SearchableSelectOption } from '../../shared/ui/searchable-select/searchable-select.component';
import { formatDdMmYyyy, toDateInputValue } from '../../core/utils/date-input';
import { ExcStatCard } from '../shared/exc-stat-cards.component';
import { AuditMovementChange, groupAuditRows } from '../shared/audit-field-labels';

@Component({
  selector: 'app-exception-locks',
  templateUrl: './exception-locks.component.html',
  styleUrls: ['./exception-locks.component.css'],
})
export class ExceptionLocksComponent implements OnInit, OnDestroy {
  locks: ExceptionLock[] = [];
  prizes: Prize[] = [];
  categories: Category[] = [];
  applicants: User[] = [];

  isLoading = false;
  isSaving = false;

  readonly pageSize = 4;
  page = 1;
  total = 0;
  pages = 1;

  applicantFilters: string[] = [];
  prizeFilters: string[] = [];
  sectorFilters: string[] = [];
  sortFilter: '' | 'oldest' = '';

  countsCards: ExcStatCard[] = [];

  readonly sortSelectOptions: SearchableSelectOption[] = [
    { value: 'oldest', label: 'الأقدم أولًا' },
  ];

  showModal = false;
  modalMode: 'add' | 'edit' = 'add';
  editingLock: ExceptionLock | null = null;
  lockForm!: FormGroup;

  historyVisible = false;
  historyLoading = false;
  historyTitle = '';
  historySubtitle = '';
  historyMeta = '';
  historyMovements: AuditMovement[] = [];
  historyLockId = '';

  restoreChange: AuditMovementChange | null = null;
  showRestoreConfirm = false;
  busyRestoreId: string | null = null;

  private readonly notificationService = inject(NotificationService);
  private destroy$ = new Subject<void>();

  constructor(
    private router: Router,
    private exceptionsService: ExceptionsService,
    private authService: AuthService,
    private prizeService: PrizeService,
    private categoryService: CategoryService,
    private fb: FormBuilder,
  ) {}

  ngOnInit(): void {
    this.initForm();
    this.loadPrizes();
    this.loadCategories();
    this.loadApplicants();
    this.loadCounts();
    this.loadLocks();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private initForm(): void {
    this.lockForm = this.fb.group({
      applicant: ['', [Validators.required]],
      prize: ['', [Validators.required]],
      sector: ['', [Validators.required]],
      startYear: [null, [Validators.required, Validators.min(1900), Validators.max(2200)]],
      releaseYear: [null, [Validators.required, Validators.min(1900), Validators.max(2200)]],
      openedEarlyFrom: [''],
      reason: ['', [Validators.required]],
    });
  }

  /* ------------------------------ Options ------------------------------ */

  get lockablePrizes(): Prize[] {
    return this.prizes.filter((prize) => !isScientificPublishingPrize(prize));
  }

  get filterSectors(): Category[] {
    if (this.prizeFilters.length !== 1) return this.categories;
    return this.categories.filter((c) => this.typeIdOf(c) === this.prizeFilters[0]);
  }

  get prizeOptions(): SearchableSelectOption[] {
    return this.lockablePrizes.map((prize) => ({ value: prize._id, label: prize.title }));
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

  onPrizeFilterChange(values: string[]): void {
    this.prizeFilters = values;
    const allowed = new Set(this.sectorOptions.map((o) => o.value));
    this.sectorFilters = this.sectorFilters.filter((v) => allowed.has(v));
    this.reloadFromFirstPage();
  }

  typeIdOf(category: Category): string {
    const type: unknown = category.type;
    if (typeof type === 'string') return type;
    if (type && typeof type === 'object') {
      return String((type as Prize)._id || '');
    }
    return '';
  }

  get formSectors(): Category[] {
    const prizeId = this.lockForm.get('prize')?.value;
    if (!prizeId) return this.categories;
    return this.categories.filter((c) => this.typeIdOf(c) === prizeId);
  }

  get formPrizeOptions(): SearchableSelectOption[] {
    return this.lockablePrizes.map((prize) => ({ value: prize._id, label: prize.title }));
  }

  get formSectorOptions(): SearchableSelectOption[] {
    return this.formSectors.map((sector) => ({ value: sector._id, label: sector.title }));
  }

  get formApplicantOptions(): SearchableSelectOption[] {
    return this.applicants.map((user) => ({
      value: user.id,
      label: [user.fullName, user.email].filter(Boolean).join(' — '),
    }));
  }

  get releaseYearOptions(): number[] {
    const years = Array.from({ length: 9 }, (_, i) => 2024 + i);
    const current = this.editingLock?.releaseYear;
    if (current && !years.includes(current)) years.push(current);
    return years.sort((a, b) => a - b);
  }

  get formReleaseYearOptions(): SearchableSelectOption[] {
    return this.releaseYearOptions.map((year) => ({ value: String(year), label: String(year) }));
  }

  get releaseBeforeStart(): boolean {
    const start = Number(this.lockForm?.get('startYear')?.value);
    const release = Number(this.lockForm?.get('releaseYear')?.value);
    return Number.isFinite(start) && Number.isFinite(release) && start > 0 && release > 0 && release < start;
  }

  lockStateLabel(lock: ExceptionLock): string {
    return lock.active === false ? 'غير مفعّلة' : 'مفعّلة';
  }

  editorName(lock: ExceptionLock): string {
    return lock.updatedBy?.fullName || lock.createdBy?.fullName || '—';
  }

  applicantInitial(lock: ExceptionLock): string {
    return (lock.applicant?.fullName || '؟').trim().charAt(0) || '؟';
  }

  formatDate(value: string | null | undefined): string {
    return formatDdMmYyyy(value);
  }

  get hasFilters(): boolean {
    return (
      this.applicantFilters.length > 0 ||
      this.prizeFilters.length > 0 ||
      this.sectorFilters.length > 0 ||
      this.sortFilter === 'oldest'
    );
  }

  /* --------------------------- Single-select (modal) --------------------------- */

  private singleValue(control: string): string[] {
    const value = this.lockForm.get(control)?.value;
    return value === null || value === undefined || value === '' ? [] : [String(value)];
  }

  get applicantSelected(): string[] { return this.singleValue('applicant'); }
  get prizeSelected(): string[] { return this.singleValue('prize'); }
  get sectorSelected(): string[] { return this.singleValue('sector'); }
  get releaseYearSelected(): string[] { return this.singleValue('releaseYear'); }

  onApplicantChange(values: string[]): void {
    this.lockForm.get('applicant')?.setValue(values[values.length - 1] || '');
  }

  onPrizeChange(values: string[]): void {
    this.lockForm.get('prize')?.setValue(values[values.length - 1] || '');
    this.lockForm.get('sector')?.setValue('');
  }

  onSectorChange(values: string[]): void {
    this.lockForm.get('sector')?.setValue(values[values.length - 1] || '');
  }

  onReleaseYearChange(values: string[]): void {
    const value = values[values.length - 1];
    this.lockForm.get('releaseYear')?.setValue(value ? Number(value) : null);
  }

  /* --------------------------------- Data --------------------------------- */

  private loadCounts(): void {
    this.exceptionsService
      .getCounts()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          const byState = res.data?.byState?.locks;
          const total = byState?.total ?? res.data?.locks ?? 0;
          const active = byState?.active ?? total;
          const inactive = byState?.inactive ?? 0;
          this.countsCards = [
            { label: 'إجمالي المقفولين', value: total, icon: 'fa-lock', percent: 100 },
            { label: 'مفعّلة', value: active, icon: 'fa-lock-open' },
            { label: 'غير مفعّلة', value: inactive, icon: 'fa-lock' },
          ];
        },
        error: () => {},
      });
  }

  private loadPrizes(): void {
    this.prizeService
      .getPrizes()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => (this.prizes = res.data || []),
        error: (err) =>
          this.notificationService.showError(err, getComponentErrorMessage(err, 'تحميل الجوائز')),
      });
  }

  private loadCategories(): void {
    this.categoryService
      .getCategories()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => (this.categories = res.data || []),
        error: (err) =>
          this.notificationService.showError(err, getComponentErrorMessage(err, 'تحميل القطاعات')),
      });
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
          error: (err) =>
            this.notificationService.showError(err, getComponentErrorMessage(err, 'تحميل المتقدمين')),
        });
    };
    loadPage(1, []);
  }

  private buildParams(): Record<string, string | number | undefined> {
    const params: Record<string, string | number | undefined> = {
      page: this.page,
      limit: this.pageSize,
    };
    if (this.applicantFilters.length) params['applicant'] = this.applicantFilters.join(',');
    if (this.prizeFilters.length) params['prize'] = this.prizeFilters.join(',');
    if (this.sectorFilters.length) params['sector'] = this.sectorFilters.join(',');
    params['active'] = 'all';
    if (this.sortFilter === 'oldest') params['sort'] = 'oldest';
    return params;
  }

  loadLocks(): void {
    this.isLoading = true;
    this.exceptionsService
      .getLocks(this.buildParams())
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          this.locks = res.data || [];
          this.total = res.total ?? this.locks.length;
          this.pages = res.pages ?? 1;
          this.page = res.page ?? this.page;
          this.isLoading = false;
        },
        error: (err) => {
          this.isLoading = false;
          this.notificationService.showError(err, getComponentErrorMessage(err, 'تحميل الأقفال'));
        },
      });
  }

  reloadFromFirstPage(): void {
    this.page = 1;
    this.loadLocks();
  }

  onFilterChange(): void {
    this.reloadFromFirstPage();
  }

  onPageChange(page: number): void {
    this.page = page;
    this.loadLocks();
  }

  clearFilters(): void {
    this.applicantFilters = [];
    this.prizeFilters = [];
    this.sectorFilters = [];
    this.sortFilter = '';
    this.reloadFromFirstPage();
  }

  /* --------------------------------- HistoryModal --------------------------------- */

  openHistory(lock: ExceptionLock): void {
    this.historyLockId = lock._id;
    this.historyTitle = lock.applicant?.fullName || 'قفل استثنائي';
    this.historySubtitle = lock.applicant?.email || '';
    this.historyMeta = [lock.prize?.title, lock.sector?.title].filter(Boolean).join(' · ');
    this.historyMovements = [];
    this.historyVisible = true;
    this.historyLoading = true;
    this.exceptionsService
      .getHistory('lock', lock._id)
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
          this.notificationService.showError(err, getComponentErrorMessage(err, 'تحميل سجل القفل'));
        },
      });
  }

  closeHistory(): void {
    this.historyVisible = false;
  }

  /* --------------------------------- Modal --------------------------------- */

  openAddModal(): void {
    this.modalMode = 'add';
    this.editingLock = null;
    this.lockForm.reset({
      applicant: '',
      prize: '',
      sector: '',
      startYear: null,
      releaseYear: null,
      openedEarlyFrom: '',
      reason: '',
    });
    this.showModal = true;
  }

  openEditModal(lock: ExceptionLock): void {
    this.modalMode = 'edit';
    this.editingLock = lock;
    this.lockForm.patchValue({
      applicant: lock.applicant?._id || '',
      prize: lock.prize?._id || '',
      sector: lock.sector?._id || '',
      startYear: lock.startYear,
      releaseYear: lock.releaseYear,
      openedEarlyFrom: toDateInputValue(lock.openedEarlyFrom),
      reason: '',
    });
    this.showModal = true;
  }

  onRowClick(lock: ExceptionLock, event: MouseEvent): void {
    if ((event.target as HTMLElement).closest('button')) return;
    this.openEditModal(lock);
  }

  closeModal(): void {
    this.showModal = false;
    this.editingLock = null;
  }

  saveLock(): void {
    if (this.lockForm.invalid) {
      this.lockForm.markAllAsTouched();
      return;
    }
    if (this.releaseBeforeStart) {
      this.lockForm.markAllAsTouched();
      return;
    }
    const value = this.lockForm.value;
    const releaseYear = Number(value.releaseYear);
    const payload: ExceptionLockPayload = {
      applicant: value.applicant,
      prize: value.prize,
      sector: value.sector,
      startYear: Number(value.startYear),
      releaseYear,
      openedEarlyFrom: `${releaseYear}-01-01T00:00:00.000Z`,
      reason: value.reason?.trim() ? value.reason.trim() : null,
    };
    this.isSaving = true;
    const request =
      this.modalMode === 'add'
        ? this.exceptionsService.createLock(payload)
        : this.exceptionsService.updateLock(this.editingLock!._id, payload);
    request.pipe(takeUntil(this.destroy$)).subscribe({
      next: () => {
        this.isSaving = false;
        this.closeModal();
        this.notificationService.showSuccess('تم حفظ القفل بنجاح');
        this.loadCounts();
        this.loadLocks();
      },
      error: (err) => {
        this.isSaving = false;
        this.notificationService.showError(err, getComponentErrorMessage(err, 'حفظ القفل'));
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
          this.loadLocks();
          if (this.historyLockId) {
            const lock = this.locks.find((l) => l._id === this.historyLockId);
            if (lock) this.openHistory(lock);
          }
        },
        error: (err) => {
          this.busyRestoreId = null;
          this.cancelRestore();
          this.notificationService.showError(err, getComponentErrorMessage(err, 'استرجاع القيمة'));
        },
      });
  }

  trackByLockId(_index: number, lock: ExceptionLock): string {
    return lock._id;
  }
}
