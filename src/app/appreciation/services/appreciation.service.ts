import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, of, throwError, map } from 'rxjs';
import { catchError } from 'rxjs/operators';

import { environment } from '../../environments/environment';

import {
  AppreciationApplication,
  AppreciationApiResponse,
  AppreciationDeleteResponse,
  AppreciationAssignJudgersParams,
  AppreciationStatusParams,
  AppreciationCreateParams,
  AppreciationUpdateParams,
  AppreciationEvaluation,
  AppreciationEvaluationSummary,
  AppreciationEvaluationsResponse,
  AppreciationSuggestedGrades,
  AppreciationEvaluationInput,
  AppreciationMyEvaluation,
  AppreciationFourthArbitratorStatus,
  AppreciationFourthArbitratorResult,
} from '../models/appreciation.models';

interface SimpleResponse {
  success: boolean;
  message: string;
}

@Injectable({ providedIn: 'root' })
export class AppreciationService {
  private readonly BASE = `${environment.apiUrl}/appreciation/general/applications`;

  constructor(private http: HttpClient) {}

  /* ============================================================
     CRUD
     ============================================================ */

  createApplication(params: AppreciationCreateParams): Observable<AppreciationApplication> {
    return this.http
      .post<AppreciationApiResponse<AppreciationApplication>>(this.BASE, params.formData)
      .pipe(map((res) => res.data));
  }

  updateApplication(params: AppreciationUpdateParams): Observable<AppreciationApplication> {
    return this.http
      .put<AppreciationApiResponse<AppreciationApplication>>(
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

  getApplication(id: string): Observable<AppreciationApplication> {
    return this.http
      .get<AppreciationApiResponse<AppreciationApplication>>(`${this.BASE}/${id}`)
      .pipe(map((res) => res.data));
  }

  getAllApplications(): Observable<AppreciationApplication[]> {
    return this.http
      .get<AppreciationApiResponse<AppreciationApplication[]>>(`${this.BASE}/all`)
      .pipe(map((res) => res.data || []));
  }

  getApplicationsByUserId(userId: string): Observable<AppreciationApplication[]> {
    return this.http
      .get<AppreciationApiResponse<AppreciationApplication[]>>(
        `${this.BASE}/user/${userId}`,
      )
      .pipe(map((res) => res.data || []));
  }

  getApplicationsByJudge(): Observable<AppreciationApplication[]> {
    return this.http
      .get<AppreciationApiResponse<AppreciationApplication[]>>(
        `${this.BASE}/judge`,
      )
      .pipe(map((res) => res.data || []));
  }

  /* ============================================================
     Status Actions
     ============================================================ */

  updateApplicationStatus(
    params: AppreciationStatusParams,
  ): Observable<AppreciationApplication> {
    return this.http
      .patch<AppreciationApiResponse<AppreciationApplication>>(
        `${this.BASE}/${params.applicationId}/status`,
        { status: params.status, reason: params.reason },
      )
      .pipe(map((res) => res.data));
  }

  assignJudgers(
    params: AppreciationAssignJudgersParams,
  ): Observable<AppreciationApplication> {
    return this.http
      .patch<AppreciationApiResponse<AppreciationApplication>>(
        `${this.BASE}/${params.applicationId}/judges`,
        {
          judgeIds: params.judgeIds,
          // سبب الاستبدال (مطلوب في الباك لو فيه محكّم بيتشال)
          reason: params.reason,
        },
      )
      .pipe(map((res) => res.data));
  }

  /* ============================================================
     المحكّم الرابع
     ============================================================ */

  /** حالة أهلية المحكّم الرابع وحالة تفعيله (GET /:id/fourth-arbitrator). */
  getFourthArbitrator(
    applicationId: string,
  ): Observable<AppreciationFourthArbitratorStatus> {
    return this.http
      .get<AppreciationApiResponse<AppreciationFourthArbitratorStatus>>(
        `${this.BASE}/${applicationId}/fourth-arbitrator`,
      )
      .pipe(map((res) => res.data));
  }

  /** تعيين المحكم الرابع وتفعيله (POST /:id/fourth-arbitrator). */
  activateFourthArbitrator(
    applicationId: string,
    judgeId: string,
    reason?: string,
  ): Observable<AppreciationFourthArbitratorResult> {
    return this.http
      .post<AppreciationApiResponse<AppreciationFourthArbitratorResult>>(
        `${this.BASE}/${applicationId}/fourth-arbitrator`,
        { judgeId, reason },
        { headers: { 'X-Silent-Error': '1' } },
      )
      .pipe(map((res) => res.data));
  }

  /* ============================================================
     Evaluations
     ============================================================ */

  getEvaluations(
    applicationId: string,
  ): Observable<AppreciationEvaluationsResponse> {
    return this.http
      .get<AppreciationApiResponse<AppreciationEvaluationsResponse>>(
        `${this.BASE}/${applicationId}/evaluations`,
      )
      .pipe(
        map(
          (res) =>
            res.data || { evaluations: [], summary: {} as AppreciationEvaluationSummary },
        ),
      );
  }

  getEvaluationSummary(
    applicationId: string,
  ): Observable<AppreciationEvaluationSummary> {
    return this.http
      .get<AppreciationApiResponse<AppreciationEvaluationSummary>>(
        `${this.BASE}/${applicationId}/evaluations/summary`,
      )
      .pipe(map((res) => res.data as AppreciationEvaluationSummary));
  }

  getSuggestedGrades(
    applicationId: string,
  ): Observable<AppreciationSuggestedGrades> {
    return this.http
      .get<AppreciationApiResponse<AppreciationSuggestedGrades>>(
        `${this.BASE}/${applicationId}/grades/suggested`,
        // بيانات اختيارية: غياب المسار لا يجب أن يُظهر رسالة خطأ للمستخدم
        { headers: { 'X-Silent-Error': '1' } },
      )
      .pipe(map((res) => res.data as AppreciationSuggestedGrades));
  }

  updateEvaluationStatus(
    applicationId: string,
    evaluationId: string,
    statusOfJudgment: string,
  ): Observable<AppreciationEvaluation> {
    return this.http
      .patch<AppreciationApiResponse<AppreciationEvaluation>>(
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

  /** بدء التحكيم (PATCH /:id/judges/me/start) */
  startJudging(applicationId: string): Observable<AppreciationApplication> {
    return this.http
      .patch<AppreciationApiResponse<AppreciationApplication>>(
        `${this.BASE}/${applicationId}/judges/me/start`,
        {},
      )
      .pipe(map((res) => res.data));
  }

  /** إنهاء التحكيم (PATCH /:id/judges/me/finish) */
  finishJudging(applicationId: string): Observable<AppreciationApplication> {
    return this.http
      .patch<AppreciationApiResponse<AppreciationApplication>>(
        `${this.BASE}/${applicationId}/judges/me/finish`,
        {},
      )
      .pipe(map((res) => res.data));
  }

  /* ============================================================
     تقرير التقييم (PDF)
     — يُنزَّل عبر HttpClient (blob) بحيث يمضي مصادقة الطلب معه
     ============================================================ */

  /** تقرير التقييم للمحكّم (GET /:applicationId/evaluation/pdf) */
  getJudgeEvaluationPdf(applicationId: string): Observable<Blob> {
    return this.http.get(`${this.BASE}/${applicationId}/evaluation/pdf`, {
      responseType: 'blob',
    });
  }

  /** تقرير التقييم لرئيس اللجنة (GET /:applicationId/evaluation/supervisor/pdf) */
  getSupervisorEvaluationPdf(applicationId: string): Observable<Blob> {
    return this.http.get(`${this.BASE}/${applicationId}/evaluation/supervisor/pdf`, {
      responseType: 'blob',
    });
  }

  /* ============================================================
     Judge evaluation
     ============================================================ */

  getMyEvaluation(
    applicationId: string,
  ): Observable<AppreciationMyEvaluation> {
    return this.http
      .get<AppreciationApiResponse<AppreciationMyEvaluation>>(
        `${this.BASE}/${applicationId}/evaluations/me`,
        { headers: { 'X-Silent-Error': '1' } },
      )
      .pipe(
        map((res) => res.data as AppreciationMyEvaluation),
        catchError((err: unknown) => {
          if (this.isNotFound(err)) {
            return of({ evaluation: null } as AppreciationMyEvaluation);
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
    evaluation: AppreciationEvaluationInput,
  ): Observable<AppreciationEvaluation> {
    return this.http
      .post<AppreciationApiResponse<{ evaluation: AppreciationEvaluation; summary: unknown }>>(
        `${this.BASE}/${applicationId}/evaluations`,
        { evaluation },
        { headers: { 'X-Silent-Error': '1' } },
      )
      .pipe(map((res) => res.data?.evaluation as AppreciationEvaluation));
  }

  updateMyEvaluation(
    applicationId: string,
    evaluationId: string,
    evaluation: AppreciationEvaluationInput,
  ): Observable<AppreciationEvaluation> {
    return this.http
      .put<AppreciationApiResponse<{ evaluation: AppreciationEvaluation; summary: unknown }>>(
        `${this.BASE}/${applicationId}/evaluations/${evaluationId}`,
        { evaluation },
        { headers: { 'X-Silent-Error': '1' } },
      )
      .pipe(map((res) => res.data?.evaluation as AppreciationEvaluation));
  }
}