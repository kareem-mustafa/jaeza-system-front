import { Component, Input } from '@angular/core';
import { ScoreHint } from '../../../core/award-form/award-field-hints.config';

/**
 * سطر إرشاد قابل للطي بجانب الحقل/الزر: يعرض الدرجات في الشارة
 * بشكل دائم، وبفتحه يوضح «كيف تُحتسب الدرجة؟» و«ماذا ترفع؟».
 * مبني على <details> الأصلي فلا يحتاج حالة JS ويعمل بلوحة المفاتيح.
 */
@Component({
  selector: 'app-field-score-hint',
  templateUrl: './field-score-hint.component.html',
  styleUrls: ['./field-score-hint.component.css'],
})
export class FieldScoreHintComponent {
  /** عنوان السطر الظاهر بجانب الحقل (يُستبدل من hint عند تمريره). */
  @Input() title = '';
  /** تلميح جاهز من award-field-hints.config — له الأولوية على النصوص المنفردة. */
  @Input() hint: ScoreHint | null | undefined = null;
  @Input() points = '';
  @Input() detail = '';
  @Input() upload = '';
  /** مفتوح افتراضياً عند إظهاره لأول مرة في القسم. */
  @Input() open = false;
  /** نسخة مدمجة لصفوف الأنشطة وأزرار الرفع (خط أصغر وهوامش أقل). */
  @Input() compact = false;
  /**
   * وضع «ماذا ترفع؟» فقط: سطر ظاهر بلا طي وبلا شارة درجات —
   * يُستخدم عند زر الإثبات حتى لا تتكرر الدرجات/الحد الأقصى عند كل ملف،
   * فالحد يُقال مرة واحدة في هيدر القسم.
   */
  @Input() uploadOnly = false;
  /** إخفاء عنوان السطر في الملخص (العنوان ظاهر أصلاً في هيدر القسم). */
  @Input() hideTitle = false;
  /** إخفاء شارة الدرجات في الملخص (الحد ظاهر أصلاً في هيدر القسم). */
  @Input() hidePoints = false;

  get effectivePoints(): string {
    return this.hint?.points || this.points;
  }

  get effectiveDetail(): string {
    return this.hint?.detail || this.detail;
  }

  get effectiveUpload(): string {
    return this.hint?.upload || this.upload;
  }

  get hasBody(): boolean {
    return !!this.effectiveDetail || !!this.effectiveUpload;
  }
}
