import { Component, EventEmitter, Input, Output } from '@angular/core';

/**
 * رسالة الخطأ + الهينت تحت الحقل.
 *
 * - `message`: الرسالة الواردة من الباك (نص الخطأ).
 * - `hint`: الهينت الوارد من الباك (ما هو الصحيح + مثال).
 *
 * إن لم توجد message ووجد hint → نعرض الهينت كتلميح (لون هادئ وليس خطأ).
 */
@Component({
  selector: 'app-field-errors',
  templateUrl: './field-errors.component.html',
  styleUrls: ['./field-errors.component.css'],
})
export class FieldErrorsComponent {
  /** رسالة الخطأ من الباك. */
  @Input() message = '';

  /** الهينت من الباك. */
  @Input() hint = '';

  /** id العنصر الذي تشير إليه الـaria-describedby. */
  @Input() describedBy = '';

  /**
   * ✅ عرض كتعليمات محايدة (وضع المعاينة) وليس كخطأ:
   * لون هادي + أيقونة معلومة بدل أيقونة الخطأ.
   */
  @Input() neutral = false;

  @Output() retry = new EventEmitter<void>();

  get hasError(): boolean {
    return !!(this.message && this.message.trim());
  }

  get hasHint(): boolean {
    return !!(this.hint && this.hint.trim());
  }
}
