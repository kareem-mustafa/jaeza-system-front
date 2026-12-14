import {
  ChangeDetectionStrategy,
  Component,
  EventEmitter,
  HostBinding,
  HostListener,
  Input,
  Output,
} from '@angular/core';

export type ModalSize = 'sm' | 'md' | 'lg';

/**
 * الهيكل الموحّد لكل مودالات الصفحات: backdrop + header (أيقونة/عنوان/زر إغلاق)
 * + محتوى مرمى من الصفحة (form / body / footer).
 *
 * المحتوى المرمى يحتفظ بـscoped CSS الخاص بصفحته، والـCSS الخاص بالمكوّن فحسب
 * يغطي الهيكل الخارجي (backdrop/modal/header/icon/close).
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
  /** سطر وصف اختياري تحت العنوان (نفس سطر وصف الهيرو المعتمد). */
  @Input() subtitle = '';
  @Input() icon = 'fa-plus';
  @Input() size: ModalSize | '' = '';
  @Input() danger = false;
  @Input() editIcon = false;
  @Input() cssClass = '';
  /**
   * إخفاء هيدر المكوّن الموحّد — للمودالات الخاصة بالصفحات
   * (الحكام/التفاصيل/عرض) التي تحافظ على هيدرها المخصص:
   * ترمي الصفحة <div class="modal-header">... داخل المحتوى، وCSS
   * الخاص بها يظل شغالًا لأن العنصر في scope الخاص بها.
   */
  @Input() hideHeader = false;

  @Output() close = new EventEmitter<void>();

  /**
   * تمرير cssClass لعنصر <app-modal> نفسه (host) — كي يتمكن الـCSS الخاص
   * بالصفحة من استهدافه (مثلًا app-modal.judge-modal .modal-body).
   * ليس للمكوّن static classes أخرى فـ class binding كامل آمن هنا.
   */
  @HostBinding('class') get hostClass(): string {
    return this.cssClass;
  }

  get modalClasses(): string {
    return [this.size ? `modal-${this.size}` : '', this.cssClass]
      .filter(Boolean)
      .join(' ');
  }

  /** Esc يغلق المودال الظاهر (العناصر الداخلية كالدروب داون توقف الانتشار عند Esc). */
  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.visible) this.close.emit();
  }
}
