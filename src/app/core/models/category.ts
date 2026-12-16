import { Prize } from './prize';

/* ------------------------- Category Titles ------------------------- */

/**
 * ✅ مطابق تماماً للـ enum في Category model في الباك:
 * enum: [
 *   "العلوم الإنسانية والتربوية والتجارية",
 *   "العلوم",
 * ]
 */
export type CategoryTitle =
  | 'العلوم الإنسانية والتربوية والتجارية'
  | 'العلوم (علوم اساسية وهندسية - علوم زراعية وبيطرية - علوم طبية)';

export const CATEGORY_TITLES: readonly CategoryTitle[] = [
  'العلوم الإنسانية والتربوية والتجارية',
  'العلوم (علوم اساسية وهندسية - علوم زراعية وبيطرية - علوم طبية)',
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
 * الباك يُرجِع:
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
 * الباك يُرجِع: { success: true, data: Category[] }
 * (بدون message في حالة النجاح)
 * ملاحظة: إذا لم توجد نتائج، يُرجِع الباك 200 مع data: []
 */
export interface CategoriesResponse {
  success: boolean;
  message?: string;
  data: Category[];
}

/**
 * ✅ DELETE /categories/:id
 * الباك يُرجِع: { success: true, message }
 */
export interface DeleteCategoryResponse {
  success: boolean;
  message: string;
}
