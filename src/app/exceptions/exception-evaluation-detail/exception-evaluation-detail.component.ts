import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { Subject, takeUntil } from 'rxjs';
import { ExceptionsService } from '../../core/services/exceptions.service';
import { NotificationService } from '../../core/services/notification.service';
import {
  AuditLogRow,
  AuditMovement,
  ExceptionEvaluationDetail,
  ScoreGroup,
} from '../../core/models/exceptions';
import { SearchableSelectOption } from '../../shared/ui/searchable-select/searchable-select.component';
import { ExcFinishConfirm, ExcFinishLine } from '../shared/exc-finish-modal.component';
import { AuditMovementChange, groupAuditRows } from '../shared/audit-field-labels';
import { getComponentErrorMessage } from '../../core/utils/error-presentation';
import { formatDdMmYyyy } from '../../core/utils/date-input';

interface EditableResearchRow {
  groupKey: string;
  researchId: string;
  researchScore: number | null;
  researcherRoleScore: number | null;
  note: string;
}

@Component({
  selector: 'app-exception-evaluation-detail',
  templateUrl: './exception-evaluation-detail.component.html',
  styleUrls: ['./exception-evaluation-detail.component.css'],
})
export class ExceptionEvaluationDetailComponent implements OnInit, OnDestroy {
  detail: ExceptionEvaluationDetail | null = null;
  isLoading = false;
  isSaving = false;
  evaluationId = '';

  readonly judgingStatusOptions: SearchableSelectOption[] = [
    { value: 'not_started', label: 'لم يبدأ التحكيم' },
    { value: 'started', label: 'بدأ التحكيم' },
    { value: 'finished', label: 'أنهى التحكيم' }
  ];

  readonly verdictSelectOptions: SearchableSelectOption[] = [
    { value: 'قيد المراجعة', label: 'قيد المراجعة' },
    { value: 'مقبول', label: 'مقبول' },
    { value: 'مرفوض', label: 'مرفوض' },
    { value: 'مستبدل', label: 'مستبدل' }
  ];

  historyVisible = false;
  historyMovements: AuditMovement[] = [];

  finishVisible = false;
  finishLines: ExcFinishLine[] = [];

  /** قيم المعايير القابلة للتحرير بمفتاح المسار الكامل (أو مفتاح القيمة المفردة) */
  values: Record<string, number | null> = {};
  researchRows: EditableResearchRow[] = [];
  judgingStatus = 'not_started';
  verdictStatus = '';

  reason = '';

  fieldErrors: Record<string, string> = {};

  showReopenConfirm = false;
  restoreRow: AuditLogRow | null = null;
  showRestoreConfirm = false;
  busyRestoreId: string | null = null;

  basePath = '/admin/exceptions';
  private readonly notificationService = inject(NotificationService);
  private destroy$ = new Subject<void>();

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private exceptionsService: ExceptionsService,
  ) {}

  ngOnInit(): void {
    this.basePath = this.router.url.startsWith('/supervisor')
      ? '/supervisor/exceptions'
      : '/admin/exceptions';
    this.evaluationId = this.route.snapshot.paramMap.get('id') || '';
    if (this.evaluationId) this.loadDetail();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  loadDetail(): void {
    this.isLoading = true;
    this.exceptionsService
      .getEvaluation(this.evaluationId)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          this.isLoading = false;
          this.applyDetail(res.data);
        },
        error: (err) => {
          this.isLoading = false;
          this.notificationService.showError(err, getComponentErrorMessage(err, 'تحميل التحكيم'));
        },
      });
  }

  private applyDetail(detail: ExceptionEvaluationDetail): void {
    this.detail = detail;
    if (this.historyVisible) {
      this.historyMovements = groupAuditRows(detail.history || []);
    }
    this.judgingStatus = detail.judgingStatus || 'not_started';
    this.verdictStatus = detail.statusOfJudgment || '';
    this.reason = '';
    this.fieldErrors = {};
    this.values = {};
    this.researchRows = [];
    for (const group of detail.groups || []) {
      if (group.kind === 'object') {
        for (const item of group.items || []) {
          this.values[item.path] = item.value;
        }
      } else if (group.kind === 'scalar') {
        this.values[group.key] = group.value ?? null;
      } else if (group.kind === 'researchRows') {
        for (const row of group.rows || []) {
          this.researchRows.push({
            groupKey: group.key,
            researchId: row.researchId,
            researchScore: row.researchScore,
            researcherRoleScore: row.researcherRoleScore,
            note: row.note || '',
          });
        }
      }
    }
  }

  /* --------------------------- Preview totals --------------------------- */

  groupPreviewTotal(group: ScoreGroup): number {
    let sum = 0;
    if (group.kind === 'scalar') {
      // عند وجود صفوف أبحاث تُعاد حساب القيمة المفردة منها (كما يفعل الباك)
      const hasRows = (this.detail?.groups || []).some((g) => g.kind === 'researchRows');
      if (hasRows) {
        const hasInternationalScalar = (this.detail?.groups || []).some(
          (g) => g.key === 'internationalResearchScore',
        );
        if (group.key === 'internationalResearchScore') {
          sum = this.researchRows
            .filter((r) => r.groupKey === 'researchScores')
            .reduce((acc, r) => acc + this.num(r.researchScore) + this.num(r.researcherRoleScore), 0);
        } else if (hasInternationalScalar) {
          sum = this.researchRows
            .filter((r) => r.groupKey === 'councilApproved')
            .reduce((acc, r) => acc + this.num(r.researchScore) + this.num(r.researcherRoleScore), 0);
        } else {
          sum = this.researchRows.reduce(
            (acc, r) => acc + this.num(r.researchScore) + this.num(r.researcherRoleScore),
            0,
          );
        }
        return round2(group.max != null ? Math.min(sum, group.max) : sum);
      }
      return this.num(this.values[group.key]);
    }
    if (group.kind === 'researchRows') {
      for (const row of this.researchRows.filter((r) => r.groupKey === group.key)) {
        sum += this.num(row.researchScore) + this.num(row.researcherRoleScore);
      }
      return round2(sum);
    }
    for (const item of group.items || []) sum += this.num(this.values[item.path]);
    const capped = group.totalMax != null ? Math.min(sum, group.totalMax) : sum;
    return round2(capped);
  }

  get grandPreviewTotal(): number {
    if (!this.detail) return 0;
    let sum = 0;
    for (const group of this.detail.groups || []) {
      if (group.kind === 'researchRows') continue;
      sum += this.groupPreviewTotal(group);
    }
    return round2(Math.min(sum, 100));
  }

  groupMax(group: ScoreGroup): number | null {
    return group.totalMax ?? group.max ?? null;
  }

  groupPercent(group: ScoreGroup): number {
    const max = this.groupMax(group);
    if (!max) return 0;
    const pct = (this.groupPreviewTotal(group) / max) * 100;
    return Math.max(0, Math.min(100, Math.round(pct * 10) / 10));
  }

  formatDate(value: string | null | undefined): string {
    return formatDdMmYyyy(value);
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
        return status || '—';
    }
  }

  private num(value: number | null | undefined): number {
    const n = Number(value);
    return Number.isFinite(n) ? n : 0;
  }

  /* ------------------------- Single-select helpers ------------------------- */

  get judgingSelected(): string[] {
    return this.judgingStatus ? [this.judgingStatus] : [];
  }

  get verdictSelected(): string[] {
    return this.verdictStatus ? [this.verdictStatus] : [];
  }

  onJudgingChange(values: string[]): void {
    this.judgingStatus = values[values.length - 1] || 'not_started';
  }

  onVerdictChange(values: string[]): void {
    this.verdictStatus = values[values.length - 1] || '';
  }

  get historyMetaText(): string {
    if (!this.detail) return '';
    return [this.detail.prize?.title, this.detail.sector?.title, this.detail.judge?.fullName]
      .filter(Boolean)
      .join(' · ');
  }

  /* -------------------------------- HistoryModal --------------------------------- */

  openHistoryModal(): void {
    this.historyMovements = groupAuditRows(this.detail?.history || []);
    this.historyVisible = true;
  }

  closeHistory(): void {
    this.historyVisible = false;
  }

  /* ----------------------------- Finish modal ------------------------------ */

  openFinish(): void {
    if (!this.detail) return;
    const lines: ExcFinishLine[] = [];
    for (const group of this.detail.groups || []) {
      if (group.kind === 'object') {
        for (const item of group.items || []) {
          const value = this.values[item.path];
          lines.push({ label: item.label, value: item.max != null ? `${value ?? '—'} / ${item.max}` : `${value ?? '—'}` });
        }
      } else if (group.kind === 'scalar') {
        const value = this.values[group.key];
        lines.push({ label: group.label, value: group.max != null ? `${value ?? '—'} / ${group.max}` : `${value ?? '—'}` });
      } else if (group.kind === 'researchRows') {
        for (const row of this.researchRows.filter((r) => r.groupKey === group.key)) {
          lines.push({ label: `${group.label} — بحث ${row.researchId.slice(0, 8)}`, value: `${this.rowTotal(row)}` });
        }
      }
    }
    this.finishLines = lines;
    this.finishVisible = true;
  }

  closeFinish(): void {
    this.finishVisible = false;
  }

  confirmFinish(confirm: ExcFinishConfirm): void {
    this.finishVisible = false;
    this.judgingStatus = 'finished';
    this.verdictStatus = confirm.verdict || '';
    this.reason = confirm.reason || '';
    this.save();
  }

  /* ------------------------------- Save --------------------------------- */

  private buildPayload(): Record<string, unknown> {
    const evaluation: Record<string, unknown> = {};
    if (!this.detail) return evaluation;
    for (const group of this.detail.groups || []) {
      if (group.kind === 'object') {
        const bucket: Record<string, unknown> = {};
        for (const item of group.items || []) {
          const value = this.values[item.path];
          if (value !== null && value !== undefined && value !== ('' as unknown)) {
            bucket[item.key] = value;
          }
        }
        evaluation[group.key] = bucket;
      } else if (group.kind === 'scalar') {
        const value = this.values[group.key];
        if (value !== null && value !== undefined) evaluation[group.key] = value;
      } else if (group.kind === 'researchRows') {
        evaluation[group.key] = this.researchRows
          .filter((row) => row.groupKey === group.key)
          .map((row) => ({
            researchId: row.researchId,
            researchScore: row.researchScore,
            researcherRoleScore: row.researcherRoleScore,
            note: row.note,
          }));
      }
    }
    return evaluation;
  }

  save(): void {
    if (!this.detail) return;
    this.isSaving = true;
    this.fieldErrors = {};
    this.exceptionsService
      .updateEvaluation(this.evaluationId, {
        evaluation: this.buildPayload(),
        judgingStatus: this.judgingStatus,
        statusOfJudgment: this.verdictStatus || null,
        reason: this.reason.trim() ? this.reason.trim() : null,
      })
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          this.isSaving = false;
          this.applyDetail(res.data);
          this.notificationService.showSuccess('تم حفظ تعديلات التحكيم بنجاح');
        },
        error: (err) => {
          this.isSaving = false;
          this.captureFieldError(err);
          this.notificationService.showError(err, getComponentErrorMessage(err, 'حفظ التحكيم'));
        },
      });
  }

  askReopen(): void {
    this.showReopenConfirm = true;
  }

  cancelReopen(): void {
    this.showReopenConfirm = false;
  }

  confirmReopen(): void {
    this.showReopenConfirm = false;
    this.judgingStatus = 'started';
    this.save();
  }

  private captureFieldError(err: unknown): void {
    const body = (err as { error?: { field?: string; message?: string } })?.error;
    if (body && body.field) {
      this.fieldErrors[body.field] = body.message || 'درجة غير صالحة';
    }
  }

  fieldError(path: string): string {
    return this.fieldErrors[path] || '';
  }

  /* ------------------------------ Restore ------------------------------- */

  onRestoreRequested(change: AuditMovementChange): void {
    this.restoreRow = {
      _id: change._id || '',
      entityType: 'evaluation',
      entityId: this.evaluationId,
      field: change.field,
      before: change.from ?? null,
      after: change.to ?? null,
      actor: null,
    } as AuditLogRow;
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
          this.loadDetail();
        },
        error: (err) => {
          this.busyRestoreId = null;
          this.cancelRestore();
          this.notificationService.showError(err, getComponentErrorMessage(err, 'استرجاع القيمة'));
        },
      });
  }

  rowTotal(row: EditableResearchRow): number {
    return round2(this.num(row.researchScore) + this.num(row.researcherRoleScore));
  }
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}
