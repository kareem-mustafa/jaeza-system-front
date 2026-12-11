import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { AwardKindConfig } from './award-kinds.config';

interface AwardApiResponse<T> {
  data: T;
  message?: string;
}

interface AwardApplicationIdentity {
  _id: string;
  status?: string;
}

export interface DraftSaveResult {
  id: string;
  created: boolean;
  application: AwardApplicationIdentity;
}

/**
 * خدمة واحدة لحفظ المسودة والتقديم لكل الجوائز.
 * أول حفظ ينشئ (POST)، وكل حفظ لاحق يعدّل نفس المسودة (PUT) بدون تكرار.
 */
@Injectable({ providedIn: 'root' })
export class AwardDraftService {
  private readonly http = inject(HttpClient);

  saveDraft(
    config: AwardKindConfig,
    applicationId: string | null,
    formData: FormData,
  ): Observable<DraftSaveResult> {
    if (applicationId) {
      return this.http
        .put<AwardApiResponse<AwardApplicationIdentity>>(
          config.api.update(applicationId),
          formData,
        )
        .pipe(
          map((res) => ({
            id: res.data?._id || applicationId,
            created: false,
            application: res.data,
          })),
        );
    }

    return this.http
      .post<AwardApiResponse<AwardApplicationIdentity>>(config.api.create, formData)
      .pipe(
        map((res) => ({
          id: res.data?._id,
          created: true,
          application: res.data,
        })),
      );
  }

  submit(
    config: AwardKindConfig,
    applicationId: string | null,
    formData: FormData,
  ): Observable<DraftSaveResult> {
    return this.saveDraft(config, applicationId, formData);
  }
}
