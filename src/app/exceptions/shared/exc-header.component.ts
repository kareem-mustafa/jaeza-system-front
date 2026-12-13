import { Component, EventEmitter, Input, Output } from '@angular/core';

/**
 * هيدر موحّد مضغوط لشاشات التعديلات الاستثنائية الخمس:
 * ارتفاع 109px، ميدالية 44px، عنوان 20px، وصف 11.5px، وبلوك جانبي في سطر أفقي واحد.
 */
@Component({
  selector: 'app-exc-header',
  templateUrl: './exc-header.component.html',
  styleUrls: ['./exc-header.component.css'],
})
export class ExcHeaderComponent {
  @Input() icon = 'fa-medal';
  @Input() title = '';
  @Input() description = '';
  @Input() actionLabel = '';
  @Output() action = new EventEmitter<void>();
}
