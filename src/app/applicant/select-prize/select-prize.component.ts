import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';

import { PrizeService } from '../../core/services/prize.service';
import { CategoryService } from '../../core/services/category.service';
import { Prize } from '../../core/models/prize';

@Component({
  selector: 'app-select-prize',
  templateUrl: './select-prize.component.html',
  styleUrls: ['./select-prize.component.css'],
})
export class SelectPrizeComponent implements OnInit {
  prizes: Prize[] = [];
  loading = false;
  error = '';

  /* خريطة: prizeId → عنده قطاعات؟ */
  private prizeHasSectors = new Map<string, boolean>();
  checkingPrize = false;

  constructor(
    private prizeService: PrizeService,
    private categoryService: CategoryService,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.loadPrizes();
  }

  /* ============================================================
     Load Prizes
  ============================================================ */
  loadPrizes(): void {
    this.loading = true;
    this.error = '';

    this.prizeService.getPrizes().subscribe({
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
     تحديد هل كل جائزة عندها قطاعات
  ============================================================ */
  private checkSectorsForAllPrizes(): void {
    this.prizes.forEach((prize) => {
      this.categoryService.getCategoriesByTypeId(prize._id).subscribe({
        next: (res) => {
          const has = !!res?.success && (res.data?.length || 0) > 0;
          this.prizeHasSectors.set(prize._id, has);
        },
        error: () => {
          this.prizeHasSectors.set(prize._id, false);
        },
      });
    });
  }

  /* ============================================================
     عند اختيار جائزة
  ============================================================ */
  onSelectPrize(prize: Prize): void {
    if (!prize?._id) return;

    const hasSectors = this.prizeHasSectors.get(prize._id);

    /* لو لسه بيتحقق → نتحقق فوراً */
    if (hasSectors === undefined) {
      this.resolvePrizeRoute(prize);
      return;
    }

    if (hasSectors) {
      // عندها قطاعات → روح لاختيار القطاع
      this.router.navigate(['/applicant/select-sector'], {
        queryParams: { prizeId: prize._id },
      });
    } else {
      // ملهاش قطاعات → روح مباشرة على الجوائز
      this.router.navigate(['/applicant/select-award'], {
        queryParams: { prizeId: prize._id },
      });
    }
  }

  /* ============================================================
     Resolve route (لما الـ check لسه ما خلصش)
  ============================================================ */
  private resolvePrizeRoute(prize: Prize): void {
    this.checkingPrize = true;

    this.categoryService.getCategoriesByTypeId(prize._id).subscribe({
      next: (res) => {
        this.checkingPrize = false;
        const has = !!res?.success && (res.data?.length || 0) > 0;
        this.prizeHasSectors.set(prize._id, has);

        if (has) {
          this.router.navigate(['/applicant/select-sector'], {
            queryParams: { prizeId: prize._id },
          });
        } else {
          this.router.navigate(['/applicant/select-award'], {
            queryParams: { prizeId: prize._id },
          });
        }
      },
      error: () => {
        this.checkingPrize = false;
        // لو حصل خطأ → اعتبر إنه ملهاش قطاعات
        this.prizeHasSectors.set(prize._id, false);
        this.router.navigate(['/applicant/select-award'], {
          queryParams: { prizeId: prize._id },
        });
      },
    });
  }

  /* ============================================================
     Helper (اختياري) — لإظهار بادج في الـ template
  ============================================================ */
  hasSectors(prize: Prize): boolean | undefined {
    return this.prizeHasSectors.get(prize._id);
  }
}
