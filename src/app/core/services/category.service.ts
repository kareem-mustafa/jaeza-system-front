import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

import { environment } from '../../environments/environment';
import {
  Category,
  CategoryResponse,
  CategoriesResponse,
  CategoryTitle
} from '../models/category';

@Injectable({ providedIn: 'root' })
export class CategoryService {

  private readonly apiUrl = `${environment.apiUrl}/categories`;

  constructor(private http: HttpClient) {}

  addCategory(title: CategoryTitle, type: string): Observable<CategoryResponse> {
    return this.http.post<CategoryResponse>(this.apiUrl, { title, type });
  }

  updateCategory(
    id: string,
    title: CategoryTitle,
    type: string
  ): Observable<CategoryResponse> {
    return this.http.put<CategoryResponse>(`${this.apiUrl}/${id}`, { title, type });
  }

  deleteCategory(id: string): Observable<{ success: boolean; message: string }> {
    return this.http.delete<{ success: boolean; message: string }>(
      `${this.apiUrl}/${id}`
    );
  }

  getCategories(): Observable<CategoriesResponse> {
    return this.http.get<CategoriesResponse>(this.apiUrl);
  }

  getCategoryById(id: string): Observable<CategoryResponse> {
    return this.http.get<CategoryResponse>(`${this.apiUrl}/${id}`);
  }

  getCategoriesByTypeId(typeId: string): Observable<CategoriesResponse> {
    return this.http.get<CategoriesResponse>(`${this.apiUrl}/type/${typeId}`);
  }
}
