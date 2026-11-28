/**
 * توحيد كلاس الأيقونة (fa-solid / fa-regular / fa-brands) في كومبوننتات جوائز
 * القطاع الإنساني المشتركة.
 */
export function awardIconClass(icon: string | null | undefined): string {
  const value = String(icon || '').trim();
  if (!value) return '';
  if (
    value.startsWith('fa-solid') ||
    value.startsWith('fa-regular') ||
    value.startsWith('fa-brands')
  ) {
    return value;
  }
  return value.startsWith('fa-') ? `fa-solid ${value}` : value;
}
