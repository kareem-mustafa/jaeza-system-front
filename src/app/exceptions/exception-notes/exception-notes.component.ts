import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { Subject, takeUntil } from 'rxjs';
import { ExceptionsService } from '../../core/services/exceptions.service';
import { AuthService } from '../../core/services/auth.service';
import { NotificationService } from '../../core/services/notification.service';
import { User } from '../../core/models/auth';
import {
  ApplicationNoteItem,
  ApplicationNotePayload,
  AuditMovement,
  ExceptionApplicationOption,
  ExceptionEvaluationListItem,
  NoteTargetType,
  NoteVisibility,
} from '../../core/models/exceptions';
import { getComponentErrorMessage } from '../../core/utils/error-presentation';
import { SearchableSelectOption } from '../../shared/ui/searchable-select/searchable-select.component';
import { formatDdMmYyyy } from '../../core/utils/date-input';
import { ExcStatCard } from '../shared/exc-stat-cards.component';
import { AuditMovementChange, groupAuditRows } from '../shared/audit-field-labels';

@Component({
  selector: 'app-exception-notes',
  templateUrl: './exception-notes.component.html',
  styleUrls: ['./exception-notes.component.css'],
})
export class ExceptionNotesComponent implements OnInit, OnDestroy {
  notes: ApplicationNoteItem[] = [];
  judges: User[] = [];
  evaluations: ExceptionEvaluationListItem[] = [];
  applications: ExceptionApplicationOption[] = [];
  isLoading = false;
  isSaving = false;

  readonly pageSize = 4;
  page = 1;
  total = 0;
  pages = 1;

  targetTypeFilters: string[] = [];
  visibleFilters: string[] = [];
  sortFilter: '' | 'oldest' = '';

  countsCards: ExcStatCard[] = [];

  /** فلتر «الظهور للمتقدم»: ظاهرة / مخفية */
  readonly visibleOptions: SearchableSelectOption[] = [
    { value: 'true', label: 'ظاهرة' },
    { value: 'false', label: 'مخفية' },
  ];

  readonly sortSelectOptions: SearchableSelectOption[] = [
    { value: 'oldest', label: 'الأقدم أولًا' },
  ];

  readonly visibilityOptions: SearchableSelectOption[] = [
    { value: 'applicant_and_admin', label: 'المتقدم والإدارة' },
    { value: 'admin_only', label: 'الإدارة فقط' },
    { value: 'judge', label: 'المحكم' }
  ];

  readonly targetTypeOptions: SearchableSelectOption[] = [
    { value: 'judge', label: 'محكم' },
    { value: 'evaluation', label: 'تحكيم' },
    { value: 'application', label: 'طلب' }
  ];

  readonly notifyOptions: SearchableSelectOption[] = [
    { value: 'true', label: 'يُشعَر' },
    { value: 'false', label: 'بدون إشعار' }
  ];

  showNoteModal = false;
  noteMode: 'add' | 'edit' = 'add';
  editingNote: ApplicationNoteItem | null = null;
  noteForm!: FormGroup;

  historyVisible = false;
  historyLoading = false;
  historyTitle = '';
  historySubtitle = '';
  historyMeta = '';
  historyMovements: AuditMovement[] = [];
  historyNoteId = '';

  restoreChange: AuditMovementChange | null = null;
  showRestoreConfirm = false;
  busyRestoreId: string | null = null;

  showDeleteConfirm = false;
  noteToDelete: ApplicationNoteItem | null = null;

  private readonly notificationService = inject(NotificationService);
  private destroy$ = new Subject<void>();

  constructor(
    private exceptionsService: ExceptionsService,
    private authService: AuthService,
    private fb: FormBuilder,
  ) {}

  ngOnInit(): void {
    this.noteForm = this.fb.group({
      targetType: ['application' as NoteTargetType, [Validators.required]],
      targetId: ['', [Validators.required]],
      body: ['', [Validators.required, Validators.maxLength(2000)]],
      visibility: ['applicant_and_admin' as NoteVisibility],
      notifyApplicant: [false],
    });
    this.loadCounts();
    this.loadNotes();
    this.loadJudges();
    this.loadEvaluationOptions();
    this.loadApplicationOptions();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  get selectedTargetType(): NoteTargetType {
    return (this.noteForm.get('targetType')?.value || 'application') as NoteTargetType;
  }

  get hasFilters(): boolean {
    return (
      this.visibleFilters.length > 0 ||
      this.targetTypeFilters.length > 0 ||
      this.sortFilter === 'oldest'
    );
  }

  onSortChange(values: string[]): void {
    this.sortFilter = values.includes('oldest') ? 'oldest' : '';
    this.reloadFromFirstPage();
  }

  visibilityLabel(note: ApplicationNoteItem): string {
    if (note.visibility === 'judge') return 'المحكم';
    if (note.visibility === 'internal' || note.visibility === 'admin_only') return 'الإدارة فقط';
    return note.visibleToApplicant ? 'المتقدم والإدارة' : 'الإدارة فقط';
  }

  formatDate(value: string | null | undefined): string {
    return formatDdMmYyyy(value);
  }

  /* --------------------------- Single-select (modal) --------------------------- */

  get targetSelected(): string[] {
    const value = this.noteForm.get('targetId')?.value;
    return value ? [String(value)] : [];
  }

  get visibilitySelected(): string[] {
    const value = this.noteForm.get('visibility')?.value;
    return value ? [String(value)] : [];
  }

  onTargetChange(values: string[]): void {
    this.noteForm.get('targetId')?.setValue(values[values.length - 1] || '');
  }

  onVisibilityChange(values: string[]): void {
    this.noteForm.get('visibility')?.setValue((values[values.length - 1] || 'applicant_and_admin') as NoteVisibility);
  }

  get judgeTargetOptions(): SearchableSelectOption[] {
    return this.judges.map((judge) => ({
      value: judge.id,
      label: [judge.fullName, judge.email].filter(Boolean).join(' — '),
    }));
  }

  get evaluationTargetOptions(): SearchableSelectOption[] {
    return this.evaluations.map((evaluation) => ({
      value: evaluation.evaluationId,
      label: this.evaluationOptionLabel(evaluation),
    }));
  }

  get applicationTargetOptions(): SearchableSelectOption[] {
    return this.applications.map((application) => ({
      value: application.applicationId,
      label: this.applicationOptionLabel(application),
    }));
  }

  targetTypeLabel(type: NoteTargetType): string {
    switch (type) {
      case 'judge':
        return 'محكم';
      case 'evaluation':
        return 'تحكيم';
      default:
        return 'طلب';
    }
  }

  onTargetTypeChange(): void {
    this.noteForm.get('targetId')?.setValue('');
  }

  /* --------------------------------- Data --------------------------------- */

  private loadCounts(): void {
    this.exceptionsService
      .getCounts()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          const byState = res.data?.byState?.notes;
          const total = byState?.total ?? res.data?.notes ?? 0;
          const visible = byState?.visible ?? 0;
          const hidden = byState?.hidden ?? Math.max(0, total - visible);
          this.countsCards = [
            { label: 'إجمالي الملاحظات', value: total, icon: 'fa-note-sticky', percent: 100 },
            { label: 'ظاهرة للمتقدم', value: visible, icon: 'fa-eye' },
            { label: 'مخفية عن المتقدم', value: hidden, icon: 'fa-eye-slash' },
          ];
        },
        error: () => {},
      });
  }

  private loadJudges(): void {
    const loadPage = (page: number, collected: User[]): void => {
      this.authService
        .getAllUsers(page, 100, 'judge')
        .pipe(takeUntil(this.destroy$))
        .subscribe({
          next: (res) => {
            const users = res.users || [];
            collected.push(...users);
            this.judges = collected;
            if (users.length === 100 && page < 10 && page < (res.pages || 1)) {
              loadPage(page + 1, collected);
            }
          },
          error: () => {},
        });
    };
    loadPage(1, []);
  }

  private loadEvaluationOptions(): void {
    this.exceptionsService
      .getEvaluations({ limit: 100 })
      .pipe(takeUntil(this.destroy$))
      .subscribe({ next: (res) => (this.evaluations = res.data || []), error: () => {} });
  }

  private loadApplicationOptions(): void {
    this.exceptionsService
      .getApplications({ limit: 200 })
      .pipe(takeUntil(this.destroy$))
      .subscribe({ next: (res) => (this.applications = res.data || []), error: () => {} });
  }

  evaluationOptionLabel(item: ExceptionEvaluationListItem): string {
    const parts = [
      item.applicant?.fullName || item.applicant?.email,
      item.referenceCode,
      item.prize?.title,
    ].filter(Boolean);
    return parts.join(' — ') || item.evaluationId;
  }

  applicationOptionLabel(item: ExceptionApplicationOption): string {
    const parts = [
      item.applicant?.fullName || item.applicant?.email,
      item.referenceCode,
      item.prize?.title,
    ].filter(Boolean);
    return parts.join(' — ') || item.applicationId;
  }

  private buildParams(): Record<string, string | number | undefined> {
    const params: Record<string, string | number | undefined> = {
      page: this.page,
      limit: this.pageSize,
    };
    if (this.targetTypeFilters.length) params['targetType'] = this.targetTypeFilters.join(',');
    if (this.visibleFilters.length === 1) params['visibleToApplicant'] = this.visibleFilters[0];
    if (this.sortFilter === 'oldest') params['sort'] = 'oldest';
    return params;
  }

  loadNotes(): void {
    this.isLoading = true;
    this.exceptionsService
      .getNotes(this.buildParams())
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          this.notes = res.data || [];
          this.total = res.total ?? this.notes.length;
          this.pages = res.pages ?? 1;
          this.page = res.page ?? this.page;
          this.isLoading = false;
        },
        error: (err) => {
          this.isLoading = false;
          this.notificationService.showError(err, getComponentErrorMessage(err, 'تحميل الملاحظات'));
        },
      });
  }

  reloadFromFirstPage(): void {
    this.page = 1;
    this.loadNotes();
  }

  onFilterChange(): void {
    this.reloadFromFirstPage();
  }

  onPageChange(page: number): void {
    this.page = page;
    this.loadNotes();
  }

  clearFilters(): void {
    this.targetTypeFilters = [];
    this.visibleFilters = [];
    this.sortFilter = '';
    this.reloadFromFirstPage();
  }

  /* --------------------------------- Modal --------------------------------- */

  openNoteModal(): void {
    this.noteMode = 'add';
    this.editingNote = null;
    this.noteForm.reset({
      targetType: 'application' as NoteTargetType,
      targetId: '',
      body: '',
      visibility: 'applicant_and_admin' as NoteVisibility,
      notifyApplicant: false,
    });
    this.showNoteModal = true;
  }

  openEditNoteModal(note: ApplicationNoteItem): void {
    this.noteMode = 'edit';
    this.editingNote = note;
    this.noteForm.patchValue({
      targetType: note.targetType,
      targetId: note.targetId,
      body: note.body,
      visibility: this.visibilityFormValue(note),
      notifyApplicant: note.notifyApplicant === true,
    });
    this.showNoteModal = true;
  }

  private visibilityFormValue(note: ApplicationNoteItem): NoteVisibility {
    if (note.visibility === 'judge') return 'judge';
    if (note.visibility === 'internal' || note.visibility === 'admin_only') return 'admin_only';
    return note.visibleToApplicant === false ? 'admin_only' : 'applicant_and_admin';
  }

  closeNoteModal(): void {
    this.showNoteModal = false;
    this.editingNote = null;
  }

  sendNote(): void {
    if (this.noteForm.invalid) {
      this.noteForm.markAllAsTouched();
      return;
    }
    const value = this.noteForm.value;
    const visibility = (value.visibility || 'applicant_and_admin') as NoteVisibility;
    this.isSaving = true;

    if (this.noteMode === 'edit' && this.editingNote) {
      this.exceptionsService
        .updateNote(this.editingNote._id, {
          body: String(value.body || '').trim(),
          visibility,
          notifyApplicant: value.notifyApplicant === true,
        })
        .pipe(takeUntil(this.destroy$))
        .subscribe({
          next: () => {
            this.isSaving = false;
            this.notificationService.showSuccess('تم حفظ تعديل الملاحظة بنجاح');
            this.closeNoteModal();
            this.loadCounts();
            this.loadNotes();
          },
          error: (err) => {
            this.isSaving = false;
            this.notificationService.showError(err, getComponentErrorMessage(err, 'حفظ الملاحظة'));
          },
        });
      return;
    }

    const payload: ApplicationNotePayload = {
      targetType: value.targetType,
      targetId: value.targetId,
      body: String(value.body || '').trim(),
      visibility,
      visibleToApplicant: visibility === 'applicant_and_admin' || visibility === 'applicant',
      notifyApplicant: value.notifyApplicant === true,
    };
    this.exceptionsService
      .createNote(payload)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          this.isSaving = false;
          this.notificationService.showSuccess(
            res && (res as unknown as { notified?: boolean }).notified
              ? 'تم إرسال الملاحظة وإشعار المتقدم'
              : 'تم إرسال الملاحظة بنجاح',
          );
          this.closeNoteModal();
          this.loadCounts();
          this.loadNotes();
        },
        error: (err) => {
          this.isSaving = false;
          this.notificationService.showError(err, getComponentErrorMessage(err, 'إرسال الملاحظة'));
        },
      });
  }

  /* --------------------------------- Delete --------------------------------- */

  askDeleteNote(note: ApplicationNoteItem): void {
    this.noteToDelete = note;
    this.showDeleteConfirm = true;
  }

  cancelDeleteNote(): void {
    this.showDeleteConfirm = false;
    this.noteToDelete = null;
  }

  confirmDeleteNote(): void {
    if (!this.noteToDelete) return;
    this.isSaving = true;
    this.exceptionsService
      .deleteNote(this.noteToDelete._id)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: () => {
          this.isSaving = false;
          this.cancelDeleteNote();
          this.notificationService.showSuccess('تم حذف الملاحظة');
          this.loadCounts();
          this.loadNotes();
        },
        error: (err) => {
          this.isSaving = false;
          this.notificationService.showError(err, getComponentErrorMessage(err, 'حذف الملاحظة'));
        },
      });
  }

  /* --------------------------------- HistoryModal --------------------------------- */

  openHistory(note: ApplicationNoteItem): void {
    this.historyNoteId = note._id;
    this.historyTitle = note.targetLabel || this.targetTypeLabel(note.targetType);
    this.historySubtitle = this.targetTypeLabel(note.targetType);
    this.historyMeta = note.body || '';
    this.historyMovements = [];
    this.historyVisible = true;
    this.historyLoading = true;
    this.exceptionsService
      .getHistory('note', note._id)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          this.historyLoading = false;
          this.historyMovements = (res.movements?.length
            ? (res.movements as unknown as AuditMovement[])
            : groupAuditRows(res.data || []));
        },
        error: (err) => {
          this.historyLoading = false;
          this.notificationService.showError(err, getComponentErrorMessage(err, 'تحميل سجل الملاحظة'));
        },
      });
  }

  closeHistory(): void {
    this.historyVisible = false;
  }

  /* -------------------------------- Restore -------------------------------- */

  onRestoreRequested(change: AuditMovementChange): void {
    this.restoreChange = change;
    this.showRestoreConfirm = true;
  }

  cancelRestore(): void {
    this.showRestoreConfirm = false;
    this.restoreChange = null;
  }

  confirmRestore(): void {
    if (!this.restoreChange?._id) return;
    this.busyRestoreId = this.restoreChange._id;
    this.exceptionsService
      .restoreHistory(this.restoreChange._id)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: () => {
          this.busyRestoreId = null;
          this.cancelRestore();
          this.notificationService.showSuccess('تم استرجاع القيمة السابقة');
          this.loadNotes();
          const note = this.notes.find((n) => n._id === this.historyNoteId);
          if (note) this.openHistory(note);
        },
        error: (err) => {
          this.busyRestoreId = null;
          this.cancelRestore();
          this.notificationService.showError(err, getComponentErrorMessage(err, 'استرجاع القيمة'));
        },
      });
  }

  trackByNoteId(_index: number, note: ApplicationNoteItem): string {
    return note._id;
  }
}
