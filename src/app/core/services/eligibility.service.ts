import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';

import { environment } from '../../environments/environment';
import { Award } from '../models/award';
import { awardCategoryTitleOf, awardTypeTitleOf } from '../utils/award-scope';
import { prizeKindOfTitle } from '../utils/prize-kind';
import { isHumanitiesSectorTitle, sectorKindOfAward } from '../utils/sector-kind';

/**
 * أهلية التقديم على جائزة فرعية — نفس ما يحسبه الباك وقت الإرسال
 * (`middleware/eligibilityGate`): طلب واحد لكل جائزة فرعية، وفترة
 * انتظار خمس سنوات بعد آخر مشاركة. الواجهة تسأل قبل التقديم حتى
 * تظهر الرسالة على الكارت ويُعطَّل الزر، بدل خطأ 403 بعد ملء الفورم.
 */
export interface AwardEligibility {
  canApply: boolean;
  code: 'OK' | 'APPLICANT_PARTICIPATION_RESTRICTED' | 'SUB_AWARD_ALREADY_APPLIED' | string;
  message: string;
  hint: string;
  nextEligibleYear: number | null;
  lastParticipationYear: number | null;
  blockedUntil: string | null;
}

interface EligibilityResponse extends AwardEligibility {
  success?: boolean;
}

/**
 * قاعدة API الخاصة بوحدة الجائزة (بدون `/applications`)، أو `null` إذا كانت
 * الجائزة لا تخضع لقواعد الأهلية (النشر العلمي) أو لا يمكن تحديد نوعها.
 * الاختيار general/human لا يغيّر النتيجة — الباك يشتق الجائزة والقطاع من
 * `awardId` نفسه — لكننا نمرّر القطاع المعروف قدر الإمكان.
 */
export const eligibilityBaseForAward = (
  award: unknown,
  sectorTitle?: string | null,
  prizeTitle?: string | null,
): string | null => {
  if (!award || typeof award !== 'object') return null;

  const family =
    prizeKindOfTitle(awardTypeTitleOf(award as Award)) ??
    prizeKindOfTitle(prizeTitle) ??
    prizeKindOfTitle((award as { title?: string }).title) ??
    prizeKindOfTitle(award);
  if (!family || family === 'scientific-publishing') return null;

  const baseFamily =
    family === 'superiority-human' ? 'superiority' : family;
  const human =
    family === 'superiority-human' ||
    isHumanitiesSectorTitle(sectorTitle) ||
    isHumanitiesSectorTitle(awardCategoryTitleOf(award as Award)) ||
    sectorKindOfAward(award) === 'human';

  return `${baseFamily}/${human ? 'human' : 'general'}`;
};

@Injectable({ providedIn: 'root' })
export class EligibilityService {
  constructor(private http: HttpClient) {}

  /**
   * يسأل الباك عن أهلية المستخدم الحالي لجائزة فرعية معينة.
   * فشل الطلب يُرجع `null` (fail-open): لا نمنع التقديم بسبب عطل شبكة،
   * والباك ما زال يفرض القاعدة وقت الإرسال. الطلب صامت (`X-Silent-Error`)
   * لأن الكارت نفسه يعرض السبب عند المنع.
   */
  getEligibility(
    basePath: string,
    awardId: string,
  ): Observable<AwardEligibility | null> {
    if (!basePath || !awardId) return of(null);

    return this.http
      .get<EligibilityResponse>(
        `${environment.apiUrl}/${basePath}/applications/eligibility`,
        {
          params: { awardId },
          headers: { 'X-Silent-Error': 'true' },
        },
      )
      .pipe(
        map((res) => (res ? res : null)),
        catchError(() => of(null)),
      );
  }

  /** أهلية جائزة من كائن الـAward مباشرة — `null` لجوائز النشر العلمي. */
  getEligibilityForAward(
    award: Award,
    sectorTitle?: string | null,
    prizeTitle?: string | null,
  ): Observable<AwardEligibility | null> {
    const basePath = eligibilityBaseForAward(award, sectorTitle, prizeTitle);
    if (!basePath || !award?._id) return of(null);
    return this.getEligibility(basePath, award._id);
  }
}
