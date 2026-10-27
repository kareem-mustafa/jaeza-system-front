import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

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

  constructor(private http: HttpClient) {}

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
    return this.http.post<PrizeResponse>(
      this.apiUrl,
      { title }
    );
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
    return this.http.put<PrizeResponse>(
      `${this.apiUrl}/${id}`,
      { title }
    );
  }

  /* ------------------------------ Delete ------------------------------ */

  /**
   * DELETE /prizes/:id
   * Response: { success, message }
   * Auth:     admin | supervisor
   */
  deletePrize(id: string): Observable<DeletePrizeResponse> {
    return this.http.delete<DeletePrizeResponse>(
      `${this.apiUrl}/${id}`
    );
  }

  /* ------------------------------- Read ------------------------------- */

  /**
   * GET /prizes
   * Response: { success, data: Prize[] }
   * Auth:     أي مستخدم مسجّل
   */
  getPrizes(): Observable<PrizesResponse> {
    return this.http.get<PrizesResponse>(this.apiUrl);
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
