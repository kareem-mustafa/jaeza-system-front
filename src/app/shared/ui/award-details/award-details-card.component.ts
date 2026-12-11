import { Component, Input } from '@angular/core';
import { awardIconClass } from '../award-form/award-icon';

/**
 * كارت داخلي موحّد (مجموعة بنود/مؤلفات/أنشطة) في صفحات تفاصيل جوائز
 * القطاع الإنساني: نفس الرأس (أيقونة + عنوان + عدد) ونفس الحاوية.
 */
@Component({
  selector: 'app-award-details-card',
  templateUrl: './award-details-card.component.html',
  styleUrls: ['./award-details-card.component.css'],
})
export class AwardDetailsCardComponent {
  @Input() title = '';
  @Input() icon = 'fa-solid fa-angle-left';
  @Input() count: string | number | null = null;

  get iconClass(): string {
    return awardIconClass(this.icon);
  }
}
