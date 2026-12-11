import { Component, OnInit, OnDestroy, inject } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { Subject, takeUntil } from 'rxjs';
import { PrizeService } from '../../core/services/prize.service';
import { Prize, PrizeTitle, PRIZE_TITLES } from '../../core/models/prize';
import { getComponentErrorMessage } from '../../core/utils/error-presentation';
import { ServerFieldErrorState } from '../../core/utils/server-field-error-state';
import { FormRulesService, FormFieldError } from '../../core/services/form-rules.service';
import { FormValidationService } from '../../core/services/form-validation.service';
import { NotificationService } from '../../core/services/notification.service';

@Component({
  selector: 'app-prizes-management',
  templateUrl: './prizes-management.component.html',
  styleUrls: ['./prizes-management.component.css']
})
export class PrizesManagementComponent implements OnInit, OnDestroy {

  // ========== Data ==========
  prizes: Prize[] = [];
  filteredPrizes: Prize[] = [];

  // ========== State ==========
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
      (this.notificationService as any).showError(value, value);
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
      (this.notificationService as any).showError(value, value);
    }
  }

  private _modalDeleteError = '';
  get modalDeleteError(): string {
    return this._modalDeleteError;
  }

  set modalDeleteError(value: string) {
    this._modalDeleteError = value;
    if (value) {
      (this.notificationService as any).showError(value, value);
    }
  }

  // ========== Modal state ==========
  showModal = false;
  modalMode: 'add' | 'edit' = 'add';
  editingPrize: Prize | null = null;

  // ========== Delete confirm ==========
  showDeleteConfirm = false;
  prizeToDelete: Prize | null = null;

  // ========== Form ==========
  prizeForm!: FormGroup;

  // أخطاء الحقول الراجعة من الـbackend
  readonly serverErrors = new ServerFieldErrorState();

  // ========== Search ==========
  searchTerm = '';

  // ========== قائمة الجوائز الثابتة (Enum) ==========
  readonly prizeTitles = PRIZE_TITLES;

  private destroy$ = new Subject<void>();

  /** ملخص الأخطاء (للـapp-error-summary). */
  summaryErrors: FormFieldError[] = [];

  /** يركّز على حقل (من ملخص الأخطاء). */
  focusField(key: string): void {
    this.formValidation.focusControl(key);
  }

  constructor(
    private prizeService: PrizeService,
    private fb: FormBuilder,
    private formRules: FormRulesService,
    private formValidation: FormValidationService
  ) {}

  ngOnInit(): void {
    this.initForm();
    this.loadPrizes();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  // =========================================================
  // Form
  // =========================================================

  private initForm(): void {
    this.prizeForm = this.fb.group({
      // ✅ القيود من قواعد الباك
      title: ['', this.formRules.validators('prizeManagement', 'prizeTitle')],
    });
  }

  get titleControl() {
    return this.prizeForm.get('title');
  }

  // =========================================================
  // العناوين المتاحة للإضافة (غير مضافة مسبقاً)
  // =========================================================

  get availableTitlesForAdd(): PrizeTitle[] {
    const used = new Set(
      this.prizes.map(p => (p.title || '').trim())
    );
    return this.prizeTitles.filter(t => !used.has(t));
  }

  // =========================================================
  // Load
  // =========================================================

  loadPrizes(): void {
    this.isLoading = true;
    this.errorMessage = '';

    this.prizeService.getPrizes()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (response: any) => {
          this.prizes = response.data || [];
          this.applySearch();
          this.isLoading = false;
        },
        error: (err: any) => {
          this.errorMessage = getComponentErrorMessage(
            err,
            'فشل تحميل الجوائز'
          );
          this.isLoading = false;
        }
      });
  }

  // =========================================================
  // Search
  // =========================================================

  onSearchInput(event: Event): void {
    this.searchTerm = (event.target as HTMLInputElement).value;
    this.applySearch();
  }

  private applySearch(): void {
    const term = this.searchTerm.trim().toLowerCase();
    if (!term) {
      this.filteredPrizes = [...this.prizes];
      return;
    }
    this.filteredPrizes = this.prizes.filter((p) =>
      p.title?.toLowerCase().includes(term)
    );
  }

  clearSearch(): void {
    this.searchTerm = '';
    this.applySearch();
  }

  // =========================================================
  // Modal — Add
  // =========================================================

  openAddModal(): void {
    this.modalErrorMessage = '';
    this.errorMessage = '';
    this.serverErrors.clearAll();

    // ✅ لو كل الجوائز مضافة → نوقف بهدوء بدون فتح المودال
    if (this.availableTitlesForAdd.length === 0) {
      (this.notificationService as any).showError(
        'تم إضافة جميع أنواع الجوائز المتاحة بالفعل',
        'لا يوجد جديد للإضافة'
      );
      return;
    }

    this.modalMode = 'add';
    this.editingPrize = null;
    this.prizeForm.reset({ title: '' });
    this.showModal = true;
  }

  // =========================================================
  // Modal — Edit
  // =========================================================

  openEditModal(prize: Prize): void {
    this.modalErrorMessage = '';
    this.serverErrors.clearAll();
    this.modalMode = 'edit';
    this.editingPrize = prize;
    this.prizeForm.reset({ title: prize.title });
    this.showModal = true;
  }

  closeModal(): void {
    this.showModal = false;
    this.editingPrize = null;
    this.modalErrorMessage = '';
    this.serverErrors.clearAll();
    this.prizeForm.reset({ title: '' });
  }

  // =========================================================
  // Field errors
  // =========================================================

  fieldError(controlName: 'title'): string {
    const serverError = this.serverErrors.message(controlName);
    if (serverError) return serverError;

    const control = this.prizeForm.get(controlName);
    if (!control?.touched) return '';

    // ✅ كل الرسايل من الباك
    for (const errorKey of Object.keys(control.errors || {})) {
      const message = this.formRules.errorMessage(
        'prizeManagement',
        'prizeTitle',
        errorKey,
        control.errors?.[errorKey],
      );
      if (message) return message;
    }

    return '';
  }

  /** ✅ هينت الحقل من الباك. */
  fieldHint(controlName: 'title'): string {
    return this.formRules.hint('prizeManagement', 'prizeTitle');
  }

  onFieldInput(controlName: 'title'): void {
    this.serverErrors.clear(controlName);
  }

  // =========================================================
  // Save
  // =========================================================

  savePrize(): void {
    if (this.prizeForm.invalid) {
      this.prizeForm.markAllAsTouched();
      this.summaryErrors = this.formValidation.summaryFromForm(
        this.prizeForm,
        'prizeManagement',
        { title: 'prizeTitle' },
      );
      this.formValidation.focusFirstInvalid(this.prizeForm);
      return;
    }

    const title = this.titleControl?.value as PrizeTitle;
    if (!title) return;

    this.isSaving = true;
    this.modalErrorMessage = '';

    const request$ =
      this.modalMode === 'add'
        ? this.prizeService.addPrize(title)
        : this.prizeService.updatePrize(this.editingPrize!._id, title);

    request$
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res: any) => {
          this.isSaving = false;
          this.showSuccess(
            res?.message ||
              (this.modalMode === 'add'
                ? 'تم إضافة الجائزة بنجاح'
                : 'تم تعديل الجائزة بنجاح')
          );
          this.closeModal();
          this.loadPrizes();
        },
        error: (err: any) => {
          this.isSaving = false;
          this.modalErrorMessage = this.serverErrors.apply(err, 'فشل حفظ الجائزة');
        }
      });
  }

  // =========================================================
  // Delete
  // =========================================================

  confirmDelete(prize: Prize): void {
    this.modalDeleteError = '';
    this.prizeToDelete = prize;
    this.showDeleteConfirm = true;
  }

  cancelDelete(): void {
    this.prizeToDelete = null;
    this.modalDeleteError = '';
    this.showDeleteConfirm = false;
  }

  deletePrize(): void {
    if (!this.prizeToDelete) return;

    const id = this.prizeToDelete._id;
    this.isSaving = true;
    this.modalDeleteError = '';

    this.prizeService.deletePrize(id)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res: any) => {
          this.isSaving = false;
          this.showSuccess(res?.message || 'تم حذف الجائزة بنجاح');
          this.cancelDelete();
          this.loadPrizes();
        },
        error: (err: any) => {
          this.isSaving = false;
          this.modalDeleteError = this.serverErrors.apply(err, 'فشل حذف الجائزة');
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

  trackByPrizeId(_: number, prize: Prize): string {
    return prize._id;
  }

  get prizesCount(): number {
    return this.prizes.length;
  }
}