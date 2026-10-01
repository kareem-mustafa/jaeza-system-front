import { Component, OnInit, OnDestroy } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { Subject, takeUntil } from 'rxjs';

import { AwardService } from '../../../core/services/award.service';
import { PrizeService } from '../../../core/services/prize.service';
import { SelectedPrizeService } from '../../../core/services/selected-prize.service';
import { Award, AwardStatus } from '../../../core/models/award';
import { Prize } from '../../../core/models/prize';
import { getComponentErrorMessage } from '../../../core/utils/error-presentation';

@Component({
  selector: 'app-select-award',
  templateUrl: './select-award.component.html',
  styleUrls: ['./select-award.component.css']
})
export class SelectAwardComponent implements OnInit, OnDestroy {

  awards: Award[] = [];
  prizeId = '';
  categoryId = '';

  isLoading = false;
  error = '';

  /** ✅ بيانات الجائزة الأساسية (للتحقق من النوع) */
  prize: Prize | null = null;

  /** ✅ كلمات مفتاحية للتحقق من نوع "النشر العلمي" */
  private readonly SCIENTIFIC_PUBLISHING_KEYWORDS = [
    'النشر العلم',
    'النشر العلمى',
    'مساهمة تكليف النشر',
    'Scientific Publishing',
  ];

  /** ✅ عنوان ثابت للهيدر */
  readonly pageTitle = 'جائزة مساهمة تكليف النشر العلمى';
  readonly pageSubtitle = 'اختر الجائزة الفرعية التي ترغب في التقديم عليها';

  private destroy$ = new Subject<void>();

  constructor(
    private awardService: AwardService,
    private prizeService: PrizeService,
    private selectedPrizeService: SelectedPrizeService,
    private route: ActivatedRoute,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.route.queryParams
      .pipe(takeUntil(this.destroy$))
      .subscribe(params => {
        this.prizeId =
          params['prizeId'] ||
          this.selectedPrizeService.getSelectedPrize()?._id ||
          '';
        this.categoryId = params['categoryId'] || '';

        if (!this.prizeId) {
          this.error = 'لم يتم تحديد الجائزة';
          return;
        }

        // ✅ التحقق من نوع الجائزة قبل التحميل
        this.validateAndLoad();
      });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  /* ============================================================
     ✅ الـ prefix حسب الصفحة الحالية (judge / applicant)
  ============================================================ */
  private get basePath(): string {
    return this.router.url.startsWith('/judge') ? '/judge' : '/applicant';
  }

  /* ============================================================
     ✅ التحقق من أن الجائزة هي "النشر العلمي"
  ============================================================ */
  private validateAndLoad(): void {
    // أولاً: نشوف لو الجائزة محفوظة في الـ service
    const cachedPrize = this.selectedPrizeService.getSelectedPrize();

    if (cachedPrize && String(cachedPrize._id) === String(this.prizeId)) {
      this.prize = cachedPrize;

      if (!this.isScientificPublishing(cachedPrize.title)) {
        this.error = 'هذه الصفحة مخصصة فقط لجائزة مساهمة تكليف النشر العلمى';
        return;
      }

      this.loadAwards();
      return;
    }

    // ثانيًا: نجيب الجائزة من الـ API
    this.prizeService.getPrizes()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res: any) => {
          const prizes: Prize[] = res?.data || [];
          const found = prizes.find(
            (p) => String(p._id) === String(this.prizeId)
          );

          if (!found) {
            this.error = 'لم يتم العثور على الجائزة المطلوبة';
            return;
          }

          this.prize = found;

          if (!this.isScientificPublishing(found.title)) {
            this.error =
              'هذه الصفحة مخصصة فقط لجائزة مساهمة تكليف النشر العلمى';
            return;
          }

          this.loadAwards();
        },
        error: () => {
          // لو فشلنا في جلب الجائزة، نكمل تحميل الجوائز على أي حال
          this.loadAwards();
        },
      });
  }

  /** ✅ هل الجائزة دي "النشر العلمي"؟ */
  private isScientificPublishing(title: string | undefined | null): boolean {
    if (!title) return false;
    const t = title.trim();
    return this.SCIENTIFIC_PUBLISHING_KEYWORDS.some((kw) => t.includes(kw));
  }

  /* ============================================================
     تحميل الجوائز الفرعية
  ============================================================ */
  loadAwards(): void {
    this.isLoading = true;
    this.error = '';

    const request$ = this.categoryId
      ? this.awardService.getAwardsByCategoryId(this.categoryId)
      : this.awardService.getAwardsByTypeId(this.prizeId);

    request$.pipe(takeUntil(this.destroy$)).subscribe({
      next: (response) => {
        this.isLoading = false;

        if (response.success) {
          this.awards = response.data || [];
        } else {
          this.awards = [];
          this.error = response.message || 'تعذر تحميل الجوائز الفرعية';
        }
      },
      error: (err) => {
        this.isLoading = false;
        this.awards = [];
        this.error = getComponentErrorMessage(
          err,
          'حدث خطأ أثناء تحميل الجوائز الفرعية'
        );
      },
    });
  }

  /* ============================================================
     Actions
  ============================================================ */
  enterAward(awardId: string): void {
    if (!awardId) return;

    this.router.navigate([`${this.basePath}/award-details`], {
      queryParams: {
        awardId,
        prizeId: this.prizeId,
        categoryId: this.categoryId || undefined,
      },
    });
  }

  viewResults(awardId: string): void {
    if (!awardId) return;
    this.router.navigate([`${this.basePath}/results`], {
      queryParams: { awardId },
    });
  }

  canEnterAward(award: Award): boolean {
    return (
      award.isActive &&
      (award.status === 'open' || award.status === 'in_progress')
    );
  }

  /* ============================================================
     ✅ إحصائيات للهيدر
  ============================================================ */

  /** عدد الجوائز الكلي */
  get totalAwardsCount(): number {
    return this.awards.length;
  }

  /** عدد الجوائز المفتوحة للتقديم */
  get openAwardsCount(): number {
    return this.awards.filter((a) => this.canEnterAward(a)).length;
  }

  /** عدد الجوائز المغلقة */
  get closedAwardsCount(): number {
    return this.awards.filter((a) => !this.canEnterAward(a)).length;
  }

  /* ============================================================
     Status helpers
  ============================================================ */
  getStatusLabel(status: AwardStatus): string {
    switch (status) {
      case 'draft':       return 'مسودة';
      case 'open':        return 'مفتوحة للتقديم';
      case 'in_progress': return 'جاري التقديم';
      case 'closed':      return 'مغلقة';
      case 'completed':   return 'مكتملة';
      default:            return status;
    }
  }

  getStatusClass(status: AwardStatus): string {
    switch (status) {
      case 'open':        return 'status-open';
      case 'in_progress': return 'status-progress';
      case 'closed':      return 'status-closed';
      case 'completed':   return 'status-completed';
      case 'draft':
      default:            return 'status-draft';
    }
  }

  /* ============================================================
     Helpers
  ============================================================ */
  getTypeTitle(award: Award): string {
    if (!award.type) return '';
    if (typeof award.type === 'object') return award.type.title;
    return award.type;
  }

  getCategoryTitle(award: Award): string {
    if (!award.category) return '';
    if (typeof award.category === 'object') return award.category.title;
    return award.category;
  }

  formatDate(date: string): string {
    if (!date) return '';
    return new Intl.DateTimeFormat('ar-EG', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    }).format(new Date(date));
  }

  retry(): void {
    this.validateAndLoad();
  }

  trackByAwardId(_: number, award: Award): string {
    return award._id;
  }

  /**
   * ✅ عدد الأيام المتبقية حتى نهاية التقديم
   * بترجع null لو مفيش endDate أو التاريخ غير صالح أو انتهى
   */
  getDaysRemaining(award: Award): number | null {
    if (!award?.endDate) return null;

    const end = new Date(award.endDate).getTime();
    if (isNaN(end)) return null;

    const now = Date.now();
    const diff = end - now;

    if (diff < 0) return null; // انتهى التقديم

    return Math.ceil(diff / (1000 * 60 * 60 * 24));
  }
}