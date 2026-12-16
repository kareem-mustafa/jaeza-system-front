/**
 * إعدادات كارت «طلباتي» الموحّدة — مصدر واحد لنص ولون وزر كل حالة.
 * قيم الحالات هي نفسها القادمة من الـ API (لا تتغيّر)، والألوان وفق عائلة
 * platform-cards.css الموحّدة (مسودة رمادي، معلّق ذهبي، قيد التحكيم سماوي، منجز أخضر).
 * الاختلافات المقصودة بين الأنواع (مثل «مكتمل» للنشر العلمي مقابل «مُنجز»)
 * تمر عبر statusLabelsOverride من الأب.
 */
export interface MyApplicationStatusConfig {
  label: string;
  background: string;
  color: string;
}

export const MY_APPLICATION_STATUS_CONFIG: Record<string, MyApplicationStatusConfig> = {
  draft: { label: 'مسودة', background: '#f1f5f9', color: '#475569' },
  pending: { label: 'معلّق', background: '#e3b34a', color: '#13234a' },
  under_review: { label: 'قيد المراجعة', background: '#e0f2fe', color: '#0369a1' },
  evaluated: { label: 'تم التقييم', background: '#dcfce7', color: '#166534' },
  finished: { label: 'مُنجز', background: '#dcfce7', color: '#14532d' },
  grievance: { label: 'قيد تظلم', background: '#fdf3e7', color: '#9a5b13' },
  grievance_editing: { label: 'قيد تعديل الطلب بعد التظلم', background: '#fdf3e7', color: '#9a5b13' },
  accepted: { label: 'مقبول', background: '#dcfce7', color: '#166534' },
  approved: { label: 'مقبول', background: '#dcfce7', color: '#166534' },
  rejected: { label: 'مرفوض', background: '#fef2f2', color: '#b91c1c' },
};

/** زر كل حالة: النص والأيقونة الافتراضيان (يُتجاوزان بسلوك الأب عند الحاجة). */
export const MY_APPLICATION_PRIMARY_ACTIONS = {
  continueDraft: { label: 'استكمال الطلب', icon: 'fa-file-arrow-up' },
  edit: { label: 'تعديل الطلب', icon: 'fa-pen' },
  viewPending: { label: 'عرض الطلب', icon: 'fa-eye' },
  view: { label: 'عرض التفاصيل', icon: 'fa-eye' },
} as const;
