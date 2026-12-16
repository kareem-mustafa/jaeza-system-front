import { Component, HostBinding, Input } from '@angular/core';
import { excStatPaletteOf, StatPaletteName } from './exc-stat-cards.config';

export interface ExcStatCard {
  label: string;
  value: number | string;
  icon?: string;
  /** نسبة مئوية 0-100 لشريط التقدّم (تُحسب من الإجمالي إن غابت). */
  percent?: number;
  /** تعليق بجوار الرقم على نفس الـbaseline (مثل «من 12»). */
  unit?: string;
  /** نص فوتر الكارت؛ الافتراضي «<الليبل> · <النسبة>%». */
  foot?: string;
  /** الكارت الكحلي؛ الافتراضي أول كارت فقط، ويُضبط صراحة في شاشة التفاصيل (الأخير). */
  navy?: boolean;
  /** لون الكارت الاختياري (accent) — يُستنتج من العنوان عند غيابه. */
  accent?: string;
  /** الدرجة الغامقة من لون الكارت (لون الرقم وتدرج الأيقونة) — تُستنتج عند غيابها. */
  dark?: string;
  /** اسم لون صريح من لوحة exc-stat-cards.config — يتجاوز الاستنتاج من العنوان. */
  tone?: StatPaletteName;
}

/**
 * كروت إحصاء موحّدة في صف واحد بعرض المحتوى كاملًا بلا لفّ:
 * الشبكة `repeat(N, minmax(0,1fr))` وكل كارت بنفس العرض،
 * كارت إجمالي غامق (كحلي/ذهبي) والباقي أبيض بلون كل حالة،
 * والرقم بلون كارته الغامق، مع شريط تقدّم اختياري أسفل الرقم.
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

  /** لون الكارت الفاتح (accent) لستايل التصميم الموحّد. */
  accentOf(card: ExcStatCard, index: number): string {
    return card.accent ?? this.paletteOf(card, index).accent;
  }

  /** الدرجة الغامقة من لون الكارت (لون الرقم وتدرّج الأيقونة). */
  darkOf(card: ExcStatCard, index: number): string {
    return card.dark ?? this.paletteOf(card, index).dark;
  }

  private paletteOf(card: ExcStatCard, index: number) {
    return excStatPaletteOf(card, index, this.isNavy(card, index));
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
