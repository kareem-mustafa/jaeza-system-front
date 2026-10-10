import { Component, Input } from '@angular/core';

/**
 * مؤشر تحميل موحّد لكل الصفحات — يستبدل `.loading-overlay` / `.state-box` /
 * `.loading-container` / `.loading` المكرّرة في 30 ملف.
 */
@Component({
  selector: 'app-page-spinner',
  templateUrl: './page-spinner.component.html',
  styleUrls: ['./page-spinner.component.css'],
})
export class PageSpinnerComponent {
  @Input() text = 'جارٍ تحميل البيانات...';
  @Input() size: 'md' | 'sm' = 'md';
}
