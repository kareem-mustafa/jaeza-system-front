import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

import { environment } from '../../environments/environment';
import {
  Category,
  CategoryResponse,
  CategoriesResponse,
  ApiResponse
} from '../models/category';

@Injectable({
  providedIn: 'root'
})
export class CategoryService {

  private readonly apiUrl = `${environment.apiUrl}/categories`;

  constructor(private http: HttpClient) {}

  // إضافة فئة
  addCategory(
    title: string,
    type: string
  ): Observable<CategoryResponse> {
    return this.http.post<CategoryResponse>(
      this.apiUrl,
      {
        title,
        type
      }
    );
  }

  // تعديل فئة
  updateCategory(
    id: string,
    title: string,
    type: string
  ): Observable<CategoryResponse> {
    return this.http.put<CategoryResponse>(
      `${this.apiUrl}/${id}`,
      {
        title,
        type
      }
    );
  }

  // حذف فئة
  deleteCategory(id: string): Observable<ApiResponse> {
    return this.http.delete<ApiResponse>(
      `${this.apiUrl}/${id}`
    );
  }

  // جلب جميع الفئات
  getCategories(): Observable<CategoriesResponse> {
    return this.http.get<CategoriesResponse>(
      this.apiUrl
    );
  }

  // جلب فئة بواسطة ID
  getCategoryById(id: string): Observable<CategoryResponse> {
    return this.http.get<CategoryResponse>(
      `${this.apiUrl}/${id}`
    );
  }

  // جلب الفئات بواسطة Prize ID
  getCategoriesByTypeId(
    typeId: string
  ): Observable<CategoriesResponse> {
    return this.http.get<CategoriesResponse>(
      `${this.apiUrl}/type/${typeId}`
    );
  }
}
