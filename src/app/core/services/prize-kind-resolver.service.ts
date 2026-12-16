import { Injectable, inject } from '@angular/core';
import { Observable, of } from 'rxjs';
import { catchError, map, shareReplay, switchMap, tap } from 'rxjs/operators';

import { AwardService } from './award.service';
import { PrizeService } from './prize.service';
import { CategoryService } from './category.service';
import { awardTypeIdOf, refTitle } from '../utils/award-scope';
import { PrizeKind, prizeKindOfTitle } from '../utils/prize-kind';
import { AwardKind, awardKindOfApplication } from '../utils/award-kind';
import { isHumanitiesSectorTitle, sectorKindOfAward } from '../utils/sector-kind';

/**
 * ✅ PrizeKindResolver — يحدّد نوع الجائزة (تفوق / نشر علمي) من الـDB
 * ==================================================================
 *
 * ⚠️ لماذا يحتاج هذا service أصلًا؟
 * تعيد الإشعارات `awardId` كـ**ObjectId خام** (من غير populate)،
 * والصفحات التي تعرض الطلبات قد لا يكون لديها قائمة الجوائز محمّلة.
 * فنلَجّي `awardId` → `Prize` بأنفسنا:
 *
 *   1. `PrizeService.getPrizes()` — مرة واحدة، متكاشفة (`shareReplay`)
 *   2. `AwardService.getAwardById(awardId)` — لكي نلاقي `award.type`
 *
 * وبعد ذلك نقارن **اسم** الجائزة (وليس ObjectId ثابت في الكود).
 *
 * ⚠️ يخزّن `awardCache` كل award في الـMap لأن نفس الجائزة
 *    تتكرر في كل إشعار — فلا نعمل request لكل ضغطة.
 */
@Injectable({ providedIn: 'root' })
export class PrizeKindResolver {
  private readonly prizeService = inject(PrizeService);
  private readonly awardService = inject(AwardService);
  private readonly categoryService = inject(CategoryService);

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
   * ✅ نوع الجائزة (PrizeKind) من `awardId` — أو `null` إذا تعذّر تحديده.
   */
  awardKind$(awardId?: string | null): Observable<PrizeKind | null> {
    const id = awardId ? String(awardId) : '';
    if (!id) return of(null);

    if (this.awardCache.has(id)) {
      return this.kindFromAward$(this.awardCache.get(id));
    }

    return this.awardService.getAwardById(id).pipe(
      map((res: any) => res?.data?.award ?? res?.award ?? res?.data ?? res ?? null),
      tap((award) => {
        if (award && typeof award === 'object') this.awardCache.set(id, award);
      }),
      catchError(() => of(undefined as unknown)),
      switchMap((award) =>
        award === undefined ? of(null) : this.kindFromAward$(award)
      )
    );
  }

  /** ✅ قائمة القطاعات — مرة واحدة لكل session (لربط `category` بالعنوان). */
  private readonly categoriesById$ = this.categoryService.getCategories().pipe(
    map((res: any) => (res?.data || []) as Array<{ _id?: string; title?: string }>),
    catchError(() => of([] as Array<{ _id?: string; title?: string }>)),
    map((categories) => {
      const map = new Map<string, string>();
      for (const category of categories) {
        if (category?._id && category?.title) map.set(String(category._id), String(category.title));
      }
      return map;
    }),
    shareReplay({ bufferSize: 1, refCount: false })
  );

  /**
   * ✅ AwardKind الكامل (نوع الجائزة + القطاع) من `awardId` — لتوجيه الإشعارات.
   */
  awardKindFull$(awardId?: string | null): Observable<AwardKind | null> {
    const id = awardId ? String(awardId) : '';
    if (!id) return of(null);

    const fromAward = (award: unknown): Observable<AwardKind | null> => {
      if (!award || typeof award !== 'object') return of(null);
      const byTitles = awardKindOfApplication({ awardId: award });
      if (byTitles) return of(byTitles);

      const categoryRef = (award as Record<string, unknown>)['category'];
      const categoryTitle =
        refTitle(categoryRef) ||
        (typeof categoryRef === 'string' ? '' : '');
      const categoryId =
        typeof categoryRef === 'string'
          ? categoryRef
          : refTitle(categoryRef)
            ? ''
            : String((categoryRef as Record<string, unknown> | null)?.['_id'] ?? '');

      const sector$ = categoryTitle
        ? of(sectorKindOfAward({ category: { title: categoryTitle } }))
        : categoryId
          ? this.categoriesById$.pipe(
              map((map) => {
                const title = map.get(categoryId) ?? '';
                return title ? (isHumanitiesSectorTitle(title) ? 'human' : 'general') : null;
              })
            )
          : of(null);

      return this.kindFromAward$(award).pipe(
        switchMap((family) =>
          sector$.pipe(
            map((sector) => {
              if (family === 'scientific-publishing') return 'scientific-publishing' as AwardKind;
              if (family === 'superiority-human') return 'superiority-human' as AwardKind;
              if (family === 'superiority') return sector === 'human' ? ('superiority-human' as AwardKind) : sector === 'general' ? ('superiority-science' as AwardKind) : null;
              if (family === 'appreciation') return sector === 'human' ? ('appreciation-human' as AwardKind) : sector === 'general' ? ('appreciation-science' as AwardKind) : null;
              if (family === 'encouraging') return sector === 'human' ? ('encouraging-human' as AwardKind) : sector === 'general' ? ('encouraging-science' as AwardKind) : null;
              return null;
            })
          )
        )
      );
    };

    if (this.awardCache.has(id)) return fromAward(this.awardCache.get(id));

    return this.awardService.getAwardById(id).pipe(
      map((res: any) => res?.data?.award ?? res?.award ?? res?.data ?? res ?? null),
      tap((award) => {
        if (award && typeof award === 'object') this.awardCache.set(id, award);
      }),
      catchError(() => of(undefined as unknown)),
      switchMap((award) => (award === undefined ? of(null) : fromAward(award)))
    );
  }

  /**
   * ✅ هل يكون هذا الـ`awardId` خاصًا بجائزة التفوق؟
   *
   * ⚠️ تعيد `null` لم تكن متأكدًا (network error / Unknown award)،
   *    وتُخلّي الـcaller يقرّر الـfallback بدلًا من أن نخمّن.
   */
  isSuperiorityAward$(awardId?: string | null): Observable<boolean | null> {
    return this.awardKind$(awardId).pipe(
      map((kind) => (kind === null ? null : kind === 'superiority'))
    );
  }

  /** ✅ هل الـ`prizeId` هذا خاص بجائزة التفوق؟ */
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

  /** ✅ مزامنة: نوع الجائزة من award/prize object إذا وُجد `title` واضح. */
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
   * ✅ award → PrizeKind (async، لأن ربما نحتاج نلَجّي في قائمة الجوائز
   *    إن أعاد `award.type` ObjectId خام من غير populate).
   */
  private kindFromAward$(award: unknown): Observable<PrizeKind | null> {
    if (!award) return of(null);

    const kind = this.prizeKindOfRef(award);
    if (kind) return of(kind);

    // `type` raw ObjectId → نلَجّيه في قائمة الجوائز المحمّلة
    const typeId = awardTypeIdOf(award);
    if (!typeId) return of(null);

    return this.prizeById$.pipe(
      map((map) => {
        const prize = map.get(String(typeId));
        return prize ? prizeKindOfTitle(prize.title) : null;
      })
    );
  }
}

/** ✅ شكل الجائزة التي نحتاجها من `GET /api/prizes` */
interface PrizeRef {
  _id?: string;
  title?: string;
}
