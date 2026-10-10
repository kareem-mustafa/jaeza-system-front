import {
  ChangeDetectionStrategy,
  Component,
  EventEmitter,
  HostBinding,
  Input,
  Output,
} from '@angular/core';

export type ModalSize = 'sm' | 'md' | 'lg';

/**
 * الهيكل الموحّد لكل مودالات الصفحات: backdrop + header (أيقونة/عنوان/زر إغلاق)
 * + محتوى مرمى من الصفحة (form / body / footer).
 *
 * المحتوى المرمى يحتفظ بـscoped CSS بتاع صفحته، والـCSS الخاص بالمكوّن بس
 * بيغطي الهيكل الخارجي (backdrop/modal/header/icon/close).
 */
@Component({
  selector: 'app-modal',
  templateUrl: './modal.component.html',
  styleUrls: ['./modal.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ModalComponent {
  @Input() visible = false;
  @Input() title = '';
  @Input() icon = 'fa-plus';
  @Input() size: ModalSize | '' = '';
  @Input() danger = false;
  @Input() editIcon = false;
  @Input() cssClass = '';
  /**
   * إخفاء هيدر المكوّن الموحّد — للمودالات الخاصة بالصفحات
   * (الحكام/التفاصيل/عرض) اللي بتحافظ على هيدرها المخصص:
   * الصفحة ترمي <div class="modal-header">... جوه المحتوى، وCSS
   * بتاعها يفضل شغال لأن العنصر في scope بتاعها.
   */
  @Input() hideHeader = false;

  @Output() close = new EventEmitter<void>();

  /**
   * تمرير cssClass لعنصر <app-modal> نفسه (host) — عشان الـCSS بتاع
   * الصفحة يقدر يمرّس عليه (مثلاً app-modal.judge-modal .modal-body).
   * المكوّن مالوش static classes تانية فـ class binding كامل آمن هنا.
   */
  @HostBinding('class') get hostClass(): string {
    return this.cssClass;
  }

  get modalClasses(): string {
    return [this.size ? `modal-${this.size}` : '', this.cssClass]
      .filter(Boolean)
      .join(' ');
  }
}
