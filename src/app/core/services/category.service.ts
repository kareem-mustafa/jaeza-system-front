import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

import { environment } from '../../environments/environment';
import {
  CategoryResponse,
  CategoriesResponse,
  DeleteCategoryResponse,
  CategoryTitle
} from '../models/category';

@Injectable({ providedIn: 'root' })
export class CategoryService {

  private readonly apiUrl = `${environment.apiUrl}/categories`;

  constructor(private http: HttpClient) {}

  /* ------------------------------ Create ------------------------------ */

  /**
   * POST /categories
   * Body: { title, type }
   * Response: { success, message, data: Category }
   */
  addCategory(
    title: CategoryTitle,
    type: string
  ): Observable<CategoryResponse> {
    return this.http.post<CategoryResponse>(
      this.apiUrl,
      { title, type }
    );
  }

  /* ------------------------------ Update ------------------------------ */

  /**
   * PUT /categories/:id
   * Body: { title, type }
   * Response: { success, message, data: Category }
   */
  updateCategory(
    id: string,
    title: CategoryTitle,
    type: string
  ): Observable<CategoryResponse> {
    return this.http.put<CategoryResponse>(
      `${this.apiUrl}/${id}`,
      { title, type }
    );
  }

  /* ------------------------------ Delete ------------------------------ */

  /**
   * DELETE /categories/:id
   * Response: { success, message }
   */
  deleteCategory(id: string): Observable<DeleteCategoryResponse> {
    return this.http.delete<DeleteCategoryResponse>(
      `${this.apiUrl}/${id}`
    );
  }

  /* ------------------------------- Read ------------------------------- */

  /**
   * GET /categories
   * Response: { success, data: Category[] }
   */
  getCategories(): Observable<CategoriesResponse> {
    return this.http.get<CategoriesResponse>(this.apiUrl);
  }

  /**
   * GET /categories/:id
   * Response: { success, data: Category }   ← ✅ مباشرة (مش nested)
   */
  getCategoryById(id: string): Observable<CategoryResponse> {
    return this.http.get<CategoryResponse>(
      `${this.apiUrl}/${id}`
    );
  }

  /**
   * GET /categories/type/:typeId
   * Response: { success, data: Category[] }
   *
   * ⚠️ ملاحظة: الباك مش بيرجع 404 لو مفيش فئات
   * بيرجع دايماً 200 مع data: []
   */
  getCategoriesByTypeId(
    typeId: string
  ): Observable<CategoriesResponse> {
    return this.http.get<CategoriesResponse>(
      `${this.apiUrl}/type/${typeId}`
    );
  }
}
