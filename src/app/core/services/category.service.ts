import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map, shareReplay, tap } from 'rxjs/operators';
import { displaySectorTitle } from '../utils/sector-kind';

import { environment } from '../../environments/environment';
import { SessionListCache } from '../utils/session-list-cache';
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

  /** قائمة القطاعات مكاشفة للجلسة (تُطلب في شاشات كثيرة) وتُبطل عند أي كتابة. */
  private categoriesCache$: Observable<CategoriesResponse> | null = null;

  /** قطاعات حسب الجائزة — مكاشفة بمفتاح typeId وتُبطل مع القائمة العامة عند أي كتابة. */
  private readonly categoriesByTypeCache = new SessionListCache();

  constructor(private http: HttpClient) {}

  /** تصحيح اسم القطاع القديم عند العرض: «العلوم والبحث العلمى التطبيقى» ← «العلوم». */
  private normalizeTitles<T extends { title: string }>(items: T[] | undefined): T[] | undefined {
    return items?.map((item) => ({
      ...item,
      title: displaySectorTitle(item.title),
    }));
  }

  private invalidateCategories(): void {
    this.categoriesCache$ = null;
    this.categoriesByTypeCache.invalidate();
  }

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

    return this.http
      .post<CategoryResponse>(this.apiUrl, body)
      .pipe(tap({ next: () => this.invalidateCategories() }));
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

    return this.http
      .put<CategoryResponse>(`${this.apiUrl}/${id}`, body)
      .pipe(tap({ next: () => this.invalidateCategories() }));
  }

  /* ------------------------------ Delete ------------------------------ */

  /**
   * DELETE /categories/:id
   * Response: { success, message }
   * Auth:     admin | supervisor
   */
  deleteCategory(id: string): Observable<DeleteCategoryResponse> {
    return this.http
      .delete<DeleteCategoryResponse>(`${this.apiUrl}/${id}`)
      .pipe(tap({ next: () => this.invalidateCategories() }));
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
    if (!this.categoriesCache$) {
      this.categoriesCache$ = this.http.get<CategoriesResponse>(this.apiUrl).pipe(
        map((res) => ({ ...res, data: this.normalizeTitles(res.data) ?? [] })),
        shareReplay({ bufferSize: 1, refCount: true }),
        tap({
          error: () => {
            this.categoriesCache$ = null;
          },
        }),
      );
    }
    return this.categoriesCache$;
  }

  /**
   * GET /categories/:id
   * Response: { success, data: Category }   ← ✅ مباشرة (غير nested)
   * Auth:     أي مستخدم مسجّل
   */
  getCategoryById(id: string): Observable<CategoryResponse> {
    return this.http.get<CategoryResponse>(
      `${this.apiUrl}/${id}`
    ).pipe(
      map((res) => ({ ...res, data: { ...res.data, title: displaySectorTitle(res.data.title) as CategoryTitle } })),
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
    return this.categoriesByTypeCache.get(`categories:type:${typeId}`, () =>
      this.http.get<CategoriesResponse>(`${this.apiUrl}/type/${typeId}`).pipe(
        map((res) => ({ ...res, data: this.normalizeTitles(res.data) ?? [] })),
      ),
    );
  }
}
