import { Prize } from './prize';

export type CategoryTitle =
  | 'العلوم الإنسانية والتربوية والتجارية'
  | 'العلوم والبحث العلمى التطبيقى';

export const CATEGORY_TITLES: CategoryTitle[] = [
  'العلوم الإنسانية والتربوية والتجارية',
  'العلوم والبحث العلمى التطبيقى'
];

export interface Category {
  _id: string;
  title: CategoryTitle;
  type: string | Prize;
  createdAt?: string;
  updatedAt?: string;
}

export interface CategoryResponse {
  success: boolean;
  message?: string;
  data: Category;
}

export interface CategoriesResponse {
  success: boolean;
  message?: string;
  data: Category[];
}

export interface ApiResponse {
  success: boolean;
  message: string;
}
