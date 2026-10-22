import { Component, EventEmitter, Input, Output } from '@angular/core';

/**
 * رسالة الخطأ + الهينت تحت الحقل.
 *
 * - `message`: الرسالة اللي جايب��ا من الباك (نص الخطأ).
 * - `hint`: الهينت اللي جاي من الباك (إيه الصح + مثال).
 *
 * لو مفيش message بس في hint → هنعرض الهينت كتلميح (لون هادئ مش خطأ).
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

  /** id العنصر اللي الـaria-describedby بتشير ليه. */
  @Input() describedBy = '';

  /**
   * ✅ عرض كتعليمات محايدة (وضع المعاينة) مش كخطأ:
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
