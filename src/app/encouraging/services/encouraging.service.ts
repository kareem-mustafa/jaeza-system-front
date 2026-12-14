import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, of, throwError, map } from 'rxjs';
import { catchError } from 'rxjs/operators';

import { environment } from '../../environments/environment';

import {
  EncouragingApplication,
  EncouragingApiResponse,
  EncouragingDeleteResponse,
  EncouragingAssignJudgersParams,
  EncouragingStatusParams,
  EncouragingCreateParams,
  EncouragingUpdateParams,
  EncouragingEvaluation,
  EncouragingEvaluationSummary,
  EncouragingEvaluationsResponse,
  EncouragingEvaluationInput,
  EncouragingMyEvaluation,
} from '../models/encouraging.models';
import { unwrap, unwrapList, unwrapProp } from '../../core/utils/api-response';

interface SimpleResponse {
  success: boolean;
  message: string;
}

@Injectable({ providedIn: 'root' })
export class EncouragingService {
  private readonly BASE = `${environment.apiUrl}/encouraging/general/applications`;

  constructor(private http: HttpClient) {}

  /* ============================================================
     CRUD
     ============================================================ */

  createApplication(params: EncouragingCreateParams): Observable<EncouragingApplication> {
    return this.http
      .post<EncouragingApiResponse<EncouragingApplication>>(this.BASE, params.formData)
      .pipe(map((res) => unwrap(res, 'بيانات الطلب')));
  }

  updateApplication(params: EncouragingUpdateParams): Observable<EncouragingApplication> {
    return this.http
      .put<EncouragingApiResponse<EncouragingApplication>>(
        `${this.BASE}/${params.id}`,
        params.formData,
      )
      .pipe(map((res) => unwrap(res, 'بيانات الطلب')));
  }

  deleteApplication(id: string): Observable<SimpleResponse> {
    return this.http.delete<SimpleResponse>(`${this.BASE}/${id}`);
  }

  /* ============================================================
     Queries
     ============================================================ */

  getApplication(id: string): Observable<EncouragingApplication> {
    return this.http
      .get<EncouragingApiResponse<EncouragingApplication>>(`${this.BASE}/${id}`)
      .pipe(map((res) => unwrap(res, 'بيانات الطلب')));
  }

  getAllApplications(): Observable<EncouragingApplication[]> {
    return this.http
      .get<EncouragingApiResponse<EncouragingApplication[]>>(`${this.BASE}/all`)
      .pipe(map((res) => unwrapList(res, 'قائمة الطلبات')));
  }

  getApplicationsByUserId(userId: string): Observable<EncouragingApplication[]> {
    return this.http
      .get<EncouragingApiResponse<EncouragingApplication[]>>(
        `${this.BASE}/user/${userId}`,
      )
      .pipe(map((res) => unwrapList(res, 'قائمة الطلبات')));
  }

  getApplicationsByJudge(): Observable<EncouragingApplication[]> {
    return this.http
      .get<EncouragingApiResponse<EncouragingApplication[]>>(
        `${this.BASE}/judge`,
      )
      .pipe(map((res) => unwrapList(res, 'قائمة الطلبات')));
  }

  /* ============================================================
     Status Actions
     ============================================================ */

  updateApplicationStatus(
    params: EncouragingStatusParams,
  ): Observable<EncouragingApplication> {
    return this.http
      .patch<EncouragingApiResponse<EncouragingApplication>>(
        `${this.BASE}/${params.applicationId}/status`,
        { status: params.status, reason: params.reason },
      )
      .pipe(map((res) => unwrap(res, 'بيانات الطلب')));
  }

  assignJudgers(
    params: EncouragingAssignJudgersParams,
  ): Observable<EncouragingApplication> {
    return this.http
      .patch<EncouragingApiResponse<EncouragingApplication>>(
        `${this.BASE}/${params.applicationId}/judges`,
        {
          judgeIds: params.judgeIds,
        },
      )
      .pipe(map((res) => unwrap(res, 'بيانات الطلب')));
  }

  /* ============================================================
     Research Entry Actions
     ============================================================ */

  deleteResearchEntry(
    applicationId: string,
    researchId: string,
  ): Observable<EncouragingDeleteResponse> {
    return this.http.delete<EncouragingDeleteResponse>(
      `${this.BASE}/${applicationId}/researches/${researchId}`,
    );
  }

  /* ============================================================
     Evaluations
     ============================================================ */

  getEvaluations(
    applicationId: string,
  ): Observable<EncouragingEvaluationsResponse> {
    return this.http
      .get<EncouragingApiResponse<EncouragingEvaluationsResponse>>(
        `${this.BASE}/${applicationId}/evaluations`,
      )
      .pipe(
        map(
          (res) =>
            unwrap(res, 'بيانات التقييمات'),
        ),
      );
  }

  getEvaluationSummary(
    applicationId: string,
  ): Observable<EncouragingEvaluationSummary> {
    return this.http
      .get<EncouragingApiResponse<EncouragingEvaluationSummary>>(
        `${this.BASE}/${applicationId}/evaluations/summary`,
      )
      .pipe(map((res) => unwrap(res, 'بيانات التقييم') as EncouragingEvaluationSummary));
  }

  updateEvaluationStatus(
    applicationId: string,
    evaluationId: string,
    statusOfJudgment: string,
  ): Observable<EncouragingEvaluation> {
    return this.http
      .patch<EncouragingApiResponse<EncouragingEvaluation>>(
        `${this.BASE}/${applicationId}/evaluations/${evaluationId}/status`,
        { statusOfJudgment },
      )
      .pipe(map((res) => unwrap(res, 'بيانات الطلب')));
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
  startJudging(applicationId: string): Observable<EncouragingApplication> {
    return this.http
      .patch<EncouragingApiResponse<EncouragingApplication>>(
        `${this.BASE}/${applicationId}/judges/me/start`,
        {},
      )
      .pipe(map((res) => unwrap(res, 'بيانات الطلب')));
  }

  /** إنهاء التحكيم (PATCH /:id/judges/me/finish) */
  finishJudging(applicationId: string): Observable<EncouragingApplication> {
    return this.http
      .patch<EncouragingApiResponse<EncouragingApplication>>(
        `${this.BASE}/${applicationId}/judges/me/finish`,
        {},
      )
      .pipe(map((res) => unwrap(res, 'بيانات الطلب')));
  }

  /* ============================================================
     تقرير التقييم (PDF)
     — يُنزَّل عبر HttpClient (blob) بحيث يمضي مصادقة الطلب معه
     ============================================================ */

  /** تقرير التقييم للمحكّم (GET /:applicationId/judge-pdf) */
  getJudgeEvaluationPdf(applicationId: string): Observable<Blob> {
    return this.http.get(`${this.BASE}/${applicationId}/judge-pdf`, {
      responseType: 'blob',
    });
  }

  /** تقرير التقييم لرئيس اللجنة (GET /:applicationId/supervisor-pdf) */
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
  ): Observable<EncouragingMyEvaluation> {
    return this.http
      .get<EncouragingApiResponse<EncouragingMyEvaluation>>(
        `${this.BASE}/${applicationId}/evaluations/mine`,
        { headers: { 'X-Silent-Error': '1' } },
      )
      .pipe(
        map((res) => unwrap(res, 'بيانات التقييم') as EncouragingMyEvaluation),
        catchError((err: unknown) => {
          if (this.isNotFound(err)) {
            return of({ evaluation: null } as EncouragingMyEvaluation);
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
    evaluation: EncouragingEvaluationInput,
  ): Observable<EncouragingEvaluation> {
    return this.http
      .post<EncouragingApiResponse<{ evaluation: EncouragingEvaluation; summary: unknown }>>(
        `${this.BASE}/${applicationId}/evaluations`,
        { evaluation },
        { headers: { 'X-Silent-Error': '1' } },
      )
      .pipe(map((res) => unwrapProp(res, 'evaluation', 'بيانات التقييم') as EncouragingEvaluation));
  }

  updateMyEvaluation(
    applicationId: string,
    evaluationId: string,
    evaluation: EncouragingEvaluationInput,
  ): Observable<EncouragingEvaluation> {
    return this.http
      .put<EncouragingApiResponse<{ evaluation: EncouragingEvaluation; summary: unknown }>>(
        `${this.BASE}/${applicationId}/evaluations/${evaluationId}`,
        { evaluation },
        { headers: { 'X-Silent-Error': '1' } },
      )
      .pipe(map((res) => unwrapProp(res, 'evaluation', 'بيانات التقييم') as EncouragingEvaluation));
  }
}