/* ------------------------- Prize Titles ------------------------- */

/**
 * ✅ مطابق تماماً للـ enum في Prize model في الباك:
 * enum: [
 *   "جائزة الجامعة التقديرية",
 *   "جائزة الجامعة التشجيعية",
 *   "جائزة الجامعة للتفوق",
 *   "جائزة مساهمة تكليف النشر العلمى",
 * ]
 */
export const PRIZE_TITLES = [
  'جائزة الجامعة التقديرية',
  'جائزة الجامعة التشجيعية',
  'جائزة الجامعة للتفوق',
  'جائزة مساهمة تكليف النشر العلمى',
] as const;

export type PrizeTitle = typeof PRIZE_TITLES[number];

/** ✅ عنوان الجائزة العلمية (ثابت) — مطابق للباك */
export const SCIENTIFIC_PUBLISHING_TITLE: PrizeTitle =
  'جائزة مساهمة تكليف النشر العلمى';

/**
 * هل الجائزة دي هي نظام النشر العلمي؟
 * بنطّعن على "النشر العلم" زي `getAwardsRoute` عشان نغطّي الصيغ المختلفة
 * للعنوان اللي ممكن يرجّعها الباك/الـ localStorage.
 */
export const isScientificPublishingPrize = (
  prize: { title?: string } | null | undefined,
): boolean => {
  const title = (prize?.title || '').trim();
  if (!title) return false;
  return title === SCIENTIFIC_PUBLISHING_TITLE || title.includes('النشر العلم');
};

/* ------------------------- Prize Entity ------------------------- */

/**
 * ✅ مطابق تماماً لـ Prize Schema في الباك:
 *   _id, title, createdAt, updatedAt
 *
 * (الباك مش بيرجع hasSectors أو categoryId — اتشالوا)
 */
export interface Prize {
  _id: string;
  title: PrizeTitle;
  createdAt?: string;
  updatedAt?: string;
}

/* ------------------------- Responses ------------------------- */

/**
 * ✅ POST /prizes
 * ✅ PUT  /prizes/:id
 * ✅ GET  /prizes/:id
 *
 * الباك:
 *   POST → { success: true, message, data: Prize }
 *   PUT  → { success: true, message, data: Prize }
 *   GET  → { success: true, data: Prize }        ← بدون message
 *   خطأ  → { success: false, message }
 */
export interface PrizeResponse {
  success: boolean;
  message?: string;
  data: Prize;
}

/**
 * ✅ GET /prizes
 * ✅ GET /prizes/title/:title
 *
 * الباك: { success: true, data: Prize[] }
 * ملاحظة: getPrizeByTitle بترجع 404 لو مفيش نتائج
 */
export interface PrizesResponse {
  success: boolean;
  message?: string;
  data: Prize[];
}

/**
 * ✅ DELETE /prizes/:id
 * الباك: { success: true, message }
 */
export interface DeletePrizeResponse {
  success: boolean;
  message: string;
}
