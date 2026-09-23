import { Prize } from './prize';

/* ------------------------- Category Titles ------------------------- */

/**
 * ✅ مطابق تماماً للـ enum في Category model في الباك:
 * enum: [
 *   "العلوم الإنسانية والتربوية والتجارية",
 *   "العلوم والبحث العلمى التطبيقى",
 * ]
 */
export type CategoryTitle =
  | 'العلوم الإنسانية والتربوية والتجارية'
  | 'العلوم والبحث العلمى التطبيقى';

export const CATEGORY_TITLES: readonly CategoryTitle[] = [
  'العلوم الإنسانية والتربوية والتجارية',
  'العلوم والبحث العلمى التطبيقى',
] as const;

/* ------------------------- Category Entity ------------------------- */

export interface Category {
  _id: string;
  title: CategoryTitle;
  /** ObjectId (string) أو Prize object بعد الـ populate */
  type: string | Prize;
  createdAt?: string;
  updatedAt?: string;
}

/* ------------------------- Responses ------------------------- */

/**
 * ✅ POST   /categories
 * ✅ PUT    /categories/:id
 * ✅ GET    /categories/:id
 *
 * الباك بيرجع:
 *   POST   → { success: true, message, data: Category }
 *   PUT    → { success: true, message, data: Category }
 *   GET    → { success: true, data: Category }        ← بدون message
 *   خطأ    → { success: false, message }
 */
export interface CategoryResponse {
  success: boolean;
  message?: string;
  data: Category;
}

/**
 * ✅ GET /categories
 * ✅ GET /categories/type/:typeId
 *
 * الباك بيرجع: { success: true, data: Category[] }
 * (بدون message في حالة النجاح)
 * ملاحظة: لو مفيش نتائج، الباك بيرجع 200 مع data: []
 */
export interface CategoriesResponse {
  success: boolean;
  message?: string;
  data: Category[];
}

/**
 * ✅ DELETE /categories/:id
 * الباك بيرجع: { success: true, message }
 */
export interface DeleteCategoryResponse {
  success: boolean;
  message: string;
}
