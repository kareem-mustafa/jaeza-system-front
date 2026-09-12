import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

import { environment } from '../../environments/environment';
import {
  PrizeResponse,
  PrizesResponse,
  ApiResponse,
  PrizeTitle
} from '../models/prize';

@Injectable({
  providedIn: 'root'
})
export class PrizeService {

  private readonly apiUrl = `${environment.apiUrl}/prizes`;

  constructor(private http: HttpClient) {}

  // إضافة جائزة
  addPrize(title: PrizeTitle): Observable<PrizeResponse> {
    return this.http.post<PrizeResponse>(
      this.apiUrl,
      { title }
    );
  }

  // تعديل جائزة
  updatePrize(id: string, title: PrizeTitle): Observable<PrizeResponse> {
    return this.http.put<PrizeResponse>(
      `${this.apiUrl}/${id}`,
      { title }
    );
  }

  // حذف جائزة
  deletePrize(id: string): Observable<ApiResponse> {
    return this.http.delete<ApiResponse>(
      `${this.apiUrl}/${id}`
    );
  }

  // جلب جميع الجوائز
  getPrizes(): Observable<PrizesResponse> {
    return this.http.get<PrizesResponse>(
      this.apiUrl
    );
  }

  // جلب جائزة بواسطة ID
  getPrizeById(id: string): Observable<PrizeResponse> {
    return this.http.get<PrizeResponse>(
      `${this.apiUrl}/${id}`
    );
  }

  // جلب الجائزة بواسطة الاسم
  getPrizeByTitle(title: string): Observable<PrizesResponse> {
    return this.http.get<PrizesResponse>(
      `${this.apiUrl}/title/${encodeURIComponent(title)}`
    );
  }
}
