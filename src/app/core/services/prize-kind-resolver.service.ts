import { Injectable, inject } from '@angular/core';
import { Observable, of } from 'rxjs';
import { catchError, map, shareReplay, switchMap, tap } from 'rxjs/operators';

import { AwardService } from './award.service';
import { PrizeService } from './prize.service';
import { awardTypeIdOf, refTitle } from '../utils/award-scope';
import { PrizeKind, prizeKindOfTitle } from '../utils/prize-kind';

/**
 * ✅ PrizeKindResolver — يحدّد نوع الجائزة (تفوق / نشر علمي) من الـDB
 * ==================================================================
 *
 * ⚠️ ليه ده محتاج service أصلاً؟
 * الإشعارات بترجّع `awardId` كـ**ObjectId خام** (من غير populate)،
 * والصفحات اللي بتعرض الطلبات ممكن ما يكونش عندها قائمة الجوائز محمّلة.
 * فنلجمي `awardId` → `Prize` بنفسنا:
 *
 *   1. `PrizeService.getPrizes()` — مرة واحدة، متكاشفة (`shareReplay`)
 *   2. `AwardService.getAwardById(awardId)` — عشان نلاقي `award.type`
 *
 * وبعدين نقارن **اسم** الجائزة (مش ObjectId ثابت في الكود).
 *
 * ⚠️ `awardCache` بيخزّن كل award في الـMap عشان نفس الجائزة
 *    بتتكرر في كل إشعار — فمبنعملش request لكل ضغطة.
 */
@Injectable({ providedIn: 'root' })
export class PrizeKindResolver {
  private readonly prizeService = inject(PrizeService);
  private readonly awardService = inject(AwardService);

  /** ✅ قائمة الجوائز — مرة واحدة لكل session */
  private readonly prizes$ = this.prizeService.getPrizes().pipe(
    map((res: any) => (res?.data || []) as PrizeRef[]),
    catchError(() => of([] as PrizeRef[])),
    shareReplay({ bufferSize: 1, refCount: false })
  );

  /** ✅ خريطة `_id → { _id, title }` من قائمة الجوائز */
  private readonly prizeById$ = this.prizes$.pipe(
    map((prizes) => {
      const map = new Map<string, PrizeRef>();
      for (const prize of prizes) {
        if (prize?._id) map.set(String(prize._id), prize);
      }
      return map;
    }),
    shareReplay({ bufferSize: 1, refCount: false })
  );

  /** ✅ كاش الـawards بالـ_id */
  private readonly awardCache = new Map<string, unknown>();

  /**
   * ✅ هل الـ`awardId` ده بتاع جائزة التفوق؟
   *
   * ⚠️ بترجع `null` لو مش متأكد (network error / Unknown award)،
   *    وبتخلّي الـcaller يقرّر الـfallback بدل ما نخمّن.
   */
  isSuperiorityAward$(awardId?: string | null): Observable<boolean | null> {
    const id = awardId ? String(awardId) : '';
    if (!id) return of(null);

    // 1) في الكاش؟
    if (this.awardCache.has(id)) {
      return this.kindFromAward$(this.awardCache.get(id));
    }

    // 2) ولا واحد عمل request قبله؟
    return this.awardService.getAwardById(id).pipe(
      /**
       * ⚠️ رد `GET /api/awards/:id` **مغشوف مرتين**:
       *    `{ success, data: { award: {...} } }`
       *    (حسب `AwardByIdResponse` في `core/models/award.ts`).
       *    فبفكّ الطبقتين، مع fallback للشكل المباشر.
       */
      map((res: any) => res?.data?.award ?? res?.award ?? res?.data ?? res ?? null),
      tap((award) => {
        if (award && typeof award === 'object') this.awardCache.set(id, award);
      }),
      // error → null (مش false)، عشان متقفلش المسار غلط
      catchError(() => of(undefined as unknown)),
      switchMap((award) =>
        award === undefined ? of(null) : this.kindFromAward$(award)
      )
    );
  }

  /** ✅ هل الـ`prizeId` ده بتاع جائزة التفوق؟ */
  isSuperiorityPrize$(prizeId?: string | null): Observable<boolean | null> {
    const id = prizeId ? String(prizeId) : '';
    if (!id) return of(null);

    return this.prizeById$.pipe(
      map((map) => {
        const prize = map.get(id);
        return prize ? prizeKindOfTitle(prize.title) === 'superiority' : null;
      })
    );
  }

  /** ✅ مزامنة: نوع الجائزة من award/prize object لو فيه `title` واضح. */
  prizeKindOfRef(ref: unknown): PrizeKind | null {
    //award.type ممكن يكون populated → عنده title
    const typeTitle = refTitle((ref as Record<string, unknown> | null)?.['type']);
    if (typeTitle) return prizeKindOfTitle(typeTitle);

    // أو العنصر نفسه هو الجائزة
    const ownTitle = refTitle(ref);
    if (ownTitle) return prizeKindOfTitle(ownTitle);

    return null;
  }

  /**
   * ✅ award → boolean (async، لأن ممكن نحتاج نلجّل في قائمة الجوائز
   *    لو `award.type` رجع ObjectId خام من غير populate).
   */
  private kindFromAward$(award: unknown): Observable<boolean | null> {
    if (!award) return of(null);

    const kind = this.prizeKindOfRef(award);
    if (kind) return of(kind === 'superiority');

    // `type` raw ObjectId → نلجّاه في قائمة الجوائز المحمّلة
    const typeId = awardTypeIdOf(award);
    if (!typeId) return of(null);

    return this.prizeById$.pipe(
      map((map) => {
        const prize = map.get(String(typeId));
        return prize ? prizeKindOfTitle(prize.title) === 'superiority' : null;
      })
    );
  }
}

/** ✅ شكل الجائزة اللي بنحتاجه من `GET /api/prizes` */
interface PrizeRef {
  _id?: string;
  title?: string;
}
