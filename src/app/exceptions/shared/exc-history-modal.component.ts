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
 * مودال سجل التعديلات الكامل (قسم 5.2.1): بعرض ~1200 في نص الشاشة،
 * هيدر فيه اسم صاحب السجل وكوده وزر إغلاق، وجواه جدول حقيقي.
 * ممنوع أي درج جانبي — المودال المتمركز هو البديل الوحيد جنب صفحة السجل.
 */
@Component({
  selector: 'app-exc-history-modal',
  templateUrl: './exc-history-modal.component.html',
  styleUrls: ['./exc-history-modal.component.css'],
})
export class ExcHistoryModalComponent {
  @Input() visible = false;
  @Input() title = '';
  @Input() subtitle = '';
  @Input() meta = '';
  @Input() movements: AuditMovement[] = [];
  @Input() loading = false;
  @Input() showRestore = true;
  @Input() busyRestoreId: string | null = null;
  /** 'timeline': خط زمني ملوّن بعناوين أفعال ماضية (شاشة أهلية التقديم) بدل الجدول. */
  @Input() variant: 'table' | 'timeline' = 'table';
  /** شيب بجوار العنوان مثل «4 حركات». */
  @Input() badge = '';
  /** قسم «التفاصيل» أعلى نسخة الـtimeline (قيم ثابتة من المستند نفسه). */
  @Input() details: { label: string; value: string }[] = [];

  @Output() close = new EventEmitter<void>();
  @Output() restoreRequested = new EventEmitter<AuditMovementChange>();

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.visible) this.close.emit();
  }

  actorName(movement: AuditMovement): string {
    return movement.actor?.fullName || movement.actor?.email || '—';
  }

  actorEmail(movement: AuditMovement): string {
    return movement.actor?.email || '';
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

  movementKind(movement: AuditMovement): 'created' | 'deactivated' | 'edited' {
    if (movement.changes.some((c) => c.field === 'created')) return 'created';
    if (
      movement.changes.some(
        (c) => c.field === 'active' && (c.to ?? c.after) === false,
      )
    ) {
      return 'deactivated';
    }
    return 'edited';
  }

  movementTitle(movement: AuditMovement): string {
    const kind = this.movementKind(movement);
    if (kind === 'created') return 'تم الإنشاء';
    if (kind === 'deactivated') return 'تم رفع التقييد';
    return 'تم التعديل';
  }

  movementIcon(movement: AuditMovement): string {
    const kind = this.movementKind(movement);
    if (kind === 'created') return 'fa-plus';
    if (kind === 'deactivated') return 'fa-lock-open';
    return 'fa-pen';
  }

  rangeText(change: AuditMovementChange): string {
    const from = formatAuditValue(change.field, change.from ?? change.before ?? null);
    const to = formatAuditValue(change.field, change.to ?? change.after ?? null);
    return `من ${from} إلى ${to}`;
  }

  actorInitial(movement: AuditMovement): string {
    const name = this.actorName(movement);
    return (name || '؟').trim().charAt(0) || '؟';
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
