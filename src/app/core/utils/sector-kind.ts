/**
 * نوع القطاع (Sector) داخل جائزة واحدة
 * ==================================================================
 * جائزة الجامعة للتفوق لها قطاعان (Categories من الـDB):
 *   • "العلوم (علوم اساسية وهندسية - علوم زراعية وبيطرية - علوم طبية)" → المسار العام (general)
 *   • "العلوم الإنسانية والتربوية والتجارية" → المسار الإنساني (human)
 *
 * وكل قطاع له مسار API مستقل في الباك:
 *   • general → /api/superiority/general/applications
 *   • human   → /api/superiority/human/applications
 *
 * الحكم يجري على **اسم القطاع** من الـDB (لا ObjectId مكتوبًا في الكود)،
 * ونوحّد الحروف (أ/ا، ى/ي، ة/ه) كما هو معمول في prize-kind.ts.
 */

/** نوع القطاع — يحدد أي مسار تطبيق نشغّله داخل جائزة التفوق. */
export type SectorKind = 'general' | 'human';

/** قراءة `title` من ref بعد الـpopulate (أو النص نفسه). */
const readTitle = (value: unknown): string => {
  if (typeof value === 'string') return value;
  if (!value || typeof value !== 'object') return '';
  const title = (value as Record<string, unknown>)['title'];
  return title ? String(title) : '';
};

/** توحيد الحروف لكيلا يؤثر اختلاف الإملاء على المطابقة. */
export const normalizeArabicTitle = (text: string): string =>
  (text || '')
    .replace(/[\u064B-\u0652]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ')
    .trim();

/** ✅ هل هذا العنوان لقطاع العلوم الإنسانية والتربوية والتجارية؟ */
export const isHumanitiesSectorTitle = (title: unknown): boolean => {
  const raw = readTitle(title);
  if (!raw) return false;
  return normalizeArabicTitle(raw).includes('الانسانيه');
};

/** ✅ نوع القطاع من العنوان (null = غير معروف). */
export const sectorKindOfTitle = (title: unknown): SectorKind | null => {
  const raw = readTitle(title);
  if (!raw) return null;
  return isHumanitiesSectorTitle(raw) ? 'human' : 'general';
};

/** ✅ الاسم الكامل لقطاع العلوم كما هو معتمد. */
export const SCIENCE_SECTOR_TITLE =
  'العلوم (علوم اساسية وهندسية - علوم زراعية وبيطرية - علوم طبية)';

/**
 * ✅ اسم القطاع كما يُعرَض.
 *
 * عنوان قطاع العلوم القديم «العلوم والبحث العلمى التطبيقى» (وأي إملاء قريب
 * منه) و«العلوم» المختصرة يُعرَضان بالاسم الكامل المعتمد.
 */
export const displaySectorTitle = (title: unknown): string => {
  const raw = readTitle(title);
  if (!raw) return '';
  const normalized = normalizeArabicTitle(raw);
  const isScienceSectorTitle =
    normalized === 'العلوم' ||
    normalized === normalizeArabicTitle(SCIENCE_SECTOR_TITLE) ||
    (normalized.includes('البحث') && normalized.includes('التطبيقي')) ||
    normalized === 'العلوم التطبيقيه';
  return isScienceSectorTitle ? SCIENCE_SECTOR_TITLE : raw;
};

/** ✅ عنوان قطاع الجائزة (award.category بعد الـpopulate). */
export const awardCategoryTitle = (award: unknown): string => {
  if (!award || typeof award !== 'object') return '';
  return readTitle((award as Record<string, unknown>)['category']);
};

/**
 * ✅ نوع قطاع الجائزة.
 *
 * ⚠️ تُرجِع `null` إذا لم يُحدَّد الـcategory أو لم يُعمل عليه populate —
 *    ويقرر الـcaller الـfallback (عادة القطاع المختار حاليًا أو general).
 */
export const sectorKindOfAward = (award: unknown): SectorKind | null => {
  const title = awardCategoryTitle(award);
  if (!title) return null;
  return isHumanitiesSectorTitle(title) ? 'human' : 'general';
};
