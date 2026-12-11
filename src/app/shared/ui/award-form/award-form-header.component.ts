import { Component, Input } from '@angular/core';
import { awardIconClass } from './award-icon';

/**
 * هيدر موحّد لكل أقسام استمارات جوائز القطاع الإنساني.
 * الشكل واحد في الجوائز الثلاث، ويتغيّر العنوان فقط.
 */
@Component({
  selector: 'app-award-form-header',
  templateUrl: './award-form-header.component.html',
  styleUrls: ['./award-form-header.component.css'],
})
export class AwardFormHeaderComponent {
  @Input() title = '';
  @Input() icon = '';
  /** نسخة مدمجة بلا حدود أو هوامش — تُستخدم داخل عناوين الأقسام المطوية في صفحة التفاصيل. */
  @Input() compact = false;

  get iconClass(): string {
    return awardIconClass(this.icon);
  }
}
