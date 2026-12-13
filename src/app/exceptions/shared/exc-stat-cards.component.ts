import { Component, Input } from '@angular/core';

export interface ExcStatCard {
  label: string;
  value: number | string;
  icon?: string;
  /** نسبة مئوية 0-100 لشريط التقدّم الذهبي (تُحسب من الإجمالي إن غابت). */
  percent?: number;
}

/** كروت أرقام موحّدة: صف واحد، 3 كروت، كل كارت 437×126، رقم tabular، شريط تقدّم ذهبي. */
@Component({
  selector: 'app-exc-stat-cards',
  templateUrl: './exc-stat-cards.component.html',
  styleUrls: ['./exc-stat-cards.component.css'],
})
export class ExcStatCardsComponent {
  @Input() cards: ExcStatCard[] = [];
  @Input() ariaLabel = '';

  trackByLabel(_index: number, card: ExcStatCard): string {
    return card.label;
  }

  barPercent(card: ExcStatCard): number {
    if (typeof card.percent === 'number' && Number.isFinite(card.percent)) {
      return Math.max(0, Math.min(100, card.percent));
    }
    const total = Number(this.cards[0]?.value);
    const value = Number(card.value);
    if (!total || !Number.isFinite(total) || !Number.isFinite(value)) return 0;
    return Math.max(0, Math.min(100, (value / total) * 100));
  }
}
