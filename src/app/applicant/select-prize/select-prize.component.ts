import { Component, OnInit, OnDestroy } from '@angular/core';
import { Router } from '@angular/router';
import { Subject, takeUntil, forkJoin, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';

import { PrizeService } from '../../core/services/prize.service';
import { CategoryService } from '../../core/services/category.service';
import { Prize } from '../../core/models/prize';

@Component({
  selector: 'app-select-prize',
  templateUrl: './select-prize.component.html',
  styleUrls: ['./select-prize.component.css'],
})
export class SelectPrizeComponent implements OnInit, OnDestroy {

  prizes: Prize[] = [];
  loading = false;
  error = '';

  /* خريطة: prizeId → عنده قطاعات؟ */
  private prizeHasSectors = new Map<string, boolean>();

  /* الجائزة اللي بيتحقق منها حالياً (لعرض سبينر على الزرار) */
  checkingPrizeId: string | null = null;

  private destroy$ = new Subject<void>();

  constructor(
    private prizeService: PrizeService,
    private categoryService: CategoryService,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.loadPrizes();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  /* ============================================================
     Load Prizes
  ============================================================ */
  loadPrizes(): void {
    this.loading = true;
    this.error = '';

    this.prizeService.getPrizes()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          this.prizes = res.data || [];
          this.loading = false;
          this.checkSectorsForAllPrizes();
        },
        error: (err) => {
          this.error =
            err?.error?.message ||
            err?.message ||
            'حدث خطأ أثناء تحميل الجوائز';
          this.loading = false;
        },
      });
  }

  /* ============================================================
     تحديد هل كل جائزة عندها قطاعات (بالتوازي)
  ============================================================ */
  private checkSectorsForAllPrizes(): void {
    if (!this.prizes.length) return;

    const requests = this.prizes.map((prize) =>
      this.categoryService.getCategoriesByTypeId(prize._id).pipe(
        map((res) => ({
          id: prize._id,
          has: !!res?.success && (res.data?.length || 0) > 0,
        })),
        catchError(() => of({ id: prize._id, has: false }))
      )
    );

    forkJoin(requests)
      .pipe(takeUntil(this.destroy$))
      .subscribe((results) => {
        results.forEach(({ id, has }) => this.prizeHasSectors.set(id, has));
      });
  }

  /* ============================================================
     عند اختيار جائزة
  ============================================================ */
  onSelectPrize(prize: Prize): void {
    if (!prize?._id) return;

    // امنع الضغط المتكرر أثناء التحقق
    if (this.checkingPrizeId) return;

    const hasSectors = this.prizeHasSectors.get(prize._id);

    /* لو لسه بيتحقق → نتحقق فوراً */
    if (hasSectors === undefined) {
      this.resolvePrizeRoute(prize);
      return;
    }

    this.navigateBySectors(prize._id, hasSectors);
  }

  /* ============================================================
     Resolve route (لما الـ check لسه ما خلصش)
  ============================================================ */
  private resolvePrizeRoute(prize: Prize): void {
    this.checkingPrizeId = prize._id;

    this.categoryService.getCategoriesByTypeId(prize._id)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          this.checkingPrizeId = null;
          const has = !!res?.success && (res.data?.length || 0) > 0;
          this.prizeHasSectors.set(prize._id, has);
          this.navigateBySectors(prize._id, has);
        },
        error: () => {
          this.checkingPrizeId = null;
          this.prizeHasSectors.set(prize._id, false);
          this.navigateBySectors(prize._id, false);
        },
      });
  }

  /* ============================================================
     Navigate حسب وجود القطاعات
  ============================================================ */
  private navigateBySectors(prizeId: string, hasSectors: boolean): void {
    if (hasSectors) {
      this.router.navigate(['/applicant/select-sector'], {
        queryParams: { prizeId },
      });
    } else {
      this.router.navigate(['/applicant/select-award'], {
        queryParams: { prizeId },
      });
    }
  }

  /* ============================================================
     Helpers — للاستخدام في الـ template
  ============================================================ */

  /** هل الجائزة عندها قطاعات؟ (undefined = لسه بيتحقق) */
  hasSectors(prize: Prize): boolean | undefined {
    return this.prizeHasSectors.get(prize._id);
  }

  /** هل الجائزة دي بيتحقق منها حالياً؟ (لعرض سبينر على الزرار) */
  isChecking(prize: Prize): boolean {
    return this.checkingPrizeId === prize._id;
  }
}
