import { Component, Input } from '@angular/core';

export interface DataListItem {
  label: string;
  value: string | number | null | undefined;
  icon?: string;
  ltr?: boolean;
}

@Component({
  selector: 'app-data-list',
  templateUrl: './data-list.component.html',
  styleUrls: ['./data-list.component.css'],
})
export class DataListComponent {
  @Input() items: DataListItem[] = [];
  @Input() columns: 1 | 2 = 2;
  @Input() emptyText = 'لا توجد بيانات';
  @Input() dense = false;

  iconClass(icon?: string): string {
    return icon ? `fa-solid ${icon}` : '';
  }

  displayValue(value: DataListItem['value']): string | number {
    return value === null || value === undefined || value === '' ? '—' : value;
  }
}
