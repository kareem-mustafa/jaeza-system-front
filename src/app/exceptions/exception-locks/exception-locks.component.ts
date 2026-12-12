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
  AuditLogRow,
  ExceptionLock,
  ExceptionLockPayload,
} from '../../core/models/exceptions';
import { getComponentErrorMessage } from '../../core/utils/error-presentation';
import { toDateInputValue } from '../../core/utils/date-input';

@Component({
  selector: 'app-exception-locks',
  templateUrl: './exception-locks.component.html',
  styleUrls: ['./exception-locks.component.css'],
})
export class ExceptionLocksComponent implements OnInit, OnDestroy {
  locks: ExceptionLock[] = [];
  historyRows: AuditLogRow[] = [];
  prizes: Prize[] = [];
  categories: Category[] = [];
  applicants: User[] = [];

  isLoading = false;
  isSaving = false;
  searchTerm = '';
  prizeFilter = '';
  sectorFilter = '';

  showModal = false;
  modalMode: 'add' | 'edit' = 'add';
  editingLock: ExceptionLock | null = null;
  lockForm!: FormGroup;

  showDeleteConfirm = false;
  lockToDelete: ExceptionLock | null = null;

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
    private authService: AuthService,
    private prizeService: PrizeService,
    private categoryService: CategoryService,
    private fb: FormBuilder,
  ) {}

  ngOnInit(): void {
    this.basePath = this.router.url.startsWith('/supervisor')
      ? '/supervisor/exceptions'
      : '/admin/exceptions';
    this.initForm();
    this.loadPrizes();
    this.loadCategories();
    this.loadApplicants();
    this.loadLocks();
    this.loadHistory();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
    if (this.searchTimer) clearTimeout(this.searchTimer);
  }

  private initForm(): void {
    this.lockForm = this.fb.group({
      applicant: ['', [Validators.required]],
      prize: ['', [Validators.required]],
      sector: ['', [Validators.required]],
      startYear: [null, [Validators.required, Validators.min(1900), Validators.max(2200)]],
      releaseYear: [null, [Validators.required, Validators.min(1900), Validators.max(2200)]],
      openedEarlyFrom: [''],
      reason: [''],
    });
  }

  /* ------------------------------ Options ------------------------------ */

  get lockablePrizes(): Prize[] {
    return this.prizes.filter((prize) => !isScientificPublishingPrize(prize));
  }

  get filterSectors(): Category[] {
    if (!this.prizeFilter) return this.categories;
    return this.categories.filter((c) => this.typeIdOf(c) === this.prizeFilter);
  }

  get formSectors(): Category[] {
    const prizeId = this.lockForm.get('prize')?.value;
    if (!prizeId) return this.categories;
    return this.categories.filter((c) => this.typeIdOf(c) === prizeId);
  }

  typeIdOf(category: Category): string {
    const type: unknown = category.type;
    if (typeof type === 'string') return type;
    if (type && typeof type === 'object') {
      return String((type as Prize)._id || '');
    }
    return '';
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

  /* ------------------------------- Data -------------------------------- */

  loadLocks(): void {
    this.isLoading = true;
    this.exceptionsService
      .getLocks({
        search: this.searchTerm.trim() || undefined,
        prize: this.prizeFilter || undefined,
        sector: this.sectorFilter || undefined,
      })
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          this.locks = res.data || [];
          this.isLoading = false;
        },
        error: (err) => {
          this.isLoading = false;
          this.notificationService.showError(err, getComponentErrorMessage(err, 'تحميل الأقفال'));
        },
      });
  }

  loadHistory(): void {
    this.exceptionsService
      .getRecentHistory('lock', 50)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => (this.historyRows = res.data || []),
        error: () => {},
      });
  }

  refreshAll(): void {
    this.loadLocks();
    this.loadHistory();
  }

  onSearchInput(event: Event): void {
    this.searchTerm = (event.target as HTMLInputElement).value;
    if (this.searchTimer) clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => this.loadLocks(), 350);
  }

  onPrizeFilterChange(): void {
    this.sectorFilter = '';
    this.loadLocks();
  }

  clearFilters(): void {
    this.searchTerm = '';
    this.prizeFilter = '';
    this.sectorFilter = '';
    this.loadLocks();
  }

  get hasFilters(): boolean {
    return !!this.searchTerm || !!this.prizeFilter || !!this.sectorFilter;
  }

  formatOpenedEarly(lock: ExceptionLock): string {
    if (!lock.openedEarlyFrom) return '—';
    const date = new Date(lock.openedEarlyFrom);
    return Number.isNaN(date.getTime())
      ? '—'
      : date.toLocaleDateString('ar-EG', { year: 'numeric', month: '2-digit', day: '2-digit' });
  }

  /* ------------------------------- Modal ------------------------------- */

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

  onFormPrizeChange(): void {
    this.lockForm.get('sector')?.setValue('');
  }

  saveLock(): void {
    if (this.lockForm.invalid) {
      this.lockForm.markAllAsTouched();
      return;
    }
    const value = this.lockForm.value;
    const payload: ExceptionLockPayload = {
      applicant: value.applicant,
      prize: value.prize,
      sector: value.sector,
      startYear: Number(value.startYear),
      releaseYear: Number(value.releaseYear),
      openedEarlyFrom: value.openedEarlyFrom ? new Date(value.openedEarlyFrom).toISOString() : null,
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
        this.refreshAll();
      },
      error: (err) => {
        this.isSaving = false;
        this.notificationService.showError(err, getComponentErrorMessage(err, 'حفظ القفل'));
      },
    });
  }

  /* ------------------------------ Delete ------------------------------- */

  confirmDelete(lock: ExceptionLock): void {
    this.lockToDelete = lock;
    this.showDeleteConfirm = true;
  }

  cancelDelete(): void {
    this.showDeleteConfirm = false;
    this.lockToDelete = null;
  }

  deleteLock(): void {
    if (!this.lockToDelete) return;
    this.isSaving = true;
    this.exceptionsService
      .deleteLock(this.lockToDelete._id)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: () => {
          this.isSaving = false;
          this.cancelDelete();
          this.notificationService.showSuccess('تم حذف القفل');
          this.refreshAll();
        },
        error: (err) => {
          this.isSaving = false;
          this.notificationService.showError(err, getComponentErrorMessage(err, 'حذف القفل'));
        },
      });
  }

  /* ------------------------------ Restore ------------------------------ */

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

  trackByLockId(_index: number, lock: ExceptionLock): string {
    return lock._id;
  }
}
