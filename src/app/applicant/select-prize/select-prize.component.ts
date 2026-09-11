import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';

import { PrizeService } from '../../core/services/prize.service';
import { Prize } from '../../core/models/prize';

@Component({
  selector: 'app-select-prize',
  templateUrl: './select-prize.component.html',
  styleUrls: ['./select-prize.component.css']
})
export class SelectPrizeComponent implements OnInit {

  prizes: Prize[] = [];
  loading = false;
  error = '';

  constructor(
    private prizeService: PrizeService,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.loadPrizes();
  }

  loadPrizes(): void {
    this.loading = true;
    this.error = '';

    this.prizeService.getPrizes().subscribe({
      next: (res) => {
        this.prizes = res.data || [];
        this.loading = false;
      },
      error: (err) => {
        console.error('خطأ في جلب الجوائز', err);
        this.error =
          err?.error?.message ||
          err?.message ||
          'حدث خطأ أثناء تحميل الجوائز';
        this.loading = false;
      }
    });
  }

  /**
   * عند اختيار جائزة → الانتقال لصفحة اختيار القطاع
   */
  onSelectPrize(prize: Prize): void {
    if (!prize?._id) return;

    this.router.navigate(
      ['/select-sector'],
      {
        queryParams: { awardId: prize._id }
      }
    );
  }
}
