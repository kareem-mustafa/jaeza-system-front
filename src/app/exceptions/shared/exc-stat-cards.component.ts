import { Component, HostBinding, Input } from '@angular/core';

export interface ExcStatCard {
  label: string;
  value: number | string;
  icon?: string;
  /** نسبة مئوية 0-100 لشريط التقدّم الذهبي (تُحسب من الإجمالي إن غابت). */
  percent?: number;
  /** تعليق بجوار الرقم على نفس الـbaseline (مثل «من 12»). */
  unit?: string;
  /** نص فوتر الكارت؛ الافتراضي «<الليبل> · <النسبة>%». */
  foot?: string;
  /** الكارت الكحلي؛ الافتراضي أول كارت فقط، ويُضبط صراحة في شاشة التفاصيل (الأخير). */
  navy?: boolean;
}

/**
 * كروت إحصاء موحّدة في صف واحد بعرض المحتوى كاملًا:
 * الشبكة `repeat(N, minmax(0,1fr))` بفجوة 16، وكل كارت بنفس العرض والارتفاع 126،
 * وكارت كحلي واحد بالشريط الذهبي الداخلي والباقي أبيض.
 */
@Component({
  selector: 'app-exc-stat-cards',
  templateUrl: './exc-stat-cards.component.html',
  styleUrls: ['./exc-stat-cards.component.css'],
})
export class ExcStatCardsComponent {
  @Input() cards: ExcStatCard[] = [];
  @Input() ariaLabel = '';

  @HostBinding('style.--exc-stat-count')
  get countVar(): string {
    return String(Math.max(this.cards.length, 1));
  }

  isNavy(card: ExcStatCard, index: number): boolean {
    return card.navy ?? index === 0;
  }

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

  unitText(card: ExcStatCard, index: number): string {
    if (card.unit !== undefined) return card.unit;
    if (index === 0) return '';
    const total = this.cards[0]?.value;
    return total !== undefined && total !== '' ? `من ${total}` : '';
  }

  footText(card: ExcStatCard, index: number): string {
    if (card.foot) return card.foot;
    const percent = Math.round(this.barPercent(card));
    return `${card.label} · ${percent}%`;
  }
}
