import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { forkJoin, Subject, takeUntil } from 'rxjs';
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
  ExceptionsCounts,
} from '../../core/models/exceptions';
import { loadAllUsers, settled } from '../shared/exc-data-load';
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

  readonly pageSize = 10;
  page = 1;
  total = 0;
  pages = 1;

  targetTypeFilters: string[] = [];
  visibleFilters: string[] = [];
  sortFilter: '' | 'oldest' = '';

  countsCards: ExcStatCard[] = [];

  /** فلتر «الظهور لصاحب الطلب»: ظاهرة / مخفية */
  readonly visibleOptions: SearchableSelectOption[] = [
    { value: 'true', label: 'ظاهرة' },
    { value: 'false', label: 'مخفية' },
  ];

  readonly sortSelectOptions: SearchableSelectOption[] = [
    { value: 'oldest', label: 'الأقدم أولًا' },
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

  /** طلبات المحكّم المختار (تحكيماته المسندة) للربط الاختياري بملاحظته. */
  judgeApplications: ExceptionEvaluationListItem[] = [];
  judgeAppsLoading = false;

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
      // ربط اختياري: عند هدف «محكّم» يخزّن طلبًا بيحكّمه هذا المحكّم (يُرسَل applicationId).
      judgeApplicationId: [''],
      body: ['', [Validators.required, Validators.maxLength(2000)]],
      visibility: ['applicant_and_admin' as NoteVisibility],
      notifyApplicant: [false],
    });
    // إشعار صاحب الطلب متاح فقط عندما تكون الملاحظة ظاهرة له؛ غير كده يتعطّل ويُصفَّر.
    this.noteForm
      .get('visibility')
      ?.valueChanges.pipe(takeUntil(this.destroy$))
      .subscribe((visibility) => {
        const notifyControl = this.noteForm.get('notifyApplicant');
        if (!notifyControl) return;
        if (visibility === 'applicant_and_admin' || visibility === 'applicant') {
          notifyControl.enable({ emitEvent: false });
        } else {
          notifyControl.setValue(false, { emitEvent: false });
          notifyControl.disable({ emitEvent: false });
        }
      });
    this.loadInitial();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  get selectedTargetType(): NoteTargetType {
    return (this.noteForm.get('targetType')?.value || 'application') as NoteTargetType;
  }

  get bodyLength(): number {
    return String(this.noteForm.get('body')?.value || '').length;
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
    return note.visibleToApplicant ? 'صاحب الطلب والإدارة' : 'الإدارة فقط';
  }

  formatDate(value: string | null | undefined): string {
    return formatDdMmYyyy(value);
  }

  /* --------------------------- Single-select (modal) --------------------------- */

  get targetSelected(): string[] {
    const value = this.noteForm.get('targetId')?.value;
    return value ? [String(value)] : [];
  }

  get targetIdValue(): string {
    return String(this.noteForm.get('targetId')?.value || '');
  }

  get judgeApplicationIdValue(): string {
    return String(this.noteForm.get('judgeApplicationId')?.value || '');
  }

  get visibilityValue(): NoteVisibility {
    return (this.noteForm.get('visibility')?.value || 'applicant_and_admin') as NoteVisibility;
  }

  get notifyToggleDisabled(): boolean {
    const visibility = this.visibilityValue;
    return visibility !== 'applicant_and_admin' && visibility !== 'applicant';
  }

  /** طلبات المحكّم المختار بدون تكرار (نفس الطلب قد يظهر في أكثر من تحكيم). */
  get judgeApplicationItems(): ExceptionEvaluationListItem[] {
    const seen = new Set<string>();
    const items: ExceptionEvaluationListItem[] = [];
    for (const item of this.judgeApplications) {
      if (!item.applicationId || seen.has(item.applicationId)) continue;
      seen.add(item.applicationId);
      items.push(item);
    }
    return items;
  }

  get selectedJudgeApplication(): ExceptionEvaluationListItem | null {
    const appId = this.judgeApplicationIdValue;
    if (!appId) return null;
    return this.judgeApplicationItems.find((item) => item.applicationId === appId) || null;
  }

  /** تلميح خطوة اختيار الهدف حسب النوع المختار. */
  get targetStepHint(): string {
    switch (this.selectedTargetType) {
      case 'judge':
        return 'اختر المحكّم، واختياريًا حدّد الطلب اللي بيحكّمه تحت';
      case 'evaluation':
        return 'ابحث باسم المحكّم أو المتقدم أو كود الطلب';
      default:
        return 'ابحث باسم المتقدم أو كود الطلب';
    }
  }

  /** ملخص الهدف الحالي لشيبة الهيدر — عشان المشرف يشوف الملاحظة رايحة فين بسرعة. */
  get headerTargetLabel(): string {
    if (this.noteMode === 'edit') {
      const note = this.editingNote;
      return note ? `${this.targetTypeLabel(note.targetType)} — ${note.targetLabel || note.targetId}` : '';
    }
    const id = this.targetIdValue;
    if (!id) return '';
    switch (this.selectedTargetType) {
      case 'judge': {
        const judge = this.judges.find((item) => item.id === id);
        const judgeName = judge ? judge.fullName || judge.email || id : id;
        const linked = this.selectedJudgeApplication;
        return linked ? `${judgeName} — على طلب ${this.judgeAppLabel(linked)}` : judgeName;
      }
      case 'evaluation':
        return this.evaluationTargetOptions.find((option) => option.value === id)?.label || '';
      default:
        return this.applicationTargetOptions.find((option) => option.value === id)?.label || '';
    }
  }

  get editingTargetIcon(): string {
    switch (this.editingNote?.targetType) {
      case 'judge':
        return 'fa-gavel';
      case 'evaluation':
        return 'fa-star';
      default:
        return 'fa-file-lines';
    }
  }

  get isFormReady(): boolean {
    return this.noteForm.valid;
  }

  /** سبب عدم الجاهزية جنب زرار الإرسال — بدل زرار معطّل من غير تفسير. */
  get submitHint(): string {
    if (this.isSaving) return this.noteMode === 'edit' ? 'جارٍ حفظ التعديل…' : 'جارٍ إرسال الملاحظة…';
    const missing: string[] = [];
    if (this.noteMode === 'add' && !this.targetIdValue) missing.push('اختيار الهدف');
    if (!String(this.noteForm.get('body')?.value || '').trim()) missing.push('كتابة نص الملاحظة');
    if (missing.length) return `متبقّي: ${missing.join(' و')}`;
    return this.noteMode === 'edit' ? 'جاهز لحفظ التعديل' : 'جاهز للإرسال';
  }

  bodyErrorText(): string {
    const control = this.noteForm.get('body');
    if (!control || !control.touched || control.valid) return '';
    return control.hasError('maxlength')
      ? 'الملاحظة أطول من الحد المسموح (2000 حرف).'
      : 'اكتب نص الملاحظة.';
  }

  get showTargetError(): boolean {
    const control = this.noteForm.get('targetId');
    return !!control && control.touched && control.invalid;
  }

  onTargetChange(values: string[]): void {
    const value = values[values.length - 1] || '';
    this.noteForm.get('targetId')?.setValue(value);
    this.noteForm.get('judgeApplicationId')?.setValue('');
    this.judgeApplications = [];
    this.judgeAppsLoading = false;
    if (this.selectedTargetType === 'judge' && value) {
      this.loadJudgeApplications(value);
    }
  }

  /** اختيار سريع للطلب اللي بيحكّمه المحكّم المختار (أو '' لملاحظة عامة للمحكّم). */
  selectJudgeApplication(applicationId: string): void {
    this.noteForm.get('judgeApplicationId')?.setValue(applicationId);
  }

  trackByJudgeApplication(_index: number, item: ExceptionEvaluationListItem): string {
    return item.applicationId;
  }

  judgeAppInitial(item: ExceptionEvaluationListItem): string {
    return (item.applicant?.fullName || '؟').trim().charAt(0) || '؟';
  }

  judgeAppLabel(item: ExceptionEvaluationListItem): string {
    const parts = [
      item.applicant?.fullName || item.applicant?.email,
      item.referenceCode,
    ].filter(Boolean);
    return parts.join(' — ') || item.applicationId;
  }

  judgingLabel(status?: string | null): string {
    switch (status) {
      case 'started':
        return 'بدأ التحكيم';
      case 'finished':
        return 'أنهى التحكيم';
      case 'not_started':
        return 'لم يبدأ التحكيم';
      default:
        return status ? 'حالة تحكيم غير معروفة' : '—';
    }
  }

  judgingChipClass(status?: string | null): string {
    switch (status) {
      case 'finished':
        return 'exc-state-chip exc-state-chip--green';
      case 'started':
        return 'exc-state-chip exc-state-chip--amber';
      default:
        return 'exc-state-chip exc-state-chip--gray';
    }
  }

  /** تحكيمات المحكّم المختار من الباك مباشرة (فلتر judge) — مش من قائمة عامة ناقصة. */
  private loadJudgeApplications(judgeId: string): void {
    this.judgeAppsLoading = true;
    this.exceptionsService
      .getEvaluations({ judge: judgeId, limit: 100 })
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          if (this.targetIdValue !== judgeId) return;
          this.judgeApplications = res.data || [];
          this.judgeAppsLoading = false;
        },
        error: () => {
          if (this.targetIdValue === judgeId) this.judgeAppsLoading = false;
        },
      });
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
    this.noteForm.get('judgeApplicationId')?.setValue('');
    this.judgeApplications = [];
    this.judgeAppsLoading = false;
  }

  /* --------------------------------- Data --------------------------------- */

  /**
   * التحميل الأولي كتلة واحدة بالتوازي (قائمة + أعداد + محكّمون + خيارات
   * الأهداف للتحكيمات والطلبات) — لا عرض إلا بعد اكتمالها كلها.
   */
  private loadInitial(): void {
    this.isLoading = true;
    forkJoin({
      notes: settled(this.exceptionsService.getNotes(this.buildParams()), null),
      counts: settled(this.exceptionsService.getCounts(), null),
      judges: loadAllUsers(this.authService, 'judge'),
      evaluations: settled(this.exceptionsService.getEvaluations({ limit: 100 }), null),
      applications: settled(this.exceptionsService.getApplications({ limit: 200 }), null),
    })
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (bundle) => {
          this.judges = bundle.judges || [];
          this.evaluations = bundle.evaluations?.data || [];
          this.applications = bundle.applications?.data || [];
          this.applyCounts(bundle.counts?.data);
          if (bundle.notes) {
            this.notes = bundle.notes.data || [];
            this.total = bundle.notes.total ?? this.notes.length;
            this.pages = bundle.notes.pages ?? 1;
            this.page = bundle.notes.page ?? this.page;
          } else {
            this.notificationService.showError(null, getComponentErrorMessage(null, 'تحميل الملاحظات'));
          }
          this.isLoading = false;
        },
        error: (err) => {
          this.isLoading = false;
          this.notificationService.showError(err, getComponentErrorMessage(err, 'تحميل الملاحظات'));
        },
      });
  }

  /** تحديث القائمة + الأعداد معًا بعد أي تعديل — نتيجة كاملة دفعة واحدة. */
  private reloadData(): void {
    this.isLoading = true;
    forkJoin({
      notes: this.exceptionsService.getNotes(this.buildParams()),
      counts: settled(this.exceptionsService.getCounts(), null),
    })
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (bundle) => {
          this.notes = bundle.notes.data || [];
          this.total = bundle.notes.total ?? this.notes.length;
          this.pages = bundle.notes.pages ?? 1;
          this.page = bundle.notes.page ?? this.page;
          this.applyCounts(bundle.counts?.data);
          this.isLoading = false;
        },
        error: (err) => {
          this.isLoading = false;
          this.notificationService.showError(err, getComponentErrorMessage(err, 'تحميل الملاحظات'));
        },
      });
  }

  private applyCounts(counts: ExceptionsCounts | null | undefined): void {
    if (!counts) return;
    const byState = counts.byState?.notes;
    const total = byState?.total ?? counts.notes ?? 0;
    const visible = byState?.visible ?? 0;
    const hidden = byState?.hidden ?? Math.max(0, total - visible);
    const judge = byState?.judge ?? 0;
    this.countsCards = [
      { label: 'إجمالي الملاحظات', value: total, icon: 'fa-note-sticky', percent: 100 },
      { label: 'ظاهرة لصاحب الطلب', value: visible, icon: 'fa-eye' },
      { label: 'مخفية عن صاحب الطلب', value: hidden, icon: 'fa-eye-slash' },
      { label: 'ملاحظات المحكمين', value: judge, icon: 'fa-gavel' },
    ];
  }

  evaluationOptionLabel(item: ExceptionEvaluationListItem): string {
    // اسم المحكّم أولًا عشان المشرف يلاقي التحكيم بسرعة بالمحكّم أو المتقدم أو كود الطلب.
    const parts = [
      item.judge?.fullName || item.judge?.email,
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
    this.judgeApplications = [];
    this.judgeAppsLoading = false;
    this.noteForm.reset({
      targetType: 'application' as NoteTargetType,
      targetId: '',
      judgeApplicationId: '',
      body: '',
      visibility: 'applicant_and_admin' as NoteVisibility,
      notifyApplicant: false,
    });
    this.showNoteModal = true;
  }

  openEditNoteModal(note: ApplicationNoteItem): void {
    this.noteMode = 'edit';
    this.editingNote = note;
    this.judgeApplications = [];
    this.judgeAppsLoading = false;
    this.noteForm.patchValue({
      targetType: note.targetType,
      targetId: note.targetId,
      judgeApplicationId: '',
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
    // getRawValue: حقل الإشعار بيكون disabled عند جمهور غير ظاهر لصاحب الطلب.
    const value = this.noteForm.getRawValue();
    const visibility = (value.visibility || 'applicant_and_admin') as NoteVisibility;
    const visibleToApplicant = visibility === 'applicant_and_admin' || visibility === 'applicant';
    const notifyApplicant = visibleToApplicant && value.notifyApplicant === true;
    this.isSaving = true;

    if (this.noteMode === 'edit' && this.editingNote) {
      this.exceptionsService
        .updateNote(this.editingNote._id, {
          body: String(value.body || '').trim(),
          visibility,
          notifyApplicant,
        })
        .pipe(takeUntil(this.destroy$))
        .subscribe({
          next: () => {
            this.isSaving = false;
            this.notificationService.showSuccess('تم حفظ تعديل الملاحظة بنجاح');
            this.closeNoteModal();
            this.reloadData();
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
      // ربط ملاحظة المحكّم بالطلب اللي بيحكّمه (الباك بيربط بيه الطلب وصاحبه).
      ...(value.targetType === 'judge' && value.judgeApplicationId
        ? { applicationId: value.judgeApplicationId }
        : {}),
      body: String(value.body || '').trim(),
      visibility,
      visibleToApplicant,
      notifyApplicant,
    };
    this.exceptionsService
      .createNote(payload)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          this.isSaving = false;
          this.notificationService.showSuccess(
            res && (res as unknown as { notified?: boolean }).notified
              ? 'تم إرسال الملاحظة وإشعار صاحب الطلب'
              : 'تم إرسال الملاحظة بنجاح',
          );
          this.closeNoteModal();
          this.reloadData();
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
          this.reloadData();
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
          this.reloadData();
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
