import { Component, Input } from '@angular/core';

@Component({
  selector: 'app-data-table',
  templateUrl: './data-table.component.html',
  styleUrls: ['./data-table.component.css'],
})
export class DataTableComponent {
  @Input() title = '';
  @Input() subtitle = '';
  @Input() icon = '';
  @Input() count: number | string | null = null;
  @Input() loading = false;
  @Input() empty = false;
  @Input() emptyTitle = 'لا توجد بيانات';
  @Input() emptySubtitle = '';
  @Input() emptyIcon = 'fa-inbox';
  @Input() minWidth = '';

  get iconClass(): string {
    return this.icon ? `fa-solid ${this.icon}` : '';
  }
}
