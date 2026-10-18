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
  SuperiorityResearchStatusParams,
  SuperiorityCreateParams,
  SuperiorityUpdateParams,
  SuperiorityEvaluation,
  SuperiorityEvaluationSummary,
  SuperiorityEvaluationsResponse,
  SuperioritySuggestedGrades,
  SuperiorityEvaluationInput,
  SuperiorityMyEvaluation,
} from '../models/superiority.models';

/* ---------------------- ApiResponse Wrapper ---------------------- */

interface SimpleResponse {
  success: boolean;
  message: string;
}

/**
 * ✅ SuperiorityService — طبقة التواصل مع Backend جائزة التفوق (القطاع العام).
 *
 * المسار الأساسي مطابق لوثائق Apidog (folder: superiority/general-app):
 *   http://localhost:3000/api/superiority/general/applications
 *
 * جميع الطلبات تمر عبر الـ interceptors القائمة (AuthInterceptor يضيف Bearer token،
 * وGlobalErrorInterceptor يحول أي رد success === false إلى خطأ ويعرض إشعاراً تلقائياً).
 */
@Injectable({
  providedIn: 'root',
})
export class SuperiorityService {
  /** ⚠️ تأكد إن المسار مطابق للم mount path في الـ backend (app.js) */
  private readonly BASE = `${environment.apiUrl}/superiority/general/applications`;

  constructor(private http: HttpClient) {}

  /* ============================================================
     CRUD
     ============================================================ */

  /**
   * POST /
   * Body: multipart/form-data (مطابق لوثيقة create-superiority-application)
   * Response: 201 { success, data: SuperiorityApplication }
   * ⚠️ متاح للمتقدم (applicant)
   */
  createApplication(params: SuperiorityCreateParams): Observable<SuperiorityApplication> {
    return this.http
      .post<SuperiorityApiResponse<SuperiorityApplication>>(this.BASE, params.formData)
      .pipe(map((res) => res.data));
  }

  /**
   * PUT /:id
   * Body: multipart/form-data (مطابق لوثيقة update-superiority-application)
   * Response: { success, data: SuperiorityApplication }
   * ⚠️ متاح للمتقدم/المشرف/المدير (على الطلبات المسودة)
   */
  updateApplication(params: SuperiorityUpdateParams): Observable<SuperiorityApplication> {
    return this.http
      .put<SuperiorityApiResponse<SuperiorityApplication>>(
        `${this.BASE}/${params.id}`,
        params.formData,
      )
      .pipe(map((res) => res.data));
  }

  /**
   * DELETE /:id
   * Response: { success, message, data: null }
   * ⚠️ متاح للمتقدم/المشرف/المدير (لا يمكن حذف طلب مقدّم أو فيه تظلم)
   */
  deleteApplication(id: string): Observable<SimpleResponse> {
    return this.http.delete<SimpleResponse>(`${this.BASE}/${id}`);
  }

  /* ============================================================
     Queries
     ============================================================ */

  /**
   * GET /:id
   * Response: { success, data: SuperiorityApplication }
   * ⚠️ متاح لأي مستخدم مسجّل (الباك يفحص الملكية/التعيين)
   */
  getApplication(id: string): Observable<SuperiorityApplication> {
    return this.http
      .get<SuperiorityApiResponse<SuperiorityApplication>>(`${this.BASE}/${id}`)
      .pipe(map((res) => res.data));
  }

  /**
   * GET /all
   * Response: { success, data: SuperiorityApplication[] }
   * ⚠️ متاح فقط للمدير/رئيس اللجنة
   */
  getAllApplications(): Observable<SuperiorityApplication[]> {
    return this.http
      .get<SuperiorityApiResponse<SuperiorityApplication[]>>(`${this.BASE}/all`)
      .pipe(map((res) => res.data || []));
  }

  /**
   * GET /user/:userId
   * Response: { success, data: SuperiorityApplication[] }
   * ⚠️ متاح للمدير/رئيس اللجنة/المتقدم/المحكّم
   */
  getApplicationsByUserId(userId: string): Observable<SuperiorityApplication[]> {
    return this.http
      .get<SuperiorityApiResponse<SuperiorityApplication[]>>(
        `${this.BASE}/user/${userId}`,
      )
      .pipe(map((res) => res.data || []));
  }

  /**
   * GET /judge
   * Response: { success, data: SuperiorityApplication[] }
   * ⚠️ متاح فقط للمحكّم (الطلبات المسندة إليه)
   */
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

  /**
   * PATCH /:id/status
   * Body: { status, reason? }
   * Response: { success, data: SuperiorityApplication }
   * ⚠️ متاح للمدير/رئيس اللجنة/المحكّم
   */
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

  /**
   * PATCH /:id/judges
   * Body: { judgeIds: string[] } (أقصى حد 3 محكمين، غير مكرر)
   * Response: { success, data: SuperiorityApplication }
   * ⚠️ متاح فقط للمدير/رئيس اللجنة
   */
  assignJudgers(
    params: SuperiorityAssignJudgersParams,
  ): Observable<SuperiorityApplication> {
    return this.http
      .patch<SuperiorityApiResponse<SuperiorityApplication>>(
        `${this.BASE}/${params.applicationId}/judges`,
        { judgeIds: params.judgeIds },
      )
      .pipe(map((res) => res.data));
  }

  /* ============================================================
     Research Entry Actions
     ============================================================ */

  /**
   * DELETE /:id/researches/:research_id
   * Response: { success, message, data: SuperiorityApplication }
   * ⚠️ حذف بحث من طلب التفوق
   */
  deleteResearchEntry(
    applicationId: string,
    researchId: string,
  ): Observable<SuperiorityDeleteResponse> {
    return this.http.delete<SuperiorityDeleteResponse>(
      `${this.BASE}/${applicationId}/researches/${researchId}`,
    );
  }

  /**
   * PATCH /:id/researches/:research_id/status
   * Body: { status, reason? } (status: pending | approved | rejected)
   * Response: { success, data: SuperiorityApplication }
   * ⚠️ تحديث حالة بحث داخل طلب التفوق
   */
  updateResearchEntryStatus(
    params: SuperiorityResearchStatusParams,
  ): Observable<SuperiorityApplication> {
    return this.http
      .patch<SuperiorityApiResponse<SuperiorityApplication>>(
        `${this.BASE}/${params.applicationId}/researches/${params.researchId}/status`,
        { status: params.status, reason: params.reason },
      )
      .pipe(map((res) => res.data));
  }

  /* ============================================================
     التقييمات (Evaluations)
     ------------------------------------------------------------
     ⚠️ الأدوار من `routes/superiority/general/application.js`:
       GET    /:id/evaluations              → admin, supervisor فقط
       GET    /:id/evaluations/summary     → admin, supervisor, judge
       PATCH  /:id/evaluations/:eid/status → admin, supervisor
       DELETE /:id/evaluations/:eid        → admin, supervisor
       POST/PUT  التقييم                    → **judge فقط** (مش أدمن)
     ============================================================ */

  /**
   * GET /:id/evaluations
   * كل تقييمات المحكّمين على الطلب **+ الملخص في نفس الرد**.
   * ⚠️ الباك بيرجّع `{ evaluations, summary }` — مش مصفوفة
   *    (`controller/superiority/general/evaluation.js:430`).
   * ⚠️ متاح للمدير/رئيس اللجنة بس.
   */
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

  /**
   * GET /:id/evaluations/summary
   * ملخص التقييمات (المتوسط النهائي + الأعداد + المقترحات).
   */
  getEvaluationSummary(
    applicationId: string,
  ): Observable<SuperiorityEvaluationSummary> {
    return this.http
      .get<SuperiorityApiResponse<SuperiorityEvaluationSummary>>(
        `${this.BASE}/${applicationId}/evaluations/summary`,
      )
      .pipe(map((res) => res.data as SuperiorityEvaluationSummary));
  }

  /**
   * GET /:id/grades
   *
   * ⚠️ ردّه **مختلف** عن `/:id/evaluations/summary`:
   *    `{ evaluation, scoreDetails, limits, status, referenceCode, finalAvgScore }`
   *    (مافيش `suggested` ولا `evaluationsCount`).
   */
  getSuggestedGrades(
    applicationId: string,
  ): Observable<SuperioritySuggestedGrades> {
    return this.http
      .get<SuperiorityApiResponse<SuperioritySuggestedGrades>>(
        `${this.BASE}/${applicationId}/grades`,
      )
      .pipe(map((res) => res.data as SuperioritySuggestedGrades));
  }

  /**
   * PATCH /:id/evaluations/:evaluationId/status
   * Body: `{ statusOfJudgment }`
   * ⚠️ اسم الحقل **`statusOfJudgment`** — مش `status`
   *    (`validators/superiority/generalEvaluationValidators.js:99`:
   *     `z.object({ statusOfJudgment: enumOf(JUDGMENT_STATUSES, ...) })`).
   *    والـZod بيرفض أي حقل تاني، فمافيش `reason`.
   * ⚠️ متاح للمدير/رئيس اللجنة.
   */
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

  /**
   * DELETE /:id/evaluations/:evaluationId
   * ⚠️ متاح للمدير/رئيس اللجنة.
   */
  deleteEvaluation(
    applicationId: string,
    evaluationId: string,
  ): Observable<SimpleResponse> {
    return this.http.delete<SimpleResponse>(
      `${this.BASE}/${applicationId}/evaluations/${evaluationId}`,
    );
  }

  /* ============================================================
     تقييم المحكّم (Judge evaluation)
     ------------------------------------------------------------
     ⚠️ الأدوار من `routes/superiority/general/application.js`:
       GET  /:id/evaluations/mine → **judge فقط**
       POST /:id/evaluations        → **judge فقط**
       PUT  /:id/evaluations/:eid   → **judge فقط**

     ⚠️ الـbody contract من
        `validators/superiority/generalEvaluationValidators.js`:
       ```
       { evaluation: {
           scipScore: { hindexScore?, citationsScore? },
           internationalResearchEvaluationScore: { researchRoleScore?, quartileScore? },
           scientificActivity: { awardsGrantsPatents?, ... },
       }}
       ```
       - **مافيش `status`** → الباك بيسجّل "قيد المراجعة" أوتوماتيك.
       - **مافيش `total` / `finalScore`** → الإجماليات بيتحسب **في السيرفر**
         ("الإجماليات بتتحسب في السيرفر ومش تُقرأ من العميل").
         فمبنبعتش أي إجمالي من الـAngular خالص.
     ============================================================ */

  /**
   * GET /:id/evaluations/mine
   * تقييم المحكّم الحالي على الطلب ده.
   *
   * ⚠️ الباك بيرجّع **404 "التقييم غير موجود"** لما المحكّم مابدّعش بعد
   *    (مش `{ evaluation: null }` زي ما متوقع أول مرة).
   *    فبنمسك الـ404 هنا ونرجّع `{ evaluation: null }` — لأن "لسه مافيش
   *    تقييم" **حالة طبيعية** مش خطأ.
   *
   * ⚠️ وبيطلب `X-Silent-Error` عشان الـGlobalErrorInterceptor
   *    متعملش toast خطأ لكل زارة لصفحة التقييم.
   * ⚠️ judge فقط.
   */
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

  /** ✅ هل الخطأ ده = "مش موجود"؟ */
  private isNotFound(err: unknown): boolean {
    const status = (err as { status?: number })?.status;
    if (status === 404) return true;
    const body = (err as { error?: { message?: string } })?.error;
    return !!body?.message && body.message.includes('التقييم غير موجود');
  }

  /**
   * POST /:id/evaluations
   * إنشاء تقييم جديد. الـbackend بيرفض التقييم مرتين ( locking ).
   * ⚠️ judge فقط.
   */
  createEvaluation(
    applicationId: string,
    evaluation: SuperiorityEvaluationInput,
  ): Observable<SuperiorityEvaluation> {
    return this.http
      .post<SuperiorityApiResponse<{ evaluation: SuperiorityEvaluation; summary: unknown }>>(
        `${this.BASE}/${applicationId}/evaluations`,
        { evaluation },
      )
      .pipe(map((res) => res.data?.evaluation as SuperiorityEvaluation));
  }

  /**
   * PUT /:id/evaluations/:evaluationId
   * تعديل تقييم المحكّم الحالي — بس لو لسه "قيد المراجعة".
   * ⚠️ judge فقط.
   */
  updateMyEvaluation(
    applicationId: string,
    evaluationId: string,
    evaluation: SuperiorityEvaluationInput,
  ): Observable<SuperiorityEvaluation> {
    return this.http
      .put<SuperiorityApiResponse<{ evaluation: SuperiorityEvaluation; summary: unknown }>>(
        `${this.BASE}/${applicationId}/evaluations/${evaluationId}`,
        { evaluation },
      )
      .pipe(map((res) => res.data?.evaluation as SuperiorityEvaluation));
  }
}
