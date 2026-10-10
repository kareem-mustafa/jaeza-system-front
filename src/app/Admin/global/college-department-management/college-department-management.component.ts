import { Component, OnInit, OnDestroy, inject } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { Observable, Subject, takeUntil } from 'rxjs';

import { CollegeDepartmentService } from '../../../core/services/college-department.service';
import {
  CollegeResponse,
  Department,
  DepartmentResponse,
  UniversityResponse,
  UniversityWithColleges,
} from '../../../core/models/college-department';
import { getComponentErrorMessage } from '../../../core/utils/error-presentation';
import { ServerFieldErrorState } from '../../../core/utils/server-field-error-state';
import { NotificationService } from '../../../core/services/notification.service';

type ModalKind = 'university' | 'college' | 'department';
type ModalMode = 'add' | 'edit';

type CollegeNode = UniversityWithColleges['colleges'][number];

interface DeleteTarget {
  kind: ModalKind;
  id: string;
  title: string;
}

/**
 * ✅ الهيكل الأكاديمي — (admin | supervisor)
 *
 * شجرة: جامعة ← كلية ← قسم (إضافة/تعديل/حذف على كل مستوى).
 *
 * مطابق لـ:
 *   - controller/global/collegeDepartment.js
 *   - routes/global/collegeDepartment.js   (POST/PUT/DELETE مقيّدة بـ admin/supervisor)
 *
 * الصفحة بتشتغل على شجرة `GET /universities/tree`
 * (كل جامعة ومعاها كلياتها وأقسامها).
 */
@Component({
  selector: 'app-college-department-management',
  templateUrl: './college-department-management.component.html',
  styleUrls: ['./college-department-management.component.css'],
})
export class CollegeDepartmentManagementComponent implements OnInit, OnDestroy {
  // ========== Data ==========
  universities: UniversityWithColleges[] = [];
  filteredUniversities: UniversityWithColleges[] = [];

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

  // ========== Modal state ==========
  showModal = false;
  modalKind: ModalKind = 'university';
  modalMode: ModalMode = 'add';
  editingUniversity: UniversityWithColleges | null = null;
  editingCollege: CollegeNode | null = null;
  editingDepartment: Department | null = null;

  // ========== Delete confirm ==========
  showDeleteConfirm = false;
  deleteTarget: DeleteTarget | null = null;

  // ========== Expandable hierarchy ==========
  private expandedUniversityIds = new Set<string>();
  private expandedCollegeIds = new Set<string>();

  // ========== Forms ==========
  universityForm!: FormGroup;
  collegeForm!: FormGroup;
  departmentForm!: FormGroup;

  // أخطاء الحقول الراجعة من الـbackend (title / university / college)
  readonly serverErrors = new ServerFieldErrorState();

  // ========== Search ==========
  searchTerm = '';

  private destroy$ = new Subject<void>();

  constructor(
    private cdService: CollegeDepartmentService,
    private fb: FormBuilder
  ) {}

  ngOnInit(): void {
    this.initForms();
    this.loadTree();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  // =========================================================
  // Forms
  // =========================================================

  private initForms(): void {
    this.universityForm = this.fb.group({
      title: ['', [Validators.required, Validators.maxLength(120)]],
    });

    this.collegeForm = this.fb.group({
      university: ['', [Validators.required]],
      title: ['', [Validators.required, Validators.maxLength(120)]],
    });

    this.departmentForm = this.fb.group({
      university: ['', [Validators.required]],
      college: ['', [Validators.required]],
      title: ['', [Validators.required, Validators.maxLength(120)]],
    });

    // تغيير الجامعة داخل فورم القسم يصفّر الكلية
    this.departmentForm
      .get('university')!
      .valueChanges.pipe(takeUntil(this.destroy$))
      .subscribe(() => {
        this.departmentForm.get('college')?.setValue('', { emitEvent: false });
      });
  }

  // =========================================================
  // Load (شجرة الجامعات ← الكليات ← الأقسام)
  // =========================================================

  loadTree(): void {
    this.isLoading = true;
    this.errorMessage = '';

    this.cdService
      .getUniversityTree()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (response) => {
          this.universities = response.data || [];
          this.applySearch();
          this.isLoading = false;
        },
        error: (err) => {
          this.errorMessage = getComponentErrorMessage(
            err,
            'فشل تحميل الهيكل الأكاديمي'
          );
          this.isLoading = false;
        },
      });
  }

  // =========================================================
  // Search (client-side — بيغطي الجامعة والكلية والقسم)
  // =========================================================

  onSearchInput(event: Event): void {
    this.searchTerm = (event.target as HTMLInputElement).value;
    this.applySearch();
  }

  private applySearch(): void {
    const term = this.searchTerm.trim().toLowerCase();
    if (!term) {
      this.filteredUniversities = [...this.universities];
      return;
    }

    this.filteredUniversities = this.universities
      .map((university) => {
        if (university.title?.toLowerCase().includes(term)) return university;

        const colleges = (university.colleges || [])
          .map((college) => {
            if (college.title?.toLowerCase().includes(term)) return college;

            const departments = (college.departments || []).filter((dept) =>
              dept.title?.toLowerCase().includes(term)
            );
            return departments.length ? { ...college, departments } : null;
          })
          .filter((college): college is CollegeNode => college !== null);

        return colleges.length ? { ...university, colleges } : null;
      })
      .filter((university): university is UniversityWithColleges =>
        Boolean(university)
      );
  }

  clearSearch(): void {
    this.searchTerm = '';
    this.applySearch();
  }

  get hasSearchTerm(): boolean {
    return this.searchTerm.trim().length > 0;
  }

  // =========================================================
  // Expand / collapse (والبحث يفرض فتح كل المستويات)
  // =========================================================

  toggleUniversity(universityId: string): void {
    this.toggleSet(this.expandedUniversityIds, universityId);
  }

  isUniversityExpanded(universityId: string): boolean {
    return this.hasSearchTerm || this.expandedUniversityIds.has(universityId);
  }

  toggleCollege(collegeId: string): void {
    this.toggleSet(this.expandedCollegeIds, collegeId);
  }

  isCollegeExpanded(collegeId: string): boolean {
    return this.hasSearchTerm || this.expandedCollegeIds.has(collegeId);
  }

  private toggleSet(set: Set<string>, id: string): void {
    if (set.has(id)) set.delete(id);
    else set.add(id);
  }

  // =========================================================
  // Modal — Universities
  // =========================================================

  openAddUniversityModal(): void {
    this.modalErrorMessage = '';
    this.serverErrors.clearAll();
    this.modalKind = 'university';
    this.modalMode = 'add';
    this.editingUniversity = null;
    this.editingCollege = null;
    this.editingDepartment = null;
    this.universityForm.reset({ title: '' });
    this.showModal = true;
  }

  openEditUniversityModal(university: UniversityWithColleges): void {
    this.modalErrorMessage = '';
    this.serverErrors.clearAll();
    this.modalKind = 'university';
    this.modalMode = 'edit';
    this.editingUniversity = university;
    this.editingCollege = null;
    this.editingDepartment = null;
    this.universityForm.reset({
      title: university.title,
    });
    this.showModal = true;
  }

  // =========================================================
  // Modal — Colleges
  // =========================================================

  openAddCollegeModal(university?: UniversityWithColleges): void {
    this.modalErrorMessage = '';
    this.serverErrors.clearAll();
    this.modalKind = 'college';
    this.modalMode = 'add';
    this.editingUniversity = null;
    this.editingCollege = null;
    this.editingDepartment = null;
    this.collegeForm.reset({
      university: university?._id || '',
      title: '',
    });
    this.showModal = true;
  }

  openEditCollegeModal(
    university: UniversityWithColleges,
    college: CollegeNode
  ): void {
    this.modalErrorMessage = '';
    this.serverErrors.clearAll();
    this.modalKind = 'college';
    this.modalMode = 'edit';
    this.editingUniversity = university;
    this.editingCollege = college;
    this.editingDepartment = null;
    this.collegeForm.reset({
      university: university._id,
      title: college.title,
    });
    this.showModal = true;
  }

  // =========================================================
  // Modal — Departments
  // =========================================================

  openAddDepartmentModal(
    university?: UniversityWithColleges,
    college?: CollegeNode
  ): void {
    this.modalErrorMessage = '';
    this.serverErrors.clearAll();
    this.modalKind = 'department';
    this.modalMode = 'add';
    this.editingUniversity = null;
    this.editingCollege = null;
    this.editingDepartment = null;
    this.departmentForm.reset({
      university: university?._id || '',
      college: college?._id || '',
      title: '',
    });
    this.showModal = true;
  }

  openEditDepartmentModal(
    university: UniversityWithColleges,
    college: CollegeNode,
    department: Department
  ): void {
    this.modalErrorMessage = '';
    this.serverErrors.clearAll();
    this.modalKind = 'department';
    this.modalMode = 'edit';
    this.editingUniversity = university;
    this.editingCollege = college;
    this.editingDepartment = department;
    this.departmentForm.reset({
      university: university._id,
      college: college._id,
      title: department.title,
    });
    this.showModal = true;
  }

  closeModal(): void {
    this.showModal = false;
    this.editingUniversity = null;
    this.editingCollege = null;
    this.editingDepartment = null;
    this.modalErrorMessage = '';
    this.serverErrors.clearAll();
    this.universityForm.reset({ title: '' });
    this.collegeForm.reset({ university: '', title: '' });
    this.departmentForm.reset({ university: '', college: '', title: '' });
  }

  get activeForm(): FormGroup {
    switch (this.modalKind) {
      case 'university':
        return this.universityForm;
      case 'college':
        return this.collegeForm;
      default:
        return this.departmentForm;
    }
  }

  /** كليات الجامعة المختارة داخل فورم القسم (لـdropdown الكلية). */
  collegesOfSelectedUniversity(): CollegeNode[] {
    const universityId = this.departmentForm.get('university')?.value;
    if (!universityId) return [];
    return (
      this.universities.find((u) => u._id === universityId)?.colleges || []
    );
  }

  // =========================================================
  // Field errors
  // =========================================================

  fieldError(controlName: string): string {
    const serverError = this.serverErrors.message(controlName);
    if (serverError) return serverError;

    const control = this.activeForm.get(controlName);
    if (control?.touched && control.hasError('required')) {
      switch (controlName) {
        case 'university':
          return 'الجامعة مطلوبة';
        case 'college':
          return 'الكلية مطلوبة';
        default:
          return 'العنوان مطلوب';
      }
    }

    return '';
  }

  onFieldInput(controlName: string): void {
    this.serverErrors.clear(controlName);
  }

  // =========================================================
  // Save (Add or Update)
  // =========================================================

  save(): void {
    const form = this.activeForm;
    if (form.invalid) {
      form.markAllAsTouched();
      return;
    }

    this.isSaving = true;
    this.modalErrorMessage = '';

    const request$ = this.buildSaveRequest();

    request$.pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.isSaving = false;
        this.showSuccess(
          res?.message ||
            (this.modalMode === 'add' ? 'تمت الإضافة بنجاح' : 'تم التعديل بنجاح')
        );
        this.closeModal();
        this.loadTree();
      },
      error: (err) => {
        this.isSaving = false;
        this.modalErrorMessage = this.serverErrors.apply(
          err,
          'فشل حفظ البيانات'
        );
      },
    });
  }

  private buildSaveRequest(): Observable<
    UniversityResponse | CollegeResponse | DepartmentResponse
  > {
    const title = String(this.activeForm.get('title')?.value || '').trim();

    switch (this.modalKind) {
      case 'university': {
        return this.modalMode === 'add'
          ? this.cdService.addUniversity(title)
          : this.cdService.updateUniversity(this.editingUniversity!._id, title);
      }

      case 'college': {
        const university = String(
          this.collegeForm.get('university')?.value || ''
        );
        return this.modalMode === 'add'
          ? this.cdService.addCollege(university, title)
          : this.cdService.updateCollege(
              this.editingCollege!._id,
              university,
              title
            );
      }

      default: {
        const college = String(
          this.departmentForm.get('college')?.value || ''
        );
        return this.modalMode === 'add'
          ? this.cdService.addDepartment(college, title)
          : this.cdService.updateDepartment(
              this.editingDepartment!._id,
              college,
              title
            );
      }
    }
  }

  // =========================================================
  // Delete
  // =========================================================

  confirmDeleteUniversity(university: UniversityWithColleges): void {
    this.modalDeleteError = '';
    this.deleteTarget = {
      kind: 'university',
      id: university._id,
      title: university.title,
    };
    this.showDeleteConfirm = true;
  }

  confirmDeleteCollege(
    university: UniversityWithColleges,
    college: CollegeNode
  ): void {
    this.modalDeleteError = '';
    this.deleteTarget = {
      kind: 'college',
      id: college._id,
      title: college.title,
    };
    this.showDeleteConfirm = true;
  }

  confirmDeleteDepartment(department: Department): void {
    this.modalDeleteError = '';
    this.deleteTarget = {
      kind: 'department',
      id: department._id,
      title: department.title,
    };
    this.showDeleteConfirm = true;
  }

  cancelDelete(): void {
    this.deleteTarget = null;
    this.modalDeleteError = '';
    this.showDeleteConfirm = false;
  }

  deleteTargetConfirmed(): void {
    if (!this.deleteTarget) return;

    const { kind, id } = this.deleteTarget;
    this.isSaving = true;
    this.modalDeleteError = '';

    const request$ =
      kind === 'university'
        ? this.cdService.deleteUniversity(id)
        : kind === 'college'
        ? this.cdService.deleteCollege(id)
        : this.cdService.deleteDepartment(id);

    request$.pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.isSaving = false;
        this.showSuccess(res?.message || 'تم الحذف بنجاح');
        this.cancelDelete();
        this.loadTree();
      },
      error: (err) => {
        this.isSaving = false;
        this.modalDeleteError = this.serverErrors.apply(
          err,
          'فشل حذف البيانات'
        );
      },
    });
  }

  get modalTitle(): string {
    if (this.modalKind === 'university') {
      return this.modalMode === 'add' ? 'إضافة جامعة جديدة' : 'تعديل الجامعة';
    }
    if (this.modalKind === 'college') {
      return this.modalMode === 'add' ? 'إضافة كلية جديدة' : 'تعديل الكلية';
    }
    return this.modalMode === 'add' ? 'إضافة قسم جديد' : 'تعديل القسم';
  }

  get modalIcon(): string {
    if (this.modalMode === 'edit') return 'fa-pen-to-square';
    if (this.modalKind === 'university') return 'fa-landmark';
    if (this.modalKind === 'college') return 'fa-building-columns';
    return 'fa-sitemap';
  }

  get deleteTargetLabel(): string {
    switch (this.deleteTarget?.kind) {
      case 'university':
        return 'الجامعة';
      case 'college':
        return 'الكلية';
      default:
        return 'القسم';
    }
  }

  get deleteTargetWarning(): string {
    switch (this.deleteTarget?.kind) {
      case 'university':
        return 'لا يمكن حذف جامعة لها كليات أو مستخدمين مرتبطة بها. لا يمكن التراجع عن هذا الإجراء.';
      case 'college':
        return 'لا يمكن حذف كلية لها أقسام أو مستخدمين مرتبطة بها. لا يمكن التراجع عن هذا الإجراء.';
      default:
        return 'لا يمكن التراجع عن هذا الإجراء.';
    }
  }

  // =========================================================
  // Helpers
  // =========================================================

  private showSuccess(message: string): void {
    this.successMessage = message;
    setTimeout(() => (this.successMessage = ''), 3000);
  }

  trackByUniversityId(_: number, university: UniversityWithColleges): string {
    return university._id;
  }

  trackByCollegeId(_: number, college: CollegeNode): string {
    return college._id;
  }

  trackByDepartmentId(_: number, department: Department): string {
    return department._id;
  }

  get universitiesCount(): number {
    return this.universities.length;
  }

  get collegesCount(): number {
    return this.universities.reduce(
      (total, university) => total + (university.colleges?.length || 0),
      0
    );
  }

  get departmentsCount(): number {
    return this.universities.reduce(
      (total, university) =>
        total +
        (university.colleges || []).reduce(
          (sum, college) => sum + (college.departments?.length || 0),
          0
        ),
      0
    );
  }
}
