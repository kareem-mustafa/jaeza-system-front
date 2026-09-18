/* ------------------------- Prize Titles ------------------------- */

export const PRIZE_TITLES = [
  'جائزة الجامعة التقديرية',
  'جائزة الجامعة التشجيعية',
  'جائزة الجامعة للتفوق',
  'جائزة مساهمة تكليف النشر العلمى'
] as const;

export type PrizeTitle = typeof PRIZE_TITLES[number];

/** ✅ عنوان الجائزة العلمية (ثابت) */
export const SCIENTIFIC_PUBLISHING_TITLE: PrizeTitle =
  'جائزة مساهمة تكليف النشر العلمى';

/* ------------------------- Prize Entity ------------------------- */

/**
 * ⚠️ ملاحظة مهمة:
 * الباك الحالي (Prize Schema) بيرجع حقول: _id, title, createdAt, updatedAt
 * الـ `hasSectors` و `categoryId` مش موجودين في الباك
 * فلو عايزهم، لازم تعديل في الباك (Schema + addPrize + updatePrize)
 *
 * سايبينهم هنا كـ optional للتوافق مع أي تعديل مستقبلي
 */
export interface Prize {
  _id: string;
  title: PrizeTitle;
  createdAt?: string;
  updatedAt?: string;
  // ⚠️ دول مش موجودين في الباك حاليًا
  hasSectors?: boolean;
  categoryId?: string;
}

/* ------------------------- Responses ------------------------- */

/**
 * ✅ POST /prizes
 * ✅ PUT /prizes/:id
 * ✅ GET /prizes/:id
 * الباك: { success, message?, data: Prize }
 */
export interface PrizeResponse {
  success: boolean;
  message?: string;
  data: Prize;
}

/**
 * ✅ GET /prizes
 * ✅ GET /prizes/title/:title
 * الباك: { success, data: Prize[] }  (بدون message في النجاح)
 */
export interface PrizesResponse {
  success: boolean;
  message?: string;
  data: Prize[];
}

/**
 * ✅ DELETE /prizes/:id
 * الباك: { success, message }
 */
export interface DeletePrizeResponse {
  success: boolean;
  message: string;
}
