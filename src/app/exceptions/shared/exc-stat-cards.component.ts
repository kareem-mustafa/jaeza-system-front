import { Component, HostBinding, Input } from '@angular/core';

export interface ExcStatCard {
  label: string;
  value: number | string;
  icon?: string;
  /** نسبة مئوية 0-100 لشريط التقدّم الذهبي (تُحسب من الإجمالي إن غابت). */
  percent?: number;
  /** تعليق بجوار الرقم على نفس الـbaseline (مثل «طلبًا» للإجمالي أو «من 12» للحالات). */
  unit?: string;
  /** نص فوتر الكارت؛ الافتراضي «<الليبل> — <النسبة>%». */
  foot?: string;
}

/**
 * كروت إحصاء موحّدة بنفس شبكة كروت الإحصاء البيض في صفحات الجوائز (قسم 4.6):
 * نفس المقاس والارتفاع 126 وحشو الجسم 10px 16px 8px والفوتر المثبت 36px،
 * وكارت الإجمالي (الأول، أقصى اليمين) navy/دهبي على نفس الشبكة بالحرف.
 * العرض ثابت حسب العدد: 5 كروت × 256 أو 4 كروت × 324 (المجموع 1344).
 */
@Component({
  selector: 'app-exc-stat-cards',
  templateUrl: './exc-stat-cards.component.html',
  styleUrls: ['./exc-stat-cards.component.css'],
})
export class ExcStatCardsComponent {
  @Input() cards: ExcStatCard[] = [];
  @Input() ariaLabel = '';
  /** 'eligibility': كروت بيضاء بشريط ذهبي فوق وتدرّج ذهبي خفيف للأول (شاشة أهلية التقديم). */
  @Input() variant: 'default' | 'eligibility' = 'default';

  @HostBinding('style.--exc-stat-count')
  get countVar(): string {
    return String(Math.max(this.cards.length, 1));
  }

  @HostBinding('style.--exc-stat-card-width')
  get widthVar(): string {
    if (this.cards.length === 5) return '256px';
    if (this.cards.length === 4) return '324px';
    return '1fr';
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
    if (card.unit) return card.unit;
    if (index === 0) return '';
    const total = this.cards[0]?.value;
    return total !== undefined && total !== '' ? `من ${total}` : '';
  }

  footText(card: ExcStatCard, index: number): string {
    if (card.foot) return card.foot;
    const percent = Math.round(this.barPercent(card));
    return `${card.label} — ${percent}%`;
  }
}
