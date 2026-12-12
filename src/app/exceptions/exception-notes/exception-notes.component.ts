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
  AuditLogRow,
  ExceptionApplicationOption,
  ExceptionEvaluationListItem,
  NoteTargetType,
} from '../../core/models/exceptions';
import { getComponentErrorMessage } from '../../core/utils/error-presentation';

@Component({
  selector: 'app-exception-notes',
  templateUrl: './exception-notes.component.html',
  styleUrls: ['./exception-notes.component.css'],
})
export class ExceptionNotesComponent implements OnInit, OnDestroy {
  notes: ApplicationNoteItem[] = [];
  historyRows: AuditLogRow[] = [];
  judges: User[] = [];
  evaluations: ExceptionEvaluationListItem[] = [];
  applications: ExceptionApplicationOption[] = [];
  isLoading = false;
  isSaving = false;

  targetTypeFilter = '';

  noteForm!: FormGroup;

  restoreRow: AuditLogRow | null = null;
  showRestoreConfirm = false;
  busyRestoreId: string | null = null;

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
      visibleToApplicant: [true],
      notifyApplicant: [false],
    });
    this.loadNotes();
    this.loadHistory();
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

  get bodyLength(): number {
    return String(this.noteForm.get('body')?.value || '').length;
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

  loadNotes(): void {
    this.isLoading = true;
    this.exceptionsService
      .getNotes({ targetType: this.targetTypeFilter || undefined })
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          this.notes = res.data || [];
          this.isLoading = false;
        },
        error: (err) => {
          this.isLoading = false;
          this.notificationService.showError(err, getComponentErrorMessage(err, 'تحميل الملاحظات'));
        },
      });
  }

  loadHistory(): void {
    this.exceptionsService
      .getRecentHistory('note', 50)
      .pipe(takeUntil(this.destroy$))
      .subscribe({ next: (res) => (this.historyRows = res.data || []), error: () => {} });
  }

  refreshAll(): void {
    this.loadNotes();
    this.loadHistory();
  }

  sendNote(): void {
    if (this.noteForm.invalid) {
      this.noteForm.markAllAsTouched();
      return;
    }
    const value = this.noteForm.value;
    const payload: ApplicationNotePayload = {
      targetType: value.targetType,
      targetId: value.targetId,
      body: String(value.body || '').trim(),
      visibleToApplicant: value.visibleToApplicant === true,
      notifyApplicant: value.notifyApplicant === true,
    };
    this.isSaving = true;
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
          this.noteForm.get('body')?.reset('');
          this.noteForm.get('targetId')?.reset('');
          this.refreshAll();
        },
        error: (err) => {
          this.isSaving = false;
          this.notificationService.showError(err, getComponentErrorMessage(err, 'إرسال الملاحظة'));
        },
      });
  }

  onRestoreRequested(row: AuditLogRow): void {
    this.restoreRow = row;
    this.showRestoreConfirm = true;
  }

  cancelRestore(): void {
    this.showRestoreConfirm = false;
    this.restoreRow = null;
  }

  confirmRestore(): void {
    if (!this.restoreRow) return;
    this.busyRestoreId = this.restoreRow._id;
    this.exceptionsService
      .restoreHistory(this.restoreRow._id)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: () => {
          this.busyRestoreId = null;
          this.cancelRestore();
          this.notificationService.showSuccess('تم استرجاع القيمة السابقة');
          this.refreshAll();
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
