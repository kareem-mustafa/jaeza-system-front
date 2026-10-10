// services/reports.service.ts

import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';

import { environment } from '../../environments/environment';

import {
  ReportResponse,
  ReportsResponse,
  DeleteReportResponse,
} from '../models/reports';

/* ============================================================
   Query Params (للـ Pagination — اختياري حاليًا)
============================================================ */

export interface ReportsQueryParams {
  /** رقم الصفحة (default: 1) — ⚠️ الباك الحالي مش بيستخدمه */
  page?: number;
  /** عدد النتائج في الصفحة — ⚠️ الباك الحالي مش بيستخدمه */
  limit?: number;
}

@Injectable({
  providedIn: 'root',
})
export class ReportsService {

  private http = inject(HttpClient);

  /**
   * Base URL — مطابق لـ routes الباك
   * app.use("/api/reports", require("./routes/global/reports"));
   */
  private readonly baseUrl = `${environment.apiUrl}/reports`;

  constructor() {}

  /* ============================================================
     Queries
  ============================================================ */

  /**
   * ✅ GET /reports
   * كل التقارير (admin/supervisor: كل التقارير — applicant: تقاريره — judge: تقارير تطبيقاته)
   */
  getAllReports(
    params?: ReportsQueryParams
  ): Observable<ReportsResponse> {
    return this.http.get<ReportsResponse>(this.baseUrl, {
      params: this.buildParams(params),
    });
  }

  /**
   * ✅ GET /reports/:id
   * تقرير واحد بالمعرّف
   */
  getReportById(id: string): Observable<ReportResponse> {
    return this.http.get<ReportResponse>(`${this.baseUrl}/${id}`);
  }

  /**
   * ✅ GET /reports/judge/:judgeId
   * كل التقارير المرتبطة بتطبيقات محكّم معيّن
   */
  getReportsByJudge(
    judgeId: string,
    params?: ReportsQueryParams
  ): Observable<ReportsResponse> {
    return this.http.get<ReportsResponse>(
      `${this.baseUrl}/judge/${judgeId}`,
      { params: this.buildParams(params) }
    );
  }

  /**
   * ✅ GET /reports/user/:userId
   * كل تقارير متقدم معيّن
   */
  getReportsByUser(
    userId: string,
    params?: ReportsQueryParams
  ): Observable<ReportsResponse> {
    return this.http.get<ReportsResponse>(
      `${this.baseUrl}/user/${userId}`,
      { params: this.buildParams(params) }
    );
  }

  /**
   * ✅ GET /reports/application/:applicationId
   * كل التقارير المرتبطة بطلب معيّن
   *
   * ⚠️ موجود في الباك (routes) — كان ناقص في الفرونت
   */
  getReportsByApplication(
    applicationId: string,
    params?: ReportsQueryParams
  ): Observable<ReportsResponse> {
    return this.http.get<ReportsResponse>(
      `${this.baseUrl}/application/${applicationId}`,
      { params: this.buildParams(params) }
    );
  }

  /**
   * ✅ GET /reports/award/:awardId
   * كل التقارير المرتبطة بجائزة معيّنة
   */
  getReportsByAward(
    awardId: string,
    params?: ReportsQueryParams
  ): Observable<ReportsResponse> {
    return this.http.get<ReportsResponse>(
      `${this.baseUrl}/award/${awardId}`,
      { params: this.buildParams(params) }
    );
  }

  /* ============================================================
     Mutations
  ============================================================ */

  /**
   * ✅ POST /reports/application/:applicationId
   * رفع التقرير الموقّع (PDF) للطلب بعد الإمضاء.
   *
   * ⚠️ محمي بـ allowRoles("admin", "supervisor", "judge") في الباك
   *    (المحكّم لازم يكون مسند على الطلب).
   * ⚠️ الباك بيرفض الرفع لو التقرير الأساسي (generated) لسه ما اتولّدش — 409
   *    "يجب توليد التقرير قبل رفع النسخة الموقّعة".
   *
   * الباك بيرجع:
   *   { success: true, message: "تم رفع التقرير الموقّع بنجاح", data: Report }
   */
  uploadSignedReport(
    applicationId: string,
    file: File
  ): Observable<ReportResponse> {
    const formData = new FormData();
    formData.append('file', file, file.name);

    return this.http.post<ReportResponse>(
      `${this.baseUrl}/application/${applicationId}`,
      formData
    );
  }

  /**
   * ✅ DELETE /reports/:id
   * حذف تقرير بالمعرّف (admin / supervisor فقط)
   *
   * ⚠️ محمي بـ allowRoles("admin", "supervisor") في الباك
   *
   * الباك بيرجع:
   *   { success: true, message: "تم حذف التقرير بنجاح", fileDeleted: boolean }
   */
  deleteReportById(id: string): Observable<DeleteReportResponse> {
    return this.http.delete<DeleteReportResponse>(`${this.baseUrl}/${id}`);
  }

  /* ============================================================
     Helpers — Private
  ============================================================ */

  /**
   * ✅ بناء HttpParams من ReportsQueryParams
   * ⚠️ الباك الحالي مش بيقرأ page/limit — بس سايبينهم للتوافق المستقبلي
   */
  private buildParams(params?: ReportsQueryParams): HttpParams {
    let httpParams = new HttpParams();

    if (params?.page != null) {
      httpParams = httpParams.set('page', String(params.page));
    }
    if (params?.limit != null) {
      httpParams = httpParams.set('limit', String(params.limit));
    }

    return httpParams;
  }
}
