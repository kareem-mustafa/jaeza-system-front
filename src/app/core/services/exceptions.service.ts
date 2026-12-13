import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';

import { environment } from '../../environments/environment';
import {
  ApplicationNoteItem,
  ApplicationNotePayload,
  AuditLogRow,
  ExceptionEntityType,
  ExceptionEvaluationDetail,
  ExceptionEvaluationListItem,
  ExceptionApplicationOption,
  ExceptionLock,
  ExceptionLockPayload,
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

  constructor(private http: HttpClient) {}

  getCounts(): Observable<{ success: boolean; data: ExceptionsCounts }> {
    return this.http.get<{ success: boolean; data: ExceptionsCounts }>(`${this.apiUrl}/counts`);
  }

  /* ------------------------------ Locks ------------------------------ */

  getLocks(params: Record<string, string | number | undefined> = {}): Observable<ExceptionsListResponse<ExceptionLock>> {
    return this.http.get<ExceptionsListResponse<ExceptionLock>>(`${this.apiUrl}/locks`, {
      params: this.toParams(params),
    });
  }

  createLock(body: ExceptionLockPayload): Observable<{ success: boolean; data: ExceptionLock }> {
    return this.http.post<{ success: boolean; data: ExceptionLock }>(`${this.apiUrl}/locks`, body);
  }

  updateLock(id: string, body: Partial<ExceptionLockPayload>): Observable<{ success: boolean; data: ExceptionLock }> {
    return this.http.put<{ success: boolean; data: ExceptionLock }>(`${this.apiUrl}/locks/${id}`, body);
  }

  deleteLock(id: string, reason?: string | null): Observable<{ success: boolean; data: ExceptionLock }> {
    return this.http.delete<{ success: boolean; data: ExceptionLock }>(`${this.apiUrl}/locks/${id}`, {
      body: { reason: reason || null },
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
    return this.http.put<{ success: boolean; data: ExceptionEvaluationDetail; changes?: number }>(
      `${this.apiUrl}/evaluations/${id}`,
      body,
    );
  }

  /* ------------------------------ Notes ------------------------------ */

  getNotes(params: Record<string, string | number | undefined> = {}): Observable<ExceptionsListResponse<ApplicationNoteItem>> {
    return this.http.get<ExceptionsListResponse<ApplicationNoteItem>>(`${this.apiUrl}/notes`, {
      params: this.toParams(params),
    });
  }

  createNote(body: ApplicationNotePayload): Observable<{ success: boolean; data: ApplicationNoteItem }> {
    return this.http.post<{ success: boolean; data: ApplicationNoteItem }>(`${this.apiUrl}/notes`, body);
  }

  updateNote(
    id: string,
    body: Partial<ApplicationNotePayload> & { reason?: string | null },
  ): Observable<{ success: boolean; data: ApplicationNoteItem; changes?: number }> {
    return this.http.put<{ success: boolean; data: ApplicationNoteItem; changes?: number }>(
      `${this.apiUrl}/notes/${id}`,
      body,
    );
  }

  deleteNote(id: string, reason?: string | null): Observable<{ success: boolean; data: ApplicationNoteItem }> {
    return this.http.delete<{ success: boolean; data: ApplicationNoteItem }>(`${this.apiUrl}/notes/${id}`, {
      body: { reason: reason || null },
    });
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
    return this.http.post<{ success: boolean; data: unknown; restored?: boolean }>(
      `${this.apiUrl}/history/${id}/restore`,
      { reason: reason || null },
    );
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
