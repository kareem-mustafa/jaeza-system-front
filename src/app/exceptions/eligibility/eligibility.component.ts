import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { FormBuilder, FormControl, FormGroup, Validators } from '@angular/forms';
import { forkJoin, Subject, takeUntil } from 'rxjs';
import { ExceptionsService } from '../../core/services/exceptions.service';
import { AuthService } from '../../core/services/auth.service';
import { PrizeService } from '../../core/services/prize.service';
import { CategoryService } from '../../core/services/category.service';
import { NotificationService } from '../../core/services/notification.service';
import { Prize, isScientificPublishingPrize } from '../../core/models/prize';
import { Category } from '../../core/models/category';
import { User } from '../../core/models/auth';
import { ParticipationRecord } from '../../core/services/eligibility.service';
import {
  APPLICATION_STATUS_LABELS,
  ApplicationStatus,
} from '../../core/models/scientificPublishingFiles';
import {
  AuditMovement,
  EligibilityPayload,
  EligibilityRecord,
  ExceptionsCounts,
} from '../../core/models/exceptions';
import { loadAllUsers, settled } from '../shared/exc-data-load';
import { getComponentErrorMessage } from '../../core/utils/error-presentation';
import { SearchableSelectOption } from '../../shared/ui/searchable-select/searchable-select.component';
import { formatDdMmYyyy } from '../../core/utils/date-input';
import { ExcStatCard } from '../shared/exc-stat-cards.component';
import { AuditMovementChange, groupAuditRows } from '../shared/audit-field-labels';

/**
 * قيم تعديل مشاركة واحدة داخل مودال المشاركات — الحقول القابلة للتعديل الاستثنائي بس.
 * البيانات المرجعية الثابتة (المتقدم/الطلب/الجائزة الفرعية) مش هنا: عرض مُجمّع بس.
 */
export interface ParticipationEdit {
  prizeId: string;
  sectorId: string;
  submissionYear: string;
  submittedAt: string;
  applicationStatus: string;
  source: string;
  note: string;
  reason: string;
}

@Component({
  selector: 'app-eligibility',
  templateUrl: './eligibility.component.html',
  styleUrls: ['./eligibility.component.css'],
})
export class EligibilityComponent implements OnInit, OnDestroy {
  records: EligibilityRecord[] = [];
  prizes: Prize[] = [];
  categories: Category[] = [];
  applicants: User[] = [];

  isLoading = false;
  isSaving = false;
  loadError = false;

  readonly pageSize = 10;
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
  /** سنوات متميزة من رد الأعداد — خيارات فلاتر السنة دون جلب كل القائمة. */
  nextEligibleYears: number[] = [];
  lastParticipationYears: number[] = [];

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

  // مشاركات سجل الأهلية (عرض/تعديل يدوي)
  participationsVisible = false;
  participationsRecord: EligibilityRecord | null = null;
  participationEdits: Record<string, ParticipationEdit> = {};
  /** لقطة القيم الأصلية لكل مشاركة — لحساب «فيه تعديلات؟» قبل الحفظ. */
  participationOriginals: Record<string, ParticipationEdit> = {};
  savingParticipationId: string | null = null;

  readonly participationSourceOptions: SearchableSelectOption[] = [
    { value: 'submission', label: 'تقديم مباشر' },
    { value: 'backfill', label: 'ترحيل بيانات قديمة' },
  ];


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
    this.loadInitial();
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
      active: ['true'],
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
    return [...this.nextEligibleYears]
      .sort((a, b) => a - b)
      .map((year) => ({ value: String(year), label: String(year) }));
  }

  get lastYearOptions(): SearchableSelectOption[] {
    return [...this.lastParticipationYears]
      .sort((a, b) => a - b)
      .map((year) => ({ value: String(year), label: String(year) }));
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
  get activeSelected(): string[] { return this.singleValue('active'); }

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

  onActiveChange(values: string[]): void {
    this.eligibilityForm.get('active')?.setValue(values[values.length - 1] || 'true');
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

  /**
   * التحميل الأولي كتلة واحدة: القائمة + الأعداد + الجوائز + القطاعات + المتقدمون
   * بالتوازي، ولا يُرفع مؤشر التحميل ولا تُعرض أي بيانات إلا بعد اكتمالها كلها —
   * فلا جدول بلا عناوين ولا كروت أصفار. (كانت خمسة اشتراكات منفصلة، والإحصاء
   * يجلب القائمة كاملة limit=1000، والمتقدمون متسلسلين صفحةً صفحة.)
   */
  private loadInitial(): void {
    this.isLoading = true;
    this.loadError = false;
    forkJoin({
      records: settled(this.exceptionsService.listEligibility(this.buildParams()), null),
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
          if (bundle.records) {
            this.records = bundle.records.data || [];
            this.total = bundle.records.total ?? this.records.length;
            this.pages = bundle.records.pages ?? 1;
            this.page = bundle.records.page ?? this.page;
          } else {
            this.loadError = true;
            this.notificationService.showError(null, 'تحميل مستندات الأهلية');
          }
          this.isLoading = false;
        },
        error: (err) => {
          this.isLoading = false;
          this.loadError = true;
          this.notificationService.showError(err, getComponentErrorMessage(err, 'تحميل مستندات الأهلية'));
        },
      });
  }

  /** تحديث القائمة + الأعداد معًا بعد أي تعديل — تُعرض النتيجة كاملة دفعة واحدة. */
  private reloadData(): void {
    this.isLoading = true;
    this.loadError = false;
    forkJoin({
      records: this.exceptionsService.listEligibility(this.buildParams()),
      counts: settled(this.exceptionsService.getCounts(), null),
    })
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (bundle) => {
          this.records = bundle.records.data || [];
          this.total = bundle.records.total ?? this.records.length;
          this.pages = bundle.records.pages ?? 1;
          this.page = bundle.records.page ?? this.page;
          this.applyCounts(bundle.counts?.data);
          this.isLoading = false;
        },
        error: (err) => {
          this.isLoading = false;
          this.loadError = true;
          this.notificationService.showError(err, getComponentErrorMessage(err, 'تحميل مستندات الأهلية'));
        },
      });
  }

  /** كروت الإحصاء الأربعة وسنوات الفلاتر من رد الأعداد (بلا جلب قائمة إضافي). */
  private applyCounts(counts: ExceptionsCounts | null | undefined): void {
    if (!counts) return;
    const eligibility = counts.byState?.eligibility;
    const total = eligibility?.total ?? counts.eligibility ?? 0;
    const active = eligibility?.active ?? 0;
    const inactive = eligibility?.inactive ?? Math.max(0, total - active);
    const expired = eligibility?.expired ?? 0;
    this.countsCards = [
      { label: 'إجمالي المستندات', value: total, icon: 'fa-clipboard-list', unit: 'مستند', foot: 'تقييد مسجّل' },
      { label: 'نشطة', value: active, icon: 'fa-lock', unit: 'مستند', foot: 'يقيّد التقديم' },
      { label: 'غير نشطة', value: inactive, icon: 'fa-lock-open', unit: 'مستند', foot: 'مفيش تقييد' },
      { label: 'منتهية', value: expired, icon: 'fa-hourglass-end', unit: 'مستند', foot: 'عدّت سنتها' },
    ];
    if (counts.eligibilityYears) {
      this.nextEligibleYears = counts.eligibilityYears.nextEligibleYears || [];
      this.lastParticipationYears = counts.eligibilityYears.lastParticipationYears || [];
    }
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
    this.reloadData();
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

  /* --------------------------------- Participations --------------------------------- */

  private buildParticipationEdit(p: ParticipationRecord, reason = ''): ParticipationEdit {
    return {
      prizeId: p.prizeId ? String(p.prizeId) : '',
      sectorId: p.sectorId ? String(p.sectorId) : '',
      submissionYear: p.submissionYear != null ? String(p.submissionYear) : '',
      submittedAt: this.toDateTimeLocal(p.submittedAt),
      applicationStatus: p.applicationStatus || '',
      source: p.source || 'submission',
      note: p.note || '',
      reason,
    };
  }

  private resetParticipationEdits(record: EligibilityRecord, keepReasons = false): void {
    const prevEdits = this.participationEdits;
    this.participationEdits = {};
    this.participationOriginals = {};
    for (const p of record.participations || []) {
      const id = String(p._id || '');
      if (!id) continue;
      const reason = keepReasons ? prevEdits[id]?.reason || '' : '';
      const edit = this.buildParticipationEdit(p, reason);
      this.participationEdits[id] = edit;
      this.participationOriginals[id] = { ...edit, reason: '' };
    }
  }

  openParticipations(record: EligibilityRecord): void {
    this.participationsRecord = record;
    this.participationsVisible = true;
    this.resetParticipationEdits(record);
  }

  closeParticipations(): void {
    this.participationsVisible = false;
    this.participationsRecord = null;
    this.participationEdits = {};
    this.participationOriginals = {};
    this.savingParticipationId = null;
  }

  participationEdit(id: string | null | undefined): ParticipationEdit | undefined {
    return this.participationEdits[String(id || '')];
  }

  /** هل اتعدّل حاجة في المشاركة دي عمّا اتفتحت بيه؟ (سبب التعديل وحده لا يُحسب تعديلًا) */
  participationDirty(id: string | null | undefined): boolean {
    const key = String(id || '');
    const edit = this.participationEdits[key];
    const original = this.participationOriginals[key];
    if (!edit || !original) return false;
    return (
      edit.prizeId !== original.prizeId ||
      edit.sectorId !== original.sectorId ||
      edit.submissionYear !== original.submissionYear ||
      edit.submittedAt !== original.submittedAt ||
      edit.applicationStatus !== original.applicationStatus ||
      edit.source !== original.source ||
      edit.note !== original.note
    );
  }

  /** أول خطأ تحقق في المشاركة — null لو سليمة. بيظهر تحت الفورم وبيمنع الحفظ. */
  participationError(edit: ParticipationEdit | undefined): string | null {
    if (!edit) return null;
    const year = Number(edit.submissionYear);
    if (!edit.submissionYear || !Number.isInteger(year) || year < 1900 || year > 3000) {
      return 'سنة التقديم يجب أن تكون بين 1900 و3000';
    }
    if (!edit.submittedAt || Number.isNaN(new Date(edit.submittedAt).getTime())) {
      return 'تاريخ التقديم مطلوب وسليم';
    }
    if (!String(edit.applicationStatus || '').trim()) return 'حالة الطلب مطلوبة';
    if (!edit.source) return 'مصدر المشاركة مطلوب';
    return null;
  }

  participationStatusLabel(status: string | null | undefined): string {
    if (!status) return '—';
    return APPLICATION_STATUS_LABELS[status as ApplicationStatus] || status;
  }

  participationSourceLabel(source: string | null | undefined): string {
    return this.participationSourceOptions.find((o) => o.value === source)?.label || source || '—';
  }

  /* -------- خيارات الدروب داون الموحّدة للمشاركات (بالاسم المُجمّع بدل الـ id) -------- */

  private ensureOption(
    options: SearchableSelectOption[],
    value: string,
    label: string,
  ): SearchableSelectOption[] {
    if (!value || options.some((o) => o.value === value)) return options;
    return [{ value, label: label || 'محذوف / غير موجود في القائمة' }, ...options];
  }

  /** ليبل الجائزة الفرعية الثابتة للمشاركة من نسختها المُجمّعة (جائزة · قطاع · عنوان). */
  participationAwardLabel(p: ParticipationRecord): string {
    const label = [p.award?.prize?.title, p.award?.sector?.title, p.award?.title]
      .filter(Boolean)
      .join(' · ');
    return label || '—';
  }

  participationPrizeOptions(p: ParticipationRecord, pe: ParticipationEdit): SearchableSelectOption[] {
    const options = this.prizes.map((prize) => ({ value: prize._id, label: prize.title }));
    return this.ensureOption(options, pe.prizeId, p.prize?.title || '');
  }

  participationSectorOptions(p: ParticipationRecord, pe: ParticipationEdit): SearchableSelectOption[] {
    const filtered = pe.prizeId
      ? this.categories.filter((c) => this.typeIdOf(c) === pe.prizeId)
      : this.categories;
    const options = filtered.map((sector) => ({ value: sector._id, label: sector.title }));
    return this.ensureOption(options, pe.sectorId, p.sector?.title || '');
  }

  /** اقتراحات حالة الطلب: القيم المعتمدة معروضة بالعربي، والكتابة الحرة مفتوحة لأي قيمة تانية. */
  readonly participationStatusSuggestions: SearchableSelectOption[] = (
    Object.keys(APPLICATION_STATUS_LABELS) as ApplicationStatus[]
  ).map((key) => ({ value: key, label: APPLICATION_STATUS_LABELS[key] }));

  /* -------- تغييرات مفردة الاختيار (نفس نمط فورم التقييد الأساسي) -------- */

  private singleValueOf(pe: ParticipationEdit, key: keyof ParticipationEdit): string[] {
    const value = pe[key];
    return value ? [String(value)] : [];
  }

  participationSelected(pe: ParticipationEdit, key: keyof ParticipationEdit): string[] {
    return this.singleValueOf(pe, key);
  }

  onParticipationChange(pe: ParticipationEdit, key: keyof ParticipationEdit, values: string[]): void {
    pe[key] = values[values.length - 1] || '';
  }

  onParticipationPrizeChange(pe: ParticipationEdit, values: string[]): void {
    pe.prizeId = values[values.length - 1] || '';
    if (
      pe.sectorId &&
      pe.prizeId &&
      this.typeIdOfSector(pe.sectorId) !== pe.prizeId
    ) {
      pe.sectorId = '';
    }
  }

  private typeIdOfSector(sectorId: string): string {
    const sector = this.categories.find((c) => c._id === sectorId);
    return sector ? this.typeIdOf(sector) : '';
  }

  private toDateTimeLocal(value: string | null | undefined): string {
    if (!value) return '';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return '';
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  saveParticipation(p: ParticipationRecord): void {
    if (!this.participationsRecord?._id || !p?._id) return;
    const id = String(p._id);
    const edit = this.participationEdits[id];
    if (!edit) return;
    const error = this.participationError(edit);
    if (error) {
      if (this.participationDirty(id)) this.notificationService.showError(null, error);
      return;
    }
    this.savingParticipationId = id;
    this.exceptionsService
      .updateEligibilityParticipation(this.participationsRecord._id, id, {
        prizeId: edit.prizeId || null,
        sectorId: edit.sectorId || null,
        submissionYear: Number(edit.submissionYear),
        submittedAt: new Date(edit.submittedAt).toISOString(),
        applicationStatus: String(edit.applicationStatus).trim(),
        source: edit.source,
        note: edit.note?.trim() ? edit.note.trim() : null,
        reason: edit.reason?.trim() ? edit.reason.trim() : null,
      })
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          this.savingParticipationId = null;
          const updated = res.data;
          if (updated) {
            this.participationsRecord = updated;
            this.records = this.records.map((r) => (r._id === updated._id ? updated : r));
            this.resetParticipationEdits(updated, true);
          }
          this.notificationService.showSuccess(res.changes ? 'تم حفظ تعديل المشاركة' : 'لا توجد تغييرات');
          this.reloadData();
        },
        error: (err) => {
          this.savingParticipationId = null;
          this.notificationService.showError(err, getComponentErrorMessage(err, 'فشل حفظ تعديل المشاركة'));
        },
      });
  }

  participationPrizeTitle(id: string | null | undefined): string {
    if (!id) return '—';
    const p = this.prizes.find((x) => x._id === String(id));
    return p?.title || String(id);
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
        label: 'المشاركات',
        value: (record.participations || [])
          .map((p) => p.submissionYear)
          .filter((year) => year != null)
          .join('، ') || '—',
      },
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
      active: 'true',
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
      active: record.active === false ? 'false' : 'true',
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
            this.reloadData();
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
        active: value.active === true || value.active === 'true',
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
          this.reloadData();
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
          this.reloadData();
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
          this.reloadData();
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
          this.reloadData();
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

  trackByParticipationId(_index: number, p: ParticipationRecord): string {
    return String(p._id || _index);
  }
}
