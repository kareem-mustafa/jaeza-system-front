import { Component, OnInit, OnDestroy } from '@angular/core';
import { Router } from '@angular/router';
import { Subject, forkJoin, of } from 'rxjs';
import { catchError, map, switchMap, takeUntil } from 'rxjs/operators';

import { AwardService } from '../../core/services/award.service';
import {
  AwardEligibility,
  EligibilityService,
} from '../../core/services/eligibility.service';
import { PrizeService } from '../../core/services/prize.service';
import { SelectedPrizeService } from '../../core/services/selected-prize.service';
import { Award, AWARD_STATUS_LABELS } from '../../core/models/award';
import {
  getEffectiveAwardStatus,
} from '../../core/utils/award-status';
import { Prize } from '../../core/models/prize';
import { getComponentErrorMessage } from '../../core/utils/error-presentation';
import { finalize } from 'rxjs/operators';
import {
  awardCategoryIdOf,
  awardCategoryTitleOf,
  awardTypeTitleOf,
  matchesAwardScope,
} from '../../core/utils/award-scope';
import { SearchableSelectOption } from '../../shared/ui/searchable-select/searchable-select.component';
import { ExcStatCard } from '../../exceptions/shared/exc-stat-cards.component';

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
  private initialCategoryId = '';

  subAwardFilters: string[] = [];
  sectorFilters: string[] = [];
  statusFilters: string[] = [];

  readonly currentYear = new Date().getFullYear();

  readonly awardChips: Array<{ value: string; label: string }> = [
    { value: 'all', label: 'الكل' },
    { value: 'open', label: 'مفتوحة' },
    { value: 'closed', label: 'مغلقة' },
    { value: 'closing', label: 'تنتهي قريبًا' },
  ];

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
    this.initialCategoryId = this.categoryId;

    if (!this.prizeId) {
      this.error = 'لم يتم تحديد الجائزة الفرعية';
      return;
    }

    this.loadAwards();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  /* ============================================================
     Header — ديناميكي حسب الجائزة
  ============================================================ */
  get prizeTitle(): string {
    return this.prize?.title || '';
  }

  /** عنوان الجائزة غالبًا بيبدأ بكلمة «جائزة» — نتجنّب تكرارها في الجملة. */
  private get prizeLabel(): string {
    const title = this.prizeTitle;
    return title.startsWith('جائزة') ? title : `جائزة ${title}`;
  }

  get pageSubtitle(): string {
    if (this.prizeTitle) {
      return `اختر الجائزة الفرعية التي ترغب في التقديم عليها ضمن ${this.prizeLabel}`;
    }
    return 'اختر الجائزة الفرعية التي ترغب في التقديم عليها';
  }

  get emptySubtitle(): string {
    const context = this.prizeTitle ? ` ضمن ${this.prizeLabel}` : '';
    return `لا توجد جوائز فرعية متاحة حاليًا${context}. تابعنا للحصول على آخر التحديثات.`;
  }

  private get basePath(): string {
    // بادئة دور الصفحة الحالية (applicant/judge/admin/supervisor) —
    // وإلا كان الإدارة تُحوَّل لمسارات المتقدم وتصطدم بـRoleGuard.
    const segment = this.router.url.split('?')[0].split('/').filter(Boolean)[0];
    return segment && segment !== 'applicant' ? `/${segment}` : '/applicant';
  }

  /* ============================================================
     تحميل الجوائز الفرعية كتلة واحدة
     (جائزة + جوائز فرعية + أهلية الكروت) — لا عرض كروت قبل اكتمال الكل،
     ولا سلسلة متداخلة (كانت: جوائز ← أوسمة ← أهلية).
  ============================================================ */
  loadAwards(): void {
    this.isLoading = true;
    this.error = '';
    this.eligibilityByAwardId = {};

    const cachedPrize = this.selectedPrizeService.getSelectedPrize();
    const matchingCached =
      cachedPrize && String(cachedPrize._id) === String(this.prizeId) ? cachedPrize : null;

    const prizes$ = matchingCached
      ? of({ data: [matchingCached] })
      : this.prizeService
          .getPrizes()
          .pipe(catchError(() => of(null)));

    const request$ = this.categoryId
      ? this.awardService.getAwardsByCategoryId(this.categoryId)
      : this.awardService.getAwardsByTypeId(this.prizeId);

    let awardsError: unknown = null;

    forkJoin({
      prizesRes: prizes$,
      awardsRes: request$.pipe(
        catchError((err) => {
          awardsError = err;
          return of(null);
        }),
      ),
    })
      .pipe(
        takeUntil(this.destroy$),
        switchMap(({ prizesRes, awardsRes }) => {
          const prizes: Prize[] = prizesRes?.data || [];
          this.prize =
            prizes.find((p) => String(p._id) === String(this.prizeId)) ||
            matchingCached ||
            this.prize;

          if (awardsError) {
            this.awards = [];
            this.error =
              getComponentErrorMessage(awardsError, 'حدث خطأ أثناء تحميل الجوائز الفرعية') ||
              'تعذر تحميل الجوائز الفرعية. حاول مرة أخرى.';
            return of([] as Array<AwardEligibility | null>);
          }

          if (!awardsRes?.success) {
            this.awards = [];
            this.error = awardsRes?.message || 'تعذر تحميل الجوائز الفرعية';
            return of([] as Array<AwardEligibility | null>);
          }

          this.awards = (awardsRes.data || []).filter((award) =>
            matchesAwardScope(award, {
              prizeId: this.prizeId,
              categoryId: this.categoryId || undefined,
            }),
          );

          if (!this.awards.length) return of([] as Array<AwardEligibility | null>);

          const requests = this.awards.map((award) =>
            this.eligibilityService
              .getEligibilityForAward(award, this.sectorTitle, this.prize?.title)
              .pipe(catchError(() => of(null))),
          );
          return forkJoin(requests);
        }),
        finalize(() => {
          this.isLoading = false;
        }),
      )
      .subscribe({
        next: (results) => {
          const byId: Record<string, AwardEligibility | null> = {};
          this.awards.forEach((award, index) => {
            byId[award._id] = results[index] ?? null;
          });
          this.eligibilityByAwardId = byId;
        },
        error: () => {
          // أخطاء المصادر الفردية مُمسوكة أعلاه — هذا احتياطي أخير فقط
          this.awards = [];
          this.error = 'تعذر تحميل الجوائز الفرعية. حاول مرة أخرى.';
        },
      });
  }

  get subAwardOptions(): SearchableSelectOption[] {
    return this.awards
      .filter((a) => !!a.title)
      .map((a) => ({ value: a._id, label: a.title as string }));
  }

  get sectorOptions(): SearchableSelectOption[] {
    const seen = new Map<string, string>();
    for (const award of this.awards) {
      const id = awardCategoryIdOf(award);
      const title = awardCategoryTitleOf(award);
      if (id && title && !seen.has(id)) seen.set(id, title);
    }
    return Array.from(seen, ([value, label]) => ({ value, label }));
  }

  isClosingSoon(award: Award): boolean {
    const days = this.getDaysRemaining(award);
    return days !== null && days >= 0 && days <= 7 && this.canEnterAward(award);
  }

  // pending-backend: subAward, status — filtering client-side until the API accepts it
  // pending-backend: category — a single sector uses the category path; multiple sectors filter client-side
  get filteredAwards(): Award[] {
    return this.awards.filter((award) => {
      if (this.subAwardFilters.length && !this.subAwardFilters.includes(award._id)) return false;
      if (
        this.sectorFilters.length &&
        !this.sectorFilters.includes(awardCategoryIdOf(award))
      ) {
        return false;
      }
      if (this.statusFilters.length) {
        const open = this.canEnterAward(award);
        const matches =
          (open && this.statusFilters.includes('open')) ||
          (!open && this.statusFilters.includes('closed')) ||
          (this.isClosingSoon(award) && this.statusFilters.includes('closing'));
        if (!matches) return false;
      }
      return true;
    });
  }

  get hasAwardFilters(): boolean {
    return (
      this.subAwardFilters.length > 0 ||
      this.sectorFilters.length > 0 ||
      this.statusFilters.length > 0
    );
  }

  onSectorSelectionChange(values: string[]): void {
    this.sectorFilters = values;
    if (values.length === 1) {
      // قطاع واحد مختار → مسار التصنيف الحقيقي
      if (values[0] !== this.categoryId) {
        this.categoryId = values[0];
        this.loadAwards();
      }
    } else if (values.length === 0) {
      if (this.categoryId !== this.initialCategoryId) {
        this.categoryId = this.initialCategoryId;
        this.loadAwards();
      }
    } else if (this.categoryId) {
      // قطاعات متعددة → تحميل نطاق الجائزة كله ثم فلترة محليًا
      this.categoryId = '';
      this.loadAwards();
    }
  }

  isChipActive(value: string): boolean {
    if (value === 'all') return this.statusFilters.length === 0;
    return this.statusFilters.length === 1 && this.statusFilters[0] === value;
  }

  onChipClick(value: string): void {
    if (value === 'all' || this.isChipActive(value)) {
      this.statusFilters = [];
    } else {
      this.statusFilters = [value];
    }
  }

  clearAwardFilters(): void {
    this.subAwardFilters = [];
    this.statusFilters = [];
    this.onSectorSelectionChange([]);
  }

  /* ============================================================
     Actions
  ============================================================ */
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
    if (!this.canEnterAward(award) || (award && this.isEligibilityBlocked(award))) {
      return;
    }

    // جميع الجوائز (بما في ذلك جائزة التفوق) → الانتقال إلى تفاصيل الجائزة أولاً
    // المستخدم يرى تفاصيل الجائزة، ثم يضغط "تقديم" للذهاب إلى نموذج الطلب
    this.router.navigate([`${this.basePath}/award-details`], {
      queryParams: { awardId },
    });
  }

  /** نص زر الدخول — يفرّق بين المغلقة زمنيًا والممنوعة بسبب الأهلية. */
  enterAwardLabel(award: Award): string {
    if (this.isEligibilityBlocked(award)) return 'غير مؤهل للتقديم';
    return this.canEnterAward(award) ? 'عرض التفاصيل' : 'التقديم مغلق';
  }

  enterAwardIcon(award: Award): string {
    return this.canEnterAward(award) && !this.isEligibilityBlocked(award)
      ? 'fa-eye'
      : 'fa-lock';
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

  get closingSoonCount(): number {
    return this.awards.filter((a) => this.isClosingSoon(a)).length;
  }

  /** كروت الملخص الموحّدة (نفس كروت «طلباتي») — شريط التقدّم بيتحسب من الكل تلقائيًا. */
  get statCards(): ExcStatCard[] {
    const total = this.totalAwardsCount;
    return [
      {
        label: 'كل الجوائز الفرعية',
        value: total,
        icon: 'fa-layer-group',
        percent: 100,
        unit: 'جائزة',
        foot: 'كل الجوائز الفرعية — 100%',
      },
      {
        label: 'المفتوحة',
        value: this.openAwardsCount,
        icon: 'fa-circle-check',
        unit: `من ${total}`,
      },
      {
        label: 'المغلقة',
        value: this.closedAwardsCount,
        icon: 'fa-circle-xmark',
        unit: `من ${total}`,
      },
      {
        label: 'تنتهي قريبًا',
        value: this.closingSoonCount,
        icon: 'fa-hourglass-half',
        unit: `من ${total}`,
      },
    ];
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
    if (!date) return '—';
    try {
      // أرقام لاتينية زي باقي الصفحات (ltr-num) بدل الأرقام العربية-الهندية
      return new Intl.DateTimeFormat('ar-EG-u-nu-latn', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      }).format(new Date(date));
    } catch {
      return '—';
    }
  }

  retry(): void {
    this.loadAwards();
  }

  trackByAwardId(_: number, award: Award): string {
    return award._id;
  }

  trackByChipValue(_: number, chip: { value: string }): string {
    return chip.value;
  }

  getDaysRemaining(award: Award): number | null {
    if (!award?.endDate) return null;

    const end = new Date(award.endDate);
    if (isNaN(end.getTime())) return null;

    // فرق بأيام التقويم: آخر يوم = 0 (مش Math.ceil اللي بيرجّع 1 لآخر يوم)
    const endDay = new Date(end.getFullYear(), end.getMonth(), end.getDate()).getTime();
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();

    const diff = Math.round((endDay - today) / 86400000);
    return diff < 0 ? null : diff;
  }
}