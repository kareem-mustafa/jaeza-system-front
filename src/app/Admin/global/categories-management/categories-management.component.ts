import { Component, OnInit, OnDestroy, inject } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { Subject, takeUntil, forkJoin } from 'rxjs';
import { CategoryService } from '../../../core/services/category.service';
import { PrizeService } from '../../../core/services/prize.service';
import { Category, CategoryTitle, CATEGORY_TITLES } from '../../../core/models/category';
import { Prize } from '../../../core/models/prize';
import { getComponentErrorMessage } from '../../../core/utils/error-presentation';
import { ServerFieldErrorState } from '../../../core/utils/server-field-error-state';
import { NotificationService } from '../../../core/services/notification.service';

@Component({
  selector: 'app-categories-management',
  templateUrl: './categories-management.component.html',
  styleUrls: ['./categories-management.component.css']
})
export class CategoriesManagementComponent implements OnInit, OnDestroy {

  // Data
  categories: Category[] = [];
  filteredCategories: Category[] = [];
  prizes: Prize[] = [];

  // ✅ قائمة أسماء الفئات المسموح بها (enum من الباك إند)
  // لازم تكون readonly عشان تتوافق مع CATEGORY_TITLES المعرّفة كـ readonly
  readonly allowedTitles: readonly CategoryTitle[] = CATEGORY_TITLES;

  // State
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

  private _modalDeleteError = '';
  get modalDeleteError(): string {
    return this._modalDeleteError;
  }

  set modalDeleteError(value: string) {
    this._modalDeleteError = value;
    if (value) {
      this.notificationService.showError(value, value);
    }
  }

  // Modal state
  showModal = false;
  modalMode: 'add' | 'edit' = 'add';
  editingCategory: Category | null = null;

  // Delete confirm
  showDeleteConfirm = false;
  categoryToDelete: Category | null = null;

  // Form
  categoryForm!: FormGroup;

  // أخطاء الحقول الراجعة من الـbackend (اسم الفئة / الجائزة)
  readonly serverErrors = new ServerFieldErrorState();

  // Filters
  searchTerm = '';
  selectedPrizeId = '';

  private destroy$ = new Subject<void>();
  private successTimeout?: ReturnType<typeof setTimeout>;

  constructor(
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

    // ✅ إلغاء أي timeout معلّق عشان نتجنب memory leak
    if (this.successTimeout) {
      clearTimeout(this.successTimeout);
    }
  }

  // =========================================================
  // Form
  // =========================================================

  private initForm(): void {
    this.categoryForm = this.fb.group({
      title: ['', [Validators.required]],
      type:  ['', [Validators.required]]
    });
  }

  get titleControl() { return this.categoryForm.get('title'); }
  get typeControl()  { return this.categoryForm.get('type'); }

  // =========================================================
  // Load
  // =========================================================

  private loadInitialData(): void {
    this.isLoading = true;
    this.errorMessage = '';

    forkJoin({
      categories: this.categoryService.getCategories(),
      prizes: this.prizeService.getPrizes()
    })
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: ({ categories, prizes }) => {
          this.categories = categories.data || [];
          this.prizes = prizes.data || [];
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

  loadCategories(): void {
    this.isLoading = true;
    this.errorMessage = '';

    this.categoryService.getCategories()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (response) => {
          this.categories = response.data || [];
          this.applyFilters();
          this.isLoading = false;
        },
        error: (err) => {
          this.errorMessage = getComponentErrorMessage(
            err,
            'فشل تحميل الفئات'
          );
          this.isLoading = false;
        }
      });
  }

  // =========================================================
  // Filters (client-side)
  // =========================================================

  onSearchInput(event: Event): void {
    this.searchTerm = (event.target as HTMLInputElement).value;
    this.applyFilters();
  }

  onPrizeFilterChange(prizeId: string): void {
    this.selectedPrizeId = prizeId;
    this.applyFilters();
  }

  clearFilters(): void {
    this.searchTerm = '';
    this.selectedPrizeId = '';
    this.applyFilters();
  }

  private applyFilters(): void {
    const term = this.searchTerm.trim().toLowerCase();

    this.filteredCategories = this.categories.filter((cat) => {
      // فلترة بالجائزة
      if (this.selectedPrizeId) {
        const typeId = this.getTypeId(cat);
        if (typeId !== this.selectedPrizeId) return false;
      }

      // البحث بالاسم
      if (term) {
        return cat.title?.toLowerCase().includes(term);
      }

      return true;
    });
  }

  // =========================================================
  // Helpers — استخراج بيانات الجائزة من الحقل type
  // =========================================================

  getTypeId(category: Category): string {
    if (!category.type) return '';
    if (typeof category.type === 'string') return category.type;
    return category.type._id || '';
  }

  getPrizeTitle(category: Category): string {
    if (!category.type) return '-';

    if (typeof category.type === 'string') {
      const prize = this.prizes.find((p) => p._id === category.type);
      return prize?.title || '-';
    }

    return category.type.title || '-';
  }

  // =========================================================
  // Modal — Add
  // =========================================================

  openAddModal(): void {
    this.modalErrorMessage = '';
    this.errorMessage = '';
    this.serverErrors.clearAll();

    if (this.prizes.length === 0) {
      this.errorMessage = 'لازم تضيف جائزة واحدة على الأقل الأول';
      return;
    }

    this.modalMode = 'add';
    this.editingCategory = null;
    this.categoryForm.reset({ title: '', type: '' });
    this.showModal = true;
  }

  // =========================================================
  // Modal — Edit
  // =========================================================

  openEditModal(category: Category): void {
    this.modalErrorMessage = '';
    this.serverErrors.clearAll();
    this.modalMode = 'edit';
    this.editingCategory = category;
    this.categoryForm.reset({
      title: category.title,
      type: this.getTypeId(category)
    });
    this.showModal = true;
  }

  closeModal(): void {
    this.showModal = false;
    this.editingCategory = null;
    this.modalErrorMessage = '';
    this.serverErrors.clearAll();
    this.categoryForm.reset({ title: '', type: '' });
  }

  // =========================================================
  // Field errors
  // =========================================================

  /**
   * الرسالة اللي بتظهر تحت الحقل: خطأ الـbackend الأول (هو الأدق)،
   * وبعده خطأ الـclient لو الـbackend مدافيش حاجة.
   */
  fieldError(controlName: 'title' | 'type'): string {
    const serverError = this.serverErrors.message(controlName);
    if (serverError) return serverError;

    const control = this.categoryForm.get(controlName);
    if (control?.touched && control.hasError('required')) {
      return controlName === 'title' ? 'اسم الفئة مطلوب' : 'الجائزة مطلوبة';
    }

    return '';
  }

  /** المستخدم عدّل الحقل → الخطأ يتحمل على طول */
  onFieldInput(controlName: 'title' | 'type'): void {
    this.serverErrors.clear(controlName);
  }

  // =========================================================
  // Save (Add or Update)
  // =========================================================

  saveCategory(): void {
    if (this.categoryForm.invalid) {
      this.categoryForm.markAllAsTouched();
      return;
    }

    const title = this.titleControl?.value as CategoryTitle;
    const type  = this.typeControl?.value as string;

    if (!title || !type) return;

    // تحقق احتياطي: القيمة ضمن القيم المسموح بها
    if (!this.allowedTitles.includes(title)) {
      this.modalErrorMessage = 'اسم الفئة غير مسموح به';
      return;
    }

    this.isSaving = true;
    this.modalErrorMessage = '';

    const request$ =
      this.modalMode === 'add'
        ? this.categoryService.addCategory(title, type)
        : this.categoryService.updateCategory(this.editingCategory!._id, title, type);

    request$
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          this.isSaving = false;
          this.showSuccess(
            res?.message ||
              (this.modalMode === 'add'
                ? 'تم إضافة الفئة بنجاح'
                : 'تم تعديل الفئة بنجاح')
          );
          this.closeModal();
          this.loadCategories();
        },
        error: (err) => {
          this.isSaving = false;
          // أخطاء الحقول بتظهر تحت كل حقل، والـbanner بياخد الباقي بس
          // (بيبقى فاضي لو كل الخطأ راح على حقول عشان ما نكررش الكلام).
          this.modalErrorMessage = this.serverErrors.apply(err, 'فشل حفظ الفئة');
        }
      });
  }

  // =========================================================
  // Delete
  // =========================================================

  confirmDelete(category: Category): void {
    this.modalDeleteError = '';
    this.categoryToDelete = category;
    this.showDeleteConfirm = true;
  }

  cancelDelete(): void {
    this.categoryToDelete = null;
    this.modalDeleteError = '';
    this.showDeleteConfirm = false;
  }

  deleteCategory(): void {
    if (!this.categoryToDelete) return;

    const id = this.categoryToDelete._id;
    this.isSaving = true;
    this.modalDeleteError = '';

    this.categoryService.deleteCategory(id)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          this.isSaving = false;
          this.showSuccess(res?.message || 'تم حذف الفئة بنجاح');
          this.cancelDelete();
          this.loadCategories();
        },
        error: (err) => {
          this.isSaving = false;
          // مفيش form هنا، فالكل بيروح للـbanner
          this.modalDeleteError = this.serverErrors.apply(err, 'فشل حذف الفئة');
        }
      });
  }

  // =========================================================
  // Helpers
  // =========================================================

  private showSuccess(message: string): void {
    this.successMessage = message;

    if (this.successTimeout) {
      clearTimeout(this.successTimeout);
    }

    this.successTimeout = setTimeout(() => {
      this.successMessage = '';
    }, 3000);
  }

  trackByCategoryId(_: number, category: Category): string {
    return category._id;
  }

  get categoriesCount(): number {
    return this.categories.length;
  }

  get hasActiveFilters(): boolean {
    return !!(this.searchTerm || this.selectedPrizeId);
  }
}
