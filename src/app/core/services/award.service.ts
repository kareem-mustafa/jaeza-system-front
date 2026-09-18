import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

import { environment } from '../../environments/environment';
import {
  Award,
  AwardResponse,
  AwardsResponse,
  AwardByIdResponse,
  AwardStatus,
  UpdateAwardStatusRequest,
  AwardStatsResponse,
  ApiResponse
} from '../models/award';

@Injectable({ providedIn: 'root' })
export class AwardService {

  private readonly apiUrl = `${environment.apiUrl}/awards`;

  constructor(private http: HttpClient) {}

  /* ------------------------------ Create ------------------------------ */

  addAward(
    category: string | undefined,
    type: string,
    title: string,
    description: string,
    startDate: string,
    endDate: string,
    status: AwardStatus = 'draft'
  ): Observable<AwardResponse> {

    const body: any = {
      type,
      title,
      description,
      startDate,
      endDate,
      status,
    };

    // ✅ ابعت category بس لو موجودة (الباك بيتجاهلها لو الجائزة Scientific)
    if (category) body.category = category;

    return this.http.post<AwardResponse>(this.apiUrl, body);
  }

  /* ------------------------------ Update ------------------------------ */

  updateAward(
    id: string,
    category: string | undefined,
    type: string,
    title: string,
    description: string,
    startDate: string,
    endDate: string
  ): Observable<AwardResponse> {

    // ✅ نبني الـ body بنفس منطق الباك
    // الباك بيتجاهل category لو الجائزة Scientific Publishing
    // فالفرونت كمان بيتجاهلها
    const body: any = {
      type,
      title,
      description,
      startDate,
      endDate,
    };

    if (category) body.category = category;

    return this.http.put<AwardResponse>(
      `${this.apiUrl}/${id}`,
      body
    );
  }

  /* --------------------------- Update Status --------------------------- */

  updateAwardStatus(
    id: string,
    status: AwardStatus
  ): Observable<AwardResponse> {

    const body: UpdateAwardStatusRequest = { status };

    return this.http.patch<AwardResponse>(
      `${this.apiUrl}/${id}/status`,
      body
    );
  }

  /* ------------------------------ Delete ------------------------------ */

  deleteAward(id: string): Observable<ApiResponse> {
    return this.http.delete<ApiResponse>(`${this.apiUrl}/${id}`);
  }

  /* ------------------------------- Read ------------------------------- */

  getAwards(): Observable<AwardsResponse> {
    return this.http.get<AwardsResponse>(this.apiUrl);
  }

  getAwardById(id: string): Observable<AwardByIdResponse> {
    return this.http.get<AwardByIdResponse>(`${this.apiUrl}/${id}`);
  }

  getAwardsByCategoryId(categoryId: string): Observable<AwardsResponse> {
    return this.http.get<AwardsResponse>(
      `${this.apiUrl}/category/${categoryId}`
    );
  }

  getAwardsByTypeId(typeId: string): Observable<AwardsResponse> {
    return this.http.get<AwardsResponse>(
      `${this.apiUrl}/type/${typeId}`
    );
  }

  /* ------------------------------- Stats ------------------------------ */

  getStats(): Observable<AwardStatsResponse> {
    return this.http.get<AwardStatsResponse>(`${this.apiUrl}/stats`);
  }

  /* ------------------------------ Helpers ----------------------------- */

  /**
   * ✅ extractAward — يفك الـ response بشكل موحّد
   * يستخدمه الكومبوننت عشان يشتغل مع كل الـ endpoints
   */
  static extractAward(res: AwardResponse | AwardByIdResponse): Award {
    // لو data فيه award → getAwardById
    if ('award' in res.data) {
      return res.data.award;
    }
    // لو data هو الـ Award مباشرة
    return res.data;
  }
}
