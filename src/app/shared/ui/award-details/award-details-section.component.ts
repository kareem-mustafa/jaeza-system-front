import { Component } from '@angular/core';

/**
 * حاوية قسم موحّدة لصفحات تفاصيل جوائز القطاع الإنساني.
 * تعطي نفس شكل البطاقة (خلفية/حدود/ظل/هوامش) في الجوائز الثلاث،
 * ويوضع داخلها هيدر القسم المشترك app-award-form-header ثم محتوى القسم.
 */
@Component({
  selector: 'section[app-award-details-section]',
  templateUrl: './award-details-section.component.html',
  styleUrls: ['./award-details-section.component.css'],
})
export class AwardDetailsSectionComponent {}
