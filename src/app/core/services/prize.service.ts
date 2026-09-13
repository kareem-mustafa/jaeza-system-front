import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

import { environment } from '../../environments/environment';
import {
  PrizeResponse,
  PrizesResponse,
  PrizeTitle
} from '../models/prize';

@Injectable({ providedIn: 'root' })
export class PrizeService {

  private readonly apiUrl = `${environment.apiUrl}/prizes`;

  constructor(private http: HttpClient) {}

  addPrize(title: PrizeTitle): Observable<PrizeResponse> {
    return this.http.post<PrizeResponse>(this.apiUrl, { title });
  }

  updatePrize(id: string, title: PrizeTitle): Observable<PrizeResponse> {
    return this.http.put<PrizeResponse>(`${this.apiUrl}/${id}`, { title });
  }

  deletePrize(id: string): Observable<{ success: boolean; message: string }> {
    return this.http.delete<{ success: boolean; message: string }>(
      `${this.apiUrl}/${id}`
    );
  }

  getPrizes(): Observable<PrizesResponse> {
    return this.http.get<PrizesResponse>(this.apiUrl);
  }

  getPrizeById(id: string): Observable<PrizeResponse> {
    return this.http.get<PrizeResponse>(`${this.apiUrl}/${id}`);
  }

  getPrizeByTitle(title: string): Observable<PrizesResponse> {
    return this.http.get<PrizesResponse>(
      `${this.apiUrl}/title/${encodeURIComponent(title)}`
    );
  }
}
