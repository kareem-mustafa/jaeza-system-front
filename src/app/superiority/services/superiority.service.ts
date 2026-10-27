import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, of, throwError, map } from 'rxjs';
import { catchError } from 'rxjs/operators';

import { environment } from '../../environments/environment';

import {
  SuperiorityApplication,
  SuperiorityApiResponse,
  SuperiorityDeleteResponse,
  SuperiorityAssignJudgersParams,
  SuperiorityStatusParams,
  SuperiorityCreateParams,
  SuperiorityUpdateParams,
  SuperiorityEvaluation,
  SuperiorityEvaluationSummary,
  SuperiorityEvaluationsResponse,
  SuperioritySuggestedGrades,
  SuperiorityEvaluationInput,
  SuperiorityMyEvaluation,
} from '../models/superiority.models';

interface SimpleResponse {
  success: boolean;
  message: string;
}

@Injectable({ providedIn: 'root' })
export class SuperiorityService {
  private readonly BASE = `${environment.apiUrl}/superiority/general/applications`;

  constructor(private http: HttpClient) {}

  /* ============================================================
     CRUD
     ============================================================ */

  createApplication(params: SuperiorityCreateParams): Observable<SuperiorityApplication> {
    return this.http
      .post<SuperiorityApiResponse<SuperiorityApplication>>(this.BASE, params.formData)
      .pipe(map((res) => res.data));
  }

  updateApplication(params: SuperiorityUpdateParams): Observable<SuperiorityApplication> {
    return this.http
      .put<SuperiorityApiResponse<SuperiorityApplication>>(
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

  getApplication(id: string): Observable<SuperiorityApplication> {
    return this.http
      .get<SuperiorityApiResponse<SuperiorityApplication>>(`${this.BASE}/${id}`)
      .pipe(map((res) => res.data));
  }

  getAllApplications(): Observable<SuperiorityApplication[]> {
    return this.http
      .get<SuperiorityApiResponse<SuperiorityApplication[]>>(`${this.BASE}/all`)
      .pipe(map((res) => res.data || []));
  }

  getApplicationsByUserId(userId: string): Observable<SuperiorityApplication[]> {
    return this.http
      .get<SuperiorityApiResponse<SuperiorityApplication[]>>(
        `${this.BASE}/user/${userId}`,
      )
      .pipe(map((res) => res.data || []));
  }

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

  assignJudgers(
    params: SuperiorityAssignJudgersParams,
  ): Observable<SuperiorityApplication> {
    return this.http
      .patch<SuperiorityApiResponse<SuperiorityApplication>>(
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
     Research Entry Actions
     ============================================================ */

  deleteResearchEntry(
    applicationId: string,
    researchId: string,
  ): Observable<SuperiorityDeleteResponse> {
    return this.http.delete<SuperiorityDeleteResponse>(
      `${this.BASE}/${applicationId}/researches/${researchId}`,
    );
  }

  /* ============================================================
     Evaluations
     ============================================================ */

  getEvaluations(
    applicationId: string,
  ): Observable<SuperiorityEvaluationsResponse> {
    return this.http
      .get<SuperiorityApiResponse<SuperiorityEvaluationsResponse>>(
        `${this.BASE}/${applicationId}/evaluations`,
      )
      .pipe(
        map(
          (res) =>
            res.data || { evaluations: [], summary: {} as SuperiorityEvaluationSummary },
        ),
      );
  }

  getEvaluationSummary(
    applicationId: string,
  ): Observable<SuperiorityEvaluationSummary> {
    return this.http
      .get<SuperiorityApiResponse<SuperiorityEvaluationSummary>>(
        `${this.BASE}/${applicationId}/evaluations/summary`,
      )
      .pipe(map((res) => res.data as SuperiorityEvaluationSummary));
  }

  getSuggestedGrades(
    applicationId: string,
  ): Observable<SuperioritySuggestedGrades> {
    return this.http
      .get<SuperiorityApiResponse<SuperioritySuggestedGrades>>(
        `${this.BASE}/${applicationId}/grades`,
      )
      .pipe(map((res) => res.data as SuperioritySuggestedGrades));
  }

  updateEvaluationStatus(
    applicationId: string,
    evaluationId: string,
    statusOfJudgment: string,
  ): Observable<SuperiorityEvaluation> {
    return this.http
      .patch<SuperiorityApiResponse<SuperiorityEvaluation>>(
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
  startJudging(applicationId: string): Observable<SuperiorityApplication> {
    return this.http
      .patch<SuperiorityApiResponse<SuperiorityApplication>>(
        `${this.BASE}/${applicationId}/judges/me/start`,
        {},
      )
      .pipe(map((res) => res.data));
  }

  /** إنهاء التحكيم (PATCH /:id/judges/me/finish) */
  finishJudging(applicationId: string): Observable<SuperiorityApplication> {
    return this.http
      .patch<SuperiorityApiResponse<SuperiorityApplication>>(
        `${this.BASE}/${applicationId}/judges/me/finish`,
        {},
      )
      .pipe(map((res) => res.data));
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
  ): Observable<SuperiorityMyEvaluation> {
    return this.http
      .get<SuperiorityApiResponse<SuperiorityMyEvaluation>>(
        `${this.BASE}/${applicationId}/evaluations/mine`,
        { headers: { 'X-Silent-Error': '1' } },
      )
      .pipe(
        map((res) => res.data as SuperiorityMyEvaluation),
        catchError((err: unknown) => {
          if (this.isNotFound(err)) {
            return of({ evaluation: null } as SuperiorityMyEvaluation);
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
    evaluation: SuperiorityEvaluationInput,
  ): Observable<SuperiorityEvaluation> {
    return this.http
      .post<SuperiorityApiResponse<{ evaluation: SuperiorityEvaluation; summary: unknown }>>(
        `${this.BASE}/${applicationId}/evaluations`,
        { evaluation },
        { headers: { 'X-Silent-Error': '1' } },
      )
      .pipe(map((res) => res.data?.evaluation as SuperiorityEvaluation));
  }

  updateMyEvaluation(
    applicationId: string,
    evaluationId: string,
    evaluation: SuperiorityEvaluationInput,
  ): Observable<SuperiorityEvaluation> {
    return this.http
      .put<SuperiorityApiResponse<{ evaluation: SuperiorityEvaluation; summary: unknown }>>(
        `${this.BASE}/${applicationId}/evaluations/${evaluationId}`,
        { evaluation },
        { headers: { 'X-Silent-Error': '1' } },
      )
      .pipe(map((res) => res.data?.evaluation as SuperiorityEvaluation));
  }
}