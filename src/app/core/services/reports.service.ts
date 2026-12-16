// services/reports.service.ts

import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';

import { environment } from '../../environments/environment';
import { SessionListCache } from '../utils/session-list-cache';

import {
  ReportResponse,
  ReportsResponse,
  DeleteReportResponse,
} from '../models/reports';

/* ============================================================
   Query Params (للـ Pagination — اختياري حاليًا)
============================================================ */

export interface ReportsQueryParams {
  /** رقم الصفحة (default: 1) — يقرأه الباك إلزاميًا ضمن الحدود المسموحة */
  page?: number;
  /** عدد النتائج في الصفحة (يقرأه الباك ضمن الحدود المسموحة) */
  limit?: number;
  /**
   * نطاق الرؤية للمحكّم في الباك:
   *  - 'assigned' (افتراضي) — تقارير الطلبات المسندة إليه: ما أنشأه/رفعه هو + تقارير supervisor/admin عليها
   *  - 'mine' — «تقاريري»: طلباته كمقدّم والتقرير النهائي الموقّع من supervisor/admin عليها فقط
   */
  scope?: 'assigned' | 'mine';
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

  /** قوائم/تفاصيل التقارير مكاشفة بمفتاح المسار والباراميترز — تُبطل عند رفع/حذف تقرير. */
  private readonly reportsCache = new SessionListCache();

  constructor() {}

  private cacheKey(method: string, id: string, params?: ReportsQueryParams): string {
    return `${method}:${id}:${params?.page ?? ''}:${params?.limit ?? ''}:${params?.scope ?? ''}`;
  }

  /* ============================================================
     Queries
  ============================================================ */

  /**
   * ✅ GET /reports
   * كل التقارير (admin/supervisor: كل التقارير — applicant: تقاريره النهائية كمقدّم —
   * judge: حسب scope — 'assigned' تقارير طلباته المسندة (منشآته + تقارير supervisor/admin عليها)،
   * 'mine' تقاريره كمقدّم (الموقّع النهائي من supervisor/admin عليها فقط))
   */
  getAllReports(
    params?: ReportsQueryParams
  ): Observable<ReportsResponse> {
    return this.reportsCache.get(this.cacheKey('all', '', params), () =>
      this.http.get<ReportsResponse>(this.baseUrl, {
        params: this.buildParams(params),
      }),
    );
  }

  /**
   * ✅ GET /reports/:id
   * تقرير واحد بالمعرّف
   */
  getReportById(id: string): Observable<ReportResponse> {
    return this.reportsCache.get(this.cacheKey('byId', id), () =>
      this.http.get<ReportResponse>(`${this.baseUrl}/${id}`),
    );
  }

  /**
   * ✅ GET /reports/judge/:judgeId
   * كل التقارير المرتبطة بتطبيقات محكّم معيّن
   */
  getReportsByJudge(
    judgeId: string,
    params?: ReportsQueryParams
  ): Observable<ReportsResponse> {
    return this.reportsCache.get(this.cacheKey('byJudge', judgeId, params), () =>
      this.http.get<ReportsResponse>(`${this.baseUrl}/judge/${judgeId}`, {
        params: this.buildParams(params),
      }),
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
    return this.reportsCache.get(this.cacheKey('byUser', userId, params), () =>
      this.http.get<ReportsResponse>(`${this.baseUrl}/user/${userId}`, {
        params: this.buildParams(params),
      }),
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
    return this.reportsCache.get(this.cacheKey('byApplication', applicationId, params), () =>
      this.http.get<ReportsResponse>(`${this.baseUrl}/application/${applicationId}`, {
        params: this.buildParams(params),
      }),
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
    return this.reportsCache.get(this.cacheKey('byAward', awardId, params), () =>
      this.http.get<ReportsResponse>(`${this.baseUrl}/award/${awardId}`, {
        params: this.buildParams(params),
      }),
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
   *    (يجب أن يكون المحكّم مسندًا على الطلب).
   * ⚠️ يرفض الباك الرفع إذا لم يُولَّد التقرير الأساسي (generated) بعد — 409
   *    "يجب توليد التقرير قبل رفع النسخة الموقّعة".
   *
   * الباك يُرجِع:
   *   { success: true, message: "تم رفع التقرير الموقّع بنجاح", data: Report }
   */
  uploadSignedReport(
    applicationId: string,
    file: File
  ): Observable<ReportResponse> {
    const formData = new FormData();
    formData.append('file', file, file.name);

    return this.http
      .post<ReportResponse>(`${this.baseUrl}/application/${applicationId}`, formData)
      .pipe(this.reportsCache.tapInvalidate());
  }

  /**
   * ✅ DELETE /reports/:id
   * حذف تقرير بالمعرّف (admin / supervisor فقط)
   *
   * ⚠️ محمي بـ allowRoles("admin", "supervisor") في الباك
   *
   * الباك يعيد:
   *   { success: true, message: "تم حذف التقرير بنجاح", fileDeleted: boolean }
   */
  deleteReportById(id: string): Observable<DeleteReportResponse> {
    return this.http
      .delete<DeleteReportResponse>(`${this.baseUrl}/${id}`)
      .pipe(this.reportsCache.tapInvalidate());
  }

  /* ============================================================
     Helpers — Private
  ============================================================ */

  /**
   * ✅ بناء HttpParams من ReportsQueryParams
   * الباك يقرأ page/limit ويتحقق من صحة قيميهما ويطبّق حدًا أقصى للنتائج
   */
  private buildParams(params?: ReportsQueryParams): HttpParams {
    let httpParams = new HttpParams();

    if (params?.page != null) {
      httpParams = httpParams.set('page', String(params.page));
    }
    if (params?.limit != null) {
      httpParams = httpParams.set('limit', String(params.limit));
    }
    if (params?.scope != null) {
      httpParams = httpParams.set('scope', params.scope);
    }

    return httpParams;
  }
}
