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

@Injectable({
  providedIn: 'root'
})
export class AwardService {

  private readonly apiUrl = `${environment.apiUrl}/awards`;

  constructor(private http: HttpClient) {}

  /**
   * إضافة جائزة
   * POST /api/awards
   */
  addAward(
    category: string | undefined,
    type: string,
    title: string,
    description: string,
    startDate: string,
    endDate: string,
    status: AwardStatus = 'draft'
  ): Observable<AwardResponse> {

    const body: {
      category?: string;
      type: string;
      title: string;
      description: string;
      startDate: string;
      endDate: string;
      status: AwardStatus;
    } = {
      type,
      title,
      description,
      startDate,
      endDate,
      status
    };

    if (category) {
      body.category = category;
    }

    return this.http.post<AwardResponse>(
      this.apiUrl,
      body
    );
  }

  /**
   * تحديث الجائزة
   * PUT /api/awards/:id
   */
  updateAward(
    id: string,
    category: string | undefined,
    type: string,
    title: string,
    description: string,
    startDate: string,
    endDate: string
  ): Observable<AwardResponse> {

    const body: {
      category?: string;
      type: string;
      title: string;
      description: string;
      startDate: string;
      endDate: string;
    } = {
      type,
      title,
      description,
      startDate,
      endDate
    };

    if (category) {
      body.category = category;
    }

    return this.http.put<AwardResponse>(
      `${this.apiUrl}/${id}`,
      body
    );
  }

  /**
   * تغيير حالة الجائزة
   * PATCH /api/awards/:id/status
   */
  updateAwardStatus(
    id: string,
    status: AwardStatus
  ): Observable<AwardResponse> {

    const body: UpdateAwardStatusRequest = {
      status
    };

    return this.http.patch<AwardResponse>(
      `${this.apiUrl}/${id}/status`,
      body
    );
  }

  /**
   * حذف الجائزة
   * DELETE /api/awards/:id
   */
  deleteAward(id: string): Observable<ApiResponse> {
    return this.http.delete<ApiResponse>(
      `${this.apiUrl}/${id}`
    );
  }

  /**
   * الحصول على كل الجوائز
   * GET /api/awards
   */
  getAwards(): Observable<AwardsResponse> {
    return this.http.get<AwardsResponse>(
      this.apiUrl
    );
  }

  /**
   * الحصول على جائزة بالـ ID
   * GET /api/awards/:id
   */
  getAwardById(id: string): Observable<AwardByIdResponse> {
    return this.http.get<AwardByIdResponse>(
      `${this.apiUrl}/${id}`
    );
  }

  /**
   * الحصول على الجوائز حسب الفئة
   * GET /api/awards/category/:categoryId
   */
  getAwardsByCategoryId(
    categoryId: string
  ): Observable<AwardsResponse> {

    return this.http.get<AwardsResponse>(
      `${this.apiUrl}/category/${categoryId}`
    );
  }

  /**
   * الحصول على الجوائز حسب النوع
   * GET /api/awards/type/:typeId
   */
  getAwardsByTypeId(
    typeId: string
  ): Observable<AwardsResponse> {

    return this.http.get<AwardsResponse>(
      `${this.apiUrl}/type/${typeId}`
    );
  }

  /**
   * إحصائيات الجوائز
   * GET /api/awards/stats
   */
  getStats(): Observable<AwardStatsResponse> {
    return this.http.get<AwardStatsResponse>(
      `${this.apiUrl}/stats`
    );
  }
}
