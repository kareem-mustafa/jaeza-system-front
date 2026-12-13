import { Component, EventEmitter, Input, Output } from '@angular/core';
import { AuditLogRow } from '../../core/models/exceptions';
import { auditFieldLabel, auditRoleLabel, formatAuditValue } from '../shared/audit-field-labels';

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

  fieldLabel(row: AuditLogRow): string {
    return auditFieldLabel(row);
  }

  roleLabel(row: AuditLogRow): string {
    return auditRoleLabel(row.actorRole || row.actor?.role || null);
  }

  formatValue(row: AuditLogRow, value: unknown): string {
    return formatAuditValue(row.field, value);
  }

  canRestore(row: AuditLogRow): boolean {
    return row.field !== 'created' && row.field !== 'note' && row.entityType !== 'application';
  }

  onRestore(row: AuditLogRow): void {
    if (this.busyId) return;
    this.restoreRequested.emit(row);
  }

  trackByRow(_index: number, row: AuditLogRow): string {
    return row._id;
  }
}
