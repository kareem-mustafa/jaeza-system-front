import { Component, EventEmitter, Input, Output } from '@angular/core';
import { FormFieldError } from '../../../core/services/form-rules.service';

/**
 * ملخص أخطاء الفورم — يظهر أعلى الفورم.
 *
 * كل خطأ في الملخص قابل للضغط ويودي المستخدم إلى الحقل الخاطئ (focus + scroll).
 * الرسالة والهينت تردان من الباك كما هما (بلا ترجمة ولا إعادة صياغة).
 */
@Component({
  selector: 'app-error-summary',
  templateUrl: './error-summary.component.html',
  styleUrls: ['./error-summary.component.css'],
})
export class ErrorSummaryComponent {
  /** عنوان الملخص (اختياري). */
  @Input() title = 'توجد أخطاء يجب تصحيحها قبل الإرسال';

  /** الأخطاء — كل واحد منها: { key, path, label, message, hint }. */
  @Input() errors: FormFieldError[] = [];

  /** هل أظهر الملخص. */
  @Input() visible = true;

  /** Fired عندما يضغط المستخدم على خطأ — الـkey هو مسار الـcontrol. */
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
