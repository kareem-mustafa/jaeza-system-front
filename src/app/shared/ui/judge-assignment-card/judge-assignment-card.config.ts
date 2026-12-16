/**
 * إعدادات كارت تعيين المحكّمين الموحّد — نصوص وأيقونات أزرار كل وضع.
 * الشروط (من يُعرض له أي زر) تُحسب في الأب كما هي وتُمرَّر عبر Inputs؛
 * هذا الملف مسؤول فقط عن النصوص والأيقونات لكل حالة استخدام.
 */
export const JUDGE_ASSIGNMENT_CARD_ACTIONS = {
  assignJudges: { label: 'تعيين محكمين', icon: 'fa-user-tie' },
  assignJudgesScientific: { label: 'تعيين محكّمين', icon: 'fa-user-tie' },
  startReview: { label: 'بدء التحكيم', icon: 'fa-gavel', spinningIcon: 'fa-spinner fa-spin' },
  viewShort: { label: 'عرض', icon: 'fa-eye' },
  viewFull: { label: 'عرض التفاصيل', icon: 'fa-eye' },
  delete: { label: 'حذف', icon: 'fa-trash', spinningIcon: 'fa-spinner fa-spin' },
} as const;
