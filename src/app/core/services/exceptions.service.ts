import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { shareReplay, tap } from 'rxjs/operators';

import { environment } from '../../environments/environment';
import {
  ApplicationNoteItem,
  ApplicationNotePayload,
  AuditLogRow,
  EligibilityCandidate,
  EligibilityPayload,
  EligibilityRecord,
  ExceptionEntityType,
  ExceptionEvaluationDetail,
  ExceptionEvaluationListItem,
  ExceptionApplicationOption,
  ExceptionsCounts,
  ExceptionsListResponse,
} from '../models/exceptions';

/**
 * ExceptionsService — تعديلات استثنائية (admin/supervisor)
 * مطابق لـ routes/global/exceptions.js على /api/admin/exceptions
 */
@Injectable({ providedIn: 'root' })
export class ExceptionsService {
  private readonly apiUrl = `${environment.apiUrl}/admin/exceptions`;

  /**
   * أعداد الاستثناءات مكاشفة على مستوى الجلسة: كل صفحة (هبوط/أهلية/تحكيمات/
   * ملاحظات/طلبات) تحتاج نفس الرد، فلا إعادة طلب عند التنقل بينها.
   * أي تعديل ناجح يُبطل الكاش (انظر invalidateCounts في كل كتابة أسفله).
   */
  private countsCache$: Observable<{ success: boolean; data: ExceptionsCounts }> | null = null;

  constructor(private http: HttpClient) {}

  getCounts(): Observable<{ success: boolean; data: ExceptionsCounts }> {
    if (!this.countsCache$) {
      this.countsCache$ = this.http
        .get<{ success: boolean; data: ExceptionsCounts }>(`${this.apiUrl}/counts`)
        .pipe(
          shareReplay({ bufferSize: 1, refCount: true }),
          tap({
            error: () => {
              this.countsCache$ = null;
            },
          }),
        );
    }
    return this.countsCache$;
  }

  /** يُستدعى بعد كل كتابة ناجحة حتى تُعاد الأعداد من السيرفر في الطلب التالي. */
  private invalidateCounts(): void {
    this.countsCache$ = null;
  }

  private tapInvalidate<T>(): (source: Observable<T>) => Observable<T> {
    return (source) =>
      source.pipe(
        tap({
          next: () => this.invalidateCounts(),
        }),
      );
  }

  /* ------------------------------ Eligibility ------------------------------ */

  listEligibility(params: Record<string, string | number | undefined> = {}): Observable<ExceptionsListResponse<EligibilityRecord>> {
    return this.http.get<ExceptionsListResponse<EligibilityRecord>>(`${this.apiUrl}/eligibility`, {
      params: this.toParams(params),
    });
  }

  getEligibility(id: string): Observable<{ success: boolean; data: EligibilityRecord }> {
    return this.http.get<{ success: boolean; data: EligibilityRecord }>(`${this.apiUrl}/eligibility/${id}`);
  }

  createEligibility(body: EligibilityPayload): Observable<{ success: boolean; data: EligibilityRecord }> {
    return this.http
      .post<{ success: boolean; data: EligibilityRecord }>(`${this.apiUrl}/eligibility`, body)
      .pipe(this.tapInvalidate());
  }

  updateEligibility(
    id: string,
    body: Partial<EligibilityPayload> & { active?: boolean; reason?: string | null },
  ): Observable<{ success: boolean; data: EligibilityRecord; changes?: number }> {
    return this.http
      .put<{ success: boolean; data: EligibilityRecord; changes?: number }>(
        `${this.apiUrl}/eligibility/${id}`,
        body,
      )
      .pipe(this.tapInvalidate());
  }

  updateEligibilityParticipation(
    eligibilityId: string,
    participationId: string,
    body: {
      sectorId?: string | null;
      prizeId?: string | null;
      submissionYear?: number;
      submittedAt?: string | null;
      applicationStatus?: string;
      source?: 'submission' | 'backfill' | string;
      note?: string | null;
      reason?: string | null;
    },
  ): Observable<{ success: boolean; data: EligibilityRecord; changes?: number }> {
    return this.http
      .put<{ success: boolean; data: EligibilityRecord; changes?: number }>(
        `${this.apiUrl}/eligibility/${eligibilityId}/participations/${participationId}`,
        body,
      )
      .pipe(this.tapInvalidate());
  }

  /** تفعيل/رفع التقييد — لا حذف نهائي: PUT بـ active + سبب اختياري. */
  setEligibilityActive(
    id: string,
    active: boolean,
    reason?: string | null,
  ): Observable<{ success: boolean; data: EligibilityRecord }> {
    return this.http
      .put<{ success: boolean; data: EligibilityRecord }>(`${this.apiUrl}/eligibility/${id}`, {
        active,
        reason: reason || null,
      })
      .pipe(this.tapInvalidate());
  }

  listEligibilityCandidates(
    params: Record<string, string | number | undefined> = {},
  ): Observable<ExceptionsListResponse<EligibilityCandidate>> {
    return this.http.get<ExceptionsListResponse<EligibilityCandidate>>(`${this.apiUrl}/eligibility/candidates`, {
      params: this.toParams(params),
    });
  }

  getApplications(params: Record<string, string | number | undefined> = {}): Observable<ExceptionsListResponse<ExceptionApplicationOption>> {
    return this.http.get<ExceptionsListResponse<ExceptionApplicationOption>>(`${this.apiUrl}/applications`, {
      params: this.toParams(params),
    });
  }

  /* --------------------------- Evaluations --------------------------- */

  getEvaluations(params: Record<string, string | number | undefined> = {}): Observable<ExceptionsListResponse<ExceptionEvaluationListItem>> {
    return this.http.get<ExceptionsListResponse<ExceptionEvaluationListItem>>(`${this.apiUrl}/evaluations`, {
      params: this.toParams(params),
    });
  }

  getEvaluation(id: string): Observable<{ success: boolean; data: ExceptionEvaluationDetail }> {
    return this.http.get<{ success: boolean; data: ExceptionEvaluationDetail }>(`${this.apiUrl}/evaluations/${id}`);
  }

  updateEvaluation(
    id: string,
    body: {
      evaluation: Record<string, unknown>;
      judgingStatus?: string | null;
      statusOfJudgment?: string | null;
      reason?: string | null;
    },
  ): Observable<{ success: boolean; data: ExceptionEvaluationDetail; changes?: number }> {
    return this.http
      .put<{ success: boolean; data: ExceptionEvaluationDetail; changes?: number }>(
        `${this.apiUrl}/evaluations/${id}`,
        body,
      )
      .pipe(this.tapInvalidate());
  }

  /* ------------------------------ Notes ------------------------------ */

  getNotes(params: Record<string, string | number | undefined> = {}): Observable<ExceptionsListResponse<ApplicationNoteItem>> {
    return this.http.get<ExceptionsListResponse<ApplicationNoteItem>>(`${this.apiUrl}/notes`, {
      params: this.toParams(params),
    });
  }

  /** ملاحظات المتقدم الظاهرة له فقط — /api/application-notes (بدون صلاحيات إدارية). */
  getApplicantNotes(): Observable<{ success: boolean; data: ApplicationNoteItem[]; total: number }> {
    return this.http.get<{ success: boolean; data: ApplicationNoteItem[]; total: number }>(
      `${environment.apiUrl}/application-notes`,
    );
  }

  createNote(body: ApplicationNotePayload): Observable<{ success: boolean; data: ApplicationNoteItem }> {
    return this.http
      .post<{ success: boolean; data: ApplicationNoteItem }>(`${this.apiUrl}/notes`, body)
      .pipe(this.tapInvalidate());
  }

  updateNote(
    id: string,
    body: Partial<ApplicationNotePayload> & { reason?: string | null },
  ): Observable<{ success: boolean; data: ApplicationNoteItem; changes?: number }> {
    return this.http
      .put<{ success: boolean; data: ApplicationNoteItem; changes?: number }>(
        `${this.apiUrl}/notes/${id}`,
        body,
      )
      .pipe(this.tapInvalidate());
  }

  deleteNote(id: string, reason?: string | null): Observable<{ success: boolean; data: ApplicationNoteItem }> {
    return this.http
      .delete<{ success: boolean; data: ApplicationNoteItem }>(`${this.apiUrl}/notes/${id}`, {
        body: { reason: reason || null },
      })
      .pipe(this.tapInvalidate());
  }

  /* ----------------------------- History ----------------------------- */

  getHistory(
    entityType: ExceptionEntityType,
    entityId: string,
  ): Observable<{ success: boolean; data: AuditLogRow[]; movements?: unknown[] }> {
    return this.http.get<{ success: boolean; data: AuditLogRow[]; movements?: unknown[] }>(
      `${this.apiUrl}/${entityType}/${entityId}/history`,
    );
  }

  getRecentHistory(entityType: ExceptionEntityType, limit = 50): Observable<{ success: boolean; data: AuditLogRow[] }> {
    return this.http.get<{ success: boolean; data: AuditLogRow[] }>(`${this.apiUrl}/history`, {
      params: this.toParams({ entityType, limit }),
    });
  }

  restoreHistory(id: string, reason?: string | null): Observable<{ success: boolean; data: unknown; restored?: boolean }> {
    return this.http
      .post<{ success: boolean; data: unknown; restored?: boolean }>(
        `${this.apiUrl}/history/${id}/restore`,
        { reason: reason || null },
      )
      .pipe(this.tapInvalidate());
  }

  private toParams(params: Record<string, string | number | undefined>): HttpParams {
    let httpParams = new HttpParams();
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== null && value !== '') {
        httpParams = httpParams.set(key, String(value));
      }
    }
    return httpParams;
  }
}
