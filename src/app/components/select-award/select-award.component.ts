import { Component, OnInit, OnDestroy } from '@angular/core';
import { Router } from '@angular/router';
import { Subject, forkJoin, of } from 'rxjs';
import { catchError, takeUntil } from 'rxjs/operators';

import { AwardService } from '../../core/services/award.service';
import {
  AwardEligibility,
  EligibilityService,
} from '../../core/services/eligibility.service';
import { PrizeService } from '../../core/services/prize.service';
import { SelectedPrizeService } from '../../core/services/selected-prize.service';
import {
  Award,
  AwardStatus,
  AWARD_STATUS_LABELS,
  getAwardStatusColor,
} from '../../core/models/award';
import {
  getEffectiveAwardStatus,
} from '../../core/utils/award-status';
import { Prize } from '../../core/models/prize';
import { getComponentErrorMessage } from '../../core/utils/error-presentation';
import {
  awardCategoryTitleOf,
  awardTypeTitleOf,
  matchesAwardScope,
} from '../../core/utils/award-scope';

@Component({
  selector: 'app-select-award',
  templateUrl: './select-award.component.html',
  styleUrls: ['./select-award.component.css'],
})
export class SelectAwardComponent implements OnInit, OnDestroy {
  awards: Award[] = [];
  prizeId = '';
  categoryId = '';

  isLoading = false;
  error = '';

  prize: Prize | null = null;

  /** أهلية كل جائزة فرعية على الكروت — بالمفتاح `_id`. */
  eligibilityByAwardId: Record<string, AwardEligibility | null> = {};
  private sectorTitle: string | null = null;

  private destroy$ = new Subject<void>();

  constructor(
    private awardService: AwardService,
    private prizeService: PrizeService,
    private eligibilityService: EligibilityService,
    private selectedPrizeService: SelectedPrizeService,
    private router: Router
  ) {}

  ngOnInit(): void {
    const prize = this.selectedPrizeService.getSelectedPrize();
    const sector = this.selectedPrizeService.getSelectedSector();

    this.prizeId = prize?._id || '';
    this.sectorTitle = sector?.title || null;
    this.categoryId =
      sector && String(sector.typeId) === String(this.prizeId)
        ? sector._id
        : '';

    if (!this.prizeId) {
      this.error = 'لم يتم تحديد الجائزة الفرعية';
      return;
    }

    this.loadPrizeThenAwards();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  /* ============================================================
     Header — ديناميكي حسب الجائزة
  ============================================================ */
  get pageTitle(): string {
    return this.prize?.title || 'اختر الجائزة الفرعية';
  }

  get pageSubtitle(): string {
    if (this.prize?.title) {
      return `اختر الجائزة الفرعية التي ترغب في التقديم عليها ضمن جائزة ${this.prize.title}`;
    }
    return 'اختر الجائزة الفرعية التي ترغب في التقديم عليها';
  }

  private get basePath(): string {
    return this.router.url.startsWith('/judge') ? '/judge' : '/applicant';
  }

  /* ============================================================
     تحميل الجائزة ثم الجوائز الفرعية
  ============================================================ */
  private loadPrizeThenAwards(): void {
    const cached = this.selectedPrizeService.getSelectedPrize();

    if (cached && String(cached._id) === String(this.prizeId)) {
      this.prize = cached;
      this.loadAwards();
      return;
    }

    this.prizeService
      .getPrizes()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res: any) => {
          const prizes: Prize[] = res?.data || [];
          this.prize =
            prizes.find((p) => String(p._id) === String(this.prizeId)) || null;
          this.loadAwards();
        },
        error: () => {
          // نكمل تحميل الجوائز حتى لو فشل جلب الجائزة
          this.loadAwards();
        },
      });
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
          this.awards = (response.data || []).filter((award) =>
            matchesAwardScope(award, {
              prizeId: this.prizeId,
              categoryId: this.categoryId || undefined,
            })
          );
          this.loadEligibility();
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
  /**
   * أهلية التقديم لكل جائزة فرعية على الكروت — طلب صامت لكل كارت،
   * وفشله لا يمنع شيئًا (fail-open). النشر العلمي لا يُسأل أصلًا.
   */
  private loadEligibility(): void {
    this.eligibilityByAwardId = {};
    if (!this.awards.length) return;

    const requests = this.awards.map((award) =>
      this.eligibilityService
        .getEligibilityForAward(award, this.sectorTitle, this.prize?.title)
        .pipe(catchError(() => of(null))),
    );

    forkJoin(requests)
      .pipe(takeUntil(this.destroy$))
      .subscribe((results) => {
        const byId: Record<string, AwardEligibility | null> = {};
        this.awards.forEach((award, index) => {
          byId[award._id] = results[index] ?? null;
        });
        this.eligibilityByAwardId = byId;
      });
  }

  eligibilityOf(award: Award): AwardEligibility | null {
    return this.eligibilityByAwardId[award?._id] ?? null;
  }

  /** ممنوع من التقديم على هذه الجائزة الفرعية (سبق التقديم عليها أو قيد الخمس سنوات). */
  isEligibilityBlocked(award: Award): boolean {
    const eligibility = this.eligibilityOf(award);
    return !!eligibility && !eligibility.canApply;
  }

  enterAward(awardId: string): void {
    if (!awardId) return;

    const award = this.awards.find((item) => item._id === awardId) || null;
    if (!this.canEnterAward(award)) {
      this.error = award
        ? `التقديم على هذه الجائزة الفرعية ${this.getStatusLabel(award)}`
        : '';
      return;
    }

    if (award && this.isEligibilityBlocked(award)) {
      this.error = this.eligibilityOf(award)?.message || '';
      return;
    }

    // جميع الجوائز (بما في ذلك جائزة التفوق) → الانتقال إلى تفاصيل الجائزة أولاً
    // المستخدم يرى تفاصيل الجائزة، ثم يضغط "تقديم" للذهاب إلى نموذج الطلب
    this.router.navigate([`${this.basePath}/award-details`], {
      queryParams: { awardId },
    });
  }

  viewResults(awardId: string): void {
    if (!awardId) return;
    this.router.navigate([`${this.basePath}/results`], {
      queryParams: { awardId },
    });
  }

  /** ✅ لا يُسمح بالدخول إلا إذا كانت الجائزة مفتوحة فعليًا (تواريخ + حالة). */
  canEnterAward(award: Award | null | undefined): boolean {
    if (!award) return false;
    if (award.isActive === false) return false;
    const status = getEffectiveAwardStatus(award);
    return status === 'open' || status === 'grievance';
  }

  /* ============================================================
     إحصائيات
  ============================================================ */
  get totalAwardsCount(): number {
    return this.awards.length;
  }

  get openAwardsCount(): number {
    return this.awards.filter((a) => this.canEnterAward(a)).length;
  }

  get closedAwardsCount(): number {
    return this.awards.filter((a) => !this.canEnterAward(a)).length;
  }

  /* ============================================================
     Status helpers
  ============================================================ */
  getStatusLabel(award: Award): string {
    const status = getEffectiveAwardStatus(award);
    return AWARD_STATUS_LABELS[status] || status;
  }

  getStatusClass(award: Award): string {
    const status = getEffectiveAwardStatus(award);
    return `status-${status}`;
  }

  getStatusColor(award: Award): string {
    return getAwardStatusColor(getEffectiveAwardStatus(award));
  }

  /* ============================================================
     Helpers
  ============================================================ */
  getTypeTitle(award: Award): string {
    // الباك يفلل type بـ{ _id, title } — إذا رجع raw ObjectId فلن يعرض.
    return awardTypeTitleOf(award);
  }

  getCategoryTitle(award: Award): string {
    // نفس المنطق — يختفي الـ chip إذا لم يوجد title بدل أن يعرض ObjectId.
    return awardCategoryTitleOf(award);
  }

  formatDate(date: string): string {
    if (!date) return '';
    try {
      return new Intl.DateTimeFormat('ar-EG', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      }).format(new Date(date));
    } catch {
      return '';
    }
  }

  retry(): void {
    this.loadPrizeThenAwards();
  }

  trackByAwardId(_: number, award: Award): string {
    return award._id;
  }

  getDaysRemaining(award: Award): number | null {
    if (!award?.endDate) return null;

    const end = new Date(award.endDate).getTime();
    if (isNaN(end)) return null;

    const diff = end - Date.now();
    if (diff < 0) return null;

    return Math.ceil(diff / (1000 * 60 * 60 * 24));
  }
}