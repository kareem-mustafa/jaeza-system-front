import { Component, Input } from '@angular/core';

/**
 * حالة "لا توجد بيانات" موحّدة — تستبدل `.state-box.empty` و`.empty-panel`
 * المكرّرة في صفحات التقارير والقوائم ولوحات المعلومات.
 * المحتوى الاختياري (أزرار CTA) يُحقن داخل `<ng-content>`.
 */
@Component({
  selector: 'app-empty-state',
  templateUrl: './empty-state.component.html',
  styleUrls: ['./empty-state.component.css'],
})
export class EmptyStateComponent {
  @Input() icon = 'fa-inbox';
  @Input() title = '';
  @Input() subtitle = '';
  @Input() size: 'md' | 'sm' = 'md';
}
