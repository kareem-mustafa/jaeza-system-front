import { Component, OnInit, OnDestroy } from '@angular/core';
import { Router } from '@angular/router';
import { Subject, takeUntil, forkJoin, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';

import { PrizeService } from '../../core/services/prize.service';
import { CategoryService } from '../../core/services/category.service';
import { SelectedPrizeService } from '../../core/services/selected-prize.service';
import { AuthService } from '../../core/services/auth.service';
import { Prize } from '../../core/models/prize';
import { UserRole } from '../../core/models/auth';
import { getComponentErrorMessage } from '../../core/utils/error-presentation';

@Component({
  selector: 'app-select-prize',
  templateUrl: './select-prize.component.html',
  styleUrls: ['./select-prize.component.css'],
})
export class SelectPrizeComponent implements OnInit, OnDestroy {

  prizes: Prize[] = [];
  loading = false;
  error = '';

  readonly currentYear = new Date().getFullYear();

  private prizeHasSectors = new Map<string, boolean>();
  checkingPrizeId: string | null = null;

  private destroy$ = new Subject<void>();

  constructor(
    private prizeService: PrizeService,
    private categoryService: CategoryService,
    private selectedPrizeService: SelectedPrizeService,
    private authService: AuthService,
    private router: Router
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

    this.prizeService.getPrizes()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          this.prizes = res.data || [];
          this.loading = false;
          this.checkSectorsForAllPrizes();
        },
        error: (err) => {
          this.error = getComponentErrorMessage(
            err,
            'حدث خطأ أثناء تحميل الجوائز'
          );
          this.loading = false;
        },
      });
  }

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
     ✅ عند اختيار الجائزة
  ============================================================ */
  onSelectPrize(prize: Prize): void {
    if (!prize?._id) return;
    if (this.checkingPrizeId) return;

    // ✅ 1) احفظ الجائزة المختارة في الـ service (localStorage + BehaviorSubject)
    this.selectedPrizeService.selectPrize(prize);

    const role = this.authService.getCurrentUser()?.role;

    // ✅ 2) الأدمن → روح على صفحة التقارير مباشرة
    if (role === 'admin') {
      this.router.navigate(['/admin/dashboard']);
      return;
    }

    // ✅ 3) المتقدم → دشبورد المتقدم
    if (role === 'applicant') {
      this.router.navigate(['/applicant/dashboard']);
      return;
    }

    // ✅ 4) باقي الأدوار
    this.navigateByRole(role);
  }

  private resolvePrizeRoute(prize: Prize): void {
    this.checkingPrizeId = prize._id;

    this.categoryService.getCategoriesByTypeId(prize._id)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          this.checkingPrizeId = null;
          const has = !!res?.success && (res.data?.length || 0) > 0;
          this.prizeHasSectors.set(prize._id, has);
          this.navigateApplicantBySectors(prize._id, has);
        },
        error: () => {
          this.checkingPrizeId = null;
          this.prizeHasSectors.set(prize._id, false);
          this.navigateApplicantBySectors(prize._id, false);
        },
      });
  }

  private navigateApplicantBySectors(prizeId: string, hasSectors: boolean): void {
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

  private navigateByRole(role: UserRole | undefined): void {
    switch (role) {
      case 'admin':
        this.router.navigate(['/admin/dashboard']);
        break;
      case 'supervisor':
        this.router.navigate(['/supervisor/dashboard']);
        break;
      case 'judge':
        this.router.navigate(['/judge/dashboard']);
        break;
      case 'applicant':
        this.router.navigate(['/applicant/dashboard']);
        break;
      default:
        this.router.navigate(['/sign-in']);
        break;
    }
  }

  // =========================================================
  // Helpers — تحديد هوية كل كارت حسب العنوان
  // =========================================================

  /** 🔹 لون الكارت حسب اسم الجائزة */
  getPrizeStyle(title: string, index: number): string {
    const t = (title || '').trim();

    if (t.includes('النشر العلم') || t.includes('النشر العلمى')) return 'prize-cyan';
    if (t.includes('تقديرية')) return 'prize-purple';
    if (t.includes('تشجيعية')) return 'prize-orange';
    if (t.includes('تفوق')) return 'prize-green';
    if (t.includes('التقديرية')) return 'prize-purple';

    // fallback حسب الترتيب
    const fallback = ['prize-cyan', 'prize-purple', 'prize-orange', 'prize-green'];
    return fallback[index % 4];
  }

  /** 🔹 أيقونة الكارت */
  getPrizeIcon(title: string): string {
    const t = (title || '').trim();

    if (t.includes('النشر العلم') || t.includes('النشر العلمى')) return 'fa-solid fa-flask-vial';
    if (t.includes('تقديرية') || t.includes('التقديرية')) return 'fa-solid fa-crown';
    if (t.includes('تشجيعية')) return 'fa-solid fa-rocket';
    if (t.includes('تفوق')) return 'fa-solid fa-medal';

    return 'fa-solid fa-award';
  }

  /** 🔹 وصف الكارت */
  getPrizeDescription(title: string): string {
    const t = (title || '').trim();

    if (t.includes('النشر العلم') || t.includes('النشر العلمى'))
      return 'لنشر الأبحاث العلمية في المجلات العالمية المُصنّفة (WOS / Scopus)';

    if (t.includes('تقديرية') || t.includes('التقديرية'))
      return 'للأساتذة والباحثين المتميزين ذوي الإسهامات العلمية الرائدة';

    if (t.includes('تشجيعية'))
      return 'لتشجيع الباحثين الشباب وأعضاء هيئة التدريس على البحث العلمي';

    if (t.includes('تفوق'))
      return 'للتفوق العلمي والأكاديمي والإداري في مختلف المجالات';

    return 'نظام متكامل لتقديم وإدارة طلبات الجائزة';
  }

  /** 🔹 تاجات الكارت */
  getPrizeTags(title: string): string[] {
    const t = (title || '').trim();

    if (t.includes('النشر العلم') || t.includes('النشر العلمى'))
      return ['WOS', 'Scopus', 'أبحاث دولية'];

    if (t.includes('تقديرية') || t.includes('التقديرية'))
      return ['تقديرية', 'رفيعة المستوى'];

    if (t.includes('تشجيعية'))
      return ['تشجيعية', 'للباحثين الشباب'];

    if (t.includes('تفوق'))
      return ['تفوق', 'تميّز', 'إداري'];

    return ['نظام متكامل'];
  }

  // =========================================================
  // Helpers
  // =========================================================
  hasSectors(prize: Prize): boolean | undefined {
    return this.prizeHasSectors.get(prize._id);
  }

  isChecking(prize: Prize): boolean {
    return this.checkingPrizeId === prize._id;
  }

  trackByPrizeId(_: number, prize: Prize): string {
    return prize._id;
  }
}
