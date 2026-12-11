import { Component, Input } from '@angular/core';
import { awardIconClass } from '../award-form/award-icon';

/**
 * كارت معلومة موحّد (label / value) في صفحات تفاصيل جوائز القطاع الإنساني.
 * القيمة تُمرَّر عبر projection حتى تبقى الـ bindings كما هي في الصفحة.
 */
@Component({
  selector: 'app-award-details-field',
  templateUrl: './award-details-field.component.html',
  styleUrls: ['./award-details-field.component.css'],
})
export class AwardDetailsFieldComponent {
  @Input() label = '';
  @Input() icon = '';
  /** يعرض القيمة باتجاه LTR (هاتف/بريد/رقم قومي/سنوات). */
  @Input() ltr = false;

  get iconClass(): string {
    return awardIconClass(this.icon);
  }
}
