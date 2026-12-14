import { Component, OnInit, OnDestroy, inject } from '@angular/core';
import { FormBuilder, FormGroup } from '@angular/forms';
import { Observable, Subject, takeUntil } from 'rxjs';

import { CollegeDepartmentService } from '../../core/services/college-department.service';
import {
  CollegeResponse,
  Department,
  DepartmentResponse,
  UniversityResponse,
  UniversityWithColleges,
} from '../../core/models/college-department';
import { getComponentErrorMessage } from '../../core/utils/error-presentation';
import { ServerFieldErrorState } from '../../core/utils/server-field-error-state';
import { FormRulesService, FormFieldError } from '../../core/services/form-rules.service';
import { FormValidationService } from '../../core/services/form-validation.service';
import { NotificationService } from '../../core/services/notification.service';

type ModalKind = 'university' | 'college' | 'department';
type ModalMode = 'add' | 'edit';
type CollegeNode = UniversityWithColleges['colleges'][number];

interface DeleteTarget {
  kind: ModalKind;
  id: string;
  title: string;
}

@Component({
  selector: 'app-college-department-management',
  templateUrl: './college-department-management.component.html',
  styleUrls: ['./college-department-management.component.css'],
})
export class CollegeDepartmentManagementComponent implements OnInit, OnDestroy {

  // Data
  universities: UniversityWithColleges[] = [];
  filteredUniversities: UniversityWithColleges[] = [];

  // Selection (Master-Detail)
  selectedUniversityId: string | null = null;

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
  modalKind: ModalKind = 'university';
  modalMode: ModalMode = 'add';
  editingUniversity: UniversityWithColleges | null = null;
  editingCollege: CollegeNode | null = null;
  editingDepartment: Department | null = null;

  // Delete confirm
  showDeleteConfirm = false;
  deleteTarget: DeleteTarget | null = null;

  // Expandable colleges (departments panels)
  private expandedCollegeIds = new Set<string>();

  // Forms
  universityForm!: FormGroup;
  collegeForm!: FormGroup;
  departmentForm!: FormGroup;

  readonly serverErrors = new ServerFieldErrorState();

  // Search
  searchTerm = '';

  private destroy$ = new Subject<void>();

  /** ملخص الأخطاء (للـapp-error-summary). */
  summaryErrors: FormFieldError[] = [];

  /** يركّز على حقل (من ملخص الأخطاء). */
  focusField(key: string): void {
    this.formValidation.focusControl(key);
  }

  constructor(
    private cdService: CollegeDepartmentService,
    private fb: FormBuilder,
    private formRules: FormRulesService,
    private formValidation: FormValidationService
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
    // ✅ كل القيود من قواعد الباك
    this.universityForm = this.fb.group({
      title: ['', this.formRules.validators('academicStructure', 'structureTitle')],
    });

    this.collegeForm = this.fb.group({
      university: ['', this.formRules.validators('academicStructure', 'university')],
      title: ['', this.formRules.validators('academicStructure', 'structureTitle')],
    });

    this.departmentForm = this.fb.group({
      university: ['', this.formRules.validators('academicStructure', 'university')],
      college: ['', this.formRules.validators('academicStructure', 'college')],
      title: ['', this.formRules.validators('academicStructure', 'structureTitle')],
    });

    // تغيير الجامعة داخل فورم القسم يصفّر الكلية
    this.departmentForm.get('university')!
      .valueChanges.pipe(takeUntil(this.destroy$))
      .subscribe(() => {
        this.departmentForm.get('college')?.setValue('', { emitEvent: false });
      });
  }

  // =========================================================
  // Load
  // =========================================================

  loadTree(): void {
    this.isLoading = true;
    this.errorMessage = '';

    this.cdService.getUniversityTree()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (response) => {
          this.universities = response.data || [];
          this.applySearch();
          this.ensureSelectedUniversity();
          this.isLoading = false;
        },
        error: (err) => {
          this.errorMessage = getComponentErrorMessage(err, 'فشل تحميل الهيكل الأكاديمي');
          this.isLoading = false;
        },
      });
  }

  // =========================================================
  // Selection
  // =========================================================

  /**
   * الجامعة المعروضة في التفاصيل — من القائمة المفلترة أثناء البحث،
   * عشان التفاصيل تعكس نتائج البحث (كليات/أقسام مطابقة فقط).
   */
  get selectedUniversity(): UniversityWithColleges | null {
    if (!this.selectedUniversityId) return null;
    return this.filteredUniversities.find(u => u._id === this.selectedUniversityId) || null;
  }

  selectUniversity(id: string): void {
    this.selectedUniversityId = id;
  }

  /** يحافظ على اختيار ظاهر في القائمة الحالية (بعد التحميل أو البحث). */
  private ensureSelectedUniversity(): void {
    const stillVisible = this.filteredUniversities.some(
      (u) => u._id === this.selectedUniversityId
    );
    if (this.selectedUniversityId && stillVisible) return;
    this.selectedUniversityId = this.filteredUniversities[0]?._id ?? null;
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
      .filter((university): university is UniversityWithColleges => Boolean(university));
    this.ensureSelectedUniversity();
  }

  clearSearch(): void {
    this.searchTerm = '';
    this.applySearch();
  }

  get hasSearchTerm(): boolean {
    return this.searchTerm.trim().length > 0;
  }

  // =========================================================
  // Expand / collapse colleges (departments panel)
  // البحث يفرض فتح كل الأقسام
  // =========================================================

  toggleCollege(collegeId: string): void {
    if (this.expandedCollegeIds.has(collegeId)) {
      this.expandedCollegeIds.delete(collegeId);
    } else {
      this.expandedCollegeIds.add(collegeId);
    }
  }

  isCollegeExpanded(collegeId: string): boolean {
    return this.hasSearchTerm || this.expandedCollegeIds.has(collegeId);
  }

  // =========================================================
  // Modal — Universities
  // =========================================================

  openAddUniversityModal(): void {
    this.resetModalState('university', 'add');
    this.universityForm.reset({ title: '' });
    this.showModal = true;
  }

  openEditUniversityModal(university: UniversityWithColleges): void {
    this.resetModalState('university', 'edit');
    this.editingUniversity = university;
    this.universityForm.reset({ title: university.title });
    this.showModal = true;
  }

  // =========================================================
  // Modal — Colleges
  // =========================================================

  openAddCollegeModal(university?: UniversityWithColleges): void {
    this.resetModalState('college', 'add');
    this.collegeForm.reset({
      university: university?._id || this.selectedUniversityId || '',
      title: '',
    });
    this.showModal = true;
  }

  openEditCollegeModal(university: UniversityWithColleges, college: CollegeNode): void {
    this.resetModalState('college', 'edit');
    this.editingUniversity = university;
    this.editingCollege = college;
    this.collegeForm.reset({
      university: university._id,
      title: college.title,
    });
    this.showModal = true;
  }

  // =========================================================
  // Modal — Departments
  // =========================================================

  openAddDepartmentModal(university?: UniversityWithColleges, college?: CollegeNode): void {
    this.resetModalState('department', 'add');
    this.departmentForm.reset({
      university: university?._id || this.selectedUniversityId || '',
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
    this.resetModalState('department', 'edit');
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

  private resetModalState(kind: ModalKind, mode: ModalMode): void {
    this.modalErrorMessage = '';
    this.serverErrors.clearAll();
    this.modalKind = kind;
    this.modalMode = mode;
    this.editingUniversity = null;
    this.editingCollege = null;
    this.editingDepartment = null;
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
      case 'university': return this.universityForm;
      case 'college': return this.collegeForm;
      default: return this.departmentForm;
    }
  }

  collegesOfSelectedUniversity(): CollegeNode[] {
    const universityId = this.departmentForm.get('university')?.value;
    if (!universityId) return [];
    return this.universities.find(u => u._id === universityId)?.colleges || [];
  }

  // =========================================================
  // Field errors
  // =========================================================

  fieldError(controlName: string): string {
    const serverError = this.serverErrors.message(controlName);
    if (serverError) return serverError;

    const control = this.activeForm.get(controlName);
    if (!control?.touched) return '';

    // ✅ كل الرسايل من الباك
    for (const errorKey of Object.keys(control.errors || {})) {
      const message = this.formRules.errorMessage(
        'academicStructure',
        controlName === 'title' ? 'structureTitle' : controlName,
        errorKey,
        control.errors?.[errorKey],
      );
      if (message) return message;
    }

    return '';
  }

  /** ✅ هينت الحقل من الباك. */
  fieldHint(controlName: string): string {
    return this.formRules.hint(
      'academicStructure',
      controlName === 'title' ? 'structureTitle' : controlName,
    );
  }

  onFieldInput(controlName: string): void {
    this.serverErrors.clear(controlName);
  }

  // =========================================================
  // Save
  // =========================================================

  save(): void {
    const form = this.activeForm;
    if (form.invalid) {
      form.markAllAsTouched();
      this.summaryErrors = this.formValidation.summaryFromForm(
        form,
        'academicStructure',
        { title: 'structureTitle' },
      );
      this.formValidation.focusFirstInvalid(form);
      return;
    }

    this.isSaving = true;
    this.modalErrorMessage = '';

    this.buildSaveRequest()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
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
          this.modalErrorMessage = this.serverErrors.apply(err, 'فشل حفظ البيانات');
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
        const university = String(this.collegeForm.get('university')?.value || '');
        return this.modalMode === 'add'
          ? this.cdService.addCollege(university, title)
          : this.cdService.updateCollege(this.editingCollege!._id, university, title);
      }

      default: {
        const college = String(this.departmentForm.get('college')?.value || '');
        return this.modalMode === 'add'
          ? this.cdService.addDepartment(college, title)
          : this.cdService.updateDepartment(this.editingDepartment!._id, college, title);
      }
    }
  }

  // =========================================================
  // Delete
  // =========================================================

  confirmDeleteUniversity(university: UniversityWithColleges): void {
    this.setDeleteTarget('university', university._id, university.title);
  }

  confirmDeleteCollege(_university: UniversityWithColleges, college: CollegeNode): void {
    this.setDeleteTarget('college', college._id, college.title);
  }

  confirmDeleteDepartment(department: Department): void {
    this.setDeleteTarget('department', department._id, department.title);
  }

  private setDeleteTarget(kind: ModalKind, id: string, title: string): void {
    this.modalDeleteError = '';
    this.deleteTarget = { kind, id, title };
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
        this.modalDeleteError = this.serverErrors.apply(err, 'فشل حذف البيانات');
      },
    });
  }

  // =========================================================
  // Modal labels
  // =========================================================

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
      case 'university': return 'الجامعة';
      case 'college': return 'الكلية';
      default: return 'القسم';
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

  getDepartmentsCount(university: UniversityWithColleges): number {
    return (university.colleges || []).reduce(
      (sum, college) => sum + (college.departments?.length || 0),
      0
    );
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
      (total, university) => total + this.getDepartmentsCount(university),
      0
    );
  }
}