import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';

import { environment } from '../../environments/environment';
import { SessionListCache } from '../utils/session-list-cache';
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
/** مرجع مُجمّع (populate) لعرض الاسم بدل الـ id الخام — اختياري لأن ردود الأهلية العادية تبعت الـ ids بس. */
export interface ParticipationUserRef {
  _id: string;
  fullName?: string | null;
  email?: string | null;
  role?: string | null;
}

export interface ParticipationTitleRef {
  _id: string;
  title?: string | null;
}

/** مشاركة واحدة كما تُرسل من `applicanteligibilities.participations[]`. */
export interface ParticipationRecord {
  _id: string | null;
  applicationId: string | null;
  userId: string | null;
  awardId: string | null;
  prizeId: string | null;
  sectorId: string | null;
  submissionYear: number | null;
  submittedAt: string | null;
  applicationStatus: string | null;
  source: 'submission' | 'backfill' | string;
  note: string | null;
  manuallyEditedAt?: string | null;
  manuallyEditedBy?: string | null;
  /** نسخ مُجمّعة من الباك في شاشة التعديلات الاستثنائية — للعرض بالاسم بدل الـ id. */
  user?: ParticipationUserRef | null;
  prize?: ParticipationTitleRef | null;
  sector?: ParticipationTitleRef | null;
  award?: {
    _id: string;
    title?: string | null;
    prize?: ParticipationTitleRef | null;
    sector?: ParticipationTitleRef | null;
  } | null;
  application?: { _id: string; referenceCode?: string | null } | null;
  manuallyEditedByUser?: ParticipationUserRef | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface AwardEligibility {
  canApply: boolean;
  code: 'OK' | 'APPLICANT_PARTICIPATION_RESTRICTED' | 'SUB_AWARD_ALREADY_APPLIED' | string;
  message: string;
  hint: string;
  reason?: string | null;
  eligibilityId?: string | null;
  origin?: 'submission' | 'exception' | string | null;
  nextEligibleYear: number | null;
  lastParticipationYear: number | null;
  lastParticipationId?: string | null;
  lastParticipation?: {
    _id: string | null;
    applicationId?: string | null;
    submissionYear: number | null;
    submittedAt?: string | null;
    applicationStatus?: string | null;
  } | null;
  participations?: ParticipationRecord[];
  blockedUntil: string | null;
  prizeId?: string | null;
  sectorId?: string | null;
  prizeTitle?: string | null;
  sectorTitle?: string | null;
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
  /**
   * نتائج الأهلية مكاشفة 60 ثانية بمفتاح (وحدة الجائزة + الجائزة الفرعية):
   * شاشة اختيار الجائزة تسأل عن كل كارت، والتنقل بين الشاشات يعيد نفس الأسئلة.
   * والباك يفرض القاعدة وقت الإرسال أصلًا فلا خطر من قدمٍ لدقيقة.
   */
  private readonly eligibilityCache = new SessionListCache();
  private static readonly ELIGIBILITY_TTL_MS = 60_000;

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

    return this.eligibilityCache.get(
      `${basePath}:${awardId}`,
      () =>
        this.http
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
          ),
      EligibilityService.ELIGIBILITY_TTL_MS,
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
