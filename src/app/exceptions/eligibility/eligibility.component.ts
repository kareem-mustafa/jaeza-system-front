import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { FormBuilder, FormControl, FormGroup, Validators } from '@angular/forms';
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
  EligibilityPayload,
  EligibilityRecord,
} from '../../core/models/exceptions';
import { getComponentErrorMessage } from '../../core/utils/error-presentation';
import { SearchableSelectOption } from '../../shared/ui/searchable-select/searchable-select.component';
import { formatDdMmYyyy } from '../../core/utils/date-input';
import { ExcStatCard } from '../shared/exc-stat-cards.component';
import { AuditMovementChange, groupAuditRows } from '../shared/audit-field-labels';

@Component({
  selector: 'app-eligibility',
  templateUrl: './eligibility.component.html',
  styleUrls: ['./eligibility.component.css', '../shared/exceptions-shared.css'],
})
export class EligibilityComponent implements OnInit, OnDestroy {
  records: EligibilityRecord[] = [];
  prizes: Prize[] = [];
  categories: Category[] = [];
  applicants: User[] = [];

  isLoading = false;
  isSaving = false;
  loadError = false;

  readonly pageSize = 4;
  page = 1;
  total = 0;
  pages = 1;

  applicantFilters: string[] = [];
  prizeFilters: string[] = [];
  sectorFilters: string[] = [];
  activeFilters: string[] = [];
  yearFilters: string[] = [];
  lastYearFilters: string[] = [];

  countsCards: ExcStatCard[] = [];
  private statsAll: EligibilityRecord[] = [];

  readonly activeSelectOptions: SearchableSelectOption[] = [
    { value: 'true', label: 'نشط' },
    { value: 'false', label: 'غير نشط' },
  ];

  showModal = false;
  modalMode: 'add' | 'edit' | 'deactivate' = 'add';
  editingRecord: EligibilityRecord | null = null;
  eligibilityForm!: FormGroup;
  readonly deactivateReasonControl = new FormControl<string>('');

  historyVisible = false;
  historyLoading = false;
  historyTitle = '';
  historyMeta = '';
  historyBadge = '';
  historyMovements: AuditMovement[] = [];
  historyDetails: { label: string; value: string }[] = [];
  historyRecordId = '';

  restoreChange: AuditMovementChange | null = null;
  showRestoreConfirm = false;
  busyRestoreId: string | null = null;

  showReactivateConfirm = false;
  reactivatingRecord: EligibilityRecord | null = null;
  busyReactivate = false;

  private readonly notificationService = inject(NotificationService);
  private destroy$ = new Subject<void>();

  constructor(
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
    this.loadRecords();
    this.loadStats();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private initForm(): void {
    this.eligibilityForm = this.fb.group({
      applicant: ['', [Validators.required]],
      prize: ['', [Validators.required]],
      sector: ['', [Validators.required]],
      nextEligibleYear: [null, [Validators.required, Validators.min(1900), Validators.max(2200)]],
      lastParticipationYear: [null, [Validators.min(1900), Validators.max(2200)]],
      reason: [''],
    });
  }

  /* ------------------------------ Options ------------------------------ */

  get blockablePrizes(): Prize[] {
    return this.prizes.filter((prize) => !isScientificPublishingPrize(prize));
  }

  get filterSectors(): Category[] {
    if (this.prizeFilters.length !== 1) return this.categories;
    return this.categories.filter((c) => this.typeIdOf(c) === this.prizeFilters[0]);
  }

  get prizeOptions(): SearchableSelectOption[] {
    return this.blockablePrizes.map((prize) => ({ value: prize._id, label: prize.title }));
  }

  get sectorOptions(): SearchableSelectOption[] {
    return this.filterSectors.map((sector) => ({ value: sector._id, label: sector.title }));
  }

  get yearOptions(): SearchableSelectOption[] {
    const years = [...new Set(this.statsAll.map((r) => r.nextEligibleYear).filter(Boolean))].sort(
      (a, b) => a - b,
    );
    return years.map((year) => ({ value: String(year), label: String(year) }));
  }

  get lastYearOptions(): SearchableSelectOption[] {
    const years = [
      ...new Set(
        this.statsAll
          .map((r) => r.lastParticipationYear)
          .filter((y): y is number => y !== null && y !== undefined),
      ),
    ].sort((a, b) => a - b);
    return years.map((year) => ({ value: String(year), label: String(year) }));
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
    const prizeId = this.eligibilityForm.get('prize')?.value;
    if (!prizeId) return this.categories;
    return this.categories.filter((c) => this.typeIdOf(c) === prizeId);
  }

  get formPrizeOptions(): SearchableSelectOption[] {
    return this.blockablePrizes.map((prize) => ({ value: prize._id, label: prize.title }));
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

  get applicantOptions(): SearchableSelectOption[] {
    return this.applicants.map((user) => ({
      value: user.id,
      label: [user.fullName, user.email].filter(Boolean).join(' — '),
    }));
  }

  get hasFilters(): boolean {
    return (
      this.applicantFilters.length > 0 ||
      this.prizeFilters.length > 0 ||
      this.sectorFilters.length > 0 ||
      this.activeFilters.length > 0 ||
      this.yearFilters.length > 0 ||
      this.lastYearFilters.length > 0
    );
  }

  get reasonLength(): number {
    const value = this.eligibilityForm?.get('reason')?.value;
    return typeof value === 'string' ? value.length : 0;
  }

  get rangeLabel(): string {
    if (this.total === 0) return 'عرض 0 من 0';
    const from = (this.page - 1) * this.pageSize + 1;
    const to = Math.min(this.page * this.pageSize, this.total);
    return `عرض ${from} - ${to} من ${this.total}`;
  }

  /* --------------------------- Single-select (modal) --------------------------- */

  private singleValue(control: string): string[] {
    const value = this.eligibilityForm.get(control)?.value;
    return value === null || value === undefined || value === '' ? [] : [String(value)];
  }

  get applicantSelected(): string[] { return this.singleValue('applicant'); }
  get prizeSelected(): string[] { return this.singleValue('prize'); }
  get sectorSelected(): string[] { return this.singleValue('sector'); }

  onApplicantChange(values: string[]): void {
    this.eligibilityForm.get('applicant')?.setValue(values[values.length - 1] || '');
  }

  onPrizeChange(values: string[]): void {
    this.eligibilityForm.get('prize')?.setValue(values[values.length - 1] || '');
    this.eligibilityForm.get('sector')?.setValue('');
  }

  onSectorChange(values: string[]): void {
    this.eligibilityForm.get('sector')?.setValue(values[values.length - 1] || '');
  }

  /* ------------------------------ Row helpers ------------------------------ */

  applicantInitial(record: EligibilityRecord): string {
    return (record.userId?.fullName || '؟').trim().charAt(0) || '؟';
  }

  isExpired(record: EligibilityRecord): boolean {
    const currentYear = new Date().getFullYear();
    return record.active && record.nextEligibleYear <= currentYear;
  }

  private yearWord(count: number, kind: 'year' | 'month'): string {
    if (kind === 'year') {
      if (count === 1) return 'سنة';
      if (count === 2) return 'سنتين';
      return 'سنين';
    }
    if (count === 1) return 'شهر';
    if (count === 2) return 'شهرين';
    return 'شهور';
  }

  private yearCountLabel(count: number, kind: 'year' | 'month'): string {
    if (count === 1 || count === 2) return this.yearWord(count, kind);
    return `${count} ${this.yearWord(count, kind)}`;
  }

  /** المتبقي على الإفراج: من السنة الحالية حتى 1 يناير سنة الإفراج (بالسنين والشهور). */
  remainingLabel(record: EligibilityRecord): string {
    const now = new Date();
    const target = new Date(record.nextEligibleYear, 0, 1);
    if (target.getTime() <= now.getTime()) return 'لا انتظار';
    let months = (record.nextEligibleYear - now.getFullYear()) * 12 - now.getMonth();
    if (months <= 0) return 'لا انتظار';
    const years = Math.floor(months / 12);
    months = months % 12;
    const parts: string[] = [];
    if (years > 0) parts.push(this.yearCountLabel(years, 'year'));
    if (months > 0) parts.push(this.yearCountLabel(months, 'month'));
    return parts.length ? parts.join(' و') : 'لا انتظار';
  }

  untilLabel(record: EligibilityRecord): string {
    const now = new Date();
    const target = new Date(record.nextEligibleYear, 0, 1);
    if (target.getTime() <= now.getTime()) return '';
    const day = String(target.getDate()).padStart(2, '0');
    const month = String(target.getMonth() + 1).padStart(2, '0');
    return `حتى ${day}/${month}/${record.nextEligibleYear}`;
  }

  formatDate(value: string | null | undefined): string {
    return formatDdMmYyyy(value);
  }

  /* --------------------------------- Data --------------------------------- */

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

  /** كروت الإحصاء الأربعة من نفس قائمة المستندات (active=all) — أرقام حقيقية. */
  private loadStats(): void {
    this.exceptionsService
      .listEligibility({ active: 'all', page: 1, limit: 1000 })
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          this.statsAll = res.data || [];
          this.buildCountsCards();
        },
        error: () => {},
      });
  }

  private buildCountsCards(): void {
    const currentYear = new Date().getFullYear();
    const total = this.statsAll.length;
    const active = this.statsAll.filter((r) => r.active).length;
    const inactive = total - active;
    const expired = this.statsAll.filter(
      (r) => r.active && r.nextEligibleYear <= currentYear,
    ).length;
    this.countsCards = [
      { label: 'إجمالي المستندات', value: total, icon: 'fa-clipboard-list', unit: 'مستند', foot: 'تقييد مسجّل' },
      { label: 'نشطة', value: active, icon: 'fa-lock', unit: 'مستند', foot: 'يقيّد التقديم' },
      { label: 'غير نشطة', value: inactive, icon: 'fa-lock-open', unit: 'مستند', foot: 'مفيش تقييد' },
      { label: 'منتهية', value: expired, icon: 'fa-hourglass-end', unit: 'مستند', foot: 'عدّت سنتها' },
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
    params['active'] = this.activeFilters.length ? this.activeFilters[0] : 'all';
    if (this.yearFilters.length) params['year'] = this.yearFilters[0];
    if (this.lastYearFilters.length) params['lastParticipationYear'] = this.lastYearFilters[0];
    return params;
  }

  loadRecords(): void {
    this.isLoading = true;
    this.loadError = false;
    this.exceptionsService
      .listEligibility(this.buildParams())
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          this.records = res.data || [];
          this.total = res.total ?? this.records.length;
          this.pages = res.pages ?? 1;
          this.page = res.page ?? this.page;
          this.isLoading = false;
        },
        error: (err) => {
          this.isLoading = false;
          this.loadError = true;
          this.notificationService.showError(err, getComponentErrorMessage(err, 'تحميل مستندات الأهلية'));
        },
      });
  }

  retryLoad(): void {
    this.loadRecords();
    this.loadStats();
  }

  reloadFromFirstPage(): void {
    this.page = 1;
    this.loadRecords();
  }

  onPageChange(page: number): void {
    this.page = page;
    this.loadRecords();
  }

  private singleOf(values: string[]): string[] {
    return values.length ? [values[values.length - 1]] : [];
  }

  onApplicantFilterChange(values: string[]): void {
    this.applicantFilters = this.singleOf(values);
    this.reloadFromFirstPage();
  }

  onPrizeFilterChange(values: string[]): void {
    this.prizeFilters = this.singleOf(values);
    const allowed = new Set(this.sectorOptions.map((o) => o.value));
    this.sectorFilters = this.sectorFilters.filter((v) => allowed.has(v));
    this.reloadFromFirstPage();
  }

  onSectorFilterChange(values: string[]): void {
    this.sectorFilters = this.singleOf(values);
    this.reloadFromFirstPage();
  }

  onActiveFilterChange(values: string[]): void {
    this.activeFilters = this.singleOf(values);
    this.reloadFromFirstPage();
  }

  onYearFilterChange(values: string[]): void {
    this.yearFilters = this.singleOf(values);
    this.reloadFromFirstPage();
  }

  onLastYearFilterChange(values: string[]): void {
    this.lastYearFilters = this.singleOf(values);
    this.reloadFromFirstPage();
  }

  clearFilters(): void {
    this.applicantFilters = [];
    this.prizeFilters = [];
    this.sectorFilters = [];
    this.activeFilters = [];
    this.yearFilters = [];
    this.lastYearFilters = [];
    this.reloadFromFirstPage();
  }

  /* --------------------------------- History --------------------------------- */

  openHistory(record: EligibilityRecord): void {
    this.historyRecordId = record._id;
    this.historyTitle = `سجل التغييرات — ${record.userId?.fullName || 'متقدم'}`;
    this.historyMeta = [record.prizeId?.title, record.sectorId?.title]
      .filter(Boolean)
      .join(' · ');
    this.historyMeta = this.historyMeta
      ? `${this.historyMeta} — الحركات من auditlogs`
      : 'الحركات من auditlogs';
    this.historyBadge = '';
    this.historyDetails = [
      { label: 'الجائزة', value: record.prizeId?.title || '—' },
      { label: 'القطاع', value: record.sectorId?.title || '—' },
      {
        label: 'سنة آخر مشاركة',
        value: record.lastParticipationYear != null ? String(record.lastParticipationYear) : '—',
      },
      { label: 'سنة الإفراج', value: String(record.nextEligibleYear) },
      {
        label: 'المتبقي',
        value: this.untilLabel(record)
          ? `${this.remainingLabel(record)} (${this.untilLabel(record)})`
          : this.remainingLabel(record),
      },
      { label: 'الحالة', value: record.active ? 'نشط' : 'غير نشط' },
      { label: 'سبب التقييد', value: record.reason || '—' },
    ];
    this.historyMovements = [];
    this.historyVisible = true;
    this.historyLoading = true;
    this.exceptionsService
      .getHistory('eligibility', record._id)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          this.historyLoading = false;
          this.historyMovements = res.movements?.length
            ? (res.movements as unknown as AuditMovement[])
            : groupAuditRows(res.data || []);
          this.historyBadge = `${this.historyMovements.length} حركات`;
        },
        error: (err) => {
          this.historyLoading = false;
          this.notificationService.showError(err, getComponentErrorMessage(err, 'تحميل السجل'));
        },
      });
  }

  closeHistory(): void {
    this.historyVisible = false;
  }

  /* --------------------------------- Modal --------------------------------- */

  openAddModal(): void {
    this.modalMode = 'add';
    this.editingRecord = null;
    this.eligibilityForm.reset({
      applicant: '',
      prize: '',
      sector: '',
      nextEligibleYear: null,
      lastParticipationYear: null,
      reason: '',
    });
    this.showModal = true;
  }

  openEditModal(record: EligibilityRecord): void {
    this.modalMode = 'edit';
    this.editingRecord = record;
    this.eligibilityForm.patchValue({
      applicant: record.userId?._id || '',
      prize: record.prizeId?._id || '',
      sector: record.sectorId?._id || '',
      nextEligibleYear: record.nextEligibleYear,
      lastParticipationYear: record.lastParticipationYear,
      reason: record.reason || '',
    });
    this.showModal = true;
  }

  openDeactivateModal(record: EligibilityRecord): void {
    this.modalMode = 'deactivate';
    this.editingRecord = record;
    this.deactivateReasonControl.setValue('');
    this.showModal = true;
  }

  onRowClick(record: EligibilityRecord, event: MouseEvent): void {
    if ((event.target as HTMLElement).closest('button')) return;
    this.openHistory(record);
  }

  closeModal(): void {
    this.showModal = false;
    this.editingRecord = null;
  }

  get scopeHint(): string {
    if (this.modalMode !== 'add') return '';
    const prizeId = this.eligibilityForm.get('prize')?.value;
    const sectorId = this.eligibilityForm.get('sector')?.value;
    if (!prizeId || !sectorId) return '';
    const prize = this.blockablePrizes.find((p) => p._id === prizeId);
    const sector = this.categories.find((c) => c._id === sectorId);
    if (!prize || !sector) return '';
    return `التقييد بيخص «${prize.title} — ${sector.title}» بس، وباقي القطاعات مش مشمولة.`;
  }

  saveRecord(): void {
    if (this.eligibilityForm.invalid) {
      this.eligibilityForm.markAllAsTouched();
      return;
    }
    const value = this.eligibilityForm.value;
    const reason = typeof value.reason === 'string' && value.reason.trim() ? value.reason.trim() : null;
    this.isSaving = true;

    if (this.modalMode === 'add') {
      const payload: EligibilityPayload = {
        userId: value.applicant,
        prizeId: value.prize,
        sectorId: value.sector,
        nextEligibleYear: Number(value.nextEligibleYear),
        lastParticipationYear:
          value.lastParticipationYear === null || value.lastParticipationYear === undefined
            ? null
            : Number(value.lastParticipationYear),
        reason,
      };
      this.exceptionsService
        .createEligibility(payload)
        .pipe(takeUntil(this.destroy$))
        .subscribe({
          next: () => {
            this.isSaving = false;
            this.closeModal();
            this.notificationService.showSuccess('تم حفظ التقييد بنجاح');
            this.loadStats();
            this.loadRecords();
          },
          error: (err) => {
            this.isSaving = false;
            this.notificationService.showError(err, getComponentErrorMessage(err, 'حفظ التقييد'));
          },
        });
      return;
    }

    if (!this.editingRecord) {
      this.isSaving = false;
      return;
    }
    this.exceptionsService
      .updateEligibility(this.editingRecord._id, {
        prizeId: value.prize,
        sectorId: value.sector,
        nextEligibleYear: Number(value.nextEligibleYear),
        lastParticipationYear:
          value.lastParticipationYear === null || value.lastParticipationYear === undefined
            ? null
            : Number(value.lastParticipationYear),
        reason,
      })
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: () => {
          this.isSaving = false;
          this.closeModal();
          this.notificationService.showSuccess('تم حفظ التعديلات بنجاح');
          this.loadStats();
          this.loadRecords();
        },
        error: (err) => {
          this.isSaving = false;
          this.notificationService.showError(err, getComponentErrorMessage(err, 'حفظ التعديلات'));
        },
      });
  }

  confirmDeactivate(): void {
    const record = this.editingRecord;
    if (!record || this.isSaving) return;
    const reason = this.deactivateReasonControl.value?.trim() || null;
    this.isSaving = true;
    this.exceptionsService
      .setEligibilityActive(record._id, false, reason)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: () => {
          this.isSaving = false;
          this.closeModal();
          this.notificationService.showSuccess('تم رفع التقييد');
          this.loadStats();
          this.loadRecords();
        },
        error: (err) => {
          this.isSaving = false;
          this.notificationService.showError(err, getComponentErrorMessage(err, 'رفع التقييد'));
        },
      });
  }

  openReactivateConfirm(record: EligibilityRecord): void {
    this.reactivatingRecord = record;
    this.showReactivateConfirm = true;
  }

  cancelReactivate(): void {
    this.showReactivateConfirm = false;
    this.reactivatingRecord = null;
  }

  confirmReactivate(): void {
    const record = this.reactivatingRecord;
    if (!record) return;
    this.busyReactivate = true;
    this.exceptionsService
      .setEligibilityActive(record._id, true)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: () => {
          this.busyReactivate = false;
          this.cancelReactivate();
          this.notificationService.showSuccess('تمت إعادة التقييد');
          this.loadStats();
          this.loadRecords();
        },
        error: (err) => {
          this.busyReactivate = false;
          this.cancelReactivate();
          this.notificationService.showError(err, getComponentErrorMessage(err, 'إعادة التقييد'));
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
          this.loadStats();
          this.loadRecords();
          if (this.historyRecordId) {
            const record = this.records.find((r) => r._id === this.historyRecordId);
            if (record) this.openHistory(record);
          }
        },
        error: (err) => {
          this.busyRestoreId = null;
          this.cancelRestore();
          this.notificationService.showError(err, getComponentErrorMessage(err, 'استرجاع القيمة'));
        },
      });
  }

  trackByRecordId(_index: number, record: EligibilityRecord): string {
    return record._id;
  }
}
