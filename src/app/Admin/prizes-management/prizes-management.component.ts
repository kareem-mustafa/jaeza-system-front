import { Component, OnInit, OnDestroy } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { Subject, takeUntil } from 'rxjs';
import { PrizeService } from '../../core/services/prize.service';
import { Prize } from '../../core/models/prize';

@Component({
  selector: 'app-prizes-management',
  templateUrl: './prizes-management.component.html',
  styleUrls: ['./prizes-management.component.css']
})
export class PrizesManagementComponent implements OnInit, OnDestroy {

  // Data
  prizes: Prize[] = [];
  filteredPrizes: Prize[] = [];  // للبحث client-side

  // State
  isLoading = false;
  isSaving = false;
  errorMessage = '';
  successMessage = '';

  // Modal state
  showModal = false;
  modalMode: 'add' | 'edit' = 'add';
  editingPrize: Prize | null = null;

  // Delete confirm
  showDeleteConfirm = false;
  prizeToDelete: Prize | null = null;

  // Form
  prizeForm!: FormGroup;

  // Search
  searchTerm = '';

  private destroy$ = new Subject<void>();

  constructor(
    private prizeService: PrizeService,
    private fb: FormBuilder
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
      title: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(100)]]
    });
  }

  get titleControl() {
    return this.prizeForm.get('title');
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
        next: (response) => {
          this.prizes = response.data || [];
          this.applySearch();
          this.isLoading = false;
        },
        error: (err) => {
          this.errorMessage = err?.error?.message || err?.message || 'فشل تحميل الجوائز';
          this.isLoading = false;
        }
      });
  }

  // =========================================================
  // Search (client-side)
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
    this.modalMode = 'add';
    this.editingPrize = null;
    this.prizeForm.reset({ title: '' });
    this.showModal = true;
  }

  // =========================================================
  // Modal — Edit
  // =========================================================

  openEditModal(prize: Prize): void {
    this.modalMode = 'edit';
    this.editingPrize = prize;
    this.prizeForm.reset({ title: prize.title });
    this.showModal = true;
  }

  closeModal(): void {
    this.showModal = false;
    this.editingPrize = null;
    this.prizeForm.reset({ title: '' });
  }

  // =========================================================
  // Save (Add or Update)
  // =========================================================

  savePrize(): void {
    if (this.prizeForm.invalid) {
      this.prizeForm.markAllAsTouched();
      return;
    }

    const title = this.titleControl?.value?.trim();
    if (!title) return;

    this.isSaving = true;
    this.errorMessage = '';

    const request$ =
      this.modalMode === 'add'
        ? this.prizeService.addPrize(title)
        : this.prizeService.updatePrize(this.editingPrize!._id, title);

    request$
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (response) => {
          this.isSaving = false;
          this.showSuccess(
            this.modalMode === 'add'
              ? 'تم إضافة الجائزة بنجاح'
              : 'تم تعديل الجائزة بنجاح'
          );
          this.closeModal();
          this.loadPrizes();
        },
        error: (err) => {
          this.isSaving = false;
          this.errorMessage = err?.error?.message || err?.message || 'فشل حفظ الجائزة';
        }
      });
  }

  // =========================================================
  // Delete
  // =========================================================

  confirmDelete(prize: Prize): void {
    this.prizeToDelete = prize;
    this.showDeleteConfirm = true;
  }

  cancelDelete(): void {
    this.prizeToDelete = null;
    this.showDeleteConfirm = false;
  }

  deletePrize(): void {
    if (!this.prizeToDelete) return;

    const id = this.prizeToDelete._id;
    this.isSaving = true;

    this.prizeService.deletePrize(id)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: () => {
          this.isSaving = false;
          this.showSuccess('تم حذف الجائزة بنجاح');
          this.cancelDelete();
          this.loadPrizes();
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

  trackByPrizeId(_: number, prize: Prize): string {
    return prize._id;
  }

  get prizesCount(): number {
    return this.prizes.length;
  }
}
