/**
 * إعدادات كارت المحكّم الموحّد — نصوص وأيقونات الأزرار المشتركة.
 * شروط التفعيل والعناوين الديناميكية (بدء التحكيم/تم التقييم/لم يبدأ)
 * تُحسب في الأب كما هي حاليًا وتُمرَّر عبر Inputs.
 */
export const JUDGE_APPLICATION_CARD_ACTIONS = {
  judge: { icon: 'fa-gavel', spinningIcon: 'fa-spinner fa-spin', startingLabel: 'جارٍ البدء…' },
  defaultJudgeLabel: 'تقييم الطلب',
  viewDetails: { label: 'عرض التفاصيل', icon: 'fa-eye', title: 'عرض تفاصيل الطلب كاملة' },
  uploadSignedReport: { label: 'رفع التقرير الموقّع' },
} as const;
