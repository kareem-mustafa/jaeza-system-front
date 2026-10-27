import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

import { environment } from '../../environments/environment';
import {
  CategoryResponse,
  CategoriesResponse,
  DeleteCategoryResponse,
  CategoryTitle,
} from '../models/category';

/**
 * ✅ CategoryService
 * مطابق تماماً لـ:
 *   - controller/global/category.js
 *   - routes/global/category.js
 *   - models/global/Category.js
 */
@Injectable({ providedIn: 'root' })
export class CategoryService {

  private readonly apiUrl = `${environment.apiUrl}/categories`;

  constructor(private http: HttpClient) {}

  /* ------------------------------ Create ------------------------------ */

  /**
   * POST /categories
   * Body:     { title, type }
   * Response: { success, message, data: Category }
   * Auth:     admin | supervisor
   */
  addCategory(
    title: CategoryTitle,
    type: string
  ): Observable<CategoryResponse> {

    const body = { title, type };

    return this.http.post<CategoryResponse>(this.apiUrl, body);
  }

  /* ------------------------------ Update ------------------------------ */

  /**
   * PUT /categories/:id
   * Body:     { title, type }
   * Response: { success, message, data: Category }
   * Auth:     admin | supervisor
   *
   * ⚠️ يفرض الباك أن الاثنين (title, type) مبعوثين
   *    — لا يوجد partial update
   */
  updateCategory(
    id: string,
    title: CategoryTitle,
    type: string
  ): Observable<CategoryResponse> {

    const body = { title, type };

    return this.http.put<CategoryResponse>(
      `${this.apiUrl}/${id}`,
      body
    );
  }

  /* ------------------------------ Delete ------------------------------ */

  /**
   * DELETE /categories/:id
   * Response: { success, message }
   * Auth:     admin | supervisor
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
   * Auth:     أي مستخدم مسجّل
   *
   * ملاحظة: يعيد كل عنصر مع type populated (العنوان فقط)
   */
  getCategories(): Observable<CategoriesResponse> {
    return this.http.get<CategoriesResponse>(this.apiUrl);
  }

  /**
   * GET /categories/:id
   * Response: { success, data: Category }   ← ✅ مباشرة (غير nested)
   * Auth:     أي مستخدم مسجّل
   */
  getCategoryById(id: string): Observable<CategoryResponse> {
    return this.http.get<CategoryResponse>(
      `${this.apiUrl}/${id}`
    );
  }

  /**
   * GET /categories/type/:typeId
   * Response: { success, data: Category[] }
   * Auth:     أي مستخدم مسجّل
   *
   * ⚠️ ملاحظة: لا يعيد الباك 404 إذا لم توجد فئات
   * بل يعيد دائمًا 200 مع data: []
   */
  getCategoriesByTypeId(
    typeId: string
  ): Observable<CategoriesResponse> {
    return this.http.get<CategoriesResponse>(
      `${this.apiUrl}/type/${typeId}`
    );
  }
}
