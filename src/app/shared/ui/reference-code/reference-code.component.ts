import { Component, Input } from '@angular/core';

/**
 * رمز الطلب (referenceCode) — عرض LTR موحّد بقيمة بديلة عند الفراغ.
 * النص المحيط («رقم الطلب:») يبقى في قالب الأب كما هو؛
 * هذا المكوّن مسؤول فقط عن قيمة الرمز نفسها.
 */
@Component({
  selector: 'app-reference-code',
  templateUrl: './reference-code.component.html',
  styleUrls: ['./reference-code.component.css'],
})
export class ReferenceCodeComponent {
  @Input() code: string | null = null;
  /** ما يظهر عند غياب الرمز — الافتراضي شرطة كما في كروت القوائم. */
  @Input() fallback = '—';

  get displayCode(): string {
    return this.code || this.fallback;
  }
}
