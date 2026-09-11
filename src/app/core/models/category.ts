import { Prize } from './prize';

export interface Category {
  _id: string;
  title: string;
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
