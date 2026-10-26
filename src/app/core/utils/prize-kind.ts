/**
 * نوع الجائزة (Prize) — التمييز بين مسارات التطبيق
 * ==================================================================
 * المشروع عنده 3 مسارات منفصلة:
 *
 *   • Scientific Publishing → `/api/scientific-publishing/applications`
 *   • Superiority (علمي)     → `/api/superiority/general/applications`
 *   • Superiority Human (إنساني) → `/api/superiority/human/applications`
 *
 * ⚠️ ليه الملف ده موجود؟
 * كان في أكتر من مكان بيتعامل مع "الجائزة دي تفوق ولا نشر علمي"
 * عن طريق **ObjectId مكتوب في الكود**. ده:
 *   - بيكسر لو الـDB اتعملها seed تاني بـObjectIds جديدة
 *   - مفيش مصدر واحد للحقيقة
 *
 * هنا بنعرّف **أسماء الجائزة** من الـDB، والحكم بيتم بمقارنة الاسم.
 * والـObjectId مش بيتخزّن في الكود خالص.
 */

/**
 * ⚠️ الأسماء دي **من الـDB** (`GET /api/prizes`) — مش تخمين.
 */
export const PRIZE_TITLES = {
  superiority: 'جائزة الجامعة للتفوق',
  superiorityHuman: 'جائزة الجامعة للتفوق — القطاع الإنساني',
  scientificPublishing: 'جائزة مساهمة تكليف النشر العلمي',
} as const;

/** نوع الجائزة — بيحدد أي مسار تطبيق نشغّله. */
export type PrizeKind =
  | 'superiority'
  | 'superiority-human'
  | 'scientific-publishing';

/** ✅ هل العنصر ده `{ title }` shape بتاع الـref بعد populate؟ */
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
 * ⚠️ المقارنة بتتجاهل المسافات وحروف الهمزة عشان تتفادى فروق
 *    الكتابة بين الـseed والـDB (زي "العلمى" / "العلمي").
 *
 * ✅ القطاع الإنساني بيتميّز **قبل** التفوق العلمي، لأن عنوانه
 *    بيحتوي على كلمة "تفوق" كمان (زي "جائزة التفوق في العلوم الإنسانية").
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

  // ✅ القطاع الإنساني أولاً (لأن عنوانه فيه "تفوق" كمان)
  if (
    /انساني|انسانية|العلوم الانسانية|الاداب|الفنون|التربوي|التجاري/.test(t)
  ) {
    return 'superiority-human';
  }

  if (norm(PRIZE_TITLES.superiority) === t) return 'superiority';
  if (norm(PRIZE_TITLES.scientificPublishing) === t) {
    return 'scientific-publishing';
  }
  return null;
};

/** ✅ هل العنصر ده (جائزة/prize/ref) هي جائزة التفوق العلمي؟ */
export const isSuperiorityPrizeRef = (prize: unknown): boolean =>
  prizeKindOfTitle(prize) === 'superiority';

/** ✅ هل العنصر ده جائزة التفوق الإنساني؟ */
export const isSuperiorityHumanPrizeRef = (prize: unknown): boolean =>
  prizeKindOfTitle(prize) === 'superiority-human';

export const isScientificPublishingTitle = (title: unknown): boolean => {
  const raw = typeof title === 'string' ? title : readTitle(title);
  return raw.includes('النشر العلم');
};
