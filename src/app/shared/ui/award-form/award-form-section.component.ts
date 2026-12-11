import { Component, Input } from '@angular/core';

/**
 * حاوية موحّدة لأقسام الاستمارة في جوائز القطاع الإنساني.
 * تُستخدم على عنصر section مباشرة للحفاظ على formGroupName على العنصر الأصلي.
 */
@Component({
  selector: 'section[app-award-form-section]',
  templateUrl: './award-form-section.component.html',
  styleUrls: ['./award-form-section.component.css'],
})
export class AwardFormSectionComponent {
  @Input() title = '';
  @Input() icon = '';
}
