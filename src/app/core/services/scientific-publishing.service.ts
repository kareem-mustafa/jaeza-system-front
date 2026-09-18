import { Injectable } from "@angular/core";
import { HttpClient } from "@angular/common/http";
import { Observable, map } from "rxjs";
import { environment } from "../../environments/environment";

import {
  Application,
  NewFilesMap,
  RemovedAttachmentsMap,
  buildApplicationFormData,
  normalizeApplication,
} from "../models/scientificPublishingFiles";

/* ---------------------- ApiResponse Wrapper ---------------------- */

interface ApiResponse<T> {
  success: boolean;
  data: T;
  message?: string;
}

interface SimpleResponse {
  success: boolean;
  message: string;
}

@Injectable({
  providedIn: "root",
})
export class ScientificPublishingService {

  /**
   * ⚠️ تأكد إن المسار ده مطابق للـ Backend
   * (راجع app.js عشان تعرف الـ base path)
   * المفروض يكون: /api/scientific-publishing/applications
   * أو: /api/scientificPublishing/applications
   */
  private readonly BASE =
    `${environment.apiUrl}/scientific-publishing/applications`;

  constructor(private http: HttpClient) {}

  /* ============================================================
     CRUD
  ============================================================ */

  /**
   * POST /
   * Body: multipart/form-data
   * Response: { success, data: Application }
   */
  createApplication(params: {
    application: Application;
    newFiles?: NewFilesMap;
  }): Observable<Application> {
    const fd = buildApplicationFormData({
      application: params.application,
      newFiles: params.newFiles,
    });

    return this.http
      .post<ApiResponse<any>>(this.BASE, fd)
      .pipe(map((res) => normalizeApplication(res.data)));
  }

  /**
   * PUT /:id
   * Body: multipart/form-data
   * Response: { success, data: Application }
   */
  updateApplication(params: {
    id: string;
    application: Application;
    newFiles?: NewFilesMap;
    removedAttachments?: RemovedAttachmentsMap;
  }): Observable<Application> {
    const fd = buildApplicationFormData({
      application: params.application,
      newFiles: params.newFiles,
      removedAttachments: params.removedAttachments,
    });

    return this.http
      .put<ApiResponse<any>>(`${this.BASE}/${params.id}`, fd)
      .pipe(map((res) => normalizeApplication(res.data)));
  }

  /**
   * DELETE /:id
   * Response: { success, message }
   */
  deleteApplication(id: string): Observable<SimpleResponse> {
    return this.http.delete<SimpleResponse>(`${this.BASE}/${id}`);
  }

  /**
   * DELETE /:id/journals/:journalId
   * Response: { success, message, data: Application }
   */
  deleteJournalEntry(params: {
    applicationId: string;
    journalId: string;
  }): Observable<Application> {
    return this.http
      .delete<ApiResponse<any>>(
        `${this.BASE}/${params.applicationId}/journals/${params.journalId}`
      )
      .pipe(map((res) => normalizeApplication(res.data)));
  }

  /* ============================================================
     Queries
  ============================================================ */

  /**
   * GET /:id
   * Response: { success, data: Application }
   */
  getApplication(id: string): Observable<Application> {
    return this.http
      .get<ApiResponse<any>>(`${this.BASE}/${id}`)
      .pipe(map((res) => normalizeApplication(res.data)));
  }

  /**
   * GET /all
   * Response: { success, data: Application[] }
   * ⚠️ متاح فقط لـ admin/supervisor
   */
  getAllApplications(): Observable<Application[]> {
    return this.http
      .get<ApiResponse<any[]>>(`${this.BASE}/all`)
      .pipe(map((res) => (res.data || []).map(normalizeApplication)));
  }

  /**
   * GET /judge
   * Response: { success, data: Application[] }
   * ⚠️ متاح فقط لـ judge
   *
   * ملاحظة: الباك ما بيدعمش prizeId كـ filter
   * (لو محتاجه، لازم تعديل في الباك)
   */
  getJudgeApplications(): Observable<Application[]> {
    return this.http
      .get<ApiResponse<any[]>>(`${this.BASE}/judge`)
      .pipe(map((res) => (res.data || []).map(normalizeApplication)));
  }

  /**
   * GET /user/:userId
   * Response: { success, data: Application[] }
   */
  getApplicationsByUserId(userId: string): Observable<Application[]> {
    return this.http
      .get<ApiResponse<any[]>>(`${this.BASE}/user/${userId}`)
      .pipe(map((res) => (res.data || []).map(normalizeApplication)));
  }

  /* ============================================================
     Status Actions
  ============================================================ */

  /**
   * PATCH /:id/judges
   * Body: { judgeIds: string[] }
   * Response: { success, data: Application }
   * ⚠️ متاح فقط لـ admin/supervisor
   */
  assignJudgers(params: {
    applicationId: string;
    judgeIds: string[];
  }): Observable<Application> {
    return this.http
      .patch<ApiResponse<any>>(
        `${this.BASE}/${params.applicationId}/judges`,
        { judgeIds: params.judgeIds }
      )
      .pipe(map((res) => normalizeApplication(res.data)));
  }

  /**
   * PATCH /:id/journals/:journalId/status
   * Body: { status, reason? }
   * Response: { success, data: Application }
   * ⚠️ متاح لـ judge/admin/supervisor
   */
  updateJournalEntryStatus(params: {
    applicationId: string;
    journalId: string;
    status: string;
    reason?: string;
  }): Observable<Application> {
    return this.http
      .patch<ApiResponse<any>>(
        `${this.BASE}/${params.applicationId}/journals/${params.journalId}/status`,
        { status: params.status, reason: params.reason }
      )
      .pipe(map((res) => normalizeApplication(res.data)));
  }

  /**
   * PATCH /:id/status
   * Body: { status, reason? }
   * Response: { success, data: Application }
   * ⚠️ متاح لـ admin/judge/supervisor
   */
  updateApplicationStatus(params: {
    applicationId: string;
    status: string;
    reason?: string;
  }): Observable<Application> {
    return this.http
      .patch<ApiResponse<any>>(
        `${this.BASE}/${params.applicationId}/status`,
        { status: params.status, reason: params.reason }
      )
      .pipe(map((res) => normalizeApplication(res.data)));
  }

  /* ============================================================
     PDF Report
  ============================================================ */

  /**
   * GET /:applicationId/report
   * Response: PDF binary (Blob)
   * ⚠️ متاح لـ admin/supervisor/judge
   *
   * ✅ تم إصلاح الـ URL (كان فيه /applications مكررة)
   */
  generateApplicationReportPDF(
    applicationId: string
  ): Observable<Blob> {
    return this.http.get(
      `${this.BASE}/${applicationId}/report`,
      { responseType: "blob" }
    );
  }
}
