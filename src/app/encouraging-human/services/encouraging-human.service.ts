import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, of, throwError, map } from 'rxjs';
import { catchError } from 'rxjs/operators';

import { environment } from '../../environments/environment';

import {
  HumanEncouragingApplication,
  HumanApiResponse,
  HumanDeleteResponse,
  HumanAssignJudgersParams,
  HumanStatusParams,
  HumanCreateParams,
  HumanUpdateParams,
  HumanEvaluation,
  HumanEvaluationSummary,
  HumanEvaluationsResponse,
  HumanEvaluationInput,
  HumanMyEvaluation,
} from '../models/encouraging-human.models';

interface SimpleResponse {
  success: boolean;
  message: string;
}

/**
 * ✅ HumanEncouragingService — قطاع العلوم الإنسانية والتربوية والتجارية
 * المسار الأساسي: /encouraging/human/applications
 */
@Injectable({ providedIn: 'root' })
export class HumanEncouragingService {
  private readonly BASE = `${environment.apiUrl}/encouraging/human/applications`;

  constructor(private http: HttpClient) {}

  /* ============================================================
     CRUD
     ============================================================ */

  createApplication(params: HumanCreateParams): Observable<HumanEncouragingApplication> {
    return this.http
      .post<HumanApiResponse<HumanEncouragingApplication>>(this.BASE, params.formData)
      .pipe(map((res) => res.data));
  }

  updateApplication(params: HumanUpdateParams): Observable<HumanEncouragingApplication> {
    return this.http
      .put<HumanApiResponse<HumanEncouragingApplication>>(
        `${this.BASE}/${params.id}`,
        params.formData,
      )
      .pipe(map((res) => res.data));
  }

  deleteApplication(id: string): Observable<SimpleResponse> {
    return this.http.delete<SimpleResponse>(`${this.BASE}/${id}`);
  }

  /* ============================================================
     Queries
     ============================================================ */

  getApplication(id: string): Observable<HumanEncouragingApplication> {
    return this.http
      .get<HumanApiResponse<HumanEncouragingApplication>>(`${this.BASE}/${id}`)
      .pipe(map((res) => res.data));
  }

  getAllApplications(): Observable<HumanEncouragingApplication[]> {
    return this.http
      .get<HumanApiResponse<HumanEncouragingApplication[]>>(`${this.BASE}/all`)
      .pipe(map((res) => res.data || []));
  }

  getApplicationsByUserId(userId: string): Observable<HumanEncouragingApplication[]> {
    return this.http
      .get<HumanApiResponse<HumanEncouragingApplication[]>>(
        `${this.BASE}/user/${userId}`,
      )
      .pipe(map((res) => res.data || []));
  }

  getApplicationsByJudge(): Observable<HumanEncouragingApplication[]> {
    return this.http
      .get<HumanApiResponse<HumanEncouragingApplication[]>>(
        `${this.BASE}/judge`,
      )
      .pipe(map((res) => res.data || []));
  }

  /* ============================================================
     Status Actions
     ============================================================ */

  updateApplicationStatus(
    params: HumanStatusParams,
  ): Observable<HumanEncouragingApplication> {
    const reason = params.reason?.trim();
    return this.http
      .patch<HumanApiResponse<HumanEncouragingApplication>>(
        `${this.BASE}/${params.applicationId}/status`,
        reason ? { status: params.status, reason } : { status: params.status },
      )
      .pipe(map((res) => res.data));
  }

  assignJudgers(
    params: HumanAssignJudgersParams,
  ): Observable<HumanEncouragingApplication> {
    // شبكة أمان أخيرة: الباك يرفض أي تكرار، فبنرسل قائمة نظيفة بلا تكرار
    // (الفحص الظاهر للمستخدم موجود أصلًا في مكوّنات التعيين).
    const seen = new Set<string>();
    const judgeIds = (params.judgeIds || []).filter((id) => {
      const key = String(id || '').trim().toLowerCase();
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    return this.http
      .patch<HumanApiResponse<HumanEncouragingApplication>>(
        `${this.BASE}/${params.applicationId}/judges`,
        { judgeIds },
      )
      .pipe(map((res) => res.data));
  }

  /* ============================================================
     Research Entry Actions
     ============================================================ */

  deleteResearchEntry(
    applicationId: string,
    researchId: string,
  ): Observable<HumanDeleteResponse> {
    return this.http.delete<HumanDeleteResponse>(
      `${this.BASE}/${applicationId}/researches/${researchId}`,
    );
  }

  /* ============================================================
     Evaluations
     ============================================================ */

  getEvaluations(
    applicationId: string,
  ): Observable<HumanEvaluationsResponse> {
    return this.http
      .get<HumanApiResponse<HumanEvaluationsResponse>>(
        `${this.BASE}/${applicationId}/evaluations`,
      )
      .pipe(
        map(
          (res) =>
            res.data || { evaluations: [], summary: {} as HumanEvaluationSummary },
        ),
      );
  }

  getEvaluationSummary(
    applicationId: string,
  ): Observable<HumanEvaluationSummary> {
    return this.http
      .get<HumanApiResponse<HumanEvaluationSummary>>(
        `${this.BASE}/${applicationId}/evaluations/summary`,
      )
      .pipe(map((res) => res.data as HumanEvaluationSummary));
  }

  updateEvaluationStatus(
    applicationId: string,
    evaluationId: string,
    statusOfJudgment: string,
  ): Observable<HumanEvaluation> {
    return this.http
      .patch<HumanApiResponse<HumanEvaluation>>(
        `${this.BASE}/${applicationId}/evaluations/${evaluationId}/status`,
        { statusOfJudgment },
      )
      .pipe(map((res) => res.data));
  }

  deleteEvaluation(
    applicationId: string,
    evaluationId: string,
  ): Observable<SimpleResponse> {
    return this.http.delete<SimpleResponse>(
      `${this.BASE}/${applicationId}/evaluations/${evaluationId}`,
    );
  }

  /* ============================================================
     بدء / إنهاء التحكيم
     ============================================================ */

  startJudging(applicationId: string): Observable<HumanEncouragingApplication> {
    return this.http
      .patch<HumanApiResponse<HumanEncouragingApplication>>(
        `${this.BASE}/${applicationId}/judges/me/start`,
        {},
      )
      .pipe(map((res) => res.data));
  }

  finishJudging(applicationId: string): Observable<HumanEncouragingApplication> {
    return this.http
      .patch<HumanApiResponse<HumanEncouragingApplication>>(
        `${this.BASE}/${applicationId}/judges/me/finish`,
        {},
      )
      .pipe(map((res) => res.data));
  }

  /* ============================================================
     تقرير التقييم (PDF)
     ============================================================ */

  getJudgeEvaluationPdf(applicationId: string): Observable<Blob> {
    return this.http.get(`${this.BASE}/${applicationId}/judge-pdf`, {
      responseType: 'blob',
    });
  }

  getSupervisorEvaluationPdf(applicationId: string): Observable<Blob> {
    return this.http.get(`${this.BASE}/${applicationId}/supervisor-pdf`, {
      responseType: 'blob',
    });
  }

  /* ============================================================
     Judge evaluation
     ============================================================ */

  getMyEvaluation(
    applicationId: string,
  ): Observable<HumanMyEvaluation> {
    return this.http
      .get<HumanApiResponse<HumanMyEvaluation>>(
        `${this.BASE}/${applicationId}/evaluations/mine`,
        { headers: { 'X-Silent-Error': '1' } },
      )
      .pipe(
        map((res) => res.data as HumanMyEvaluation),
        catchError((err: unknown) => {
          if (this.isNotFound(err)) {
            return of({ evaluation: null } as HumanMyEvaluation);
          }
          return throwError(() => err);
        })
      );
  }

  private isNotFound(err: unknown): boolean {
    const status = (err as { status?: number })?.status;
    if (status === 404) return true;
    const body = (err as { error?: { message?: string } })?.error;
    return !!body?.message && body.message.includes('التقييم غير موجود');
  }

  createEvaluation(
    applicationId: string,
    evaluation: HumanEvaluationInput,
  ): Observable<HumanEvaluation> {
    return this.http
      .post<HumanApiResponse<{ evaluation: HumanEvaluation; summary: unknown }>>(
        `${this.BASE}/${applicationId}/evaluations`,
        { evaluation },
        { headers: { 'X-Silent-Error': '1' } },
      )
      .pipe(map((res) => res.data?.evaluation as HumanEvaluation));
  }

  updateMyEvaluation(
    applicationId: string,
    evaluationId: string,
    evaluation: HumanEvaluationInput,
  ): Observable<HumanEvaluation> {
    return this.http
      .put<HumanApiResponse<{ evaluation: HumanEvaluation; summary: unknown }>>(
        `${this.BASE}/${applicationId}/evaluations/${evaluationId}`,
        { evaluation },
        { headers: { 'X-Silent-Error': '1' } },
      )
      .pipe(map((res) => res.data?.evaluation as HumanEvaluation));
  }
}
