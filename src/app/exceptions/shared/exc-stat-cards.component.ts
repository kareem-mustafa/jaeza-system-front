import { Component, HostBinding, Input } from '@angular/core';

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
}

interface StatPalette {
  accent: string;
  dark: string;
}

type PaletteName =
  | 'gold' | 'blue' | 'green' | 'purple' | 'orange' | 'cyan'
  | 'yellow' | 'grievance' | 'finished' | 'slate' | 'red' | 'pink';

/** لوحة ألوان التصميم الموحّد: (accent فاتح، dark غامق للرقم). */
const PALETTE: Record<PaletteName, StatPalette> = {
  gold: { accent: '#f0c45a', dark: '#b7791f' },
  blue: { accent: '#3b82f6', dark: '#1e40af' },
  green: { accent: '#10b981', dark: '#047857' },
  purple: { accent: '#8b5cf6', dark: '#5b21b6' },
  orange: { accent: '#f97316', dark: '#c2410c' },
  cyan: { accent: '#06b6d4', dark: '#0e7490' },
  yellow: { accent: '#eab308', dark: '#a16207' },
  grievance: { accent: '#ef6c2a', dark: '#b83a0a' },
  finished: { accent: '#22a06b', dark: '#166534' },
  slate: { accent: '#94a3b8', dark: '#475569' },
  red: { accent: '#ef4444', dark: '#b91c1c' },
  pink: { accent: '#ec4899', dark: '#be185d' },
};

const FALLBACK_ORDER: PaletteName[] = ['blue', 'green', 'purple', 'orange', 'cyan', 'yellow', 'pink'];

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

  private paletteOf(card: ExcStatCard, index: number): StatPalette {
    if (this.isNavy(card, index)) return PALETTE.gold;
    const label = card.label ?? '';
    // الترتيب مهم: عبارات مركّبة («غير نشط»، «لم يبدأ») قبل مفرداتها.
    if (label.includes('تظلم')) return PALETTE.grievance;
    if (label.includes('غير نشط') || label.includes('مخفية')) return PALETTE.slate;
    if (label.includes('لم يبدأ')) return PALETTE.slate;
    if (label.includes('مسودة')) return PALETTE.slate;
    if (label.includes('قيد المراجعة') || label.includes('مراجعة')) return PALETTE.cyan;
    if (label.includes('تم التقييم')) return PALETTE.yellow;
    if (label.includes('مكتمل') || label.includes('منجز') || label.includes('أنهى')) return PALETTE.finished;
    if (label.includes('المفتوحة') || label.includes('مفتوح')) return PALETTE.finished;
    if (label.includes('المغلقة') || label.includes('مغلق')) return PALETTE.red;
    if (label.includes('تنتهي')) return PALETTE.orange;
    if (label.includes('منتهية')) return PALETTE.yellow;
    if (label.includes('معل')) return PALETTE.orange;
    if (label.includes('بدأ')) return PALETTE.orange;
    if (label.includes('محك')) return PALETTE.green;
    if (label.includes('متقدم')) return PALETTE.blue;
    if (label.includes('رئيس') || label.includes('مشرف')) return PALETTE.purple;
    if (label.includes('ظاهرة')) return PALETTE.blue;
    if (label.includes('نشط')) return PALETTE.finished;
    return PALETTE[FALLBACK_ORDER[index % FALLBACK_ORDER.length]];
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
