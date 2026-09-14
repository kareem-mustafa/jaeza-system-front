import { Component, OnInit, OnDestroy } from '@angular/core';
import {
  FormBuilder,
  FormGroup,
  Validators,
  AbstractControl,
  ValidationErrors,
  ValidatorFn
} from '@angular/forms';
import { Subject, takeUntil, forkJoin } from 'rxjs';
import { AwardService } from '../../core/services/award.service';
import { CategoryService } from '../../core/services/category.service';
import { PrizeService } from '../../core/services/prize.service';
import { Award, AwardStatus } from '../../core/models/award';
import { Category } from '../../core/models/category';
import { Prize } from '../../core/models/prize';

@Component({
  selector: 'app-awards-management',
  templateUrl: './awards-management.component.html',
  styleUrls: ['./awards-management.component.css']
})
export class AwardsManagementComponent implements OnInit, OnDestroy {

  // =========================================================
  // Data
  // =========================================================

  awards: Award[] = [];
  filteredAwards: Award[] = [];
  categories: Category[] = [];
  prizes: Prize[] = [];

  // =========================================================
  // State
  // =========================================================

  isLoading = false;
  isSaving = false;
  errorMessage = '';
  successMessage = '';

  // =========================================================
  // Modal
  // =========================================================

  showModal = false;
  modalMode: 'add' | 'edit' = 'add';
  editingAward: Award | null = null;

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
  // Server-side field errors (من الباك - Zod)
  // =========================================================

  serverFieldErrors: { [key: string]: string } = {};

  // =========================================================
  // Filters
  // =========================================================

  searchTerm = '';
  selectedStatus = '';
  selectedCategoryId = '';
  selectedPrizeId = '';

  // =========================================================
  // Pagination (client-side)
  // =========================================================

  page = 1;
  limit = 10;

  // =========================================================
  // Status list
  // =========================================================

  statusList: { value: AwardStatus; label: string }[] = [
    { value: 'draft',       label: 'مسودة' },
    { value: 'open',        label: 'مفتوح' },
    { value: 'in_progress', label: 'قيد التنفيذ' },
    { value: 'closed',      label: 'مغلق' },
    { value: 'completed',   label: 'مكتمل' }
  ];

  // =========================================================
  // ✅ الجوائز اللي الفئة اختيارية فيها
  //    (لو الاسم في الداتابيز مختلف، عدّل هنا)
  // =========================================================

  private readonly optionalCategoryPrizeTitles: string[] = [
    'جائزة مساهمة تكليف النشر العلمى',
    'جائزة مساهمة تكليف النشر العلمي',
    'مساهمة تكليف النشر العلمى',
    'مساهمة تكليف النشر العلمي'
  ];

  // للاستخدام في الـ template (Math.min)
  readonly Math = Math;

  private destroy$ = new Subject<void>();

  constructor(
    private awardService: AwardService,
    private categoryService: CategoryService,
    private prizeService: PrizeService,
    private fb: FormBuilder
  ) {}

  ngOnInit(): void {
    this.initForm();
    this.loadInitialData();

    // ✅ تفعيل/تعطيل الفئة حسب اختيار الجائزة + مسحها + تحديث الـ validators
    this.prizeControl?.valueChanges
      .pipe(takeUntil(this.destroy$))
      .subscribe((prizeId) => {
        if (prizeId) {
          this.categoryControl?.enable();
        } else {
          this.categoryControl?.disable();
        }

        this.categoryControl?.setValue('');

        // ✅ نحدّث الـ validators بتاعت الفئة حسب الجائزة
        this.updateCategoryValidators();
      });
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
      category: [{ value: '', disabled: true }],   // ✅ disabled بالبداية
      startDate: ['', [Validators.required]],
      endDate: ['', [Validators.required]],
      status: ['draft', [Validators.required]]
    }, {
      validators: [this.dateRangeValidator()]
    });
  }

  // =========================================================
  // Custom Validator — تاريخ النهاية بعد البداية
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
  // ✅ Dynamic Category Validators
  // =========================================================

  /**
   * هل الفئة إجبارية على الجائزة المختارة حالياً؟
   */
  get isCategoryRequired(): boolean {
    const prizeId = this.prizeControl?.value;
    if (!prizeId) return false;

    const prize = this.prizes.find(p => p._id === prizeId);
    if (!prize) return false;

    const title = (prize.title || '').trim();
    return !this.optionalCategoryPrizeTitles.includes(title);
  }

  /**
   * تحديث الـ validators بتاعت الفئة (Required / null)
   */
  private updateCategoryValidators(): void {
    const categoryCtrl = this.categoryControl;
    if (!categoryCtrl) return;

    // نفضّي الـ validators القديمة
    categoryCtrl.setValidators(null);

    // لو الجائزة الحالية بتطلب فئة → نضيف Required
    if (this.isCategoryRequired) {
      categoryCtrl.setValidators([Validators.required]);
    }

    // نحدّث الحالة
    categoryCtrl.updateValueAndValidity({ emitEvent: false });
  }

  // =========================================================
  // Getters — Controls
  // =========================================================

  get titleControl()       { return this.awardForm.get('title'); }
  get descriptionControl() { return this.awardForm.get('description'); }
  get prizeControl()       { return this.awardForm.get('prize'); }
  get categoryControl()    { return this.awardForm.get('category'); }
  get startDateControl()   { return this.awardForm.get('startDate'); }
  get endDateControl()     { return this.awardForm.get('endDate'); }
  get statusControl()      { return this.awardForm.get('status'); }

  // =========================================================
  // Getters — Errors
  // =========================================================

  getFieldError(field: string): string | null {

    if (this.serverFieldErrors[field]) {
      return this.serverFieldErrors[field];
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
      prize:       'يجب اختيار الجائزة',
      category:    'يجب اختيار الفئة لهذه الجائزة',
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
  // Load
  // =========================================================

  private loadInitialData(): void {
    this.isLoading = true;
    this.errorMessage = '';

    forkJoin({
      awards:     this.awardService.getAwards(),
      categories: this.categoryService.getCategories(),
      prizes:     this.prizeService.getPrizes()
    })
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: ({ awards, categories, prizes }) => {
          this.awards     = awards.data || [];
          this.categories = categories.data || [];
          this.prizes     = prizes.data || [];
          this.applyFilters();
          this.isLoading = false;
        },
        error: (err) => {
          this.errorMessage = err?.error?.message || err?.message || 'فشل تحميل البيانات';
          this.isLoading = false;
        }
      });
  }

  loadAwards(): void {
    this.isLoading = true;
    this.errorMessage = '';

    this.awardService.getAwards()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (response) => {
          this.awards = response.data || [];
          this.applyFilters();
          this.isLoading = false;
        },
        error: (err) => {
          this.errorMessage = err?.error?.message || err?.message || 'فشل تحميل الجوائز';
          this.isLoading = false;
        }
      });
  }

  /** إعادة تحميل صامتة بدون spinner عام */
  private reloadAwardsSilently(): void {
    this.awardService.getAwards()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          this.awards = res.data || [];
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

  onPrizeFilterChange(prizeId: string): void {
    this.selectedPrizeId = prizeId;
    this.selectedCategoryId = '';
    this.applyFilters();
  }

  onCategoryFilterChange(categoryId: string): void {
    this.selectedCategoryId = categoryId;
    this.applyFilters();
  }

  clearFilters(): void {
    this.searchTerm = '';
    this.selectedStatus = '';
    this.selectedCategoryId = '';
    this.selectedPrizeId = '';
    this.applyFilters();
  }

  getStatusIcon(status: AwardStatus): string {
    switch (status) {
      case 'draft':       return 'fa-pen';
      case 'open':        return 'fa-lock-open';
      case 'in_progress': return 'fa-spinner';
      case 'closed':      return 'fa-lock';
      case 'completed':   return 'fa-circle-check';
      default:            return 'fa-circle';
    }
  }

  get hasActiveFilters(): boolean {
    return !!(this.searchTerm || this.selectedStatus || this.selectedCategoryId || this.selectedPrizeId);
  }

  private applyFilters(): void {
    const term = this.searchTerm.trim().toLowerCase();

    this.filteredAwards = this.awards.filter((award) => {

      if (this.selectedStatus && award.status !== this.selectedStatus) return false;

      if (this.selectedPrizeId) {
        if (this.getTypeId(award) !== this.selectedPrizeId) return false;
      }

      if (this.selectedCategoryId) {
        if (this.getCategoryId(award) !== this.selectedCategoryId) return false;
      }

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

  get pagesArray(): number[] {
    return Array.from({ length: this.totalPages }, (_, i) => i + 1);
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

  getCategoryId(award: Award): string {
    if (!award.category) return '';
    if (typeof award.category === 'string') return award.category;
    return award.category._id || '';
  }

  getCategoryTitle(award: Award): string {
    if (!award.category) return '-';
    if (typeof award.category === 'string') {
      const c = this.categories.find((x) => x._id === award.category);
      return c?.title || '-';
    }
    return award.category.title || '-';
  }

  getStatusLabel(status: AwardStatus): string {
    const found = this.statusList.find((s) => s.value === status);
    return found?.label || status;
  }

  get availableCategories(): Category[] {
    const prizeId = this.prizeControl?.value;
    if (!prizeId) return this.categories;

    return this.categories.filter((cat) => {
      const typeId = typeof cat.type === 'string' ? cat.type : cat.type?._id;
      return typeId === prizeId;
    });
  }

  get availableCategoriesForFilter(): Category[] {
    if (!this.selectedPrizeId) return this.categories;
    return this.categories.filter((cat) => {
      const typeId = typeof cat.type === 'string' ? cat.type : cat.type?._id;
      return typeId === this.selectedPrizeId;
    });
  }

  // =========================================================
  // Stats — Status Counts
  // =========================================================

  get statusCounts(): Record<AwardStatus, number> {
    const counts: Record<AwardStatus, number> = {
      draft: 0,
      open: 0,
      in_progress: 0,
      closed: 0,
      completed: 0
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
  // Inline status change (من الجدول مباشرة)
  // =========================================================

  isStatusUpdating(id: string): boolean {
    return this.statusUpdatingIds.has(id);
  }

  onInlineStatusChange(award: Award, newStatus: string): void {
    const status = newStatus as AwardStatus;

    if (!status || status === award.status) return;

    const label = this.getStatusLabel(status);

    if (!confirm(`تغيير حالة "${award.title}" إلى "${label}"؟`)) {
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

          this.showSuccess('تم تحديث الحالة بنجاح');
        },
        error: (err) => {
          this.statusUpdatingIds.delete(award._id);
          this.handleStatusError(err);
          this.reloadAwardsSilently();
        }
      });
  }

  private handleStatusError(err: any): void {
    const errorBody = err?.error;

    if (Array.isArray(errorBody?.errors)) {
      errorBody.errors.forEach((issue: any) => {
        const field = Array.isArray(issue.path) ? issue.path[0] : issue.path;
        if (field) {
          this.serverFieldErrors[field] = issue.message;
        }
      });
    }

    this.errorMessage =
      errorBody?.message ||
      err?.message ||
      'فشل تحديث حالة الجائزة';
  }

  // =========================================================
  // Modal — Add
  // =========================================================

  openAddModal(): void {
    if (this.prizes.length === 0) {
      this.errorMessage = 'لازم تضيف جائزة (Prize) أولاً';
      return;
    }

    this.modalMode = 'add';
    this.editingAward = null;
    this.serverFieldErrors = {};
    this.errorMessage = '';

    this.awardForm.reset({
      title: '',
      description: '',
      prize: '',
      category: '',
      startDate: '',
      endDate: '',
      status: 'draft'
    });

    // ✅ الفئة disabled لحد ما يتم اختيار جائزة
    this.categoryControl?.disable();

    // ✅ نصفر الـ validators (مفيش جائزة مختارة)
    this.updateCategoryValidators();

    this.showModal = true;
  }

  // =========================================================
  // Modal — Edit
  // =========================================================

  openEditModal(award: Award): void {
    this.modalMode = 'edit';
    this.editingAward = award;
    this.serverFieldErrors = {};
    this.errorMessage = '';

    this.awardForm.reset({
      title:       award.title,
      description: award.description,
      prize:       this.getTypeId(award),
      category:    this.getCategoryId(award),
      startDate:   this.toDateInputValue(award.startDate),
      endDate:     this.toDateInputValue(award.endDate),
      status:      award.status
    });

    // ✅ في وضع التعديل: فعّل الفئة لأن فيه جائزة مختارة أصلاً
    if (this.prizeControl?.value) {
      this.categoryControl?.enable();
    } else {
      this.categoryControl?.disable();
    }

    // ✅ نحدّث الـ validators حسب الجائزة الحالية
    this.updateCategoryValidators();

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
    this.serverFieldErrors = {};
    this.errorMessage = '';
    this.awardForm.reset();
  }

  // =========================================================
  // Save
  // =========================================================

  saveAward(): void {
    if (this.awardForm.invalid) {
      this.awardForm.markAllAsTouched();
      return;
    }

    // ✅ getRawValue عشان ناخد قيمة الـ category حتى لو disabled
    const v = this.awardForm.getRawValue();
    const title       = v.title?.trim();
    const description = v.description?.trim();
    const prizeId     = v.prize;
    const categoryId  = v.category || undefined;
    const startDate   = new Date(v.startDate).toISOString();
    const endDate     = new Date(v.endDate).toISOString();
    const status: AwardStatus = v.status;

    if (!title || !description || !prizeId) return;

    this.isSaving = true;
    this.errorMessage = '';
    this.serverFieldErrors = {};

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
        next: () => {
          if (
            this.modalMode === 'edit' &&
            this.editingAward &&
            status !== this.editingAward.status
          ) {
            this.awardService.updateAwardStatus(this.editingAward._id, status)
              .pipe(takeUntil(this.destroy$))
              .subscribe({
                next: () => this.afterSave(),
                error: (err) => {
                  this.isSaving = false;
                  this.showSuccess('تم تعديل الجائزة بنجاح');
                  this.errorMessage =
                    err?.error?.message || 'تم حفظ التعديلات لكن فشل تغيير الحالة';
                  this.closeModal();
                  this.loadAwards();
                }
              });
          } else {
            this.afterSave();
          }
        },
        error: (err) => {
          this.isSaving = false;
          this.handleServerErrors(err);
        }
      });
  }

  // =========================================================
  // Handle Server Errors (Zod)
  // =========================================================

  private handleServerErrors(err: any): void {

    this.serverFieldErrors = {};

    const errorBody = err?.error;

    if (Array.isArray(errorBody?.errors)) {
      errorBody.errors.forEach((issue: any) => {
        const field = Array.isArray(issue.path) ? issue.path[0] : issue.path;
        if (field) {
          this.serverFieldErrors[field] = issue.message;
        }
      });
    }
    else if (errorBody?.errors && typeof errorBody.errors === 'object') {
      Object.keys(errorBody.errors).forEach((key) => {
        const val = errorBody.errors[key];
        this.serverFieldErrors[key] =
          typeof val === 'string' ? val : val?.message || 'قيمة غير صالحة';
      });
    }

    const generalMessage =
      errorBody?.message ||
      err?.message ||
      'فشل حفظ الجائزة';

    if (Object.keys(this.serverFieldErrors).length > 0) {
      this.applyServerErrorsToForm();
      this.errorMessage = generalMessage;
    } else {
      this.errorMessage = generalMessage;
    }
  }

  private applyServerErrorsToForm(): void {
    Object.keys(this.serverFieldErrors).forEach((field) => {
      const control = this.awardForm.get(field);
      if (control) {
        control.markAsTouched();
      }
    });
  }

  private afterSave(): void {
    this.isSaving = false;
    this.showSuccess(
      this.modalMode === 'add'
        ? 'تم إضافة الجائزة بنجاح'
        : 'تم تعديل الجائزة بنجاح'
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
        next: () => {
          this.isSaving = false;
          this.showSuccess('تم حذف الجائزة بنجاح');
          this.cancelDelete();
          this.loadAwards();
        },
        error: (err) => {
          this.isSaving = false;
          this.errorMessage = err?.error?.message || err?.message || 'فشل حذف الجائزة';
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
    return `status-${status}`;
  }

  get awardsCount(): number {
    return this.awards.length;
  }
}
