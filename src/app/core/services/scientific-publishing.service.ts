import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { environment } from '../../environments/environment';

import {
  Application,
  NewFilesMap,
  RemovedAttachmentsMap,
  buildApplicationFormData,
  normalizeApplication,
} from '../models/scientificPublishingFiles';
import { unwrap, unwrapList } from '../utils/api-response';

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

/** نتيجة حفظ الطلب: الطلب نفسه + رسالة الـbackend الأصلية (إن أعادها). */
export interface ApplicationResult {
  application: Application;
  message?: string;
}

@Injectable({
  providedIn: 'root',
})
export class ScientificPublishingService {
  /**
   * ⚠️ مهم: تأكد أن هذا المسار مطابق للـ Backend mount path في app.js
   * الأمثلة المحتملة:
   *   - /api/scientific-publishing/applications
   *   - /api/scientificPublishing/applications
   *
   * إذا كان المسار خاطئًا، فستعيد كل الطلبات 404
   */
  private readonly BASE = `${environment.apiUrl}/scientific-publishing/applications`;

  constructor(private http: HttpClient) {}

  /* ============================================================
     CRUD
  ============================================================ */

  /**
   * POST /
   * Body: multipart/form-data
   * Response: { success, data: Application }
   * ⚠️ متاح لـ applicant/judge
   *
   * ملاحظة: الحالة (draft / pending) تُبعث داخل الـ FormData
   */
  createApplication(params: {
    application: Application;
    newFiles?: NewFilesMap;
  }): Observable<ApplicationResult> {
    const fd = buildApplicationFormData({
      application: params.application,
      newFiles: params.newFiles,
    });

    return this.http.post<ApiResponse<any>>(this.BASE, fd).pipe(
      map((res) => ({
        application: normalizeApplication(unwrap(res, 'بيانات الطلب')),
        message: res.message,
      })),
    );
  }

  /**
   * PUT /:id
   * Body: multipart/form-data
   * Response: { success, data: Application }
   * ⚠️ متاح لـ applicant/judge
   *
   * ملاحظة: يرفض الباك draft بعد pending
   */
  updateApplication(params: {
    id: string;
    application: Application;
    newFiles?: NewFilesMap;
    removedAttachments?: RemovedAttachmentsMap;
  }): Observable<ApplicationResult> {
    const fd = buildApplicationFormData({
      application: params.application,
      newFiles: params.newFiles,
      removedAttachments: params.removedAttachments,
    });

    return this.http
      .put<ApiResponse<any>>(`${this.BASE}/${params.id}`, fd)
      .pipe(
        map((res) => ({
          application: normalizeApplication(unwrap(res, 'بيانات الطلب')),
          message: res.message,
        })),
      );
  }

  /**
   * DELETE /:id
   * Response: { success, message }
   * ⚠️ متاح لـ applicant/judge/admin/supervisor
   */
  deleteApplication(id: string): Observable<SimpleResponse> {
    return this.http.delete<SimpleResponse>(`${this.BASE}/${id}`);
  }

  /**
   * DELETE /:id/journals/:journal_id
   * Response: { success, message, data: Application }
   * متاح لـ applicant/judge/admin/supervisor
   */
  deleteJournalEntry(params: {
    applicationId: string;
    journal_id: string;
  }): Observable<Application> {
    return this.http
      .delete<
        ApiResponse<any>
      >(`${this.BASE}/${params.applicationId}/journals/${params.journal_id}`)
      .pipe(map((res) => normalizeApplication(unwrap(res, 'بيانات الطلب'))));
  }

  /* ============================================================
     Queries
  ============================================================ */

  /**
   * GET /:id
   * Response: { success, data: Application }
   * ⚠️ متاح لأي مستخدم مسجّل
   *
   * ملاحظة: يرفض الباك عرض draft لغير المالك
   *         - applicant: يجب أن يكون owner
   *         - judge: يجب أن يكون معيّنًا
   */
  getApplication(id: string): Observable<Application> {
    return this.http
      .get<ApiResponse<any>>(`${this.BASE}/${id}`)
      .pipe(map((res) => normalizeApplication(unwrap(res, 'بيانات الطلب'))));
  }

  /**
   * GET /all
   * Response: { success, data: Application[] }
   * ⚠️ متاح فقط لـ admin/supervisor
   * يعيد الباك كل الطلبات ما عدا draft
   */
  getAllApplications(): Observable<Application[]> {
    return this.http
      .get<ApiResponse<any[]>>(`${this.BASE}/all`)
      .pipe(map((res) => unwrapList(res, 'قائمة الطلبات').map(normalizeApplication)));
  }

  /**
   * GET /judge
   * Response: { success, data: Application[] }
   * ⚠️ متاح فقط لـ judge
   * الباك يعيد الطلبات المعيَّن عليها لـالمحكم
   */
  getJudgeApplications(): Observable<Application[]> {
    return this.http
      .get<ApiResponse<any[]>>(`${this.BASE}/judge`)
      .pipe(map((res) => unwrapList(res, 'قائمة الطلبات').map(normalizeApplication)));
  }

  /**
   * GET /user/:userId
   * Response: { success, data: Application[] }
   * ⚠️ متاح لـ admin/supervisor/applicant/judge
   *
   * ⚠️ ثغرة أمنية في الباك:
   *    أي مستخدم يستطيع رؤية طلبات أي مستخدم آخر
   *    (بشرط ألا تكون draft)
   *    يُفضّل إصلاح الباك للتحقق من الدور
   */
  getApplicationsByUserId(userId: string): Observable<Application[]> {
    return this.http
      .get<ApiResponse<any[]>>(`${this.BASE}/user/${userId}`)
      .pipe(map((res) => unwrapList(res, 'قائمة الطلبات').map(normalizeApplication)));
  }

  /**
   * GET /grievance/list
   * Response: { success, data: Application[] }
   * ⚠️ متاح لـ applicant/judge/admin/supervisor
   * الباك يعيد الطلبات التي حالتها grievance حسب الدور:
   *    - applicant: ملفه فقط
   *    - judge: الطلبات المسندة إليه
   *    - admin/supervisor: الكل
   */
  listGrievanceApplications(scope?: string): Observable<Application[]> {
    return this.http
      .get<ApiResponse<any[]>>(`${this.BASE}/grievance/list`, {
        params: scope ? { scope } : {},
      })
      .pipe(map((res) => unwrapList(res, 'قائمة الطلبات').map(normalizeApplication)));
  }

  /* ============================================================
     Status Actions
  ============================================================ */

  /**
   * PATCH /:id/judges
   * Body: { judgeIds: string[] }
   * Response: { success, data: Application }
   * ⚠️ متاح فقط لـ admin/supervisor
   *
   * ⚠️ لا يتحقق الباك أن الـ judgeIds من نوع judge
   *    يُفضّل إصلاح الباك
   */
  assignJudgers(params: {
    applicationId: string;
    judgeIds: string[];
  }): Observable<ApplicationResult> {
    return this.http
      .patch<
        ApiResponse<any>
      >(`${this.BASE}/${params.applicationId}/judges`, { judgeIds: params.judgeIds })
      .pipe(
        map((res) => ({
          application: normalizeApplication(unwrap(res, 'بيانات الطلب')),
          message: res.message,
        })),
      );
  }

  /**
   * PATCH /:id/journals/:journal_id/status
   * Body: { status, reason? }
   * Response: { success, data: Application }
   * ⚠️ متاح لـ judge/admin/supervisor
   *
   * ملاحظة: يستخدم الباك parseFormDataBody
   * فإذا ابعث JSON عادي، يجب أن يقبل الـ middleware
   */
  updateJournalEntryStatus(params: {
    applicationId: string;
    journal_id: string;
    status: string;
    reason?: string;
  }): Observable<Application> {
    return this.http
      .patch<
        ApiResponse<any>
      >(`${this.BASE}/${params.applicationId}/journals/${params.journal_id}/status`, { status: params.status, reason: params.reason })
      .pipe(map((res) => normalizeApplication(unwrap(res, 'بيانات الطلب'))));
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
      .patch<
        ApiResponse<any>
      >(`${this.BASE}/${params.applicationId}/status`, { status: params.status, reason: params.reason })
      .pipe(map((res) => normalizeApplication(unwrap(res, 'بيانات الطلب'))));
  }

  /**
   * PATCH /:id/grievance
   * Body: { reason: string }  (إلزامي، 10-1000 حرف)
   * Response: { success, data: Application }
   * ⚠️ متاح لـ applicant (مالك الطلب) / admin / supervisor
   * شروط الباك: من evaluated فقط + فترة تظلم الجائزة مفتوحة
   *              + وجود تقييم مرفوض واحد على الأقل
   */
  submitGrievance(
    applicationId: string,
    reason: string
  ): Observable<Application> {
    return this.http
      .patch<ApiResponse<any>>(`${this.BASE}/${applicationId}/grievance`, {
        reason,
      })
      .pipe(map((res) => normalizeApplication(unwrap(res, 'بيانات الطلب'))));
  }

  /* ============================================================
     PDF Report
  ============================================================ */

  /**
   * GET /:applicationId/report
   * Response: PDF binary (Blob)
   * ⚠️ متاح لـ admin/supervisor/judge
   */
  generateApplicationReportPDF(applicationId: string): Observable<Blob> {
    return this.http.get(`${this.BASE}/${applicationId}/report`, {
      responseType: 'blob',
    });
  }
}
