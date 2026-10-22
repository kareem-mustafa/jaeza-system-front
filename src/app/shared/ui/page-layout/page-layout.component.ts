import { Component, EventEmitter, Input, Output } from '@angular/core';
import { StatusBadgeTone } from '../status-badge/status-badge.component';

/**
 * تخطيط صفحة مشترك لصفحات طلبات الجوائز (النشر العلمي + التفوق + المراجعة).
 *
 * الشكل: هيدر (عنوان + وصف + حالة) → ملخص الحالة → محتوى (كروت) → شريط إجراءات.
 * كل صفحة بتستخدم نفس التخطيط عشان تبقى متطابقة في الشكل والسلوك.
 *
 * الاستخدام:
 * <app-page-layout title="طلب جديد" subtitle="..." icon="fa-file-signature"
 *   [statusLabel]="..." [statusTone]="'info'" [statusIcon]="'circle'">
 *   <div slot="summary"> ... ملخص الحالة ... </div>
 *   <ng-container> ... الأقسام ... </ng-container>
 *   <div slot="actions"> ... الأزرار ... </div>
 * </app-page-layout>
 */
@Component({
  selector: 'app-page-layout',
  templateUrl: './page-layout.component.html',
  styleUrls: ['./page-layout.component.css'],
})
export class PageLayoutComponent {
  /** عنوان الصفحة. */
  @Input() title = '';

  /** وصف تحت العنوان. */
  @Input() subtitle = '';

  /** سطر سياق (breadcrumb / ملاحظة) تحت العنوان. */
  @Input() context = '';

  /** أيقونة جنب العنوان. */
  @Input() icon = '';

  /** نص زرار الرجوع (لو موجود). */
  @Input() backLabel = '';

  /** هل يظهر زرار الرجوع؟ */
  @Input() showBack = false;

  /** حالة الطلب (بتظهر كـbadge). */
  @Input() statusLabel = '';

  /** نبرة حالة الطلب. */
  @Input() statusTone: StatusBadgeTone = 'neutral';

  /** أيقونة حالة الطلب. */
  @Input() statusIcon = 'circle';

  /** معرّف فريد (للـaria). */
  @Input() ariaLabel = '';

  /** هل يظهر قسم ملخص الحالة؟ */
  @Input() showSummary = true;

  /** هل يظهر شريط الإجراءات في الأسفل؟ */
  @Input() showActions = true;

  /** Fired لما المستخدم يضغط "رجوع". */
  @Output() back = new EventEmitter<void>();

  get hasStatus(): boolean {
    return Boolean(this.statusLabel && this.statusLabel.trim());
  }

  get hasHeaderMeta(): boolean {
    return this.showBack || this.hasStatus;
  }
}
