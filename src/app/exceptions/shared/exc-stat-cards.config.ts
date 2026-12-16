/**
 * إعدادات ألوان كروت الإحصائيات الموحّدة — مصدر واحد للوحة الألوان وقواعد
 * استنتاج لون كل كارت من عنوانه (نفس قواعد المكوّن الحالية حرفيًا).
 * يمكن لأي كارت تجاوز الاستنتاج صراحة عبر tone/accent/dark في ExcStatCard.
 */
export interface StatPalette {
  accent: string;
  dark: string;
}

export type StatPaletteName =
  | 'gold' | 'blue' | 'green' | 'purple' | 'orange' | 'cyan'
  | 'yellow' | 'grievance' | 'finished' | 'slate' | 'red' | 'pink';

/** لوحة ألوان التصميم الموحّد: (accent فاتح، dark غامق للرقم). */
export const EXC_STAT_PALETTE: Record<StatPaletteName, StatPalette> = {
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

const FALLBACK_ORDER: StatPaletteName[] = ['blue', 'green', 'purple', 'orange', 'cyan', 'yellow', 'pink'];

/**
 * لون كارت إحصاء واحد: صريح (tone) أولًا، ثم الكحلي للإجمالي،
 * ثم الاستنتاج من العنوان بنفس ترتيب القواعد الحالية، ثم التدوير الاحتياطي.
 */
export function excStatPaletteOf(
  card: { label: string; tone?: StatPaletteName },
  index: number,
  isNavyCard: boolean,
): StatPalette {
  if (card.tone && EXC_STAT_PALETTE[card.tone]) return EXC_STAT_PALETTE[card.tone];
  if (isNavyCard) return EXC_STAT_PALETTE.gold;
  const label = card.label ?? '';
  // الترتيب مهم: عبارات مركّبة («غير نشط»، «لم يبدأ») قبل مفرداتها.
  if (label.includes('تظلم')) return EXC_STAT_PALETTE.grievance;
  if (label.includes('غير نشط') || label.includes('مخفية')) return EXC_STAT_PALETTE.slate;
  if (label.includes('لم يبدأ')) return EXC_STAT_PALETTE.slate;
  if (label.includes('مسودة')) return EXC_STAT_PALETTE.slate;
  if (label.includes('قيد المراجعة') || label.includes('مراجعة')) return EXC_STAT_PALETTE.cyan;
  if (label.includes('تم التقييم')) return EXC_STAT_PALETTE.yellow;
  if (label.includes('مكتمل') || label.includes('منجز') || label.includes('أنهى')) return EXC_STAT_PALETTE.finished;
  if (label.includes('المفتوحة') || label.includes('مفتوح')) return EXC_STAT_PALETTE.finished;
  if (label.includes('المغلقة') || label.includes('مغلق')) return EXC_STAT_PALETTE.red;
  if (label.includes('تنتهي')) return EXC_STAT_PALETTE.orange;
  if (label.includes('منتهية')) return EXC_STAT_PALETTE.yellow;
  if (label.includes('معل')) return EXC_STAT_PALETTE.orange;
  if (label.includes('بدأ')) return EXC_STAT_PALETTE.orange;
  if (label.includes('محك')) return EXC_STAT_PALETTE.green;
  if (label.includes('متقدم')) return EXC_STAT_PALETTE.blue;
  if (label.includes('رئيس') || label.includes('مشرف')) return EXC_STAT_PALETTE.purple;
  if (label.includes('ظاهرة')) return EXC_STAT_PALETTE.blue;
  if (label.includes('نشط')) return EXC_STAT_PALETTE.finished;
  return EXC_STAT_PALETTE[FALLBACK_ORDER[index % FALLBACK_ORDER.length]];
}
