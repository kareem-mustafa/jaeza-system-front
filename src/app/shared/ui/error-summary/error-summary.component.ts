import { Component, EventEmitter, Input, Output } from '@angular/core';
import { FormFieldError } from '../../../core/services/form-rules.service';

/**
 * ملخص أخطاء الفورم — بيظهر أعلى الفورم.
 *
 * كل خطأ في الملخص قابل للضغط وبيودّي المستخدم للحقل الغلط (focus + scroll).
 * الرسالة والهينت جايين من الباك زي ما هم (مفيش ترجمة ولا إعادة صياغة).
 */
@Component({
  selector: 'app-error-summary',
  templateUrl: './error-summary.component.html',
  styleUrls: ['./error-summary.component.css'],
})
export class ErrorSummaryComponent {
  /** عنوان الملخص (اختياري). */
  @Input() title = 'فيه أخطاء لازم تتصلّح قبل الإرسال';

  /** الأخطاء — كل واحد منها: { key, path, label, message, hint }. */
  @Input() errors: FormFieldError[] = [];

  /** هل أظهر الملخص. */
  @Input() visible = true;

  /** Fired لما المستخدم يضغط على خطأ — الـkey هو مسار الـcontrol. */
  @Output() focusField = new EventEmitter<string>();

  get count(): number {
    return this.errors?.length ?? 0;
  }

  trackByKey(_index: number, error: FormFieldError): string {
    return error.key || error.path;
  }

  select(error: FormFieldError): void {
    if (error.key) this.focusField.emit(error.key);
  }
}
