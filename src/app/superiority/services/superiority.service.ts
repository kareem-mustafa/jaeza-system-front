import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, map } from 'rxjs';

import { environment } from '../../environments/environment';

import {
  SuperiorityApplication,
  SuperiorityApiResponse,
  SuperiorityDeleteResponse,
  SuperiorityAssignJudgersParams,
  SuperiorityStatusParams,
  SuperiorityResearchStatusParams,
  SuperiorityCreateParams,
  SuperiorityUpdateParams,
} from '../models/superiority.models';

/* ---------------------- ApiResponse Wrapper ---------------------- */

interface SimpleResponse {
  success: boolean;
  message: string;
}

/**
 * ✅ SuperiorityService — طبقة التواصل مع Backend جائزة التفوق (القطاع العام).
 *
 * المسار الأساسي مطابق لوثائق Apidog (folder: superiority/general-app):
 *   http://localhost:3000/api/superiority/general/applications
 *
 * جميع الطلبات تمر عبر الـ interceptors القائمة (AuthInterceptor يضيف Bearer token،
 * وGlobalErrorInterceptor يحول أي رد success === false إلى خطأ ويعرض إشعاراً تلقائياً).
 */
@Injectable({
  providedIn: 'root',
})
export class SuperiorityService {
  /** ⚠️ تأكد إن المسار مطابق للم mount path في الـ backend (app.js) */
  private readonly BASE = `${environment.apiUrl}/superiority/general/applications`;

  constructor(private http: HttpClient) {}

  /* ============================================================
     CRUD
     ============================================================ */

  /**
   * POST /
   * Body: multipart/form-data (مطابق لوثيقة create-superiority-application)
   * Response: 201 { success, data: SuperiorityApplication }
   * ⚠️ متاح للمتقدم (applicant)
   */
  createApplication(params: SuperiorityCreateParams): Observable<SuperiorityApplication> {
    return this.http
      .post<SuperiorityApiResponse<SuperiorityApplication>>(this.BASE, params.formData)
      .pipe(map((res) => res.data));
  }

  /**
   * PUT /:id
   * Body: multipart/form-data (مطابق لوثيقة update-superiority-application)
   * Response: { success, data: SuperiorityApplication }
   * ⚠️ متاح للمتقدم/المشرف/المدير (على الطلبات المسودة)
   */
  updateApplication(params: SuperiorityUpdateParams): Observable<SuperiorityApplication> {
    return this.http
      .put<SuperiorityApiResponse<SuperiorityApplication>>(
        `${this.BASE}/${params.id}`,
        params.formData,
      )
      .pipe(map((res) => res.data));
  }

  /**
   * DELETE /:id
   * Response: { success, message, data: null }
   * ⚠️ متاح للمتقدم/المشرف/المدير (لا يمكن حذف طلب مقدّم أو فيه تظلم)
   */
  deleteApplication(id: string): Observable<SimpleResponse> {
    return this.http.delete<SimpleResponse>(`${this.BASE}/${id}`);
  }

  /* ============================================================
     Queries
     ============================================================ */

  /**
   * GET /:id
   * Response: { success, data: SuperiorityApplication }
   * ⚠️ متاح لأي مستخدم مسجّل (الباك يفحص الملكية/التعيين)
   */
  getApplication(id: string): Observable<SuperiorityApplication> {
    return this.http
      .get<SuperiorityApiResponse<SuperiorityApplication>>(`${this.BASE}/${id}`)
      .pipe(map((res) => res.data));
  }

  /**
   * GET /all
   * Response: { success, data: SuperiorityApplication[] }
   * ⚠️ متاح فقط للمدير/رئيس اللجنة
   */
  getAllApplications(): Observable<SuperiorityApplication[]> {
    return this.http
      .get<SuperiorityApiResponse<SuperiorityApplication[]>>(`${this.BASE}/all`)
      .pipe(map((res) => res.data || []));
  }

  /**
   * GET /user/:userId
   * Response: { success, data: SuperiorityApplication[] }
   * ⚠️ متاح للمدير/رئيس اللجنة/المتقدم/المحكّم
   */
  getApplicationsByUserId(userId: string): Observable<SuperiorityApplication[]> {
    return this.http
      .get<SuperiorityApiResponse<SuperiorityApplication[]>>(
        `${this.BASE}/user/${userId}`,
      )
      .pipe(map((res) => res.data || []));
  }

  /**
   * GET /judge
   * Response: { success, data: SuperiorityApplication[] }
   * ⚠️ متاح فقط للمحكّم (الطلبات المسندة إليه)
   */
  getApplicationsByJudge(): Observable<SuperiorityApplication[]> {
    return this.http
      .get<SuperiorityApiResponse<SuperiorityApplication[]>>(
        `${this.BASE}/judge`,
      )
      .pipe(map((res) => res.data || []));
  }

  /* ============================================================
     Status Actions
     ============================================================ */

  /**
   * PATCH /:id/status
   * Body: { status, reason? }
   * Response: { success, data: SuperiorityApplication }
   * ⚠️ متاح للمدير/رئيس اللجنة/المحكّم
   */
  updateApplicationStatus(
    params: SuperiorityStatusParams,
  ): Observable<SuperiorityApplication> {
    return this.http
      .patch<SuperiorityApiResponse<SuperiorityApplication>>(
        `${this.BASE}/${params.applicationId}/status`,
        { status: params.status, reason: params.reason },
      )
      .pipe(map((res) => res.data));
  }

  /**
   * PATCH /:id/judges
   * Body: { judgeIds: string[] } (أقصى حد 3 محكمين، غير مكرر)
   * Response: { success, data: SuperiorityApplication }
   * ⚠️ متاح فقط للمدير/رئيس اللجنة
   */
  assignJudgers(
    params: SuperiorityAssignJudgersParams,
  ): Observable<SuperiorityApplication> {
    return this.http
      .patch<SuperiorityApiResponse<SuperiorityApplication>>(
        `${this.BASE}/${params.applicationId}/judges`,
        { judgeIds: params.judgeIds },
      )
      .pipe(map((res) => res.data));
  }

  /* ============================================================
     Research Entry Actions
     ============================================================ */

  /**
   * DELETE /:id/researches/:research_id
   * Response: { success, message, data: SuperiorityApplication }
   * ⚠️ حذف بحث من طلب التفوق
   */
  deleteResearchEntry(
    applicationId: string,
    researchId: string,
  ): Observable<SuperiorityDeleteResponse> {
    return this.http.delete<SuperiorityDeleteResponse>(
      `${this.BASE}/${applicationId}/researches/${researchId}`,
    );
  }

  /**
   * PATCH /:id/researches/:research_id/status
   * Body: { status, reason? } (status: pending | approved | rejected)
   * Response: { success, data: SuperiorityApplication }
   * ⚠️ تحديث حالة بحث داخل طلب التفوق
   */
  updateResearchEntryStatus(
    params: SuperiorityResearchStatusParams,
  ): Observable<SuperiorityApplication> {
    return this.http
      .patch<SuperiorityApiResponse<SuperiorityApplication>>(
        `${this.BASE}/${params.applicationId}/researches/${params.researchId}/status`,
        { status: params.status, reason: params.reason },
      )
      .pipe(map((res) => res.data));
  }
}
