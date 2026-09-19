// services/reports.service.ts

import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';

import { environment } from '../../environments/environment';

import {
  ReportResponse,
  ReportsResponse,
} from '../models/reports';

/* ============================================================
   Query Params (للـ Pagination)
============================================================ */

export interface ReportsQueryParams {
  /** رقم الصفحة (default: 1) */
  page?: number;
  /** عدد النتائج في الصفحة (default: 20، max: 100) */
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
   * ✅ GET /reports/journal/:journalId
   * كل التقارير المرتبطة ببحث (journal entry) معيّن
   */
  getReportsByJournal(
    journalId: string,
    params?: ReportsQueryParams
  ): Observable<ReportsResponse> {
    return this.http.get<ReportsResponse>(
      `${this.baseUrl}/journal/${journalId}`,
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
     Helpers — Private
  ============================================================ */

  /**
   * ✅ بناء HttpParams من ReportsQueryParams
   * الباك بيقرأ `page` و `limit` من req.query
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
