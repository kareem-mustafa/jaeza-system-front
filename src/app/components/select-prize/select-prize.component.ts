import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  OnDestroy,
  OnInit,
} from '@angular/core';
import { Router } from '@angular/router';
import { Subject, takeUntil } from 'rxjs';

import { PrizeService } from '../../core/services/prize.service';
import { SelectedPrizeService } from '../../core/services/selected-prize.service';
import { AuthService } from '../../core/services/auth.service';
import { Prize } from '../../core/models/prize';
import { UserRole } from '../../core/models/auth';
import { getComponentErrorMessage } from '../../core/utils/error-presentation';

const DASHBOARD_BY_ROLE: Record<UserRole, string> = {
  admin: '/admin/dashboard',
  supervisor: '/supervisor/dashboard',
  judge: '/judge/dashboard',
  applicant: '/applicant/dashboard',
};

@Component({
  selector: 'app-select-prize',
  templateUrl: './select-prize.component.html',
  styleUrls: ['./select-prize.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SelectPrizeComponent implements OnInit, OnDestroy {
  prizes: Prize[] = [];
  loading = false;
  error = '';

  readonly currentYear = new Date().getFullYear();

  /** بيمنع الضغط على أكتر من كارت في نفس الوقت */
  checkingPrizeId: string | null = null;

  private readonly destroy$ = new Subject<void>();

  constructor(
    private prizeService: PrizeService,
    private selectedPrizeService: SelectedPrizeService,
    private authService: AuthService,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.loadPrizes();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  loadPrizes(): void {
    this.loading = true;
    this.error = '';
    this.cdr.markForCheck();

    this.prizeService
      .getPrizes()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          this.prizes = res.data || [];
          this.loading = false;
          this.cdr.markForCheck();
        },
        error: (err) => {
          this.error = getComponentErrorMessage(err, 'حدث خطأ أثناء تحميل الجوائز');
          this.loading = false;
          this.cdr.markForCheck();
        },
      });
  }

  /**
   * مساهمة تكاليف النشر العلمي → الداشبورد على طول.
   * أي جائزة تانية → اختيار القطاع الأول (`/<role>/select-sector`) لكل الأدوار.
   */
  onSelectPrize(prize: Prize): void {
    if (!prize?._id || this.checkingPrizeId) return;

    const role = this.authService.getCurrentUser()?.role;
    if (!role) {
      this.router.navigate(['/sign-in']);
      return;
    }

    this.selectedPrizeService.selectPrize(prize);

    if (this.isPublishingPrize(prize.title)) {
      this.router.navigate([DASHBOARD_BY_ROLE[role]]);
      return;
    }

    this.router.navigate([`/${role}/select-sector`], {
      queryParams: { prizeId: prize._id, prizeTitle: prize.title },
    });
  }

  isChecking(prize: Prize): boolean {
    return this.checkingPrizeId === prize._id;
  }

  trackByPrizeId(_: number, prize: Prize): string {
    return prize._id;
  }

  getPrizeStyle(title: string, index: number): string {
    const t = (title || '').trim();

    if (t.includes('النشر العلم')) return 'prize-cyan';
    if (t.includes('تقديرية')) return 'prize-purple';
    if (t.includes('تشجيعية')) return 'prize-orange';
    if (t.includes('تفوق')) return 'prize-green';

    return ['prize-cyan', 'prize-purple', 'prize-orange', 'prize-green'][index % 4];
  }

  getPrizeIcon(title: string): string {
    const t = (title || '').trim();

    if (t.includes('النشر العلم')) return 'fa-solid fa-flask-vial';
    if (t.includes('تقديرية')) return 'fa-solid fa-crown';
    if (t.includes('تشجيعية')) return 'fa-solid fa-rocket';
    if (t.includes('تفوق')) return 'fa-solid fa-medal';

    return 'fa-solid fa-award';
  }

  getPrizeDescription(title: string): string {
    const t = (title || '').trim();

    if (t.includes('النشر العلم'))
      return 'لنشر الأبحاث العلمية في المجلات العالمية المُصنّفة (WOS / Scopus)';
    if (t.includes('تقديرية'))
      return 'للأساتذة والباحثين المتميزين ذوي الإسهامات العلمية الرائدة';
    if (t.includes('تشجيعية'))
      return 'لتشجيع الباحثين الشباب وأعضاء هيئة التدريس على البحث العلمي';
    if (t.includes('تفوق'))
      return 'للتفوق العلمي والأكاديمي والإداري في مختلف المجالات';

    return 'نظام متكامل لتقديم وإدارة طلبات الجائزة';
  }

  private isPublishingPrize(title: string): boolean {
    return (title || '').includes('النشر العلم');
  }
}