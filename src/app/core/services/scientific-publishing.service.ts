import { Injectable } from "@angular/core";
import { HttpClient, HttpParams } from "@angular/common/http";
import { Observable, map } from "rxjs";
import { environment } from "../../environments/environment";

import {
  Application,
  NewFilesMap,
  RemovedAttachmentsMap,
  GeneralAttachments,
  buildApplicationFormData,
  normalizeApplication,
} from "../models/scientificPublishingFiles";
export type JournalEntryStatus = "pending" | "approved" | "rejected";
interface ApiResponse<T> {
  success: boolean;
  data: T;
  message?: string;
}

@Injectable({
  providedIn: "root",
})
export class ScientificPublishingService {
  private readonly BASE = `${environment.apiUrl}/scientific-publishing/applications`;

  constructor(private http: HttpClient) {}

  /* ============================================================
     CRUD
  ============================================================ */
  createApplication(params: {
    application: Application;
    newFiles?: NewFilesMap;
    generalFiles?: Partial<Record<keyof GeneralAttachments, File | null>>;
  }): Observable<Application> {
    const fd = buildApplicationFormData({
      application: params.application,
      newFiles: params.newFiles,
      generalFiles: params.generalFiles,
    });
    return this.http
      .post<ApiResponse<any>>(this.BASE, fd)
      .pipe(map((res) => normalizeApplication(res.data)));
  }

  updateApplication(params: {
    id: string;
    application: Application;
    newFiles?: NewFilesMap;
    generalFiles?: Partial<Record<keyof GeneralAttachments, File | null>>;
    removedAttachments?: RemovedAttachmentsMap;
  }): Observable<Application> {
    const fd = buildApplicationFormData({
      application: params.application,
      newFiles: params.newFiles,
      generalFiles: params.generalFiles,
      removedAttachments: params.removedAttachments,
    });
    return this.http
      .put<ApiResponse<any>>(`${this.BASE}/${params.id}`, fd)
      .pipe(map((res) => normalizeApplication(res.data)));
  }

  deleteApplication(
    id: string
  ): Observable<{ success: boolean; message?: string }> {
    return this.http.delete<{ success: boolean; message?: string }>(
      `${this.BASE}/${id}`
    );
  }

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
  getApplication(id: string): Observable<Application> {
    return this.http
      .get<ApiResponse<any>>(`${this.BASE}/${id}`)
      .pipe(map((res) => normalizeApplication(res.data)));
  }

  getAllApplications(): Observable<Application[]> {
    return this.http.get<ApiResponse<any[]>>(`${this.BASE}/all`).pipe(
      map((res) => (res.data || []).map(normalizeApplication))
    );
  }

  /**
   * ✅ تحميل الطلبات الموكلة للمحكم
   * @param prizeId - (اختياري) لفلترة الطلبات حسب جائزة معينة
   */
  getJudgeApplications(prizeId?: string): Observable<Application[]> {
    let params = new HttpParams();
    if (prizeId) {
      params = params.set("prizeId", prizeId);
    }

    return this.http
      .get<ApiResponse<any[]>>(`${this.BASE}/judge`, { params })
      .pipe(map((res) => (res.data || []).map(normalizeApplication)));
  }

  getApplicationsByUserId(userId: string): Observable<Application[]> {
    return this.http
      .get<ApiResponse<any[]>>(`${this.BASE}/user/${userId}`)
      .pipe(map((res) => (res.data || []).map(normalizeApplication)));
  }

  /* ============================================================
     Status Actions
  ============================================================ */
  assignJudgers(params: {
    applicationId: string;
    judgeIds: string[];
  }): Observable<Application> {
    return this.http
      .patch<ApiResponse<any>>(`${this.BASE}/${params.applicationId}/judges`, {
        judgeIds: params.judgeIds,
      })
      .pipe(map((res) => normalizeApplication(res.data)));
  }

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

/**
 * توليد تقرير PDF لطلب معين
 * GET /api/scientificPublishing/applications/:id/report
 */
generateApplicationReportPDF(applicationId: string): Observable<Blob> {
  return this.http.get(
    `${this.BASE}/applications/${applicationId}/report`,
    { responseType: 'blob' }
  );
}
}
