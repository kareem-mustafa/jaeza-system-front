/**
 * نطاق الاختيار الحالي (الجائزة + القطاع) وطريقة مطابقته بأي شكل للطلب/الجائزة.
 *
 * ⚠️ شكل البيانات من الباك (مهم جدًا):
 * - endpoints الجوائز (`getAwards`, `getAwardsByCategoryId`, ...) تعمل
 *   `populate("category","title").populate("type","title")` → تُرجِع الـ refs
 *   objects `{ _id, title }`.
 * - endpoints الطلبات تعمل `.populate("awardId")` فقط من دون nested populate
 *   → داخل `awardId` يبقى `category` و`type` ObjectId strings.
 * - ردود POST/PUT الجوائز تُرجِع الـ award خام (من غير populate).
 *
 * لهذا كل الدوال هنا تتعامل مع الـ refs بالشكلين (string | object)
 * وهذا المصدر الوحيد للمطابقة — يُمنع تكرار المنطق في الكومبوننتات.
 */

/** `Prize` / `Category` ممكن يكون ObjectId (string) أو كائن كامل بعد populate. */
export const refId = (value: unknown): string => {
  if (!value) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'object') {
    const id = (value as Record<string, unknown>)['_id'];
    return id ? String(id) : '';
  }
  return '';
};

/** عنوان الـ ref إذا كان populated، وإلا فارغ (لا يعرض الـ ObjectId الخام). */
export const refTitle = (value: unknown): string => {
  if (!value || typeof value !== 'object') return '';
  const title = (value as Record<string, unknown>)['title'];
  return title ? String(title) : '';
};

/* ============================================================
   استخراج من الـ Award نفسه
============================================================ */

/** الجائزة (Prize) التابع لها الجائزة — `award.type`. */
export const awardTypeIdOf = (award: unknown): string =>
  refId((award as Record<string, unknown> | null | undefined)?.['type']);

/** القطاع (Category) التابع لها — `award.category` (بيغيب لجوائز النشر العلمي). */
export const awardCategoryIdOf = (award: unknown): string =>
  refId((award as Record<string, unknown> | null | undefined)?.['category']);

/** عنوان الجائزة (Prize) — من الـobject populated فقط، ولا شيء إذا كان raw id. */
export const awardTypeTitleOf = (award: unknown): string =>
  refTitle((award as Record<string, unknown> | null | undefined)?.['type']);

/** عنوان القطاع (Category) — من الـobject populated فقط، ولا شيء إذا كان raw id. */
export const awardCategoryTitleOf = (award: unknown): string =>
  refTitle((award as Record<string, unknown> | null | undefined)?.['category']);

/**
 * عنوان القطاع مع lookup احتياطي: إذا كان الـ ref ObjectId خام، نبحث عنه في
 * خريطة `Map<categoryId, title>` (مثل التي تُبنى من `CategoryService`).
 */
export const awardCategoryTitleWithMap = (
  award: unknown,
  titleById?: ReadonlyMap<string, string> | null
): string =>
  awardCategoryTitleOf(award) ||
  titleById?.get(awardCategoryIdOf(award)) ||
  '';

/** نفس ما سبق للعنوان الجائزة (Prize). */
export const awardTypeTitleWithMap = (
  award: unknown,
  titleById?: ReadonlyMap<string, string> | null
): string =>
  awardTypeTitleOf(award) || titleById?.get(awardTypeIdOf(award)) || '';

/** بناء خريطة `id → title` من قائمة categories/prizes للـ lookup. */
export const buildRefTitleMap = (
  items: ReadonlyArray<{ _id?: string; title?: string }> | null | undefined
): Map<string, string> => {
  const map = new Map<string, string>();
  for (const item of items || []) {
    if (item?._id && item.title) map.set(String(item._id), String(item.title));
  }
  return map;
};

/* ============================================================
   استخراج من الطلب (Application)
============================================================ */

/**
 * الجائزة (Award) من أي شكل للطلب: `awardId` (معبّأ) أو `award` أو `typeId`.
 * بيغطّي التسميات المختلفة التي يعيدها الباك في مسارات مختلفة.
 */
export const applicationAwardOf = (app: unknown): unknown => {
  const record = app as Record<string, unknown> | null | undefined;
  if (!record) return null;

  // بعد `normalizeApplication` أصبح `awardId` مجرد string و`award` هو الكائن
  // المعبّأ — فنفضّل `award` إن وُجد، وإلا نرجع للشكل الخام (`awardId` object).
  const award = record['award'];
  if (award && typeof award === 'object') return award;

  return record['awardId'] ?? award ?? null;
};

/** الجائزة (Prize) من الطلب — بنفس منطق الفلترة القديم. */
export const applicationPrizeIdOf = (app: unknown): string =>
  awardTypeIdOf(applicationAwardOf(app));

/** القطاع (Category) من الطلب. */
export const applicationCategoryIdOf = (app: unknown): string =>
  awardCategoryIdOf(applicationAwardOf(app));

/* ============================================================
   مطابقة النطاق
============================================================ */

/**
 * نطاق الاختيار — القيم الفارغة تعني "من غير تقييد".
 */
export interface AwardScope {
  prizeId?: string | null | undefined;
  categoryId?: string | null | undefined;
}

/**
 * هل هذا الطلب/الجائزة ضمن النطاق المختار؟
 *
 * - بلا `prizeId` → لا تقييد بالجائزة.
 * - بلا `categoryId` → كل جوائز الجائزة (لا تقييد بالقطاع).
 * - القطاع دائمًا تابع للجائزة، فطابق الجائزة أولًا ثم القطاع.
 */
export const matchesAwardScope = (
  award: unknown,
  scope: AwardScope
): boolean => {
  const prizeId = scope.prizeId ? String(scope.prizeId) : '';
  const categoryId = scope.categoryId ? String(scope.categoryId) : '';

  if (prizeId && awardTypeIdOf(award) !== prizeId) return false;
  if (categoryId && awardCategoryIdOf(award) !== categoryId) return false;

  return true;
};

/** نفس ما سبق لكن يأخذ الطلب مباشرة بدل الجائزة. */
export const matchesApplicationScope = (
  app: unknown,
  scope: AwardScope
): boolean => matchesAwardScope(applicationAwardOf(app), scope);
