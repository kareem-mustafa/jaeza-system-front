import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import {
  FormBuilder,
  FormGroup,
  ValidatorFn,
  Validators,
} from '@angular/forms';
import {
  Subject,
  debounceTime,
  distinctUntilChanged,
  takeUntil,
  finalize,
} from 'rxjs';

import { AuthorService } from '../../core/services/author.service';
import { CollegeDepartmentService } from '../../core/services/college-department.service';
import { NotificationService } from '../../core/services/notification.service';
import { Author, AuthorPayload } from '../../core/models/author';
import { CollegeWithDepartments } from '../../core/models/college-department';
import { SCIENTIFIC_DEGREES } from '../../core/models/auth';
import {
  extractBackendFieldErrors,
  humanizeValidationMessage,
} from '../../core/utils/backend-validation-errors';
import { getComponentErrorMessage } from '../../core/utils/error-presentation';

type ModalMode = 'create' | 'edit' | 'view';

/**
 * إدارة المؤلفين — CRUD على /api/authors.
 * - من جامعة قنا: الكلية والقسم من القوائم (الرقم القومي إجباري).
 * - خارج الجامعة: الجامعة والكلية والقسم نص حر اختياري.
 */
@Component({
  selector: 'app-authors-management',
  templateUrl: './authors-management.component.html',
  styleUrls: ['./authors-management.component.css'],
})
export class AuthorsManagementComponent implements OnInit, OnDestroy {
  private readonly fb = inject(FormBuilder);
  private readonly authorService = inject(AuthorService);
  private readonly cdService = inject(CollegeDepartmentService);
  private readonly notificationService = inject(NotificationService);
  private readonly destroy$ = new Subject<void>();
  private readonly searchInput$ = new Subject<string>();

  // List
  authors: Author[] = [];
  isLoading = false;
  total = 0;
  pages = 0;
  page = 1;
  limit = 10;

  // Filters (null = الكل)
  searchTerm = '';
  belongsToQUFilter: boolean | null = null;

  // College tree
  collegeTree: CollegeWithDepartments[] = [];
  collegeTreeLoading = false;
  collegeTreeError = '';

  // Modal
  modalMode: ModalMode | null = null;
  selectedAuthor: Author | null = null;
  saving = false;
  form!: FormGroup;
  fieldErrors: Record<string, string> = {};

  // Delete confirmation
  deleteTarget: Author | null = null;
  deleting = false;

  readonly ACADEMIC_DEGREE_OPTIONS = SCIENTIFIC_DEGREES;

  ngOnInit(): void {
    this.buildForm();

    this.searchInput$
      .pipe(debounceTime(350), distinctUntilChanged(), takeUntil(this.destroy$))
      .subscribe((value) => {
        this.searchTerm = value;
        this.page = 1;
        this.loadAuthors();
      });

    this.loadAuthors();
    this.loadCollegeTree();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  /* ===== Notifications ===== */
  private showError(message: string): void {
    this.notificationService.showError(message, message);
  }

  private showSuccess(message: string): void {
    this.notificationService.showSuccess(message);
  }

  /* ===== College tree ===== */
  private loadCollegeTree(): void {
    this.collegeTreeLoading = true;
    this.collegeTreeError = '';

    this.cdService
      .getCollegeDepartmentTree()
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => (this.collegeTreeLoading = false)),
      )
      .subscribe({
        next: (res) => (this.collegeTree = res.data || []),
        error: () => {
          this.collegeTree = [];
          this.collegeTreeError =
            'تعذّر تحميل الكليات والأقسام — حاول مرة أخرى';
        },
      });
  }

  /** القيمة الحالية بتتضاف لو مش موجودة (سجل قديم أو نص حر). */
  collegeOptions(): string[] {
    const titles = this.collegeTree
      .map((c) => c.title)
      .filter((t): t is string => !!t);
    const current = String(this.form?.get('college')?.value || '').trim();
    return current && !titles.includes(current) ? [current, ...titles] : titles;
  }

  departmentOptions(): string[] {
    const collegeTitle = String(this.form?.get('college')?.value || '').trim();
    const college = this.collegeTree.find((c) => c.title === collegeTitle);
    const titles = (college?.departments || [])
      .map((d) => d.title)
      .filter((t): t is string => !!t);
    const current = String(this.form?.get('department')?.value || '').trim();
    return current && !titles.includes(current) ? [current, ...titles] : titles;
  }

  onCollegeChange(): void {
    this.form.get('department')?.setValue('', { emitEvent: false });
  }

  /* ===== Form ===== */
  private buildForm(): void {
    this.form = this.fb.group({
      belongsToQU: [true, Validators.required],
      nationalId: ['', [Validators.pattern(/^\d{14}$/)]],
      nameAr: ['', [Validators.required, Validators.minLength(3)]],
      nameEn: ['', [Validators.required, Validators.minLength(3)]],
      email: ['', [Validators.required, Validators.email]],
      job: ['', Validators.required],
      academicDegree: ['', Validators.required],
      university: [''],
      college: ['', Validators.required],
      department: ['', Validators.required],
    });

    this.form
      .get('belongsToQU')!
      .valueChanges.pipe(takeUntil(this.destroy$))
      .subscribe((belongs: boolean) =>
        this.updateAffiliationValidators(belongs),
      );

    this.updateAffiliationValidators(true);
  }

  private updateAffiliationValidators(belongs: boolean): void {
    for (const name of ['college', 'department']) {
      const control = this.form.get(name)!;
      if (belongs) {
        control.setValidators([Validators.required]);
      } else {
        control.clearValidators();
      }
      control.updateValueAndValidity({ emitEvent: false });
    }

    const nationalIdValidators: ValidatorFn[] = [
      Validators.pattern(/^\d{14}$/),
    ];
    if (belongs) nationalIdValidators.unshift(Validators.required);
    const nationalId = this.form.get('nationalId')!;
    nationalId.setValidators(nationalIdValidators);
    nationalId.updateValueAndValidity({ emitEvent: false });

    const university = this.form.get('university')!;
    if (belongs) university.setValue('', { emitEvent: false });
    university.updateValueAndValidity({ emitEvent: false });
  }

  f(name: string) {
    return this.form.get(name);
  }

  fieldError(name: string): string {
    return this.fieldErrors[name] || '';
  }

  invalidHint(name: string): string {
    const errors = this.form.get(name)?.errors;
    if (!errors) return 'قيمة غير صالحة';

    if (errors['required']) {
      return name === 'nationalId'
        ? 'الرقم القومي مطلوب إذا كان المؤلف من جامعة قنا'
        : 'هذا الحقل مطلوب';
    }
    if (errors['email']) return 'بريد إلكتروني غير صالح';
    if (errors['pattern']) {
      return name === 'nationalId'
        ? 'الرقم القومي لازم يكون 14 رقم'
        : 'قيمة غير صالحة';
    }
    if (errors['minlength']) {
      return `القيمة قصيرة (الحد الأدنى ${errors['minlength'].requiredLength} أحرف)`;
    }
    return 'قيمة غير صالحة';
  }

  /* ===== Load / Filters / Pagination ===== */
  loadAuthors(): void {
    this.isLoading = true;

    this.authorService
      .getAuthors({
        page: this.page,
        limit: this.limit,
        search: this.searchTerm || undefined,
        belongsToQU: this.belongsToQUFilter ?? undefined,
      })
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => (this.isLoading = false)),
      )
      .subscribe({
        next: (res) => {
          this.authors = res.data || [];
          this.total = res.pagination?.total ?? this.authors.length;
          this.pages = res.pagination?.pages ?? 1;
          this.page = res.pagination?.page ?? this.page;
        },
        error: (err) => {
          this.authors = [];
          this.showError(
            getComponentErrorMessage(err, 'تعذّر تحميل قائمة المؤلفين'),
          );
        },
      });
  }

  onSearchInput(event: Event): void {
    this.searchInput$.next((event.target as HTMLInputElement).value);
  }

  onBelongsFilterChange(value: string): void {
    this.belongsToQUFilter = value === 'all' ? null : value === 'true';
    this.page = 1;
    this.loadAuthors();
  }

  resetFilters(): void {
    this.searchTerm = '';
    this.belongsToQUFilter = null;
    this.page = 1;
    this.loadAuthors();
  }

  goToPage(p: number): void {
    if (p < 1 || p > this.pages || p === this.page) return;
    this.page = p;
    this.loadAuthors();
  }

  /* ===== Modal ===== */
  openCreateModal(): void {
    this.fieldErrors = {};
    this.selectedAuthor = null;
    this.modalMode = 'create';

    this.form.reset({
      belongsToQU: true,
      nationalId: '',
      nameAr: '',
      nameEn: '',
      email: '',
      job: '',
      academicDegree: '',
      university: '',
      college: '',
      department: '',
    });
    this.updateAffiliationValidators(true);
  }

  viewAuthor(author: Author): void {
    this.fieldErrors = {};
    this.selectedAuthor = author;
    this.modalMode = 'view';
  }

  editAuthor(author: Author): void {
    this.fieldErrors = {};
    this.selectedAuthor = author;
    this.modalMode = 'edit';

    this.form.reset({
      belongsToQU: author.belongsToQU,
      nationalId: author.nationalId || '',
      nameAr: author.nameAr || '',
      nameEn: author.nameEn || '',
      email: author.email || '',
      job: author.job || '',
      academicDegree: author.academicDegree || '',
      university: author.university || '',
      college: author.college || '',
      department: author.department || '',
    });
    this.updateAffiliationValidators(!!author.belongsToQU);
  }

  get modalTitle(): string {
    if (this.modalMode === 'create') return 'إضافة مؤلف جديد';
    if (this.modalMode === 'edit') return 'تعديل بيانات المؤلف';
    return 'بيانات المؤلف';
  }

  get modalIcon(): string {
    if (this.modalMode === 'create') return 'fa-feather-pointed';
    if (this.modalMode === 'edit') return 'fa-user-edit';
    return 'fa-address-card';
  }

  closeModal(): void {
    this.modalMode = null;
    this.selectedAuthor = null;
    this.fieldErrors = {};
  }

  saveAuthor(): void {
    if (this.modalMode !== 'create' && this.modalMode !== 'edit') return;

    this.fieldErrors = {};

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const payload = this.buildPayload();
    this.saving = true;

    const request$ =
      this.modalMode === 'create'
        ? this.authorService.createAuthor(payload)
        : this.authorService.updateAuthor(this.selectedAuthor!._id, payload);

    request$.pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.saving = false;
        this.showSuccess(res.message || 'تم حفظ بيانات المؤلف بنجاح');
        this.closeModal();
        this.loadAuthors();
      },
      error: (err) => {
        this.saving = false;
        this.applyBackendErrors(err);
      },
    });
  }

  private buildPayload(): AuthorPayload {
    const v = this.form.getRawValue();
    const text = (value: unknown) => String(value || '').trim();

    const payload: AuthorPayload = {
      belongsToQU: !!v.belongsToQU,
      nameAr: text(v.nameAr),
      nameEn: text(v.nameEn),
      email: text(v.email),
      job: text(v.job),
      academicDegree: text(v.academicDegree),
      // "" بيشيل القيمة القديمة في التعديل
      nationalId: text(v.nationalId),
      college: text(v.college),
      department: text(v.department),
    };

    if (!payload.belongsToQU) payload.university = text(v.university);

    return payload;
  }

  private applyBackendErrors(err: unknown): void {
    const fieldErrors = extractBackendFieldErrors(err);

    if (!fieldErrors.length) {
      this.showError(getComponentErrorMessage(err, 'تعذّر حفظ بيانات المؤلف'));
      return;
    }

    const mapped: Record<string, string> = {};
    for (const { path, message } of fieldErrors) {
      const key = path.includes('.') ? path.split('.').pop()! : path;
      mapped[key] = humanizeValidationMessage(message);
    }
    this.fieldErrors = mapped;
  }

  /* ===== Delete ===== */
  openDeleteModal(author: Author): void {
    this.deleteTarget = author;
  }

  closeDeleteModal(): void {
    if (!this.deleting) this.deleteTarget = null;
  }

  confirmDelete(): void {
    const author = this.deleteTarget;
    if (!author || this.deleting) return;

    this.deleting = true;
    this.authorService
      .deleteAuthor(author._id)
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => (this.deleting = false)),
      )
      .subscribe({
        next: (res) => {
          this.showSuccess(res.message || 'تم حذف المؤلف بنجاح');
          this.deleteTarget = null;
          if (this.authors.length === 1 && this.page > 1) this.page--;
          this.loadAuthors();
        },
        error: (err) =>
          this.showError(getComponentErrorMessage(err, 'تعذّر حذف المؤلف')),
      });
  }

  /* ===== Helpers ===== */
  affiliationDetail(author: Author): string {
    return [author.university, author.college, author.department]
      .map((part) => (part || '').trim())
      .filter(Boolean)
      .join(' — ');
  }

  affiliationLabel(author: Author): string {
    return (
      this.affiliationDetail(author) ||
      (author.belongsToQU ? 'جامعة قنا' : 'خارج الجامعة')
    );
  }

  trackByAuthorId(_: number, author: Author): string {
    return author._id;
  }
}