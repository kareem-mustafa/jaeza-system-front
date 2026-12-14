import { Component, OnInit, OnDestroy, inject } from '@angular/core';
import {
  FormBuilder,
  FormGroup,
  AbstractControl,
  ValidationErrors,
  ValidatorFn
} from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { Subject, takeUntil, forkJoin } from 'rxjs';
import { AwardService } from '../../core/services/award.service';
import { CategoryService } from '../../core/services/category.service';
import { PrizeService } from '../../core/services/prize.service';
import { Award, AwardStatus, AWARD_STATUS_LIST, getAwardStatusLabel, getAwardStatusClass } from '../../core/models/award';
import { Category } from '../../core/models/category';
import { Prize } from '../../core/models/prize';
import { ConfirmationService } from '../../core/services/confirmation.service';
import { getComponentErrorMessage } from '../../core/utils/error-presentation';
import { toDateInputValue } from '../../core/utils/date-input';
import {
  getEffectiveAwardStatus,
  getEffectiveAwardStatusLabel,
  isAwardEffectivelyOpen,
} from '../../core/utils/award-status';
import { ServerFieldErrorState } from '../../core/utils/server-field-error-state';
import { FormRulesService, FormFieldError } from '../../core/services/form-rules.service';
import { FormValidationService } from '../../core/services/form-validation.service';
import { NotificationService } from '../../core/services/notification.service';
import {
  awardCategoryIdOf,
  awardCategoryTitleWithMap,
  awardTypeIdOf,
  awardTypeTitleWithMap,
  buildRefTitleMap,
} from '../../core/utils/award-scope';

interface PrizePageConfig {
  title: string;
  aliases: string[];
  fuzzyKeywords: string[];
}

/** الشكل المحفوظ في localStorage تحت المفتاح selected_sector. */
interface StoredSector {
  _id: string;
  title?: string;
  typeId?: string;
}

const SELECTED_SECTOR_KEY = 'selected_sector';

const PRIZE_CONFIGS: Record<string, PrizePageConfig> = {
  'scientific-publishing': {
    title: 'جائزة مساهمة تكليف النشر العلمى',
    aliases: [
      'جائزة مساهمة تكليف النشر العلمى',
      'جائزة مساهمة تكليف النشر العلمي',
      'مساهمة تكليف النشر العلمى',
      'مساهمة تكليف النشر العلمي'
    ],
    fuzzyKeywords: ['النشر العلم', 'مساهمة']
  },
  appreciation: {
    title: 'جائزة الجامعة التقديرية',
    aliases: ['جائزة الجامعة التقديرية', 'جائزة التقديرية', 'التقديرية'],
    fuzzyKeywords: ['تقديرية']
  },
  encouraging: {
    title: 'جائزة الجامعة التشجيعية',
    aliases: ['جائزة الجامعة التشجيعية', 'جائزة التشجيعية', 'التشجيعية'],
    fuzzyKeywords: ['تشجيعية']
  },
  superiority: {
    title: 'جائزة الجامعة للتفوق',
    aliases: [
      'جائزة الجامعة للتفوق',
      'جائزة التفوق',
      'التفوق',
      'جائزة الجامعة للتفوق العلمي'
    ],
    fuzzyKeywords: ['تفوق']
  }
};

const DEFAULT_PRIZE_TYPE = 'scientific-publishing';

@Component({
  selector: 'app-awards-management',
  templateUrl: './awards-management.component.html',
  styleUrls: ['./awards-management.component.css']
})
export class AwardsManagementComponent implements OnInit, OnDestroy {

  fixedPrize: Prize | null = null;
  private prizeType = DEFAULT_PRIZE_TYPE;

  private get prizeConfig(): PrizePageConfig {
    return PRIZE_CONFIGS[this.prizeType] || PRIZE_CONFIGS[DEFAULT_PRIZE_TYPE];
  }

  /** ✅ القطاع المختار (من localStorage فقط). '' = مفيش قطاع (النشر العلمي). */
  sectorId = '';
  sectorTitle = '';

  awards: Award[] = [];
  filteredAwards: Award[] = [];
  categories: Category[] = [];
  prizes: Prize[] = [];

  /** خرائط id → title للـ refs الخام (الباك ممكن يرجّع ObjectId string). */
  private prizeTitleById = new Map<string, string>();
  private categoryTitleById = new Map<string, string>();

  isLoading = false;
  isSaving = false;
  private readonly notificationService = inject(NotificationService);

  private _errorMessage = '';
  get errorMessage(): string {
    return this._errorMessage;
  }
  set errorMessage(value: string) {
    this._errorMessage = value;
    if (value) {
      this.notificationService.showError(value, value);
    }
  }

  private _modalErrorMessage = '';
  get modalErrorMessage(): string {
    return this._modalErrorMessage;
  }
  set modalErrorMessage(value: string) {
    this._modalErrorMessage = value;
    if (value) {
      this.notificationService.showError(value, value);
    }
  }

  private _successMessage = '';
  get successMessage(): string {
    return this._successMessage;
  }
  set successMessage(value: string) {
    this._successMessage = value;
    if (value) {
      this.notificationService.showSuccess(value);
    }
  }

  showModal = false;
  modalMode: 'add' | 'edit' | 'view' = 'add';
  editingAward: Award | null = null;
  viewingAward: Award | null = null;

  showDeleteConfirm = false;
  awardToDelete: Award | null = null;

  statusUpdatingIds = new Set<string>();

  awardForm!: FormGroup;

  readonly serverErrors = new ServerFieldErrorState();

  searchTerm = '';
  selectedStatus = '';

  page = 1;
  limit = 10;

  get statusList(): { value: AwardStatus; label: string }[] {
    if (this.prizeType === DEFAULT_PRIZE_TYPE) return AWARD_STATUS_LIST;
    return AWARD_STATUS_LIST.filter((s) => s.value !== 'grievance');
  }

  /** كارت «قيد تظلم» بيظهر بس للنشر العلمي — نفس قاعدة قائمة الحالات فوق. */
  get showGrievanceStat(): boolean {
    return this.prizeType === DEFAULT_PRIZE_TYPE;
  }

  private destroy$ = new Subject<void>();

  /** ملخص الأخطاء (للـapp-error-summary). */
  summaryErrors: FormFieldError[] = [];

  /** يركّز على حقل (من ملخص الأخطاء). */
  focusField(key: string): void {
    this.formValidation.focusControl(key);
  }

  constructor(
    private awardService: AwardService,
    private categoryService: CategoryService,
    private prizeService: PrizeService,
    private fb: FormBuilder,
    private confirmationService: ConfirmationService,
    private route: ActivatedRoute,
    private formRules: FormRulesService,
    private formValidation: FormValidationService
  ) {}

  ngOnInit(): void {
    this.prizeType =
      (this.route.snapshot.data?.['prizeType'] as string) ||
      DEFAULT_PRIZE_TYPE;

    this.initForm();
    this.loadInitialData();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
    this.statusUpdatingIds.clear();
  }

  private initForm(): void {
    this.awardForm = this.fb.group({
      // ✅ كل القيود من قواعد الباك (GET /api/config/form-rules)
      title: ['', this.formRules.validators('awardManagement', 'awardTitle')],
      description: ['', this.formRules.validators('awardManagement', 'description')],
      prize: ['', this.formRules.validators('awardManagement', 'prize')],
      category: [{ value: '', disabled: true }],
      startDate: ['', this.formRules.validators('awardManagement', 'startDate')],
      endDate: ['', this.formRules.validators('awardManagement', 'endDate')],
      status: ['draft', this.formRules.validators('awardManagement', 'awardStatus')],
    }, {
      validators: [this.dateRangeValidator()]
    });
  }

  /** اسم الـcontrol → مسار القاعدة في الباك. */
  private static readonly RULE_PATHS: Record<string, string> = {
    title: 'awardTitle',
    description: 'description',
    prize: 'prize',
    category: 'category',
    startDate: 'startDate',
    endDate: 'endDate',
    status: 'awardStatus',
  };

  private rulePath(field: string): string {
    return AwardsManagementComponent.RULE_PATHS[field] || field;
  }

  private dateRangeValidator(): ValidatorFn {
    return (group: AbstractControl): ValidationErrors | null => {
      const start = group.get('startDate')?.value;
      const end = group.get('endDate')?.value;
      if (!start || !end) return null;

      const startDate = new Date(start);
      const endDate = new Date(end);
      if (isNaN(startDate.getTime()) || isNaN(endDate.getTime())) return null;
      if (startDate >= endDate) return { dateRange: true };

      return null;
    };
  }

  get titleControl()       { return this.awardForm.get('title'); }
  get descriptionControl() { return this.awardForm.get('description'); }
  get prizeControl()       { return this.awardForm.get('prize'); }
  get categoryControl()    { return this.awardForm.get('category'); }
  get startDateControl()   { return this.awardForm.get('startDate'); }
  get endDateControl()     { return this.awardForm.get('endDate'); }
  get statusControl()      { return this.awardForm.get('status'); }

  /** هل النموذج في وضع القراءة فقط (عرض)؟ */
  get isFormReadonly(): boolean {
    return this.modalMode === 'view';
  }

  getFieldError(field: string): string | null {
    const serverError = this.serverErrors.message(field);
    if (serverError) return serverError;

    const control = this.awardForm.get(field);
    if (!control || !control.errors || !control.touched) return null;

    // ✅ كل الرسايل من الباك
    for (const errorKey of Object.keys(control.errors)) {
      const message = this.formRules.errorMessage(
        'awardManagement',
        this.rulePath(field),
        errorKey,
        control.errors[errorKey],
      );
      if (message) return message;
    }

    return null;
  }

  /** ✅ هينت الحقل من الباك. */
  fieldHint(field: string): string {
    return this.formRules.hint('awardManagement', this.rulePath(field));
  }

  hasFieldError(field: string): boolean {
    return !!this.getFieldError(field);
  }

  onFieldInput(field: string): void {
    this.serverErrors.clear(field);
  }

  get dateRangeError(): string | null {
    if (!this.awardForm.errors?.['dateRange']) return null;
    if (!this.endDateControl?.touched && !this.startDateControl?.touched) return null;
    return this.formRules.hint('awardManagement', 'endDate');
  }

  // ============================================================
  //  Sector (من localStorage فقط)
  // ============================================================

  private readStoredSector(): StoredSector | null {
    try {
      const raw = localStorage.getItem(SELECTED_SECTOR_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as StoredSector;
      return parsed?._id ? parsed : null;
    } catch {
      return null;
    }
  }

  /** بيحدد القطاع المختار (لو تابع للجائزة الحالية) بعد ما الجائزة تتلاقي. */
  private resolveSector(): void {
    const stored = this.readStoredSector();
    const belongsToPrize =
      !!stored && (!stored.typeId || stored.typeId === this.fixedPrize?._id);

    if (stored && belongsToPrize) {
      this.sectorId = stored._id;
      this.sectorTitle = this.categoryTitleById.get(stored._id) || stored.title || '';
    } else {
      this.sectorId = '';
      this.sectorTitle = '';
    }
  }

  /** جوائز الجائزة الحالية، ولو فيه قطاع مختار: جوائز القطاع ده بس. */
  private scopeAwards(all: Award[]): Award[] {
    if (!this.fixedPrize) return [];

    return all.filter((a) => {
      if (this.getTypeId(a) !== this.fixedPrize!._id) return false;
      if (this.sectorId && this.getCategoryId(a) !== this.sectorId) return false;
      return true;
    });
  }

  /** عمود الفئة يظهر بس لو مفيش قطاع محدد والجائزة ليها فئات. */
  get showCategoryColumn(): boolean {
    return this.hasCategories && !this.sectorId;
  }

  private loadInitialData(): void {
    this.isLoading = true;
    this.errorMessage = '';

    forkJoin({
      prizes:     this.prizeService.getPrizes(),
      categories: this.categoryService.getCategories(),
      awards:     this.awardService.getAwards()
    })
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: ({ prizes, categories, awards }) => {
          this.prizes     = prizes.data || [];
          this.categories = categories.data || [];
          this.prizeTitleById     = buildRefTitleMap(this.prizes);
          this.categoryTitleById  = buildRefTitleMap(this.categories);

          this.fixedPrize = this.findFixedPrize(this.prizes);

          if (!this.fixedPrize) {
            this.errorMessage = `لم يتم العثور على جائزة "${this.prizeConfig.title}" في النظام`;
            this.isLoading = false;
            return;
          }

          this.resolveSector();

          this.awards = this.scopeAwards(awards.data || []);

          this.prizeControl?.setValue(this.fixedPrize._id);
          this.applyFilters();
          this.isLoading = false;
        },
        error: (err) => {
          this.errorMessage = getComponentErrorMessage(err, 'فشل تحميل البيانات');
          this.isLoading = false;
        }
      });
  }

  private findFixedPrize(prizes: Prize[]): Prize | null {
    const cfg = this.prizeConfig;

    let found = prizes.find(p => (p.title || '').trim() === cfg.title);
    if (found) return found;

    found = prizes.find(p => cfg.aliases.includes((p.title || '').trim()));
    if (found) return found;

    found = prizes.find(p => {
      const t = p.title || '';
      return cfg.fuzzyKeywords.every(k => t.includes(k));
    });

    return found || null;
  }

  loadAwards(): void {
    this.isLoading = true;
    this.errorMessage = '';

    this.awardService.getAwards()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (response) => {
          this.awards = this.scopeAwards(response.data || []);
          this.applyFilters();
          this.isLoading = false;
        },
        error: (err) => {
          this.errorMessage = getComponentErrorMessage(err, 'فشل تحميل الجوائز الفرعية');
          this.isLoading = false;
        }
      });
  }

  private reloadAwardsSilently(): void {
    this.awardService.getAwards()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          this.awards = this.scopeAwards(res.data || []);
          this.applyFilters();
        }
      });
  }

  onSearchInput(event: Event): void {
    this.searchTerm = (event.target as HTMLInputElement).value;
    this.applyFilters();
  }

  onStatusFilterChange(status: string): void {
    this.selectedStatus = status;
    this.applyFilters();
  }

  clearFilters(): void {
    this.searchTerm = '';
    this.selectedStatus = '';
    this.applyFilters();
  }

  getStatusIcon(status: AwardStatus): string {
    switch (status) {
      case 'draft':       return 'fa-pen';
      case 'open':        return 'fa-lock-open';
      case 'grievance':   return 'fa-gavel';
      case 'closed':      return 'fa-lock';
      case 'finished':    return 'fa-circle-check';
      default:            return 'fa-circle';
    }
  }

  get hasActiveFilters(): boolean {
    return !!(this.searchTerm || this.selectedStatus);
  }

  private applyFilters(): void {
    const term = this.searchTerm.trim().toLowerCase();

    this.filteredAwards = this.awards.filter((award) => {
      if (this.selectedStatus && this.effectiveStatus(award) !== this.selectedStatus) return false;

      if (term) {
        const haystack = (award.title || '').toLowerCase();
        if (!haystack.includes(term)) return false;
      }

      return true;
    });

    this.page = 1;
  }

  get paginatedAwards(): Award[] {
    const start = (this.page - 1) * this.limit;
    return this.filteredAwards.slice(start, start + this.limit);
  }

  get totalPages(): number {
    return Math.max(1, Math.ceil(this.filteredAwards.length / this.limit));
  }

  goToPage(page: number): void {
    if (page < 1 || page > this.totalPages || page === this.page) return;
    this.page = page;
  }

  nextPage(): void { this.goToPage(this.page + 1); }
  prevPage(): void { this.goToPage(this.page - 1); }

  getTypeId(award: Award): string {
    return awardTypeIdOf(award);
  }

  getTypeTitle(award: Award): string {
    return awardTypeTitleWithMap(award, this.prizeTitleById) || '-';
  }

  getCategoryId(award: Award): string {
    return awardCategoryIdOf(award);
  }

  getCategoryTitle(award: Award): string {
    return awardCategoryTitleWithMap(award, this.categoryTitleById) || '-';
  }

  getStatusLabel(status: AwardStatus): string {
    return getAwardStatusLabel(status);
  }

  /** ✅ الحالة الفعلية المحسوبة من التواريخ (مصدر واحد لكل الشاشات). */
  effectiveStatus(award: Award | null | undefined): AwardStatus {
    return award ? getEffectiveAwardStatus(award) : 'draft';
  }

  /** ✅ نص/لون/أيقونة الحالة الفعلية. */
  effectiveStatusLabel(award: Award | null | undefined): string {
    return getEffectiveAwardStatusLabel(award);
  }

  effectiveStatusClass(award: Award | null | undefined): string {
    return getAwardStatusClass(this.effectiveStatus(award));
  }

  effectiveStatusIcon(award: Award | null | undefined): string {
    return this.getStatusIcon(this.effectiveStatus(award));
  }

  isEffectivelyOpen(award: Award | null | undefined): boolean {
    return isAwardEffectivelyOpen(award);
  }

  get availableCategories(): Category[] {
    if (!this.fixedPrize) return [];
    return this.categories.filter(
      (cat) => awardTypeIdOf(cat) === this.fixedPrize!._id
    );
  }

  get hasCategories(): boolean {
    return this.availableCategories.length > 0;
  }

  get statusCounts(): Record<AwardStatus, number> {
    const counts: Record<AwardStatus, number> = {
      draft: 0,
      open: 0,
      closed: 0,
      grievance: 0,
      finished: 0
    };

    this.awards.forEach(award => {
      const status = this.effectiveStatus(award);
      if (counts[status] !== undefined) {
        counts[status]++;
      }
    });

    return counts;
  }

  getStatusPercentage(status: AwardStatus): number {
    const total = this.awards.length;
    if (total === 0) return 0;
    return Math.round((this.statusCounts[status] / total) * 100);
  }

  isStatusUpdating(id: string): boolean {
    return this.statusUpdatingIds.has(id);
  }

  async onInlineStatusChange(award: Award, newStatus: string): Promise<void> {
    const status = newStatus as AwardStatus;

    if (!status || status === award.status) return;

    const label = this.getStatusLabel(status);

    const confirmed = await this.confirmationService.confirm(
      `تغيير حالة "${award.title}" إلى "${label}"؟`,
      {
        title: 'تأكيد تغيير الحالة',
        confirmText: 'تغيير الحالة',
        tone: 'warning',
      }
    );
    if (!confirmed) {
      this.reloadAwardsSilently();
      return;
    }

    this.statusUpdatingIds.add(award._id);
    this.errorMessage = '';

    this.awardService.updateAwardStatus(award._id, status)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          this.statusUpdatingIds.delete(award._id);

          const idx = this.awards.findIndex(a => a._id === award._id);
          if (idx !== -1 && res?.data) {
            this.awards[idx] = res.data;
            this.applyFilters();
          } else {
            this.reloadAwardsSilently();
          }

          this.showSuccess(res?.message || 'تم تحديث الحالة بنجاح');
        },
        error: (err) => {
          this.statusUpdatingIds.delete(award._id);
          this.handleStatusError(err);
          this.reloadAwardsSilently();
        }
      });
  }

  private handleStatusError(err: any): void {
    this.errorMessage = this.serverErrors.apply(err, 'فشل تحديث حالة الجائزة الفرعية');
  }

  // ============================================================
  //  Modal: Add / Edit / View — Unified
  // ============================================================

  /** القطاع مقفول لو متحدد من localStorage، وإلا الحقل مفتوح (حالة الـ fallback). */
  private applyCategoryLock(): void {
    if (this.sectorId) {
      this.categoryControl?.disable();
    } else {
      this.categoryControl?.enable();
    }
  }

  openAddModal(): void {
    if (!this.fixedPrize) {
      this.errorMessage = `لم يتم العثور على جائزة "${this.prizeConfig.title}" في النظام`;
      return;
    }

    this.modalMode = 'add';
    this.editingAward = null;
    this.viewingAward = null;
    this.serverErrors.clearAll();
    this.errorMessage = '';
    this.modalErrorMessage = '';

    this.awardForm.reset({
      title: '',
      description: '',
      prize: this.fixedPrize._id,
      category: this.sectorId, // ✅ القطاع المختار
      startDate: '',
      endDate: '',
      status: 'draft'
    });

    // الجائزة ثابتة دائماً — الباقي مفتوح للإضافة
    this.prizeControl?.disable();
    this.titleControl?.enable();
    this.descriptionControl?.enable();
    this.startDateControl?.enable();
    this.endDateControl?.enable();
    this.statusControl?.enable();
    this.applyCategoryLock();

    this.showModal = true;
  }

  openEditModal(award: Award): void {
    if (!this.fixedPrize) return;

    this.modalMode = 'edit';
    this.editingAward = award;
    this.viewingAward = null;
    this.serverErrors.clearAll();
    this.errorMessage = '';
    this.modalErrorMessage = '';

    this.awardForm.reset({
      title:       award.title,
      description: award.description,
      prize:       this.fixedPrize._id,
      category:    this.getCategoryId(award),
      startDate:   toDateInputValue(award.startDate),
      endDate:     toDateInputValue(award.endDate),
      status:      award.status
    });

    // فتح كل الحقول القابلة للتعديل — الجائزة تبقى مقفلة
    this.prizeControl?.disable();
    this.titleControl?.enable();
    this.descriptionControl?.enable();
    this.startDateControl?.enable();
    this.endDateControl?.enable();
    this.statusControl?.enable();
    this.applyCategoryLock();

    this.showModal = true;
  }

  openViewModal(award: Award): void {
    if (!this.fixedPrize) return;

    this.modalMode = 'view';
    this.viewingAward = award;
    this.editingAward = award;
    this.serverErrors.clearAll();
    this.errorMessage = '';
    this.modalErrorMessage = '';

    this.awardForm.reset({
      title:       award.title,
      description: award.description,
      prize:       this.fixedPrize._id,
      category:    this.getCategoryId(award),
      startDate:   toDateInputValue(award.startDate),
      endDate:     toDateInputValue(award.endDate),
      status:      award.status
    });

    // قفل كل الحقول في وضع العرض
    this.prizeControl?.disable();
    this.titleControl?.disable();
    this.descriptionControl?.disable();
    this.startDateControl?.disable();
    this.endDateControl?.disable();
    this.statusControl?.disable();
    this.categoryControl?.disable();

    this.showModal = true;
  }

  /** التبديل من وضع العرض إلى وضع التعديل مع فتح الحقول */
  switchToEditMode(): void {
    if (!this.viewingAward || !this.fixedPrize) return;

    const award = this.viewingAward;

    this.modalMode = 'edit';
    this.editingAward = award;

    this.awardForm.reset({
      title:       award.title,
      description: award.description,
      prize:       this.fixedPrize._id,
      category:    this.getCategoryId(award),
      startDate:   toDateInputValue(award.startDate),
      endDate:     toDateInputValue(award.endDate),
      status:      award.status
    });

    // نفتح الحقول القابلة للتعديل — الجائزة تبقى مقفلة
    this.prizeControl?.disable();
    this.titleControl?.enable();
    this.descriptionControl?.enable();
    this.startDateControl?.enable();
    this.endDateControl?.enable();
    this.statusControl?.enable();
    this.applyCategoryLock();
  }

  closeModal(): void {
    this.showModal = false;
    this.editingAward = null;
    this.viewingAward = null;
    this.modalMode = 'add';
    this.serverErrors.clearAll();
    this.errorMessage = '';
    this.modalErrorMessage = '';
    this.awardForm.reset();
  }

  getDurationInDays(award: Award | null): number {
    if (!award?.startDate || !award?.endDate) return 0;
    const start = new Date(award.startDate).getTime();
    const end = new Date(award.endDate).getTime();
    if (isNaN(start) || isNaN(end)) return 0;
    return Math.max(0, Math.ceil((end - start) / (1000 * 60 * 60 * 24)));
  }

  isAwardActive(award: Award | null): boolean {
    if (!award?.startDate || !award?.endDate) return false;
    const now = Date.now();
    const start = new Date(award.startDate).getTime();
    const end = new Date(award.endDate).getTime();
    return now >= start && now <= end;
  }

  getTimeProgress(award: Award | null): number {
    if (!award?.startDate || !award?.endDate) return 0;
    const now = Date.now();
    const start = new Date(award.startDate).getTime();
    const end = new Date(award.endDate).getTime();
    if (now <= start) return 0;
    if (now >= end) return 100;
    return Math.round(((now - start) / (end - start)) * 100);
  }

  formatDateLong(date?: string): string {
    if (!date) return '-';
    const d = new Date(date);
    if (isNaN(d.getTime())) return '-';

    const days = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
    const months = [
      'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
      'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'
    ];

    return `${days[d.getDay()]}، ${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
  }

  formatTime(date?: string): string {
    if (!date) return '';
    const d = new Date(date);
    if (isNaN(d.getTime())) return '';
    const h = String(d.getHours()).padStart(2, '0');
    const m = String(d.getMinutes()).padStart(2, '0');
    return `${h}:${m}`;
  }

  saveAward(): void {
    // حماية إضافية: لا حفظ في وضع العرض
    if (this.modalMode === 'view') return;

    if (this.awardForm.invalid) {
      this.awardForm.markAllAsTouched();
      this.summaryErrors = this.formValidation.summaryFromForm(
        this.awardForm,
        'awardManagement',
        {
          title: 'awardTitle',
          status: 'awardStatus',
        },
      );
      this.formValidation.focusFirstInvalid(this.awardForm);
      return;
    }

    // getRawValue بيشمل الحقول المقفولة (prize / category)
    const v = this.awardForm.getRawValue();
    const title       = v.title?.trim();
    const description = v.description?.trim();
    const prizeId     = this.fixedPrize!._id;
    const categoryId  = v.category || undefined;
    const startDate   = new Date(v.startDate).toISOString();
    const endDate     = new Date(v.endDate).toISOString();
    const status: AwardStatus = v.status;

    if (!title || !description || !prizeId) return;

    this.isSaving = true;
    this.errorMessage = '';
    this.modalErrorMessage = '';
    this.serverErrors.clearAll();

    const request$ =
      this.modalMode === 'add'
        ? this.awardService.addAward(
            categoryId,
            prizeId,
            title,
            description,
            startDate,
            endDate,
            status
          )
        : this.awardService.updateAward(
            this.editingAward!._id,
            categoryId,
            prizeId,
            title,
            description,
            startDate,
            endDate
          );

    request$
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (saveRes) => {
          const saveMessage = saveRes?.message;
          if (
            this.modalMode === 'edit' &&
            this.editingAward &&
            status !== this.editingAward.status
          ) {
            this.awardService.updateAwardStatus(this.editingAward._id, status)
              .pipe(takeUntil(this.destroy$))
              .subscribe({
                next: (statusRes) =>
                  this.afterSave(statusRes?.message || saveMessage),
                error: (err) => {
                  this.isSaving = false;
                  this.showSuccess(saveMessage || 'تم تعديل الجائزة الفرعية بنجاح');
                  this.errorMessage = getComponentErrorMessage(
                    err,
                    'تم حفظ التعديلات لكن فشل تغيير الحالة'
                  );
                  this.closeModal();
                  this.loadAwards();
                },
              });
          } else {
            this.afterSave(saveMessage);
          }
        },
        error: (err) => {
          this.isSaving = false;
          this.handleServerErrors(err);
        }
      });
  }

  private handleServerErrors(err: any): void {
    const banner = this.serverErrors.apply(err, 'فشل حفظ الجائزة الفرعية');

    const bannerMessage = [banner, ...this.orphanServerErrorMessages()]
      .filter(Boolean)
      .join('، ');

    this.modalErrorMessage = bannerMessage;
    this.applyServerErrorsToForm();
  }

  private orphanServerErrorMessages(): string[] {
    return Object.entries(this.serverErrors.snapshot())
      .filter(([field]) => {
        const control = this.awardForm.get(field);
        return !control || control.disabled;
      })
      .map(([, message]) => message);
  }

  private applyServerErrorsToForm(): void {
    Object.keys(this.serverErrors.snapshot()).forEach((field) => {
      this.awardForm.get(field)?.markAsTouched();
    });
  }

  private afterSave(backendMessage?: string): void {
    this.isSaving = false;
    this.showSuccess(
      backendMessage ||
        (this.modalMode === 'add'
          ? 'تم إضافة الجائزة الفرعية بنجاح'
          : 'تم تعديل الجائزة الفرعية بنجاح')
    );
    this.closeModal();
    this.loadAwards();
  }

  confirmDelete(award: Award): void {
    this.awardToDelete = award;
    this.showDeleteConfirm = true;
  }

  cancelDelete(): void {
    this.awardToDelete = null;
    this.showDeleteConfirm = false;
  }

  deleteAward(): void {
    if (!this.awardToDelete) return;

    const id = this.awardToDelete._id;
    this.isSaving = true;

    this.awardService.deleteAward(id)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          this.isSaving = false;
          this.showSuccess(res?.message || 'تم حذف الجائزة الفرعية بنجاح');
          this.cancelDelete();
          this.loadAwards();
        },
        error: (err) => {
          this.isSaving = false;
          this.errorMessage = getComponentErrorMessage(err, 'فشل حذف الجائزة الفرعية');
          this.cancelDelete();
        }
      });
  }

  private showSuccess(message: string): void {
    this.successMessage = message;
    setTimeout(() => (this.successMessage = ''), 3000);
  }

  trackByAwardId(_: number, award: Award): string {
    return award._id;
  }

  formatDate(date: string): string {
    if (!date) return '-';
    const d = new Date(date);
    if (isNaN(d.getTime())) return '-';
    return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`;
  }

  getStatusClass(status: AwardStatus): string {
    return getAwardStatusClass(status);
  }

  get awardsCount(): number {
    return this.awards.length;
  }

  get fixedPrizeTitle(): string {
    return this.fixedPrize?.title || this.prizeConfig.title;
  }
}