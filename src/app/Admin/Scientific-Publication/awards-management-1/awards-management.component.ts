import { Component, OnInit, OnDestroy, inject } from '@angular/core';
import {
  FormBuilder,
  FormGroup,
  Validators,
  AbstractControl,
  ValidationErrors,
  ValidatorFn
} from '@angular/forms';
import { Subject, takeUntil, forkJoin } from 'rxjs';
import { AwardService } from '../../../core/services/award.service';
import { PrizeService } from '../../../core/services/prize.service';
import { Award, AwardStatus, AWARD_STATUS_LIST, getAwardStatusLabel, getAwardStatusClass } from '../../../core/models/award';
import { Prize } from '../../../core/models/prize';
import { ConfirmationService } from '../../../core/services/confirmation.service';
import { getComponentErrorMessage } from '../../../core/utils/error-presentation';
import { ServerFieldErrorState } from '../../../core/utils/server-field-error-state';
import { NotificationService } from '../../../core/services/notification.service';

// 🔒 عنوان الجائزة الثابتة للمكون ده
const FIXED_PRIZE_TITLE = 'جائزة مساهمة تكليف النشر العلمى';

// ✅ بدائل للعنوان (لو الباك بيستخدم صيغة تانية)
const FIXED_PRIZE_TITLE_ALIASES: string[] = [
  'جائزة مساهمة تكليف النشر العلمى',
  'جائزة مساهمة تكليف النشر العلمي',
  'مساهمة تكليف النشر العلمى',
  'مساهمة تكليف النشر العلمي'
];

@Component({
  selector: 'app-awards-management',
  templateUrl: './awards-management.component.html',
  styleUrls: ['./awards-management.component.css']
})
export class AwardsManagementComponent implements OnInit, OnDestroy {

  // =========================================================
  // 🔒 الجائزة الثابتة
  // =========================================================

  fixedPrize: Prize | null = null;

  // =========================================================
  // Data
  // =========================================================

  awards: Award[] = [];
  filteredAwards: Award[] = [];
  prizes: Prize[] = [];

  // =========================================================
  // State
  // =========================================================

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

  // =========================================================
  // Modal (Add / Edit)
  // =========================================================

  showModal = false;
  modalMode: 'add' | 'edit' = 'add';
  editingAward: Award | null = null;

  // =========================================================
  // View Modal
  // =========================================================

  showViewModal = false;
  viewingAward: Award | null = null;

  // =========================================================
  // Delete
  // =========================================================

  showDeleteConfirm = false;
  awardToDelete: Award | null = null;

  // =========================================================
  // Inline Status Update
  // =========================================================

  statusUpdatingIds = new Set<string>();

  // =========================================================
  // Form
  // =========================================================

  awardForm!: FormGroup;

  // =========================================================
  // Server-side field errors
  // =========================================================

  readonly serverErrors = new ServerFieldErrorState();

  // =========================================================
  // Filters
  // =========================================================

  searchTerm = '';
  selectedStatus = '';

  // =========================================================
  // Pagination
  // =========================================================

  page = 1;
  limit = 10;

  // =========================================================
  // Status list
  // =========================================================

  statusList: { value: AwardStatus; label: string }[] = AWARD_STATUS_LIST;

  private destroy$ = new Subject<void>();

  constructor(
    private awardService: AwardService,
    private prizeService: PrizeService,
    private fb: FormBuilder,
    private confirmationService: ConfirmationService
  ) {}

  ngOnInit(): void {
    this.initForm();
    this.loadInitialData();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
    this.statusUpdatingIds.clear();
  }

  // =========================================================
  // Form Init
  // =========================================================

  private initForm(): void {
    this.awardForm = this.fb.group({
      title: [
        '',
        [
          Validators.required,
          Validators.minLength(3),
          Validators.maxLength(200)
        ]
      ],
      description: [
        '',
        [
          Validators.required,
          Validators.minLength(10),
          Validators.maxLength(2000)
        ]
      ],
      prize: ['', [Validators.required]],
      startDate: ['', [Validators.required]],
      endDate: ['', [Validators.required]],
      status: ['draft', [Validators.required]]
    }, {
      validators: [this.dateRangeValidator()]
    });
  }

  // =========================================================
  // Custom Validator
  // =========================================================

  private dateRangeValidator(): ValidatorFn {
    return (group: AbstractControl): ValidationErrors | null => {
      const start = group.get('startDate')?.value;
      const end = group.get('endDate')?.value;

      if (!start || !end) return null;

      const startDate = new Date(start);
      const endDate = new Date(end);

      if (isNaN(startDate.getTime()) || isNaN(endDate.getTime())) {
        return null;
      }

      if (startDate >= endDate) {
        return { dateRange: true };
      }

      return null;
    };
  }

  // =========================================================
  // Getters — Controls
  // =========================================================

  get titleControl()       { return this.awardForm.get('title'); }
  get descriptionControl() { return this.awardForm.get('description'); }
  get prizeControl()       { return this.awardForm.get('prize'); }
  get startDateControl()   { return this.awardForm.get('startDate'); }
  get endDateControl()     { return this.awardForm.get('endDate'); }
  get statusControl()      { return this.awardForm.get('status'); }

  // =========================================================
  // Getters — Errors
  // =========================================================

  getFieldError(field: string): string | null {

    const serverError = this.serverErrors.message(field);
    if (serverError) {
      return serverError;
    }

    const control = this.awardForm.get(field);
    if (!control || !control.errors || !control.touched) return null;

    const errors = control.errors;

    if (errors['required'])  return this.getRequiredMessage(field);
    if (errors['minlength']) return this.getMinLengthMessage(field, errors['minlength']);
    if (errors['maxlength']) return this.getMaxLengthMessage(field, errors['maxlength']);

    return null;
  }

  hasFieldError(field: string): boolean {
    return !!this.getFieldError(field);
  }

  /** المستخدم عدّل الحقل → الخطأ يتحمل على طول */
  onFieldInput(field: string): void {
    this.serverErrors.clear(field);
  }

  get dateRangeError(): string | null {
    if (!this.awardForm.errors?.['dateRange']) return null;
    if (!this.endDateControl?.touched && !this.startDateControl?.touched) return null;
    return 'تاريخ النهاية لازم يكون بعد تاريخ البداية';
  }

  // =========================================================
  // رسائل الخطأ
  // =========================================================

  private getRequiredMessage(field: string): string {
    const map: { [key: string]: string } = {
      title:       'عنوان الجائزة مطلوب',
      description: 'وصف الجائزة مطلوب',
      prize:       'الجائزة مطلوبة',
      startDate:   'تاريخ البداية مطلوب',
      endDate:     'تاريخ النهاية مطلوب',
      status:      'حالة الجائزة مطلوبة'
    };
    return map[field] || 'هذا الحقل مطلوب';
  }

  private getMinLengthMessage(field: string, err: any): string {
    const map: { [key: string]: string } = {
      title:       `عنوان الجائزة لازم يكون ${err.requiredLength} أحرف على الأقل`,
      description: `الوصف لازم يكون ${err.requiredLength} أحرف على الأقل`
    };
    return map[field] || `الحد الأدنى ${err.requiredLength} أحرف`;
  }

  private getMaxLengthMessage(field: string, err: any): string {
    const map: { [key: string]: string } = {
      title:       `عنوان الجائزة طويل جدًا (الحد الأقصى ${err.requiredLength} حرف)`,
      description: `الوصف طويل جدًا (الحد الأقصى ${err.requiredLength} حرف)`
    };
    return map[field] || `الحد الأقصى ${err.requiredLength} حرف`;
  }

  // =========================================================
  // 🔒 تحميل الجائزة الثابتة + الجوائز
  // =========================================================

  private loadInitialData(): void {
    this.isLoading = true;
    this.errorMessage = '';

    forkJoin({
      prizes: this.prizeService.getPrizes(),
      awards: this.awardService.getAwards()
    })
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: ({ prizes, awards }) => {
          this.prizes = prizes.data || [];

          // 🔒 إيجاد الجائزة الثابتة
          this.fixedPrize = this.findFixedPrize(this.prizes);

          if (!this.fixedPrize) {
            this.errorMessage = `لم يتم العثور على جائزة "${FIXED_PRIZE_TITLE}" في النظام`;
            this.isLoading = false;
            return;
          }

          // 🔒 فلترة الجوائز
          const allAwards = awards.data || [];
          this.awards = allAwards.filter((a) => this.getTypeId(a) === this.fixedPrize!._id);

          // 🔒 تعيين الجائزة في الفورم
          this.prizeControl?.setValue(this.fixedPrize._id);

          this.applyFilters();
          this.isLoading = false;
        },
        error: (err) => {
          this.errorMessage = getComponentErrorMessage(
            err,
            'فشل تحميل البيانات'
          );
          this.isLoading = false;
        }
      });
  }

  private findFixedPrize(prizes: Prize[]): Prize | null {
    let found = prizes.find(p => (p.title || '').trim() === FIXED_PRIZE_TITLE);
    if (found) return found;

    found = prizes.find(p =>
      FIXED_PRIZE_TITLE_ALIASES.includes((p.title || '').trim())
    );
    if (found) return found;

    found = prizes.find(p => {
      const t = (p.title || '').trim();
      return t.includes('النشر العلم') && t.includes('مساهمة');
    });

    return found || null;
  }

  // =========================================================
  // Load awards
  // =========================================================

  loadAwards(): void {
    this.isLoading = true;
    this.errorMessage = '';

    this.awardService.getAwards()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (response) => {
          const all = response.data || [];
          this.awards = this.fixedPrize
            ? all.filter((a) => this.getTypeId(a) === this.fixedPrize!._id)
            : [];
          this.applyFilters();
          this.isLoading = false;
        },
        error: (err) => {
          this.errorMessage = getComponentErrorMessage(
            err,
            'فشل تحميل الجوائز'
          );
          this.isLoading = false;
        }
      });
  }

  private reloadAwardsSilently(): void {
    this.awardService.getAwards()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          const all = res.data || [];
          this.awards = this.fixedPrize
            ? all.filter((a) => this.getTypeId(a) === this.fixedPrize!._id)
            : [];
          this.applyFilters();
        }
      });
  }

  // =========================================================
  // Filters
  // =========================================================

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

      if (this.selectedStatus && award.status !== this.selectedStatus) return false;

      if (term) {
        const haystack = (award.title || '').toLowerCase();
        if (!haystack.includes(term)) return false;
      }

      return true;
    });

    this.page = 1;
  }

  // =========================================================
  // Pagination
  // =========================================================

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

  // =========================================================
  // Helpers — ID / Title
  // =========================================================

  getTypeId(award: Award): string {
    if (!award.type) return '';
    if (typeof award.type === 'string') return award.type;
    return award.type._id || '';
  }

  getTypeTitle(award: Award): string {
    if (!award.type) return '-';
    if (typeof award.type === 'string') {
      const p = this.prizes.find((x) => x._id === award.type);
      return p?.title || '-';
    }
    return award.type.title || '-';
  }

  getStatusLabel(status: AwardStatus): string {
    return getAwardStatusLabel(status);
  }

  // =========================================================
  // Stats
  // =========================================================

  get statusCounts(): Record<AwardStatus, number> {
    const counts: Record<AwardStatus, number> = {
      draft: 0,
      open: 0,
      closed: 0,
      grievance: 0,
      finished: 0
    };

    this.awards.forEach(award => {
      if (award.status && counts[award.status] !== undefined) {
        counts[award.status]++;
      }
    });

    return counts;
  }

  getStatusPercentage(status: AwardStatus): number {
    const total = this.awards.length;
    if (total === 0) return 0;
    return Math.round((this.statusCounts[status] / total) * 100);
  }

  // =========================================================
  // Inline status change
  // =========================================================

  isStatusUpdating(id: string): boolean {
    return this.statusUpdatingIds.has(id);
  }

  async onInlineStatusChange(
    award: Award,
    newStatus: string
  ): Promise<void> {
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
    this.errorMessage = this.serverErrors.apply(err, 'فشل تحديث حالة الجائزة');
  }

  // =========================================================
  // Modal — Add
  // =========================================================

  openAddModal(): void {
    if (!this.fixedPrize) {
      this.errorMessage = `لم يتم العثور على جائزة "${FIXED_PRIZE_TITLE}" في النظام`;
      return;
    }

    this.modalMode = 'add';
    this.editingAward = null;
    this.serverErrors.clearAll();
    this.errorMessage = '';
    this.modalErrorMessage = '';

    this.awardForm.reset({
      title: '',
      description: '',
      prize: this.fixedPrize._id,
      startDate: '',
      endDate: '',
      status: 'draft'
    });

    this.prizeControl?.disable();

    this.showModal = true;
  }

  // =========================================================
  // Modal — Edit
  // =========================================================

  openEditModal(award: Award): void {
    if (!this.fixedPrize) return;

    this.modalMode = 'edit';
    this.editingAward = award;
    this.serverErrors.clearAll();
    this.errorMessage = '';
    this.modalErrorMessage = '';

    this.awardForm.reset({
      title:       award.title,
      description: award.description,
      prize:       this.fixedPrize._id,
      startDate:   this.toDateInputValue(award.startDate),
      endDate:     this.toDateInputValue(award.endDate),
      status:      award.status
    });

    this.prizeControl?.disable();

    this.showModal = true;
  }

  private toDateInputValue(date: string): string {
    if (!date) return '';
    const d = new Date(date);
    if (isNaN(d.getTime())) return '';
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }

  closeModal(): void {
    this.showModal = false;
    this.editingAward = null;
    this.serverErrors.clearAll();
    this.errorMessage = '';
    this.modalErrorMessage = '';
    this.awardForm.reset();
  }

  // =========================================================
  // Modal — View
  // =========================================================

  openViewModal(award: Award): void {
    this.viewingAward = award;
    this.showViewModal = true;
  }

  closeViewModal(): void {
    this.showViewModal = false;
    this.viewingAward = null;
  }

  /**
   * التحويل من View لـ Edit
   */
  editFromView(): void {
    const award = this.viewingAward;
    this.closeViewModal();
    if (award) {
      this.openEditModal(award);
    }
  }

  /**
   * المدة بالأيام
   */
  getDurationInDays(award: Award | null): number {
    if (!award?.startDate || !award?.endDate) return 0;
    const start = new Date(award.startDate).getTime();
    const end = new Date(award.endDate).getTime();
    if (isNaN(start) || isNaN(end)) return 0;
    return Math.max(0, Math.ceil((end - start) / (1000 * 60 * 60 * 24)));
  }

  /**
   * هل الجائزة نشطة الآن؟
   */
  isAwardActive(award: Award | null): boolean {
    if (!award?.startDate || !award?.endDate) return false;
    const now = Date.now();
    const start = new Date(award.startDate).getTime();
    const end = new Date(award.endDate).getTime();
    return now >= start && now <= end;
  }

  /**
   * نسبة التقدم الزمني
   */
  getTimeProgress(award: Award | null): number {
    if (!award?.startDate || !award?.endDate) return 0;
    const now = Date.now();
    const start = new Date(award.startDate).getTime();
    const end = new Date(award.endDate).getTime();
    if (now <= start) return 0;
    if (now >= end) return 100;
    return Math.round(((now - start) / (end - start)) * 100);
  }

  /**
   * تاريخ بصيغة عربية طويلة
   */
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

  /**
   * وقت قصير للعرض
   */
  formatTime(date?: string): string {
    if (!date) return '';
    const d = new Date(date);
    if (isNaN(d.getTime())) return '';
    const h = String(d.getHours()).padStart(2, '0');
    const m = String(d.getMinutes()).padStart(2, '0');
    return `${h}:${m}`;
  }

  // =========================================================
  // Save
  // =========================================================

  saveAward(): void {
    if (this.awardForm.invalid) {
      this.awardForm.markAllAsTouched();
      return;
    }

    const v = this.awardForm.getRawValue();
    const title       = v.title?.trim();
    const description = v.description?.trim();
    const prizeId     = this.fixedPrize!._id;
    const categoryId  = undefined;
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
                  this.showSuccess(saveMessage || 'تم تعديل الجائزة بنجاح');
                  this.errorMessage = getComponentErrorMessage(
                    err,
                    'تم حفظ التعديلات لكن فشل تغيير الحالة'
                  );
                  this.closeModal();
                  this.loadAwards();
                }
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

  // =========================================================
  // Handle Server Errors
  // =========================================================

  private handleServerErrors(err: any): void {
    const banner = this.serverErrors.apply(err, 'فشل حفظ الجائزة');

    // بعض الأخطاء بتيجي على حقول مالها input ظاهر في الـmodal
    // (زي prize اللي بيتقبل برمجيًا وبيتقفل). لازم تطلع في الـbanner،
    // وإلا الـapply هيحط الرسالة في حالة ونمسيح الـbanner فتبضيع من المستخدم.
    const bannerMessage = [banner, ...this.orphanServerErrorMessages()]
      .filter(Boolean)
      .join('، ');

    this.modalErrorMessage = bannerMessage;
    this.applyServerErrorsToForm();
  }

  /**
   * رسائل أخطاء الحقول اللي مالها control في الـform — مفيش مكان
   * نعرضها فيه inline، فبنبعتها للـbanner عشان ماتضيعش.
   */
  private orphanServerErrorMessages(): string[] {
    return Object.entries(this.serverErrors.snapshot())
      .filter(([field]) => {
        const control = this.awardForm.get(field);
        return !control || control.disabled;
      })
      .map(([, message]) => message);
  }

  private applyServerErrorsToForm(): void {
    // نلمس الحقول اللي عليها أخطاء عشان رسائل الـclient تظهر على طول
    Object.keys(this.serverErrors.snapshot()).forEach((field) => {
      this.awardForm.get(field)?.markAsTouched();
    });
  }

  private afterSave(backendMessage?: string): void {
    this.isSaving = false;
    this.showSuccess(
      backendMessage ||
        (this.modalMode === 'add'
          ? 'تم إضافة الجائزة بنجاح'
          : 'تم تعديل الجائزة بنجاح')
    );
    this.closeModal();
    this.loadAwards();
  }

  // =========================================================
  // Delete
  // =========================================================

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
          this.showSuccess(res?.message || 'تم حذف الجائزة بنجاح');
          this.cancelDelete();
          this.loadAwards();
        },
        error: (err) => {
          this.isSaving = false;
          this.errorMessage = getComponentErrorMessage(
            err,
            'فشل حذف الجائزة'
          );
          this.cancelDelete();
        }
      });
  }

  // =========================================================
  // Helpers
  // =========================================================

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
    return this.fixedPrize?.title || FIXED_PRIZE_TITLE;
  }
}
