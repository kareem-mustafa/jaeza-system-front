import { Component, OnInit, OnDestroy, inject } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { Subject, takeUntil, forkJoin } from 'rxjs';
import { CategoryService } from '../../core/services/category.service';
import { PrizeService } from '../../core/services/prize.service';
import { Category, CategoryTitle, CATEGORY_TITLES } from '../../core/models/category';
import { Prize } from '../../core/models/prize';
import { getComponentErrorMessage } from '../../core/utils/error-presentation';
import { ServerFieldErrorState } from '../../core/utils/server-field-error-state';
import { FormRulesService, FormFieldError } from '../../core/services/form-rules.service';
import { FormValidationService } from '../../core/services/form-validation.service';
import { NotificationService } from '../../core/services/notification.service';
import {
  awardTypeIdOf,
  awardTypeTitleWithMap,
  buildRefTitleMap,
} from '../../core/utils/award-scope';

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

  /** خريطة id → title للجائزة، لأن الـtype قد يرجع ObjectId string. */
  private prizeTitleById = new Map<string, string>();

  // أسماء الفئات المسموح بها (enum من الباك إند)
  readonly allowedTitles: readonly CategoryTitle[] = CATEGORY_TITLES;

  // ✅ الجوائز التي لا تملك فئات (النشر العلمي)
  private readonly AWARDS_WITHOUT_CATEGORIES: readonly string[] = [
    'جائزة مساهمة تكليف النشر العلمى',
    'جائزة مساهمة تكليف النشر العلمي',
    'مساهمة تكليف النشر العلمى',
    'مساهمة تكليف النشر العلمي',
  ];

  // State
  isLoading = false;
  isSaving = false;
  private readonly notificationService = inject(NotificationService);

  private _errorMessage = '';
  get errorMessage(): string { return this._errorMessage; }
  set errorMessage(value: string) {
    this._errorMessage = value;
    if (value) this.notificationService.showError(value, value);
  }

  private _successMessage = '';
  get successMessage(): string { return this._successMessage; }
  set successMessage(value: string) {
    this._successMessage = value;
    if (value) this.notificationService.showSuccess(value);
  }

  private _modalErrorMessage = '';
  get modalErrorMessage(): string { return this._modalErrorMessage; }
  set modalErrorMessage(value: string) {
    this._modalErrorMessage = value;
    if (value) this.notificationService.showError(value, value);
  }

  private _modalDeleteError = '';
  get modalDeleteError(): string { return this._modalDeleteError; }
  set modalDeleteError(value: string) {
    this._modalDeleteError = value;
    if (value) this.notificationService.showError(value, value);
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

  // أخطاء الحقول من الـbackend
  readonly serverErrors = new ServerFieldErrorState();

  // Filters
  searchTerm = '';
  selectedPrizeId = '';

  private destroy$ = new Subject<void>();
  private successTimeout?: ReturnType<typeof setTimeout>;

  /** ملخص الأخطاء (للـapp-error-summary). */
  summaryErrors: FormFieldError[] = [];

  /** يركّز على حقل (من ملخص الأخطاء). */
  focusField(key: string): void {
    this.formValidation.focusControl(key);
  }

  constructor(
    private categoryService: CategoryService,
    private prizeService: PrizeService,
    private fb: FormBuilder,
    private formRules: FormRulesService,
    private formValidation: FormValidationService
  ) {}

  ngOnInit(): void {
    this.initForm();
    this.loadInitialData();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();

    if (this.successTimeout) {
      clearTimeout(this.successTimeout);
    }
  }

  // =========================================================
  // Form
  // =========================================================

  private initForm(): void {
    this.categoryForm = this.fb.group({
      // ✅ القيود من قواعد الباك
      title: ['', this.formRules.validators('categoryManagement', 'categoryTitle')],
      type:  ['', this.formRules.validators('categoryManagement', 'prize')],
    });
  }

  get titleControl() { return this.categoryForm.get('title'); }
  get typeControl()  { return this.categoryForm.get('type'); }

  // =========================================================
  // ✅ Computed — الجوائز التي تملك فئات + منطق الإضافة
  // =========================================================

  /**
   * الجوائز التي لا تملك فئات (مثل جائزة النشر العلمي)
   */
  get prizesWithoutCategories(): Prize[] {
    return this.prizes.filter((p) => this.isPrizeWithoutCategories(p));
  }

  /**
   * الجوائز التي تملك فئات (كل الجوائز ما عدا النشر العلمي)
   */
  get prizesWithCategories(): Prize[] {
    return this.prizes.filter((p) => !this.isPrizeWithoutCategories(p));
  }

  /**
   * عدد الفئات الممكن إضافتها = (عدد الفئات المتاحة) × (عدد الجوائز التي تملك فئات)
   */
  get totalPossibleCategories(): number {
    return this.allowedTitles.length * this.prizesWithCategories.length;
  }

  /**
   * هل يمكن إضافة فئات جديدة؟
   */
  get canAddCategory(): boolean {
    if (this.prizes.length === 0) return false;
    if (this.prizesWithCategories.length === 0) return false;
    if (this.allowedTitles.length === 0) return false;

    return this.categories.length < this.totalPossibleCategories;
  }

  /**
   * عدد الفئات التي يمكن إضافتها بعد (للعرض في التولتيب)
   */
  get remainingCategoriesCount(): number {
    return Math.max(0, this.totalPossibleCategories - this.categories.length);
  }

  /**
   * هل هذه الجائزة لا تملك فئات؟
   */
  private isPrizeWithoutCategories(prize: Prize): boolean {
    const title = (prize.title || '').trim();
    if (!title) return false;

    return this.AWARDS_WITHOUT_CATEGORIES.some(
      (t) => title.includes(t) || t.includes(title)
    );
  }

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
          this.prizeTitleById = buildRefTitleMap(this.prizes);
          this.applyFilters();
          this.isLoading = false;
        },
        error: (err) => {
          this.errorMessage = getComponentErrorMessage(err, 'فشل تحميل البيانات');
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
          this.errorMessage = getComponentErrorMessage(err, 'فشل تحميل الفئات');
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
      if (this.selectedPrizeId) {
        const typeId = this.getTypeId(cat);
        if (typeId !== this.selectedPrizeId) return false;
      }

      if (term) {
        return cat.title?.toLowerCase().includes(term);
      }

      return true;
    });
  }

  // =========================================================
  // Helpers
  // =========================================================

  getTypeId(category: Category): string {
    // الـtype قد يرجع ObjectId string أو Prize populated — المصدر المشترك
    // يتعامل مع الاثنين.
    return awardTypeIdOf(category);
  }

  getPrizeTitle(category: Category): string {
    return awardTypeTitleWithMap(category, this.prizeTitleById) || '-';
  }

  // =========================================================
  // Modal — Add
  // =========================================================

  openAddModal(): void {
    this.modalErrorMessage = '';
    this.errorMessage = '';
    this.serverErrors.clearAll();

    // ✅ تحقق 1: لا توجد جوائز
    if (this.prizes.length === 0) {
      this.notificationService.showError(
        'يجب إضافة جائزة واحدة على الأقل أولًا',
        'لا توجد جوائز'
      );
      return;
    }

    // ✅ تحقق 2: كل الجوائز لا تملك فئات
    if (this.prizesWithCategories.length === 0) {
      this.notificationService.showError(
        'كل الجوائز المتاحة لا تملك فئات',
        'لا يوجد فئات'
      );
      return;
    }

    // ✅ تحقق 3: كل التركيبات أُضيفت
    if (this.categories.length >= this.totalPossibleCategories) {
      this.notificationService.showError(
        'تم إضافة جميع الفئات لكل الجوائز المتاحة',
        'لا يوجد جديد للإضافة'
      );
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

  fieldError(controlName: 'title' | 'type'): string {
    const serverError = this.serverErrors.message(controlName);
    if (serverError) return serverError;

    const control = this.categoryForm.get(controlName);
    if (!control?.touched) return '';

    // ✅ كل الرسايل من الباك
    for (const errorKey of Object.keys(control.errors || {})) {
      const message = this.formRules.errorMessage(
        'categoryManagement',
        controlName === 'title' ? 'categoryTitle' : 'prize',
        errorKey,
        control.errors?.[errorKey],
      );
      if (message) return message;
    }

    return '';
  }

  /** ✅ هينت الحقل من الباك. */
  fieldHint(controlName: 'title' | 'type'): string {
    return this.formRules.hint(
      'categoryManagement',
      controlName === 'title' ? 'categoryTitle' : 'prize',
    );
  }

  onFieldInput(controlName: 'title' | 'type'): void {
    this.serverErrors.clear(controlName);
  }

  // =========================================================
  // Save
  // =========================================================

  saveCategory(): void {
    if (this.categoryForm.invalid) {
      this.categoryForm.markAllAsTouched();
      this.summaryErrors = this.formValidation.summaryFromForm(
        this.categoryForm,
        'categoryManagement',
        { title: 'categoryTitle', type: 'prize' },
      );
      this.formValidation.focusFirstInvalid(this.categoryForm);
      return;
    }

    const title = this.titleControl?.value as CategoryTitle;
    const type  = this.typeControl?.value as string;

    if (!title || !type) return;

    // ✅ تحقق: اسم الفئة مسموح
    if (!this.allowedTitles.includes(title)) {
      this.modalErrorMessage = 'اسم الفئة غير مسموح به';
      return;
    }

    // ✅ تحقق: الجائزة المختارة ليها فئات فعلاً
    const selectedPrize = this.prizes.find((p) => p._id === type);
    if (selectedPrize && this.isPrizeWithoutCategories(selectedPrize)) {
      this.modalErrorMessage = 'هذه الجائزة لا تقبل فئات';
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
          this.modalDeleteError = this.serverErrors.apply(err, 'فشل حذف الفئة');
        }
      });
  }

  // =========================================================
  // Misc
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