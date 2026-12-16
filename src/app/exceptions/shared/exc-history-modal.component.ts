import {
  Component,
  EventEmitter,
  HostListener,
  Input,
  OnChanges,
  OnDestroy,
  Output,
  SimpleChanges,
} from '@angular/core';
import { OverlayStackService } from '../../core/services/overlay-stack.service';
import { AuditLogRow } from '../../core/models/exceptions';
import {
  AuditMovement,
  AuditMovementChange,
  auditFieldLabel,
  auditRoleLabel,
  formatAuditValue,
} from './audit-field-labels';
import { formatDdMmYyyyTime } from '../../core/utils/date-input';

/**
 * مودال سجل التعديلات الكامل (قسم 5.2.1): مودال متمركز بعرض 920 (760 للـtimeline)،
 * هيدر هيرو مضغوط فيه اسم صاحب السجل وكوده، وجواه كروت حركات (من/متى/الدور + قبل ← بعد).
 * ممنوع أي درج جانبي — المودال المتمركز هو البديل الوحيد جنب صفحة السجل.
 */
@Component({
  selector: 'app-exc-history-modal',
  templateUrl: './exc-history-modal.component.html',
  styleUrls: ['./exc-history-modal.component.css'],
})
export class ExcHistoryModalComponent implements OnChanges, OnDestroy {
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

  private unregisterEscape: (() => void) | null = null;

  constructor(private readonly stack: OverlayStackService) {}

  ngOnChanges(changes: SimpleChanges): void {
    if (!changes['visible']) return;
    this.unregisterEscape?.();
    this.unregisterEscape = null;
    if (this.visible) {
      this.unregisterEscape = this.stack.register(() => {
        if (this.visible) this.close.emit();
      });
    }
  }

  ngOnDestroy(): void {
    this.unregisterEscape?.();
  }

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
    return formatDdMmYyyyTime(movement.createdAt || movement.at);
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

  changeFrom(change: AuditMovementChange): string {
    return formatAuditValue(change.field, change.from ?? change.before ?? null);
  }

  changeTo(change: AuditMovementChange): string {
    return formatAuditValue(change.field, change.to ?? change.after ?? null);
  }

  /** ملخص الفوتر: عدد الحركات والتغييرات. */
  get movementsSummary(): string {
    const changes = this.movements.reduce((sum, movement) => sum + (movement.changes?.length || 0), 0);
    return `${this.movements.length} حركة · ${changes} تغيير`;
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
