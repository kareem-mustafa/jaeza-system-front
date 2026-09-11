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
  // Status list
  // =========================================================

  statusList: { value: AwardStatus; label: string }[] = [
    { value: 'draft',       label: 'مسودة' },
    { value: 'open',        label: 'مفتوح' },
    { value: 'in_progress', label: 'قيد التنفيذ' },
    { value: 'closed',      label: 'مغلق' },
    { value: 'completed',   label: 'مكتمل' }
  ];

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
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  // =========================================================
  // Form Init — Validators مطابقة تماماً للـ Zod Schema في الباك
  // =========================================================

  private initForm(): void {
    this.awardForm = this.fb.group({
      title: [
        '',
        [
          Validators.required,
          Validators.minLength(3),      // مطابق: min(3)
          Validators.maxLength(200)     // مطابق: max(200)
        ]
      ],
      description: [
        '',
        [
          Validators.required,
          Validators.minLength(10),     // مطابق: min(10)
          Validators.maxLength(2000)    // مطابق: max(2000)
        ]
      ],
      prize: ['', [Validators.required]],   // مطابق: objectId (required)
      category: [''],                        // optional
      startDate: ['', [Validators.required]],
      endDate: ['', [Validators.required]],
      status: ['draft', [Validators.required]]
    }, {
      validators: [this.dateRangeValidator()]
    });
  }

  // =========================================================
  // Custom Validator — تاريخ النهاية بعد البداية
  // مطابق لـ withDateOrderCheck في الباك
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

      // startDate لازم يكون أصغر تماماً من endDate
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
  get categoryControl()    { return this.awardForm.get('category'); }
  get startDateControl()   { return this.awardForm.get('startDate'); }
  get endDateControl()     { return this.awardForm.get('endDate'); }
  get statusControl()      { return this.awardForm.get('status'); }

  // =========================================================
  // Getters — Errors
  // =========================================================

  /** رسالة الخطأ الموحّدة لحقل معيّن (Server أولاً ثم Client) */
  getFieldError(field: string): string | null {

    // 1) خطأ من السيرفر (Zod)
    if (this.serverFieldErrors[field]) {
      return this.serverFieldErrors[field];
    }

    // 2) خطأ من الفورم
    const control = this.awardForm.get(field);
    if (!control || !control.errors || !control.touched) return null;

    const errors = control.errors;

    if (errors['required'])  return this.getRequiredMessage(field);
    if (errors['minlength']) return this.getMinLengthMessage(field, errors['minlength']);
    if (errors['maxlength']) return this.getMaxLengthMessage(field, errors['maxlength']);

    return null;
  }

  /** هل الحقل عليه خطأ ظاهر؟ */
  hasFieldError(field: string): boolean {
    return !!this.getFieldError(field);
  }

  /** رسالة خطأ dateRange */
  get dateRangeError(): string | null {
    if (!this.awardForm.errors?.['dateRange']) return null;
    if (!this.endDateControl?.touched && !this.startDateControl?.touched) return null;
    return 'تاريخ النهاية لازم يكون بعد تاريخ البداية';
  }

  // =========================================================
  // رسائل الخطأ — مطابقة حرفياً للباك
  // =========================================================

  private getRequiredMessage(field: string): string {
    const map: { [key: string]: string } = {
      title:       'عنوان الجائزة مطلوب',
      description: 'وصف الجائزة مطلوب',
      prize:       'يجب اختيار الجائزة (Prize)',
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
        const haystack = `${award.title || ''} ${award.description || ''}`.toLowerCase();
        if (!haystack.includes(term)) return false;
      }

      return true;
    });
  }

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

    const v = this.awardForm.value;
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
                error: () => this.afterSave()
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

    // ---- Array of Zod issues ----
    if (Array.isArray(errorBody?.errors)) {
      errorBody.errors.forEach((issue: any) => {
        const field = Array.isArray(issue.path) ? issue.path[0] : issue.path;
        if (field) {
          this.serverFieldErrors[field] = issue.message;
        }
      });
    }

    // ---- Object { field: message } ----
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

  /** ربط أخطاء السيرفر بالـ FormControls عشان تظهر تحت الحقول */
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
  // Quick status change
  // =========================================================

  changeStatus(award: Award, newStatus: AwardStatus): void {
    if (award.status === newStatus) return;

    const label = this.getStatusLabel(newStatus);
    if (!confirm(`تغيير حالة "${award.title}" إلى "${label}"؟`)) return;

    this.awardService.updateAwardStatus(award._id, newStatus)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: () => {
          this.showSuccess('تم تحديث الحالة بنجاح');
          this.loadAwards();
        },
        error: (err) => {
          this.errorMessage = err?.error?.message || err?.message || 'فشل تحديث الحالة';
        }
      });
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
