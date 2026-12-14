/**
 * صيغة الجمع العربية للعدد بجانب اسم معدود:
 * 1 ← المفرد، 2 ← المثنى، 3–10 ← جمع قليل، وما عداه ← مفرد منصوب (طلبًا).
 */
export function plural(
  count: number,
  singular = 'طلب',
  dual = 'طلبان',
  few = 'طلبات',
  many = 'طلبًا',
): string {
  const n = Math.abs(Number(count) || 0);
  if (n === 1) return singular;
  if (n === 2) return dual;
  if (n >= 3 && n <= 10) return few;
  return many;
}
