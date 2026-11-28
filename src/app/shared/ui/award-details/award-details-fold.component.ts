import { Component, Input } from '@angular/core';

/**
 * قسم مطوي موحّد (تفاصيل/سجل/تقارير) في صفحات تفاصيل جوائز القطاع الإنساني.
 * الهيدر هو نفسه المستخدم في باقي الصفحة، والفرق الوحيد هو العنوان والعدد.
 */
@Component({
  selector: 'app-award-details-fold',
  templateUrl: './award-details-fold.component.html',
  styleUrls: ['./award-details-fold.component.css'],
})
export class AwardDetailsFoldComponent {
  @Input() title = '';
  @Input() icon = '';
  @Input() count: string | number | null = null;
  @Input() open = false;
  /** يُستخدم لروابط التنقل الداخلية (sec-council، sec-reports، ...). */
  @Input() sectionId = '';
}
