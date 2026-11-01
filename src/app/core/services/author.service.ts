import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';

import { environment } from '../../environments/environment';
import {
  Author,
  AuthorListParams,
  AuthorListResponse,
  AuthorPayload,
  AuthorResponse,
  DeleteAuthorResponse,
} from '../models/author';

/**
 * ✅ AuthorService
 * مطابق تماماً لـ:
 *   - controller/global/authors.js
 *   - routes/global/author.js   (/api/authors)
 *
 * كل الـendpoints بتشتغل على "مؤلفاتي" فقط (owner = المستخدم الحالي):
 *  - GET    /api/authors            (search, belongsToQU, page, limit)
 *  - POST   /api/authors
 *  - GET    /api/authors/:id
 *  - PUT    /api/authors/:id
 *  - DELETE /api/authors/:id
 */
@Injectable({ providedIn: 'root' })
export class AuthorService {
  private readonly authorsUrl = `${environment.apiUrl}/authors`;

  constructor(private http: HttpClient) {}

  /**
   * GET /authors
   * Response: { success, data: Author[], pagination }
   */
  getAuthors(params: AuthorListParams = {}): Observable<AuthorListResponse> {
    let httpParams = new HttpParams();

    if (params.search) httpParams = httpParams.set('search', params.search);
    if (params.belongsToQU !== undefined) {
      httpParams = httpParams.set('belongsToQU', String(params.belongsToQU));
    }
    if (params.owner) httpParams = httpParams.set('owner', params.owner);
    if (params.ids?.length) httpParams = httpParams.set('ids', params.ids.join(','));
    if (params.page) httpParams = httpParams.set('page', String(params.page));
    if (params.limit) httpParams = httpParams.set('limit', String(params.limit));

    return this.http.get<AuthorListResponse>(this.authorsUrl, {
      params: httpParams,
    });
  }

  /**
   * GET /authors?ids=a,b,c
   * يرجع حقول العرض فقط: { _id, nameAr, nameEn }
   */
  getAuthorsByIds(ids: string[]): Observable<AuthorListResponse> {
    return this.getAuthors({ ids });
  }

  /**
   * POST /authors
   * Response: { success, message, data }
   */
  createAuthor(payload: AuthorPayload): Observable<AuthorResponse> {
    return this.http.post<AuthorResponse>(this.authorsUrl, payload);
  }

  /**
   * GET /authors/:id
   */
  getAuthor(id: string): Observable<AuthorResponse> {
    return this.http.get<AuthorResponse>(`${this.authorsUrl}/${id}`);
  }

  /**
   * PUT /authors/:id   (merge + validation في الباك)
   */
  updateAuthor(id: string, payload: Partial<AuthorPayload>): Observable<AuthorResponse> {
    return this.http.put<AuthorResponse>(`${this.authorsUrl}/${id}`, payload);
  }

  /**
   * DELETE /authors/:id
   */
  deleteAuthor(id: string): Observable<DeleteAuthorResponse> {
    return this.http.delete<DeleteAuthorResponse>(`${this.authorsUrl}/${id}`);
  }
}
