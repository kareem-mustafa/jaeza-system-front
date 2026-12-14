import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { shareReplay, tap } from 'rxjs/operators';

import { environment } from '../../environments/environment';
import {
  PrizeResponse,
  PrizesResponse,
  DeletePrizeResponse,
  PrizeTitle,
  Prize,
  SCIENTIFIC_PUBLISHING_TITLE,
} from '../models/prize';

/**
 * ✅ PrizeService
 * مطابق تماماً لـ:
 *   - controller/global/prize.js
 *   - routes/global/prize.js
 *   - models/global/Prize.js
 */
@Injectable({ providedIn: 'root' })
export class PrizeService {

  private readonly apiUrl = `${environment.apiUrl}/prizes`;

  /** قائمة الجوائز مكاشفة للجلسة (تُطلب في شاشات كثيرة) وتُبطل عند أي كتابة. */
  private prizesCache$: Observable<PrizesResponse> | null = null;

  constructor(private http: HttpClient) {}

  private invalidatePrizes(): void {
    this.prizesCache$ = null;
  }

  /* ------------------------------ Create ------------------------------ */

  /**
   * POST /prizes
   * Body:     { title }
   * Response: { success, message, data: Prize }
   * Auth:     admin | supervisor
   *
   * ✅ الباك عنده فهرس unique على title
   *    فإذا حاولت إضافة جائزة موجودة → 409 مع رسالة عربية
   *    (لا تحتاج إلى تحقق يدوي من الفرونت)
   */
  addPrize(title: PrizeTitle): Observable<PrizeResponse> {
    return this.http
      .post<PrizeResponse>(this.apiUrl, { title })
      .pipe(tap({ next: () => this.invalidatePrizes() }));
  }

  /* ------------------------------ Update ------------------------------ */

  /**
   * PUT /prizes/:id
   * Body:     { title }
   * Response: { success, message, data: Prize }
   * Auth:     admin | supervisor
   */
  updatePrize(
    id: string,
    title: PrizeTitle
  ): Observable<PrizeResponse> {
    return this.http
      .put<PrizeResponse>(`${this.apiUrl}/${id}`, { title })
      .pipe(tap({ next: () => this.invalidatePrizes() }));
  }

  /* ------------------------------ Delete ------------------------------ */

  /**
   * DELETE /prizes/:id
   * Response: { success, message }
   * Auth:     admin | supervisor
   */
  deletePrize(id: string): Observable<DeletePrizeResponse> {
    return this.http
      .delete<DeletePrizeResponse>(`${this.apiUrl}/${id}`)
      .pipe(tap({ next: () => this.invalidatePrizes() }));
  }

  /* ------------------------------- Read ------------------------------- */

  /**
   * GET /prizes
   * Response: { success, data: Prize[] }
   * Auth:     أي مستخدم مسجّل
   */
  getPrizes(): Observable<PrizesResponse> {
    if (!this.prizesCache$) {
      this.prizesCache$ = this.http.get<PrizesResponse>(this.apiUrl).pipe(
        shareReplay({ bufferSize: 1, refCount: true }),
        tap({
          error: () => {
            this.prizesCache$ = null;
          },
        }),
      );
    }
    return this.prizesCache$;
  }

  /**
   * GET /prizes/:id
   * Response: { success, data: Prize }   ← ✅ مباشرة (ليس nested)
   * Auth:     أي مستخدم مسجّل
   */
  getPrizeById(id: string): Observable<PrizeResponse> {
    return this.http.get<PrizeResponse>(
      `${this.apiUrl}/${id}`
    );
  }

  /**
   * GET /prizes/title/:title
   * Response: { success, data: Prize[] }
   * Auth:     أي مستخدم مسجّل
   *
   * ⚠️ encodeURIComponent مطلوب (عناوين عربية + مسافات)
   * ⚠️ يعيد الباك 404 إذا لم توجد نتائج (عكس Category)
   */
  getPrizeByTitle(title: string): Observable<PrizesResponse> {
    const encoded = encodeURIComponent(title);
    return this.http.get<PrizesResponse>(
      `${this.apiUrl}/title/${encoded}`
    );
  }

  /* ------------------------------ Helpers ----------------------------- */

  /**
   * ✅ التحقق إذا كانت الجائزة Scientific Publishing
   * (التي لا تقبل Categories)
   */
  static isScientificPublishing(
    prize: Prize | null | undefined
  ): boolean {
    if (!prize) return false;
    return prize.title === SCIENTIFIC_PUBLISHING_TITLE;
  }
}
