import { Prize } from './prize';

/* ------------------------- Category Titles ------------------------- */

export type CategoryTitle =
  | 'العلوم الإنسانية والتربوية والتجارية'
  | 'العلوم والبحث العلمى التطبيقى';

export const CATEGORY_TITLES: CategoryTitle[] = [
  'العلوم الإنسانية والتربوية والتجارية',
  'العلوم والبحث العلمى التطبيقى'
];

/* ------------------------- Category Entity ------------------------- */

export interface Category {
  _id: string;
  title: CategoryTitle;
  type: string | Prize;
  createdAt?: string;
  updatedAt?: string;
}

/* ------------------------- Responses ------------------------- */

/**
 * ✅ POST /categories
 * ✅ PUT /categories/:id
 * ✅ GET /categories/:id
 * الباك بيرجع: { success, message?, data: Category }
 */
export interface CategoryResponse {
  success: boolean;
  message?: string;
  data: Category;
}

/**
 * ✅ GET /categories
 * ✅ GET /categories/type/:typeId
 * الباك بيرجع: { success, data: Category[] }  (بدون message في النجاح)
 */
export interface CategoriesResponse {
  success: boolean;
  message?: string;
  data: Category[];
}

/**
 * ✅ DELETE /categories/:id
 * الباك بيرجع: { success, message }
 */
export interface DeleteCategoryResponse {
  success: boolean;
  message: string;
}
