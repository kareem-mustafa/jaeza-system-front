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
} from '../models/prize';

@Injectable({ providedIn: 'root' })
export class PrizeService {

  private readonly apiUrl = `${environment.apiUrl}/prizes`;

  constructor(private http: HttpClient) {}

  /* ------------------------------ Create ------------------------------ */

  /**
   * POST /prizes
   * Body: { title }
   * Response: { success, message, data: Prize }
   *
   * ⚠️ ملاحظة: الباك يقبل duplicates (مفيش unique index)
   * لازم تتحقق من الوجود قبل الإضافة من الفرونت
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
   * Body: { title }
   * Response: { success, message, data: Prize }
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
   */
  getPrizes(): Observable<PrizesResponse> {
    return this.http.get<PrizesResponse>(this.apiUrl);
  }

  /**
   * GET /prizes/:id
   * Response: { success, data: Prize }
   * ⚠️ data مباشرة (مش nested زي Award)
   */
  getPrizeById(id: string): Observable<PrizeResponse> {
    return this.http.get<PrizeResponse>(
      `${this.apiUrl}/${id}`
    );
  }

  /**
   * GET /prizes/title/:title
   * Response: { success, data: Prize[] }
   *
   * ⚠️ مهم: encodeURIComponent مطلوب لأن العناوين عربية + فيها مسافات
   * ⚠️ الباك بيرجع 404 لو مفيش نتائج (عكس Category)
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
   * (اللي مش بتقبل Categories)
   */
  static isScientificPublishing(
    prize: Prize | null | undefined
  ): boolean {
    if (!prize) return false;
    return prize.title === 'جائزة مساهمة تكليف النشر العلمى';
  }
}
