import {
  ChangeDetectionStrategy,
  Component,
  EventEmitter,
  Input,
  Output,
} from '@angular/core';

/**
 * مودال التأكيد الموحّد (حذف/إجراء خطر) — الهيكل نفسه الذي كان مكررًا
 * في كل صفحات الإدارة: رسالة + صندوق تحذير + إلغاء/تأكيد مع حالة حفظ.
 *
 * تُبنى الرسالة كـinputs (لا ng-content) كي يبقى الـ`<strong>` الملوّن
 * جزءًا من template الخاص بالمكوّن، وإلا لن يجد الـViewEncapsulation أي CSS له.
 *
 * <app-confirm-dialog
 *   [visible]="showDeleteConfirm"
 *   message="هل أنت متأكد من حذف الجائزة"
 *   [targetName]="prizeToDelete?.title"
 *   [busy]="isSaving"
 *   (confirm)="deletePrize()" (cancel)="cancelDelete()">
 * </app-confirm-dialog>
 */
@Component({
  selector: 'app-confirm-dialog',
  templateUrl: './confirm-dialog.component.html',
  styleUrls: ['./confirm-dialog.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ConfirmDialogComponent {
  @Input() visible = false;
  @Input() title = 'تأكيد الحذف';
  @Input() message = '';
  @Input() label: string | null | undefined = '';
  @Input() targetName: string | null | undefined = '';
  @Input() warningText = 'لا يمكن التراجع عن هذا الإجراء.';
  @Input() confirmText = 'نعم، احذف';
  @Input() cancelText = 'إلغاء';
  @Input() busyText = 'جارٍ الحذف...';
  @Input() busy = false;

  /** الحالة قبل الإجراء (اختياري) */
  @Input() statusBefore: string | null | undefined = '';
  /** الحالة بعد الإجراء (اختياري) */
  @Input() statusAfter: string | null | undefined = '';
  /** هل الإجراء قابل للتراجع؟ */
  @Input() reversible = true;
  /** البديل إن لم يرغب المستخدم تنفيذ الإجراء */
  @Input() alternative: string | null | undefined = '';

  @Output() confirm = new EventEmitter<void>();
  @Output() cancel = new EventEmitter<void>();

  get showStatusFlow(): boolean {
    return Boolean(this.statusBefore || this.statusAfter);
  }

  get showAlternative(): boolean {
    return Boolean(this.alternative && this.alternative.trim());
  }
}
