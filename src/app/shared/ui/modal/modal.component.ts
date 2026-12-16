import {
  ChangeDetectionStrategy,
  Component,
  EventEmitter,
  HostBinding,
  Input,
  OnChanges,
  OnDestroy,
  Output,
  SimpleChanges,
} from '@angular/core';
import { ConfirmationService } from '../../../core/services/confirmation.service';
import { OverlayStackService } from '../../../core/services/overlay-stack.service';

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
export class ModalComponent implements OnChanges, OnDestroy {
  @Input() visible = false;
  /** الحفظ/الرفع جارٍ — لا يُغلق المودال بأي وسيلة (خلفية/Escape/زر إغلاق). */
  @Input() busy = false;
  /** بيانات مُدخلة لم تُحفظ — أي محاولة إغلاق تسأل المستخدم أولًا. */
  @Input() hasUnsavedChanges = false;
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

  private unregisterEscape: (() => void) | null = null;
  private prompting = false;

  constructor(
    private readonly stack: OverlayStackService,
    private readonly confirmation: ConfirmationService,
  ) {}

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['visible']) {
      this.unregisterEscape?.();
      this.unregisterEscape = null;
      if (this.visible) {
        this.unregisterEscape = this.stack.register(() => this.requestClose());
      }
    }
  }

  ngOnDestroy(): void {
    this.unregisterEscape?.();
    this.unregisterEscape = null;
  }

  /**
   * كل منافذ الإغلاق (خلفية/Escape/زر ×) تمر من هنا:
   * مشغول ← لا شيء؛ بيانات غير محفوظة ← سؤال «هل تريد الإغلاق دون حفظ؟» أولًا.
   */
  requestClose(): void {
    if (!this.visible || this.busy || this.prompting) return;
    if (!this.hasUnsavedChanges) {
      this.close.emit();
      return;
    }
    this.prompting = true;
    this.confirmation
      .confirm('هل تريد الإغلاق دون حفظ؟', {
        title: 'إغلاق دون حفظ التعديلات',
        confirmText: 'نعم، أغلق دون حفظ',
        cancelText: 'البقاء في النافذة',
        tone: 'warning',
        warningText: 'سيتم فقدان البيانات المُدخلة التي لم تُحفظ.',
      })
      .then((ok) => {
        this.prompting = false;
        if (ok) this.close.emit();
      })
      .catch(() => {
        this.prompting = false;
      });
  }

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

  /** Escape يُعالج عبر OverlayStackService (الأعلى فقط) عند تسجيل visible. */
  onEscape(): void {
    this.requestClose();
  }
}
