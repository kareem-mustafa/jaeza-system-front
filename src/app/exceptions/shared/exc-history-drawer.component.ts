import {
  Component,
  EventEmitter,
  HostListener,
  Input,
  Output,
} from '@angular/core';
import { AuditLogRow } from '../../core/models/exceptions';
import {
  AuditMovement,
  AuditMovementChange,
  auditFieldLabel,
  auditRoleLabel,
  formatAuditValue,
} from './audit-field-labels';

/**
 * دروّار سجل التعديلات: 600px من ناحية النهاية، تايم لاين حقل حقل.
 * الإغلاق: X دائرة 36px + زر «إغلاق» 40px + Esc + الضغط على الخلفية.
 */
@Component({
  selector: 'app-exc-history-drawer',
  templateUrl: './exc-history-drawer.component.html',
  styleUrls: ['./exc-history-drawer.component.css'],
})
export class ExcHistoryDrawerComponent {
  @Input() visible = false;
  @Input() title = '';
  @Input() subtitle = '';
  @Input() meta = '';
  @Input() movements: AuditMovement[] = [];
  @Input() loading = false;
  @Input() showRestore = true;
  @Input() busyRestoreId: string | null = null;

  @Output() close = new EventEmitter<void>();
  @Output() restoreRequested = new EventEmitter<AuditMovementChange>();

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.visible) this.close.emit();
  }

  actorName(movement: AuditMovement): string {
    return movement.actor?.fullName || movement.actor?.email || '—';
  }

  roleLabel(movement: AuditMovement): string {
    return auditRoleLabel(movement.actorRole || movement.actor?.role || null);
  }

  whenLabel(movement: AuditMovement): string {
    const at = movement.createdAt || movement.at;
    if (!at) return '—';
    const date = new Date(at);
    if (Number.isNaN(date.getTime())) return '—';
    return date.toLocaleString('ar-EG', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  changeLabel(change: AuditMovementChange): string {
    if (change.fieldLabel) return change.fieldLabel;
    if (change.row) return auditFieldLabel(change.row);
    return auditFieldLabel({
      _id: change._id || '',
      entityType: 'evaluation',
      entityId: '',
      field: change.field,
      before: change.before ?? null,
      after: change.after ?? null,
      actor: null,
    } as AuditLogRow);
  }

  changeText(change: AuditMovementChange): string {
    const from = formatAuditValue(change.field, change.from ?? change.before ?? null);
    const to = formatAuditValue(change.field, change.to ?? change.after ?? null);
    if (change.field === 'created') return 'تم إنشاء السجل';
    return `${from} ← ${to}`;
  }

  isCreated(change: AuditMovementChange): boolean {
    return change.field === 'created';
  }

  canRestore(change: AuditMovementChange): boolean {
    return (
      this.showRestore &&
      !!change._id &&
      change.field !== 'created' &&
      change.field !== 'note'
    );
  }

  onRestore(change: AuditMovementChange): void {
    if (this.busyRestoreId || !change._id) return;
    this.restoreRequested.emit(change);
  }

  trackByMovement(index: number, movement: AuditMovement): string {
    const first = movement.changes[0]?._id || '';
    return `${index}-${first}`;
  }

  trackByChange(_index: number, change: AuditMovementChange): string {
    return change._id || change.field;
  }
}
