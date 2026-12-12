import { Component, EventEmitter, Input, Output } from '@angular/core';
import { AuditLogRow } from '../../core/models/exceptions';

/** جدول سجل التعديلات المشترك: من، متى، الدور، الحقل، قبل/بعد، السبب، واسترجاع. */
@Component({
  selector: 'app-exception-history-table',
  templateUrl: './exception-history-table.component.html',
  styleUrls: ['./exception-history-table.component.css'],
})
export class ExceptionHistoryTableComponent {
  @Input() rows: AuditLogRow[] = [];
  @Input() busyId: string | null = null;
  @Input() showRestore = true;
  @Output() restoreRequested = new EventEmitter<AuditLogRow>();

  private static readonly FIELD_LABELS: Record<string, string> = {
    created: 'إنشاء السجل',
    active: 'حالة القفل (نشط/محذوف)',
    applicant: 'المتقدم',
    prize: 'الجائزة',
    sector: 'القطاع',
    startYear: 'سنة بداية القفل',
    releaseYear: 'سنة إفراج القفل',
    openedEarlyFrom: 'الفتح المبكر من تاريخ',
    judgingStatus: 'حالة التحكيم',
    lockedByJudgeAt: 'قفل ملف التحكيم',
    status: 'حالة الطلب',
    statusReason: 'سبب تغيير الحالة',
    referenceCode: 'كود الطلب',
    internationalPublishing: 'النشر الدولي',
    scientificActivity: 'النشاط العلمي',
    internationalResearchEvaluation: 'تقييم الأبحاث الدولية',
    grievanceReason: 'سبب التظلم',
    grievanceAt: 'تاريخ التظلم',
    finalAvgScore: 'المتوسط النهائي',
    judgmentIds: 'المحكّمون المعيَّنون',
  };

  private static readonly JUDGING_LABELS: Record<string, string> = {
    not_started: 'لم يبدأ التحكيم',
    started: 'بدأ التحكيم',
    finished: 'أنهى التحكيم',
  };

  private static readonly ROLE_LABELS: Record<string, string> = {
    admin: 'مدير نظام',
    supervisor: 'رئيس لجنة',
    judge: 'محكّم',
    applicant: 'متقدم',
  };

  fieldLabel(row: AuditLogRow): string {
    const known = ExceptionHistoryTableComponent.FIELD_LABELS[row.field];
    if (known) return known;
    if (row.field.startsWith('evaluation.')) {
      const parts = row.field.slice('evaluation.'.length).split('.');
      return parts.join(' ← ');
    }
    return row.field;
  }

  roleLabel(row: AuditLogRow): string {
    const role = row.actorRole || row.actor?.role || '';
    return ExceptionHistoryTableComponent.ROLE_LABELS[role] || role || '—';
  }

  formatValue(row: AuditLogRow, value: unknown): string {
    if (value === null || value === undefined || value === '') return '—';
    if (row.field === 'judgingStatus' && typeof value === 'string') {
      return ExceptionHistoryTableComponent.JUDGING_LABELS[value] || value;
    }
    if (typeof value === 'boolean') return value ? 'نشط' : 'محذوف';
    if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(value)) {
      const date = new Date(value);
      if (!Number.isNaN(date.getTime())) {
        return date.toLocaleDateString('ar-EG', { year: 'numeric', month: '2-digit', day: '2-digit' });
      }
    }
    if (typeof value === 'object') {
      try {
        return JSON.stringify(value);
      } catch {
        return '—';
      }
    }
    return String(value);
  }

  canRestore(row: AuditLogRow): boolean {
    return row.field !== 'created' && row.entityType !== 'note' && row.entityType !== 'application';
  }

  onRestore(row: AuditLogRow): void {
    if (this.busyId) return;
    this.restoreRequested.emit(row);
  }

  trackByRow(_index: number, row: AuditLogRow): string {
    return row._id;
  }
}
