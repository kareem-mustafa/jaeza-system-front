/**
 * إعدادات كارت الجائزة — رسالة العدّاد التنازلي محسوبة من قيمة واحدة.
 * الإصلاح: كانت الرسالة تُحسب باستدعاء getDaysRemaining ست مرات داخل الـ template
 * (شرط ظهور + كلاسات تحذير + حالتا ngSwitch + نص افتراضي)، فتعتمد قراءة واحدة على أخرى.
 * الآن يمرَّر العدد مرة واحدة عبر Input وتُبنى منه رسالة واحدة حتمية.
 */
export const AWARD_COUNTDOWN_CONFIG = {
  warningThresholdDays: 7,
  dangerThresholdDays: 3,
} as const;

/** نص العدّاد الصحيح الوحيد لكل عدد أيام متبقٍّ. */
export function awardCountdownText(daysRemaining: number): string {
  if (daysRemaining === 0) return 'آخر يوم للتقديم!';
  if (daysRemaining === 1) return 'يتبقى يوم واحد فقط';
  if (daysRemaining === 2) return 'يتبقى يومان للتقديم';
  if (daysRemaining <= 10) return `يتبقى ${daysRemaining} أيام للتقديم`;
  return `يتبقى ${daysRemaining} يومًا للتقديم`;
}
