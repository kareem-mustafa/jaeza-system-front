/**
 * نوع الجائزة (Prize) — التمييز بين مسارات التطبيق
 * ==================================================================
 * المشروع عنده 3 مسارات منفصلة:
 *
 *   • Scientific Publishing → `/api/scientific-publishing/applications`
 *   • Superiority (علمي)     → `/api/superiority/general/applications`
 *   • Superiority Human (إنساني) → `/api/superiority/human/applications`
 *
 * ⚠️ لماذا هذا الملف موجود؟
 * كانت هناك أماكن عديدة تتعامل مع "هل هذه الجائزة تفوق أم نشر علمي"
 * عن طريق **ObjectId مكتوب في الكود**. وهذا:
 *   - يَكسر إذا أُعيد الـseed للـDB بـObjectIds جديدة
 *   - لا يوجد مصدر واحد للحقيقة
 *
 * هنا نعرّف **أسماء الجائزة** من الـDB، والحكم يتم بمقارنة الاسم.
 * والـObjectId لا يُخزَّن في الكود إطلاقًا.
 */

/**
 * ⚠️ هذه الأسماء **من الـDB** (`GET /api/prizes`) — لا تخمين.
 */
export const PRIZE_TITLES = {
  superiority: 'جائزة الجامعة للتفوق',
  superiorityHuman: 'جائزة الجامعة للتفوق — القطاع الإنساني',
  scientificPublishing: 'جائزة مساهمة تكليف النشر العلمي',
  // ⚠️ عناوين الـPrize نفسها (enum الباك). اسم القطاع بيجي من الـCategory،
  //    والـAward ممكن يكون عنوانه فيه لاحقة القطاع — والمطابقة بـ`includes`.
  appreciation: 'جائزة الجامعة التقديرية',
  encouraging: 'جائزة الجامعة التشجيعية',
} as const;

/** نوع الجائزة — يحدد أي مسار تطبيق نشغّله. */
export type PrizeKind =
  | 'superiority'
  | 'superiority-human'
  | 'scientific-publishing'
  | 'appreciation'
  | 'encouraging';

/** ✅ هل هذا العنصر `{ title }` shape الخاص بالـref بعد populate؟ */
const readTitle = (value: unknown): string => {
  if (!value || typeof value !== 'object') return '';
  const title = (value as Record<string, unknown>)['title'];
  return title ? String(title) : '';
};

/** ✅ قراءة `_id` من ref (string أو object بعد populate). */
const readId = (value: unknown): string => {
  if (!value) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'object') {
    const id = (value as Record<string, unknown>)['_id'];
    return id ? String(id) : '';
  }
  return '';
};

/**
 * ✅ نوع الجائزة من الـtitle.
 *
 * ⚠️ تتجاهل المقارنة المسافات وحروف الهمزة لتفادي فروق
 *    الكتابة بين الـseed والـDB (مثل "العلمى" / "العلمي").
 *
 * ✅ يتميّز القطاع الإنساني **قبل** التفوق العلمي، لأن عنوانه
 *    يحتوي على كلمة "تفوق" كذلك (مثل "جائزة التفوق في العلوم الإنسانية").
 */
export const prizeKindOfTitle = (title: unknown): PrizeKind | null => {
  const raw = typeof title === 'string' ? title : readTitle(title);
  if (!raw) return null;

  const norm = (s: string) =>
    s
      .trim()
      .replace(/[أإآ]/g, 'ا')
      .replace(/ى/g, 'ي')
      .replace(/\s+/g, ' ');

  const t = norm(raw);

  // ✅ الجوائز الخاصة (التقديرية / التشجيعية) — تُفحص أولًا
  if (t.includes('تقديرية')) return 'appreciation';
  if (t.includes('تشجيعية')) return 'encouraging';

  // ✅ القطاع الإنساني أولًا (لأن عنوانه فيه "تفوق" أيضًا)
  if (
    /انساني|انسانية|العلوم الانسانية|الاداب|الفنون|التربوي|التجاري/.test(t)
  ) {
    return 'superiority-human';
  }

  if (norm(PRIZE_TITLES.superiority) === t) return 'superiority';
  if (
    norm(PRIZE_TITLES.scientificPublishing) === t ||
    t.includes('نشر علم') ||
    t.includes('تكليف النشر') ||
    t.includes('تكاليف النشر')
  ) {
    return 'scientific-publishing';
  }
  return null;
};

/** ✅ هل هذا العنصر (جائزة/prize/ref) جائزة التفوق العلمي؟ */
export const isSuperiorityPrizeRef = (prize: unknown): boolean =>
  prizeKindOfTitle(prize) === 'superiority';

/** ✅ هل هذا العنصر جائزة التفوق الإنساني؟ */
export const isSuperiorityHumanPrizeRef = (prize: unknown): boolean =>
  prizeKindOfTitle(prize) === 'superiority-human';

export const isScientificPublishingTitle = (title: unknown): boolean => {
  const raw = typeof title === 'string' ? title : readTitle(title);
  if (!raw) return false;
  const norm = raw
    .trim()
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/\s+/g, ' ');
  return (
    norm.includes('نشر علم') ||
    norm.includes('تكليف النشر') ||
    norm.includes('تكاليف النشر')
  );
};
