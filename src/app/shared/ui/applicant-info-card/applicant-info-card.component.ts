import { Component, Input } from '@angular/core';

export interface ApplicantInfoField {
  label: string;
  icon: string;
  value: string;
  dir?: 'ltr';
}

/**
 * كارت «البيانات الشخصية والأكاديمية» للمتقدم في صفحات تفاصيل الطلب (hd-*).
 * القيم محسوبة في الأب بدوالِه الحالية وتُمرَّر عبر Inputs؛
 * الحقول الفارغة أو ذات شرطة «—» تُخفى كما كان في كل الصفحات.
 */
@Component({
  selector: 'app-applicant-info-card',
  templateUrl: './applicant-info-card.component.html',
  styleUrls: ['./applicant-info-card.component.css'],
})
export class ApplicantInfoCardComponent {
  @Input() name = '';
  @Input() initial = '';
  @Input() degree: string | null = null;
  @Input() personalFields: ApplicantInfoField[] = [];
  @Input() academicFields: ApplicantInfoField[] = [];

  get showDegree(): boolean {
    return !!this.degree && this.degree !== '—';
  }

  get visiblePersonalFields(): ApplicantInfoField[] {
    return this.personalFields.filter((f) => !!f.value && f.value !== '—');
  }

  get visibleAcademicFields(): ApplicantInfoField[] {
    return this.academicFields.filter((f) => !!f.value && f.value !== '—');
  }

  trackField(index: number, field: ApplicantInfoField): string {
    return field.label;
  }
}
