import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import {
  Subject,
  debounceTime,
  distinctUntilChanged,
  takeUntil,
  finalize,
} from 'rxjs';

import { AuthorService } from '../../core/services/author.service';
import { CollegeDepartmentService } from '../../core/services/college-department.service';
import { ConfirmationService } from '../../core/services/confirmation.service';
import { Author, AuthorPayload } from '../../core/models/author';
import { CollegeWithDepartments } from '../../core/models/college-department';
import { SCIENTIFIC_DEGREES } from '../../core/models/auth';
import {
  extractBackendFieldErrors,
  humanizeValidationMessage,
} from '../../core/utils/backend-validation-errors';
import { getComponentErrorMessage } from '../../core/utils/error-presentation';
import { NotificationService } from '../../core/services/notification.service';

type ModalMode = 'create' | 'edit' | 'view';

/**
 * ✅ إدارة المؤلفين — صفحة CRUD خاصة بصاحب البيانات (owner = المستخدم الحالي)
 *    Backend: /api/authors (POST/GET/PUT/DELETE)
 *    متاحة لدور: المتقدم + المحكّم (اللي بيبعتوا تطبيقات ويحتاجوا مؤلفين)
 *
 *    الانتساب مشروط:
 *    - من جامعة قنا: الكلية والقسم dropdowns (قيمها الـtitle)
 *      من `GET /colleges/with-departments`، ومافيش حقل الجامعة أصلاً
 *      (الجامعة محسومة من الـflag).
 *    - خارج الجامعة: university/college/department نص حر اختياري.
 */
@Component({
  selector: 'app-authors-management',
  templateUrl: './authors-management.component.html',
  styleUrls: ['./authors-management.component.css'],
})
export class AuthorsManagementComponent implements OnInit, OnDestroy {
  private fb = inject(FormBuilder);
  private authorService = inject(AuthorService);
  private cdService = inject(CollegeDepartmentService);
  private confirmationService = inject(ConfirmationService);
  private readonly notificationService = inject(NotificationService);
  private destroy$ = new Subject<void>();

  private searchInput$ = new Subject<string>();

  // ====== List state (server-driven pagination) ======
  authors: Author[] = [];
  isLoading = false;
  total = 0;
  pages = 0;
  page = 1;
  limit = 10;

  // ====== Filters ======
  searchTerm = '';
  /** null = الكل */
  belongsToQUFilter: boolean | null = null;

  // ====== UI messages ======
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

  // ====== College tree (dropdowns للانتساب التبع الجامعة) ======
  /** شجرة الكليات وأقسامها — من `GET /colleges/with-departments` (عامة). */
  collegeTree: CollegeWithDepartments[] = [];
  collegeTreeLoading = false;
  collegeTreeError = '';

  // ====== Modal ======
  modalMode: ModalMode | null = null;
  selectedAuthor: Author | null = null;
  saving = false;
  form!: FormGroup;
  fieldErrors: Record<string, string> = {};

  readonly SCIENTIFIC_DEGREES = SCIENTIFIC_DEGREES;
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

  /* ============================================================
     College tree (dropdowns)
     ============================================================ */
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

  /** أسماء الكليات (بنضيف القيمة الحالية لو مش موجودة — سجل قديم/نص حر). */
  collegeOptions(): string[] {
    const titles = this.collegeTree
      .map((c) => c.title)
      .filter((t): t is string => !!t);
    const current = String(this.form?.get('college')?.value || '').trim();
    if (current && !titles.includes(current)) return [current, ...titles];
    return titles;
  }

  /** أقسام الكلية المختارة (بنضيف القيمة الحالية لو مش موجودة). */
  departmentOptions(): string[] {
    const collegeTitle = String(this.form?.get('college')?.value || '').trim();
    const college = this.collegeTree.find((c) => c.title === collegeTitle);
    const titles = (college?.departments || [])
      .map((d) => d.title)
      .filter((t): t is string => !!t);
    const current = String(this.form?.get('department')?.value || '').trim();
    if (current && !titles.includes(current)) return [current, ...titles];
    return titles;
  }

  /** تغيير الكلية بيرجّع القسم للاختيار (الأقسام بتختلف من كلية لكلية). */
  onCollegeChange(): void {
    this.form.get('department')?.setValue('', { emitEvent: false });
  }

  /* ============================================================
     Form
     ============================================================ */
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

  /**
   * قواعد الانتساب مشروطة بالـflag:
   * - تبع جامعة قنا: الكلية والقسم (dropdowns) والرقم القومي
   *   إجباريين، ومافيش حقل الجامعة أصلاً (محسومة من الـflag).
   * - خارج الجامعة: university/college/department نص حر اختياري،
   *   والرقم القومي اختياري (بس لازم 14 رقم لو اتملى).
   */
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

    const nationalId = this.form.get('nationalId')!;
    const nationalIdValidators: any[] = [Validators.pattern(/^\d{14}$/)];
    if (belongs) nationalIdValidators.unshift(Validators.required);
    nationalId.setValidators(nationalIdValidators);
    nationalId.updateValueAndValidity({ emitEvent: false });

    // مافيش حقل "الجامعة" لمن تابع للجامعة (الجامعة محسومة من الـflag)
    const university = this.form.get('university')!;
    university.clearValidators();
    if (belongs) university.setValue('', { emitEvent: false });
    university.updateValueAndValidity({ emitEvent: false });
  }

  f(name: string) {
    return this.form.get(name);
  }

  fieldError(name: string): string {
    return this.fieldErrors[name] || '';
  }

  /** رسالة خطأ محلية بسيطة لما الفورم غير صالح */
  invalidHint(name: string): string {
    const control = this.form.get(name);
    const errors = control?.errors;
    if (!errors) return 'قيمة غير صالحة';
    if (errors['required']) {
      if (name === 'nationalId')
        return 'الرقم القومي مطلوب إذا كان المؤلف من جامعة قنا';
      return 'هذا الحقل مطلوب';
    }
    if (errors['email']) return 'بريد إلكتروني غير صالح';
    if (errors['pattern']) {
      return name === 'nationalId'
        ? 'الرقم القومي لازم يكون 14 رقم'
        : 'قيمة غير صالحة';
    }
    if (errors['minlength']) {
      const min = errors['minlength'].requiredLength;
      return `القيمة قصيرة (الحد الأدنى ${min} أحرف)`;
    }
    return 'قيمة غير صالحة';
  }

  /* ============================================================
     Load / Filters / Pagination
     ============================================================ */
  loadAuthors(): void {
    this.isLoading = true;
    this.errorMessage = '';

    this.authorService
      .getAuthors({
        page: this.page,
        limit: this.limit,
        search: this.searchTerm || undefined,
        belongsToQU:
          this.belongsToQUFilter === null ? undefined : this.belongsToQUFilter,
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
          this.errorMessage = getComponentErrorMessage(
            err,
            'تعذّر تحميل قائمة المؤلفين',
          );
        },
      });
  }

  onSearchInput(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.searchInput$.next(value);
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

  nextPage(): void {
    this.goToPage(this.page + 1);
  }

  prevPage(): void {
    this.goToPage(this.page - 1);
  }

  /* ============================================================
     Modal — Create / Edit / View
     ============================================================ */
  openCreateModal(): void {
    this.fieldErrors = {};
    this.errorMessage = '';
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
    this.errorMessage = '';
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
    this.errorMessage = '';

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
        this.successMessage = res.message || 'تم حفظ بيانات المؤلف بنجاح';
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
    const belongs = !!v.belongsToQU;

    const payload: AuthorPayload = {
      belongsToQU: belongs,
      nameAr: String(v.nameAr || '').trim(),
      nameEn: String(v.nameEn || '').trim(),
      email: String(v.email || '').trim(),
      job: String(v.job || '').trim(),
      academicDegree: String(v.academicDegree || '').trim(),
    };

    // الرقم القومي بنبعته دايماً — "" بيشيل القيمة القديمة في التعديل
    // (الباك بيحوله لـundefined عشان مايتحفظش "" في الـunique index).
    payload.nationalId = String(v.nationalId || '').trim();

    if (belongs) {
      // تبع الجامعة: قيم الـdropdowns (الـtitles) — مافيش حقل الجامعة أصلاً
      payload.college = String(v.college || '').trim();
      payload.department = String(v.department || '').trim();
    } else {
      // خارج الجامعة: نص حر (بنبعته حتى لو فاضي عشان يشيل القديم في التعديل)
      payload.university = String(v.university || '').trim();
      payload.college = String(v.college || '').trim();
      payload.department = String(v.department || '').trim();
    }

    return payload;
  }

  private applyBackendErrors(err: unknown): void {
    const fieldErrors = extractBackendFieldErrors(err);

    if (!fieldErrors.length) {
      this.errorMessage = getComponentErrorMessage(
        err,
        'تعذّر حفظ بيانات المؤلف',
      );
      return;
    }

    const mapped: Record<string, string> = {};
    for (const { path, message } of fieldErrors) {
      const key = path.includes('.') ? path.split('.').pop()! : path;
      mapped[key] = humanizeValidationMessage(message);
    }
    this.fieldErrors = mapped;
    this.errorMessage = '';
  }

  /* ============================================================
     Delete
     ============================================================ */
  async deleteAuthor(author: Author): Promise<void> {
    const confirmed = await this.confirmationService.confirm(
      `هل تريد حذف المؤلف "${author.nameAr}"؟`,
      {
        title: 'حذف المؤلف',
        confirmText: 'حذف',
        tone: 'danger',
      },
    );
    if (!confirmed) return;

    this.errorMessage = '';
    this.authorService
      .deleteAuthor(author._id)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          this.successMessage = res.message || 'تم حذف المؤلف بنجاح';
          if (this.authors.length === 1 && this.page > 1) this.page--;
          this.loadAuthors();
        },
        error: (err) => {
          this.errorMessage = getComponentErrorMessage(err, 'تعذّر حذف المؤلف');
        },
      });
  }

  /* ============================================================
     Helpers
     ============================================================ */
  affiliationLabel(author: Author): string {
    const parts = [author.university, author.college, author.department]
      .map((part) => (part || '').trim())
      .filter(Boolean);
    if (parts.length) return parts.join(' — ');
    return author.belongsToQU ? 'جامعة قنا' : 'خارج الجامعة';
  }

  trackByAuthorId(_: number, author: Author): string {
    return author._id;
  }
}
