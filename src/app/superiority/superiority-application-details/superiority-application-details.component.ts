import {
  Component,
  OnInit,
  OnDestroy,
  inject,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { Subject, takeUntil, finalize, of } from 'rxjs';
import { catchError } from 'rxjs/operators';

import { SuperiorityService } from '../services/superiority.service';
import { AuthService } from '../../core/services/auth.service';
import { User } from '../../core/models/auth';
import { NotificationService } from '../../core/services/notification.service';
import { ConfirmationService } from '../../core/services/confirmation.service';
import {
  SuperiorityApplication,
  SuperiorityStatus,
  SuperiorityResearchStatus,
  SUPERIORITY_STATUS_LABELS,
  SUPERIORITY_STATUS_COLORS,
  SUPERIORITY_RESEARCH_STATUS_LABELS,
  SUPERIORITY_JOURNAL_ROLES,
  SUPERIORITY_QUARTILES,
} from '../models/superiority.models';
import { getComponentErrorMessage, isErrorPresentedGlobally } from '../../core/utils/error-presentation';
import { UserRole } from '../../core/models/auth';

@Component({
  selector: 'app-superiority-application-details',
  templateUrl: './superiority-application-details.component.html',
  styleUrls: ['./superiority-application-details.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SuperiorityApplicationDetailsComponent implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly service = inject(SuperiorityService);
  private readonly authService = inject(AuthService);
  private readonly notificationService = inject(NotificationService);
  private readonly confirmationService = inject(ConfirmationService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly destroy$ = new Subject<void>();

  application: SuperiorityApplication | null = null;
  applicationId: string | null = null;
  loading = false;
  error: string | null = null;

  readonly currentRole: UserRole | null = this.authService.getCurrentUser()?.role ?? null;

  defaultJudges: User[] = [];
  judgesLoading = false;

  get canManageStatus(): boolean {
    return (
      this.currentRole === 'admin' ||
      this.currentRole === 'supervisor' ||
      this.currentRole === 'judge'
    );
  }

  get canAssignJudges(): boolean {
    return this.currentRole === 'admin' || this.currentRole === 'supervisor';
  }

  get canDeleteApplication(): boolean {
    return (
      this.currentRole === 'admin' || this.currentRole === 'supervisor'
    );
  }

  // Status modal
  showStatusModal = false;
  newStatus: SuperiorityStatus = 'pending';
  statusReason = '';
  savingStatus = false;

  // Judges modal
  showJudgeModal = false;
  selectedJudgeIds: string[] = [];
  savingJudges = false;
  judgeAssignmentError: string | null = null;

  // Delete research
  showDeleteResearchConfirm = false;
  researchDeleteTarget: { index: number; id: string } | null = null;
  deletingResearch = false;

  // Delete application
  showDeleteConfirm = false;
  deleting = false;

  readonly statusOptions: Array<{ value: SuperiorityStatus; label: string }> = [
    { value: 'pending', label: SUPERIORITY_STATUS_LABELS.pending },
    { value: 'under_review', label: SUPERIORITY_STATUS_LABELS.under_review },
    { value: 'evaluated', label: SUPERIORITY_STATUS_LABELS.evaluated },
  ];

  readonly researchStatusOptions: Array<{
    value: SuperiorityResearchStatus;
    label: string;
  }> = [
    { value: 'pending', label: SUPERIORITY_RESEARCH_STATUS_LABELS.pending },
    { value: 'approved', label: SUPERIORITY_RESEARCH_STATUS_LABELS.approved },
    { value: 'rejected', label: SUPERIORITY_RESEARCH_STATUS_LABELS.rejected },
  ];

  getStatusLabel(status: SuperiorityStatus): string {
    return SUPERIORITY_STATUS_LABELS[status];
  }

  getStatusColor(status: SuperiorityStatus): string {
    return SUPERIORITY_STATUS_COLORS[status];
  }

  getResearchStatusLabel(status: SuperiorityResearchStatus): string {
    return SUPERIORITY_RESEARCH_STATUS_LABELS[status];
  }

  readonly journalRoles = SUPERIORITY_JOURNAL_ROLES;
  readonly quartiles = SUPERIORITY_QUARTILES;

  ngOnInit(): void {
    this.route.paramMap.subscribe((params) => {
      const id = params.get('id');
      if (id && id !== this.applicationId) {
        this.applicationId = id;
        this.loadApplication();
      } else if (!id) {
        this.error = 'معرّف الطلب غير موجود';
      }
    });

    if (this.canAssignJudges) {
      this.loadJudgesList();
    }
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  /* ============================================================
     Load Application
     ============================================================ */
  loadApplication(): void {
    if (!this.applicationId) return;

    this.loading = true;
    this.error = null;

    this.service
      .getApplication(this.applicationId)
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.loading = false;
          this.cdr.markForCheck();
        }),
      )
      .subscribe({
        next: (app) => {
          this.application = app;
          this.cdr.markForCheck();
        },
        error: (err) => {
          this.error = getComponentErrorMessage(err, 'فشل تحميل تفاصيل الطلب');
          this.cdr.markForCheck();
        },
      });
  }

  refresh(): void {
    this.loadApplication();
  }

  /* ============================================================
     Helpers
     ============================================================ */
  get isDraft(): boolean {
    return !!this.application && this.application.status === 'draft';
  }

  get canEdit(): boolean {
    // يمكن التعديل فقط لو الطلب مسودة والمستخدم هو المتقدم (يُتحقق من الباك أيضاً)
    return this.isDraft;
  }

  getAwardTitle(): string {
    const award = (this.application as any)?.awardId;
    if (!award || typeof award === 'string') return '—';
    return award.title || '—';
  }

  getApplicantName(): string {
    const applicant = (this.application as any)?.applicantId;
    if (!applicant || typeof applicant === 'string') return '—';
    return applicant.fullName || applicant.email || '—';
  }

  getApplicantEmail(): string {
    const applicant = (this.application as any)?.applicantId;
    if (!applicant || typeof applicant === 'string') return '—';
    return applicant.email || '—';
  }

  getApplicantNationalId(): string {
    const applicant = (this.application as any)?.applicantId;
    if (!applicant || typeof applicant === 'string') return '—';
    return applicant.NID || '—';
  }

  getApplicantPhone(): string {
    const applicant = (this.application as any)?.applicantId;
    if (!applicant || typeof applicant === 'string') return '—';
    return applicant.phoneNumber || '—';
  }

  getApplicantCollege(): string {
    const applicant = (this.application as any)?.applicantId;
    if (!applicant || typeof applicant !== 'object') return '—';
    return applicant.college?.title || '—';
  }

  getApplicantDepartment(): string {
    const applicant = (this.application as any)?.applicantId;
    if (!applicant || typeof applicant !== 'object') return '—';
    return applicant.department?.title || '—';
  }

  getJournals(): any[] {
    return this.application?.internationalResearchEvaluation || [];
  }

  getAttachments(): any[] {
    return this.application?.attachments || [];
  }

  getInternationalPublishing(): any {
    return this.application?.internationalPublishing || {};
  }

  formatDate(value: string | null, fallback = '—'): string {
    if (!value) return fallback;
    const d = new Date(value);
    if (isNaN(d.getTime())) return fallback;
    return d.toLocaleDateString('ar-EG', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  }

  trackByIndex(_: number, item: any): string {
    return item._id || String(_);
  }

  /* ============================================================
     Judges List (for assignment)
     ============================================================ */
  loadJudgesList(): void {
    this.judgesLoading = true;
    this.authService
      .getAllUsers(1, 100, 'judge' as UserRole)
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.judgesLoading = false;
          this.cdr.markForCheck();
        }),
      )
      .subscribe({
        next: (res: any) => {
          this.defaultJudges = (res?.users || []).map((u: any) => ({
            _id: u.id || u._id,
            fullName: u.fullName || 'بدون اسم',
            email: u.email || '',
          }));
          this.cdr.markForCheck();
        },
        error: () => {
          this.defaultJudges = [];
          this.judgesLoading = false;
          this.cdr.markForCheck();
        },
      });
  }

  trackByIdFn(_: number, item: any): string {
    return item._id || String(_);
  }

  /* ============================================================
     Research Status Change (inline per row)
     ============================================================ */
  onResearchStatusChange(index: number, event: Event): void {
    const journal = this.getJournals()[index];
    if (!journal) return;
    const select = event.target as HTMLSelectElement;
    journal.status = select.value as SuperiorityResearchStatus;
    if (journal.status !== 'rejected') {
      journal.rejectionReason = '';
    }
    this.saveResearchStatus(index);
  }

  /* ============================================================
     Status Change Modal
     ============================================================ */
  openStatusModal(): void {
    if (!this.canManageStatus || !this.application) return;
    this.newStatus = this.statusOptions[0]?.value ?? 'pending';
    this.statusReason = this.application.statusReason || '';
    this.showStatusModal = true;
  }

  closeStatusModal(): void {
    this.showStatusModal = false;
    this.savingStatus = false;
  }

  saveStatus(): void {
    if (!this.applicationId || !this.application) return;

    this.savingStatus = true;

    this.service
      .updateApplicationStatus({
        applicationId: this.applicationId,
        status: this.newStatus,
        reason: this.statusReason.trim() || undefined,
      })
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.savingStatus = false;
          this.cdr.markForCheck();
        }),
      )
      .subscribe({
        next: (app) => {
          this.application = app;
          this.closeStatusModal();
          this.notificationService.showSuccess('تم تحديث حالة الطلب بنجاح', 'تم بنجاح');
        },
        error: (err) => {
          if (!isErrorPresentedGlobally(err)) {
            this.error = getComponentErrorMessage(err, 'فشل تحديث الحالة');
          }
          this.cdr.markForCheck();
        },
      });
  }

  /* ============================================================
     Assign Judges Modal
     ============================================================ */
  openJudgeModal(): void {
    if (!this.canAssignJudges || !this.application) return;
    this.selectedJudgeIds = [...(this.application.judgmentIds || [])];
    this.judgeAssignmentError = null;
    this.showJudgeModal = true;
  }

  closeJudgeModal(): void {
    this.showJudgeModal = false;
    this.savingJudges = false;
    this.judgeAssignmentError = null;
  }

  toggleJudge(judgeId: string): void {
    const idx = this.selectedJudgeIds.indexOf(judgeId);
    if (idx >= 0) {
      this.selectedJudgeIds = this.selectedJudgeIds.filter((id) => id !== judgeId);
    } else {
      this.selectedJudgeIds = [...this.selectedJudgeIds, judgeId];
    }
  }

  isJudgeSelected(judgeId: string): boolean {
    return this.selectedJudgeIds.includes(judgeId);
  }

  saveJudges(): void {
    if (!this.applicationId || !this.canAssignJudges) return;

    if (this.selectedJudgeIds.length > 3) {
      this.judgeAssignmentError = 'لا يمكن تعيين أكثر من 3 محكمين.';
      return;
    }

    this.savingJudges = true;
    this.judgeAssignmentError = null;

    this.service
      .assignJudgers({
        applicationId: this.applicationId,
        judgeIds: this.selectedJudgeIds,
      })
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.savingJudges = false;
          this.cdr.markForCheck();
        }),
      )
      .subscribe({
        next: (app) => {
          this.application = app;
          this.closeJudgeModal();
          this.notificationService.showSuccess(
            'تم تعيين المحكمين بنجاح',
            'تم بنجاح',
          );
        },
        error: (err) => {
          this.judgeAssignmentError = getComponentErrorMessage(
            err,
            'فشل تعيين المحكمين',
          );
          this.cdr.markForCheck();
        },
      });
  }

  /* ============================================================
     Delete Research Entry
     ============================================================ */
  openDeleteResearchConfirm(index: number, researchId: string): void {
    this.researchDeleteTarget = { index, id: researchId };
    this.showDeleteResearchConfirm = true;
  }

  cancelDeleteResearch(): void {
    this.showDeleteResearchConfirm = false;
    this.researchDeleteTarget = null;
    this.deletingResearch = false;
  }

  executeDeleteResearch(): void {
    const target = this.researchDeleteTarget;
    if (!this.applicationId || !target) return;

    this.deletingResearch = true;

    this.service
      .deleteResearchEntry(this.applicationId, target.id)
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.deletingResearch = false;
          this.cdr.markForCheck();
        }),
      )
      .subscribe({
        next: (res) => {
          this.application = res.data || this.application;
          this.cancelDeleteResearch();
          this.notificationService.showSuccess('تم حذف البحث بنجاح', 'تم بنجاح');
        },
        error: (err) => {
          if (!isErrorPresentedGlobally(err)) {
            this.error = getComponentErrorMessage(err, 'فشل حذف البحث');
          }
          this.deletingResearch = false;
          this.cdr.markForCheck();
        },
      });
  }

  /* ============================================================
     Update Research Status
     ============================================================ */
  openResearchStatusModal(index: number): void {
    const journal = this.getJournals()[index];
    if (!journal?._id) return;
    // Handled inline in template via per-row status select
  }

  saveResearchStatus(index: number): void {
    const journal = this.getJournals()[index];
    if (!this.applicationId || !journal?._id) return;

    const status = journal.status as SuperiorityResearchStatus;
    const reason =
      status === 'rejected' ? (journal.rejectionReason || undefined) : undefined;

    this.service
      .updateResearchEntryStatus({
        applicationId: this.applicationId,
        researchId: journal._id,
        status,
        reason,
      })
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.cdr.markForCheck();
        }),
      )
      .subscribe({
        next: (app) => {
          this.application = app;
          this.notificationService.showSuccess('تم تحديث حالة البحث بنجاح', 'تم بنجاح');
        },
        error: (err) => {
          if (!isErrorPresentedGlobally(err)) {
            this.error = getComponentErrorMessage(err, 'فشل تحديث حالة البحث');
          }
          this.cdr.markForCheck();
        },
      });
  }

  /* ============================================================
     Delete Application
     ============================================================ */
  openDeleteConfirm(): void {
    if (!this.canDeleteApplication) return;
    this.showDeleteConfirm = true;
  }

  cancelDelete(): void {
    this.showDeleteConfirm = false;
    this.deleting = false;
  }

  executeDelete(): void {
    if (!this.applicationId || !this.canDeleteApplication) return;

    this.deleting = true;

    this.service
      .deleteApplication(this.applicationId)
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.deleting = false;
          this.cdr.markForCheck();
        }),
      )
      .subscribe({
        next: () => {
          this.showDeleteConfirm = false;
          this.notificationService.showSuccess(
            'تم حذف طلب التفوق بنجاح',
            'تم بنجاح',
          );
          this.router.navigate(['/superiority/applications']);
        },
        error: (err) => {
          if (!isErrorPresentedGlobally(err)) {
            this.error = getComponentErrorMessage(
              err,
              'فشل حذف طلب التفوق، حاول مرة أخرى',
            );
          }
          this.deleting = false;
          this.cdr.markForCheck();
        },
      });
  }

  /* ============================================================
     Navigation
     ============================================================ */
  goBack(): void {
    const role = this.currentRole;
    if (role === 'judge') {
      this.router.navigate(['/judge/superiority-applications']);
    } else {
      this.router.navigate(['/superiority/applications']);
    }
  }

  editApplication(): void {
    if (!this.application?._id) return;
    this.router.navigate(['/superiority/applications', this.application._id, 'edit']);
  }

  getStatusBadgeClass(status: SuperiorityStatus): string {
    return `status-badge status-${SUPERIORITY_STATUS_COLORS[status]}`;
  }

  isResearchStatusOptionDisabled(status: SuperiorityResearchStatus): boolean {
    const journal = this.getJournals()[0]; // placeholder, not used
    return false;
  }
}
