import { Component, Input } from '@angular/core';

/**
 * حاوية جدول العرض الموحّدة في صفحات تفاصيل جوائز القطاع الإنساني.
 * الخلايا (thead/tbody) تُمرَّر عبر projection من الصفحة نفسها،
 * وبالتالي تبقى نفس الأعمدة والبيانات مع شكل جدول واحد في الجوائز الثلاث.
 */
@Component({
  selector: 'app-award-details-table',
  templateUrl: './award-details-table.component.html',
  styleUrls: ['./award-details-table.component.css'],
})
export class AwardDetailsTableComponent {
  /** research: جداول الأبحاث/الدرجات — data: الجداول العامة. */
  @Input() variant: 'data' | 'research' = 'data';
  /** تطبيق شكل جدول ملخص الدرجات (إجماليات بارزة). */
  @Input() score = false;
}
