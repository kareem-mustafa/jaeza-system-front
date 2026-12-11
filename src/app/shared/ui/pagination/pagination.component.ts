import { Component, EventEmitter, Input, Output } from '@angular/core';

/**
 * شريط تصفح موحّد — يستبدل أنماط التصفح المكرّرة في 14 صفحة
 * (الجوائز/المستخدمين/التقارير/قوائم الطلبات) بمظهر واحد:
 * معلومة النطاق + أزرار السابق/التالي + أرقام الصفحات بنافذة ±2.
 */
@Component({
  selector: 'app-pagination',
  templateUrl: './pagination.component.html',
  styleUrls: ['./pagination.component.css'],
})
export class PaginationComponent {
  @Input() page = 1;
  @Input() pages = 1;
  @Input() pageSize = 10;
  @Input() total = 0;
  @Input() showRange = true;
  @Output() pageChange = new EventEmitter<number>();

  get rangeLabel(): string {
    if (this.total === 0) return '';
    const start = (this.page - 1) * this.pageSize + 1;
    const end = Math.min(this.page * this.pageSize, this.total);
    return `عرض ${start} - ${end} من ${this.total}`;
  }

  get visiblePages(): number[] {
    const delta = 2;
    const range: number[] = [];
    for (
      let i = Math.max(1, this.page - delta);
      i <= Math.min(this.pages, this.page + delta);
      i++
    ) {
      range.push(i);
    }
    return range;
  }

  goTo(target: number): void {
    if (target < 1 || target > this.pages || target === this.page) return;
    this.pageChange.emit(target);
  }
}
