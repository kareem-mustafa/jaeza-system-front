import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

import { environment } from '../../environments/environment';
import {
  Award,
  AwardResponse,
  AwardsResponse,
  AwardByIdResponse,
  AwardStatus,
  UpdateAwardStatusRequest,
  AwardStatsResponse,
  ApiResponse
} from '../models/award';

@Injectable({ providedIn: 'root' })
export class AwardService {

  private readonly apiUrl = `${environment.apiUrl}/awards`;

  constructor(private http: HttpClient) {}

  addAward(
    category: string | undefined,
    type: string,
    title: string,
    description: string,
    startDate: string,
    endDate: string,
    status: AwardStatus = 'draft'
  ): Observable<AwardResponse> {
    const body: any = { type, title, description, startDate, endDate, status };
    if (category) body.category = category;
    return this.http.post<AwardResponse>(this.apiUrl, body);
  }

  updateAward(
    id: string,
    category: string | undefined,
    type: string,
    title: string,
    description: string,
    startDate: string,
    endDate: string
  ): Observable<AwardResponse> {
    const body: any = { type, title, description, startDate, endDate };
    if (category) body.category = category;
    return this.http.put<AwardResponse>(`${this.apiUrl}/${id}`, body);
  }

  updateAwardStatus(id: string, status: AwardStatus): Observable<AwardResponse> {
    const body: UpdateAwardStatusRequest = { status };
    return this.http.patch<AwardResponse>(`${this.apiUrl}/${id}/status`, body);
  }

  deleteAward(id: string): Observable<ApiResponse> {
    return this.http.delete<ApiResponse>(`${this.apiUrl}/${id}`);
  }

  getAwards(): Observable<AwardsResponse> {
    return this.http.get<AwardsResponse>(this.apiUrl);
  }

  getAwardById(id: string): Observable<AwardByIdResponse> {
    return this.http.get<AwardByIdResponse>(`${this.apiUrl}/${id}`);
  }

  getAwardsByCategoryId(categoryId: string): Observable<AwardsResponse> {
    return this.http.get<AwardsResponse>(`${this.apiUrl}/category/${categoryId}`);
  }

  getAwardsByTypeId(typeId: string): Observable<AwardsResponse> {
    return this.http.get<AwardsResponse>(`${this.apiUrl}/type/${typeId}`);
  }

  getStats(): Observable<AwardStatsResponse> {
    return this.http.get<AwardStatsResponse>(`${this.apiUrl}/stats`);
  }
}
