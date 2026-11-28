import { Component, Input } from '@angular/core';
import { awardIconClass } from '../award-form/award-icon';

/**
 * شريط فئة (كاتيجوري) أعلى مجموعة أقسام في صفحات تفاصيل جوائز القطاع الإنساني.
 * يقسّم الصفحة إلى فئات واضحة: بيانات الطلب، بيانات المحكمين، التقييم،
 * مستندات الطلب، بنود الاستمارة، السجل — بنفس الترتيب والشكل في الجوائز الثلاث.
 */
@Component({
  selector: 'app-award-details-category',
  templateUrl: './award-details-category.component.html',
  styleUrls: ['./award-details-category.component.css'],
})
export class AwardDetailsCategoryComponent {
  /** ترتيب الفئة داخل الصفحة، مثل «القسم الأول». */
  @Input() label = '';
  @Input() title = '';
  @Input() icon = 'fa-solid fa-layer-group';
  /** سطر توضيحي قصير يشرح ما تحتويه الفئة. */
  @Input() hint = '';
  @Input() count: string | number | null = null;

  get iconClass(): string {
    return awardIconClass(this.icon);
  }
}
