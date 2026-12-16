// prize-award-details.component.ts — مشترك بين Applicant و Judge و Admin و Supervisor (قراءة فقط للإدارة)
import {
  Component,
  OnInit,
  OnDestroy,
  ElementRef,
  ViewChild,
  ChangeDetectorRef,
  HostListener,
  inject,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { Observable, Subject, takeUntil, filter, take, of, forkJoin, finalize } from 'rxjs';
import { catchError, map, switchMap } from 'rxjs/operators';
import { settled } from '../../core/utils/load-all-users';

import { AwardService } from '../../core/services/award.service';
import { Award, AWARD_STATUS_LABELS } from '../../core/models/award';
import { ScientificPublishingService } from '../../core/services/scientific-publishing.service';
import { AuthService } from '../../core/services/auth.service';
import { ConfirmationService } from '../../core/services/confirmation.service';
import { getComponentErrorMessage } from '../../core/utils/error-presentation';
import { ServerFieldErrorState } from '../../core/utils/server-field-error-state';
import { NotificationService } from '../../core/services/notification.service';
import {
  AwardEligibility,
  EligibilityService,
} from '../../core/services/eligibility.service';
import { PrizeKindResolver } from '../../core/services/prize-kind-resolver.service';
import { PrizeKind } from '../../core/utils/prize-kind';
import { CategoryService } from '../../core/services/category.service';
import {
  awardCategoryIdOf,
  awardTypeIdOf,
  matchesAwardScope,
} from '../../core/utils/award-scope';
import {
  getEffectiveAwardStatus,
  hasAwardEnded,
} from '../../core/utils/award-status';
import {
  Application,
  JournalEntry,
  createBlankApplication,
  APPLICATION_STATUS,
  canEdit,
  canDeleteApplication,
  canDeleteJournalEntry,
  getStatusLabel,
  getStatusColor,
} from '../../core/models/scientificPublishingFiles';

type RoleArea = 'applicant' | 'judge' | 'admin' | 'supervisor';

export type AwardAvailability =
  | 'open'
  | 'closed'
  | 'not_started'
  | 'ended'
  | 'inactive';

interface AwardItem {
  _id: string;
  title: string;
  description: string;
  icon: string;
  isOpen: boolean;
  availability: AwardAvailability;
  hasApplied: boolean;
  hasDraft: boolean;
  applicationStatus?: string;
  startDate?: string;
  endDate?: string;
  year?: string;
}

const FIELD_LABELS: Record<string, string> = {
  awardId: 'الجائزة',
  internationalResearchEvaluation: 'الأبحاث الدولية',
  journalTitle: 'عنوان المجلة',
  researchTitle: 'عنوان البحث',
  researchAuthors: 'المؤلفون',
  'financialDetails.isPaidByApplicant': 'بيان الجهة المتحملة لرسوم النشر',
  'attachments.declarationFile': 'ملف الإقرار',
  'financialDetails.payment.valueNumber': 'قيمة الدفع (رقم)',
  'financialDetails.payment.valueWords': 'قيمة الدفع بالحروف',
  'financialDetails.payment.currency': 'العملة',
  'financialDetails.payment.method': 'طريقة الدفع',
  'financialDetails.payment.date': 'تاريخ الدفع',
  'financialDetails.payment.name': 'اسم المستلم',
  'financialDetails.payment.receiptNumber': 'رقم الإيصال',
};

const ENTRY_PREFIX = 'internationalResearchEvaluation';

function describeField(path: string): string {
  const client = path.match(/^entry[-_](\d+)[-_](.+)$/);
  if (client) {
    const label = FIELD_LABELS[client[2]] || client[2];
    return `البحث رقم ${Number(client[1]) + 1} — ${label}`;
  }

  if (path.startsWith(ENTRY_PREFIX + '.')) {
    const rest = path.slice(ENTRY_PREFIX.length + 1);
    const dot = rest.indexOf('.');
    if (dot === -1) return FIELD_LABELS[rest] || rest;
    const index = rest.slice(0, dot);
    const field = rest.slice(dot + 1);
    const label = FIELD_LABELS[field] || field;
    return `البحث رقم ${Number(index) + 1} — ${label}`;
  }

  return FIELD_LABELS[path] || path;
}

@Component({
  selector: 'app-prize-award-details',
  templateUrl: './award-details.component.html',
  styleUrls: ['./award-details.component.css'],
})
export class PrizeAwardDetailsComponent implements OnInit, OnDestroy {
  /* -------------------- Route Params -------------------- */
  awardId = '';
  categoryId = '';
  prizeId = '';

  /* -------------------- Role -------------------- */
  readonly roleArea: RoleArea;

  /* -------------------- State -------------------- */
  award: Award | null = null;
  application: Application | null = null;

  isLoading = false;
  isLoadingApplication = false;
  isSaving = false;
  error = '';
  private readonly notificationService = inject(NotificationService);
  private readonly eligibilityService = inject(EligibilityService);
  private readonly prizeKindResolver = inject(PrizeKindResolver);
  private readonly categoryService = inject(CategoryService);
  private _successMessage = '';

  get successMessage(): string {
    return this._successMessage;
  }

  set successMessage(value: string) {
    this._successMessage = value;
    if (value) {
      this.notificationService.showSuccess(value);
    }
  }

  errors: Record<string, string> = {};
  readonly serverErrors = new ServerFieldErrorState();

  fullName = 'مرحباً بك';
  isSubmitted = false;

  awardAvailability: AwardAvailability = 'open';
  /** أهلية التقديم على هذه الجائزة الفرعية — تُعرض على زر البدء قبل أي نقرة. */
  eligibility: AwardEligibility | null = null;
  hasExistingApplication = false;
  private userApplications: Application[] = [];

  /* -------------------- Awards List -------------------- */
  awards: AwardItem[] = [];
  showAllAwards = false;
  /** بحث/فلترة قائمة الجوائز الفرعية في نفس النطاق. */
  awardsSearch = '';
  showOpenOnly = false;

  /* -------------------- وصف الجائزة -------------------- */
  @ViewChild('descEl') descEl?: ElementRef<HTMLElement>;
  isDescOverflowing = false;
  isDescExpanded = false;
  private descMeasureTimer: ReturnType<typeof setTimeout> | null = null;

  private destroy$ = new Subject<void>();
  private currentUserId = '';

  /**
   * ✅ اسم القطاع المستخرج من الكاتيجوري (`category.title`).
   * مثال: "العلوم الإنسانية والتربوية والتجارية"
   */
  currentSectorName = '';

  /* -------------------- Constants (للـ template) -------------------- */
  readonly APPLICATION_STATUS = APPLICATION_STATUS;
  readonly canEdit = canEdit;
  readonly canDeleteApplication = canDeleteApplication;
  readonly canDeleteJournalEntry = canDeleteJournalEntry;
  readonly getStatusLabel = getStatusLabel;
  readonly getStatusColor = getStatusColor;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private awardService: AwardService,
    private spService: ScientificPublishingService,
    private authService: AuthService,
    private confirmationService: ConfirmationService,
    private cdr: ChangeDetectorRef,
  ) {
    this.roleArea = this.resolveRoleArea();
  }

  /* ============================================================
     Role resolution
  ============================================================ */
  private resolveRoleArea(): RoleArea {
    const area = this.route.snapshot.data['roleArea'];
    if (
      area === 'applicant' ||
      area === 'judge' ||
      area === 'admin' ||
      area === 'supervisor'
    ) {
      return area;
    }

    const role = this.authService.getCurrentUser()?.role;
    if (role === 'judge' || role === 'admin' || role === 'supervisor') return role;
    return 'applicant';
  }

  /* ============================================================
     Lifecycle
  ============================================================ */
  ngOnInit(): void {
    this.authService.currentUser$
      .pipe(filter((u) => !!u), take(1), takeUntil(this.destroy$))
      .subscribe((user: any) => {
        this.currentUserId = String(user?.id || user?._id || '');
        this.fullName = user?.fullName || 'مرحباً بك';
        // طلبات المستخدم تُجلب ضمن كتلة loadAward (لا تحميل مستقل هنا)
      });

    this.route.queryParams
      .pipe(takeUntil(this.destroy$))
      .subscribe((params) => {
        this.awardId = params['awardId'] || '';
        this.categoryId = '';
        this.prizeId = '';
        this.currentSectorName = '';
        this.eligibility = null;

        if (!this.awardId) {
          this.error = 'لم يتم تحديد الجائزة الفرعية';
          return;
        }

        this.loadAward();
      });
  }

  ngOnDestroy(): void {
    if (this.descMeasureTimer !== null) {
      clearTimeout(this.descMeasureTimer);
      this.descMeasureTimer = null;
    }
    this.destroy$.next();
    this.destroy$.complete();
  }

  /* ============================================================
     Award Availability
  ============================================================ */
  private computeAvailability(award: Award): AwardAvailability {
    if (!award) return 'inactive';
    if (award.isActive === false) return 'inactive';

    const now = new Date();

    // ✅ الحالة من الـAPI فقط (نفس ما يعتمده الباك إند لقبول/رفض التقديم)
    const effective = getEffectiveAwardStatus(award, now);

    if (effective === 'open' || effective === 'grievance') return 'open';

    if (hasAwardEnded(award, now)) return 'ended';

    return 'closed';
  }

  get isAwardOpen(): boolean {
    return this.awardAvailability === 'open';
  }

  get awardStatusLabel(): string {
    const map: Record<AwardAvailability, string> = {
      open: 'مفتوح للتقديم',
      closed: 'مغلقة',
      not_started: 'لم يبدأ بعد',
      ended: 'مغلقة',
      inactive: 'غير متاح',
    };
    return map[this.awardAvailability];
  }

  get awardStatusIcon(): string {
    const map: Record<AwardAvailability, string> = {
      open: 'fa-solid fa-circle-check',
      closed: 'fa-solid fa-lock',
      not_started: 'fa-solid fa-clock',
      ended: 'fa-solid fa-hourglass-end',
      inactive: 'fa-solid fa-ban',
    };
    return map[this.awardAvailability];
  }

  get awardStatusClass(): string {
    return `status-${this.awardAvailability}`;
  }

  get hasSubmittedBefore(): boolean {
    return this.previousApplicationsCount > 0;
  }

  /** ممنوع من بدء طلب جديد (تكرار الجائزة الفرعية أو قيد الخمس سنوات). */
  get isEligibilityBlocked(): boolean {
    return !!this.eligibility && !this.eligibility.canApply;
  }

  /** الإدارة (admin/supervisor) تشاهد الصفحة للاطلاع فقط — بلا أزرار تقديم. */
  get isManagerArea(): boolean {
    return this.roleArea === 'admin' || this.roleArea === 'supervisor';
  }

  /** عنوان الهيرو: عنوان الجائزة الفرعية، وإلا نوعها، وإلا عنوان عام. */
  get heroTitle(): string {
    return this.award?.title || this.prizeTypeTitle || 'تفاصيل الجائزة';
  }

  /** عنوان نوع الجائزة (Prize) المعبّأ في الجائزة إن وُجد. */
  get prizeTypeTitle(): string {
    const t: any = this.award?.type as any;
    return t && typeof t === 'object' ? String(t.title || '') : '';
  }

  /** اسم القطاع المعروض: من الكاتيجوري المعبّأ أو المحمّل. */
  get sectorDisplayName(): string {
    if (this.currentSectorName) return this.currentSectorName;
    const c: any = this.award?.category as any;
    return c && typeof c === 'object' ? String(c.title || '') : '';
  }

  /** سنة الجائزة إن كانت مضبوطة في الباك. */
  get awardYear(): string {
    const y = (this.award as any)?.year;
    return y === undefined || y === null || y === '' ? '' : String(y);
  }

  /** الأيام المتبقية على انتهاء التقديم (null عند غياب تاريخ النهاية). */
  get daysRemaining(): number | null {
    if (!this.award?.endDate) return null;
    const end = new Date(this.award.endDate);
    if (isNaN(end.getTime())) return null;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    end.setHours(0, 0, 0, 0);
    return Math.round((end.getTime() - today.getTime()) / 86400000);
  }

  /** شارة العدّ التنازلي المعروضة في الهيرو عند فتح الجائزة. */
  get deadlineChipLabel(): string {
    if (!this.isAwardOpen || !this.award?.endDate) return '';
    const d = this.daysRemaining;
    if (d === null) return '';
    if (d <= 0) return 'آخر يوم للتقديم';
    if (d === 1) return 'متبقٍ يوم واحد على انتهاء التقديم';
    if (d === 2) return 'متبقٍ يومان على انتهاء التقديم';
    return `متبقٍ ${d} يومًا على انتهاء التقديم`;
  }

  /** عدد الجوائز المفتوحة في النطاق الحالي. */
  get openAwardsCount(): number {
    return this.awards.filter((a) => a.availability === 'open').length;
  }

  /** قائمة الجوائز الفرعية بعد البحث وفلتر «المفتوحة فقط». */
  get filteredAwards(): AwardItem[] {
    const q = this.awardsSearch.trim();
    return this.awards.filter((a) => {
      if (this.showOpenOnly && a.availability !== 'open') return false;
      if (!q) return true;
      return `${a.title} ${a.description}`.includes(q);
    });
  }

  /** هل هذا الصف هو الجائزة الحالية المعروضة؟ */
  isCurrentAward(item: AwardItem): boolean {
    return !!item?._id && item._id === this.awardId;
  }

  clearAwardsFilters(): void {
    this.awardsSearch = '';
    this.showOpenOnly = false;
  }

  /** مسار إدارة جوائز نفس القسم — لزر «إدارة الجائزة» عند الإدارة. */
  get managementRoute(): string {
    const section =
      this.currentPrizeKind === 'appreciation'
        ? 'appreciation'
        : this.currentPrizeKind === 'encouraging'
          ? 'encouraging'
          : this.currentPrizeKind === 'superiority' ||
              this.currentPrizeKind === 'superiority-human'
            ? 'superiority'
            : 'scientific-publishing';
    return `/${this.roleArea}/awards/${section}`;
  }

  goToManagement(): void {
    this.router.navigate([this.managementRoute]);
  }

  /* -------- بيانات إضافية للصفحة: الحالة المخزنة + سجلها + فترة التقديم -------- */

  /** الحالة المخزّنة في الباك (قد تختلف عن الفعلية بعد انتهاء التواريخ). */
  get storedStatusLabel(): string {
    const s = this.award?.status;
    return s ? AWARD_STATUS_LABELS[s] || s : '';
  }

  /** سجل تغيّر حالة الجائزة مرتبًا من الأحدث للأقدم للعرض كخط زمني. */
  get statusTimeline(): Array<{ fromLabel: string; toLabel: string; changedAt?: string }> {
    const history = this.award?.statusHistory;
    if (!Array.isArray(history) || history.length === 0) return [];
    return [...history].reverse().map((h: any) => ({
      fromLabel: AWARD_STATUS_LABELS[h.from as keyof typeof AWARD_STATUS_LABELS] || h.from || '—',
      toLabel: AWARD_STATUS_LABELS[h.to as keyof typeof AWARD_STATUS_LABELS] || h.to || '—',
      changedAt: h.changedAt,
    }));
  }

  /** نسبة انقضاء فترة التقديم بين تاريخي البداية والنهاية (0..100) أو null. */
  get periodProgressPercent(): number | null {
    if (!this.award?.startDate || !this.award?.endDate) return null;
    const start = new Date(this.award.startDate).getTime();
    const end = new Date(this.award.endDate).getTime();
    if (isNaN(start) || isNaN(end) || end <= start) return null;
    const now = Date.now();
    if (now <= start) return 0;
    if (now >= end) return 100;
    return Math.round(((now - start) / (end - start)) * 100);
  }

  /** كم يومًا على البداية (قبل أن تبدأ) — null عند غياب التاريخ أو بعد البدء. */
  get daysUntilStart(): number | null {
    if (!this.award?.startDate) return null;
    const start = new Date(this.award.startDate);
    if (isNaN(start.getTime())) return null;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    start.setHours(0, 0, 0, 0);
    const diff = Math.round((start.getTime() - today.getTime()) / 86400000);
    return diff > 0 ? diff : null;
  }

  /** نص نسبي لتاريخ البدء: «يبدأ بعد X يوم» قبل البدء. */
  get startRelativeLabel(): string {
    const d = this.daysUntilStart;
    if (d === null) return '';
    if (d === 1) return 'يبدأ غدًا';
    if (d === 2) return 'يبدأ بعد يومين';
    return `يبدأ بعد ${d} يومًا`;
  }

  /* -------- الأهلية بتفاصيلها -------- */

  get hasEligibilityInfo(): boolean {
    return !!this.eligibility && !this.isManagerArea;
  }

  get eligibilityNextYearLabel(): string {
    const y = this.eligibility?.nextEligibleYear;
    return y && !this.eligibility?.canApply ? `يمكنك التقديم اعتبارًا من سنة ${y}` : '';
  }

  /* -------- نسخ رابط الجائزة -------- */

  async copyAwardLink(): Promise<void> {
    if (!this.awardId) return;
    const url = `${window.location.origin}/${this.roleArea}/award-details?awardId=${this.awardId}`;
    try {
      await navigator.clipboard.writeText(url);
      this.notificationService.showSuccess('تم نسخ رابط الجائزة بنجاح', 'تم النسخ');
    } catch {
      // سياق غير آمن/بدون صلاحية Clipboard API: نسخ احتياطي عبر عنصر مؤقت
      try {
        const ta = document.createElement('textarea');
        ta.value = url;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
        this.notificationService.showSuccess('تم نسخ رابط الجائزة بنجاح', 'تم النسخ');
      } catch {
        this.notificationService.showWarning(url, 'رابط الجائزة');
      }
    }
  }

  /**
   * نسأل الباك عن الأهلية لجائزة فرعية واحدة محددة — نفس فحوص الـgate
   * وقت الإرسال. الفشل أو النشر العلمي (`null`) لا يمنعان شيئًا.
   */
  /** أهلية جائزة محددة كسلسلة مستقلة — تُستخدم في كتلة التحميل الأولي. */
  private fetchEligibilityFor(
    award: Award,
    sectorName: string | null,
  ): Observable<AwardEligibility | null> {
    return this.eligibilityService.getEligibilityForAward(award, sectorName).pipe(
      switchMap((direct) => {
        if (direct) return of(direct);
        // نوع الجائزة غير واضح من الـaward نفسه: نُلحِقه عبر الـresolver.
        return this.prizeKindResolver.awardKind$(award._id).pipe(
          switchMap((kind) => {
            const basePath = this.eligibilityBaseForKind(kind);
            if (!basePath) return of(null);
            return this.eligibilityService.getEligibility(basePath, award._id);
          }),
        );
      }),
      // فشل الأهلية لا يمنع شيئًا (fail-open) — والباك يفرضها وقت الإرسال
      catchError(() => of(null)),
    );
  }

  private loadEligibility(): void {
    if (!this.award || !this.awardId) return;
    this.fetchEligibilityFor(this.award, this.currentSectorName || null)
      .pipe(takeUntil(this.destroy$))
      .subscribe((result) => {
        this.eligibility = result;
        this.cdr.markForCheck();
      });
  }

  private eligibilityBaseForKind(kind: PrizeKind | null): string | null {
    switch (kind) {
      case 'superiority':
        return 'superiority/general';
      case 'superiority-human':
        return 'superiority/human';
      case 'appreciation':
        return 'appreciation/general';
      case 'encouraging':
        return 'encouraging/general';
      default:
        return null;
    }
  }

  get previousApplicationsCount(): number {
    if (!this.awardId) return 0;
    return this.userApplications.filter((a) => {
      const appAwardId =
        typeof (a as any).awardId === 'object'
          ? (a as any).awardId?._id
          : (a as any).awardId;
      return (
        String(appAwardId) === String(this.awardId) &&
        a.status !== APPLICATION_STATUS.DRAFT
      );
    }).length;
  }

  /* ============================================================
     ✅ getters عامة للـ template
  ============================================================ */

  get isSuperiorityAward(): boolean {
    const kind = this.prizeKindResolver.prizeKindOfRef(this.award);
    return kind === 'superiority' || kind === 'superiority-human';
  }

  /** ✅ نوع الجائزة الحالي (من الـaward نفسه — بلا ObjectIds ثابتة). */
  get currentPrizeKind(): PrizeKind | null {
    return this.prizeKindResolver.prizeKindOfRef(this.award);
  }

  get isAppreciationAward(): boolean {
    return this.currentPrizeKind === 'appreciation';
  }

  get isEncouragingAward(): boolean {
    return this.currentPrizeKind === 'encouraging';
  }

  /**
   * ✅ مسار وحدة الجائزة الإنسانية المناسبة (التقديرية/التشجيعية/التفوق)
   * عندما تكون الجائزة من القطاع الإنساني.
   */
  get humanAwardBase():
    | 'appreciation-human'
    | 'encouraging-human'
    | 'superiority-human'
    | null {
    if (!this.isHumanitiesSector) return null;
    switch (this.currentPrizeKind) {
      case 'appreciation':
        return 'appreciation-human';
      case 'encouraging':
        return 'encouraging-human';
      case 'superiority':
      case 'superiority-human':
        return 'superiority-human';
      default:
        return null;
    }
  }

  /** ✅ هل نستخدم وحدة الجوائز الإنسانية؟ */
  get isHumanAward(): boolean {
    return !!this.humanAwardBase;
  }

  /** ✅ رابط "طلباتي" المناسب لنوع الجائزة (للإدارة: لوحة التحكم). */
  get myApplicationsRoute(): string {
    if (this.isManagerArea) return `/${this.roleArea}/dashboard`;
    if (this.isHumanAward) {
      return `/${this.roleArea}/${this.humanAwardBase}-applications`;
    }
    if (this.isAppreciationAward) {
      return `/${this.roleArea}/appreciation-applications`;
    }
    if (this.isEncouragingAward) {
      return `/${this.roleArea}/encouraging-applications`;
    }
    return `/${this.roleArea}/my-applications`;
  }

  /**
   * ✅ هل الجائزة تخص قطاع العلوم الإنسانية والتربوية والتجارية؟
   *
   * `currentSectorName` سيكون "العلوم الإنسانية والتربوية والتجارية"
   * والـ regex سيلتقط "إنساني" / "تربوي" / "تجاري" — كلها موجودة.
   */
  get isHumanitiesSector(): boolean {
    if (!this.award) return false;

    const a: any = this.award as any;

    const candidates: any[] = [
      this.currentSectorName,
      a.sector,
      a.sectorId,
      a.scope?.sector,
      a.sectorName,
      a.scope?.sectorName,
      typeof a.type === 'object' && a.type !== null
        ? (a.type as any)?.sector ??
          (a.type as any)?.sectorId ??
          (a.type as any)?.sectorName
        : null,
      typeof a.category === 'object' && a.category !== null
        ? (a.category as any)?.title ??
          (a.category as any)?.sector ??
          (a.category as any)?.sectorId ??
          (a.category as any)?.sectorName
        : null,
    ];

    for (const candidate of candidates) {
      if (!candidate) continue;

      const value =
        typeof candidate === 'object' && candidate !== null
          ? (candidate as any).name ||
            (candidate as any).code ||
            (candidate as any).title ||
            ''
          : candidate;

      const text = String(value).trim();
      if (!text) continue;

      if (/إنساني|تربوي|تجاري/.test(text)) return true;

      const normalized = text.toLowerCase().replace(/[\s_-]+/g, '');
      if (
        normalized === 'humanities' ||
        normalized === 'human' ||
        normalized.startsWith('human')
      ) {
        return true;
      }
    }


    return false;
  }

  /* ============================================================
     Load User Applications
  ============================================================ */
  private loadUserApplications(): void {
    if (!this.currentUserId) return;

    this.spService
      .getApplicationsByUserId(this.currentUserId)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (apps) => {
          this.userApplications = apps || [];
          this.updateApplicationState();
          this.cdr.markForCheck();
        },
        error: () => {
          this.userApplications = [];
        },
      });
  }

  private updateApplicationState(): void {
    if (!this.awardId) return;

    const draftApp = this.userApplications.find((a) => {
      const appAwardId =
        typeof (a as any).awardId === 'object'
          ? (a as any).awardId?._id
          : (a as any).awardId;
      return (
        String(appAwardId) === String(this.awardId) &&
        a.status === APPLICATION_STATUS.DRAFT
      );
    });

    this.hasExistingApplication = !!draftApp;

    if (draftApp) {
      this.application = draftApp;
      this.isSubmitted = false;
    } else {
      this.application = {
        ...createBlankApplication(),
        awardId: this.awardId,
      };
      this.isSubmitted = false;
    }

    this.awards = this.awards.map((a) => {
      const submitted = this.userApplications.some((app) => {
        const appAwardId =
          typeof (app as any).awardId === 'object'
            ? (app as any).awardId?._id
            : (app as any).awardId;
        return (
          String(appAwardId) === String(a._id) &&
          app.status !== APPLICATION_STATUS.DRAFT
        );
      });

      const draft = this.userApplications.some((app) => {
        const appAwardId =
          typeof (app as any).awardId === 'object'
            ? (app as any).awardId?._id
            : (app as any).awardId;
        return (
          String(appAwardId) === String(a._id) &&
          app.status === APPLICATION_STATUS.DRAFT
        );
      });

      return {
        ...a,
        hasApplied: submitted,
        hasDraft: draft,
        applicationStatus: submitted ? 'submitted' : draft ? 'draft' : undefined,
      };
    });

    this.cdr.markForCheck();
  }

  /* ============================================================
     Load Award
  ============================================================ */
  /**
   * طلبات المستخدم الحالي كسلسلة: من المستخدم المخزّن فورًا إن وُجد،
   * وإلا انتظار أول انبعاث من currentUser$.
   */
  private fetchUserApplications(): Observable<Application[]> {
    // الإدارة تشاهد للاطلاع فقط — لا طلبات شخصية لهذه الصفحة.
    if (this.isManagerArea) return of([] as Application[]);

    const applyUser = (user: any): string => {
      this.currentUserId = String(user?.id || user?._id || '');
      this.fullName = user?.fullName || 'مرحباً بك';
      return this.currentUserId;
    };
    const fetchFor = (userId: string): Observable<Application[]> =>
      userId
        ? this.spService
            .getApplicationsByUserId(userId)
            .pipe(catchError(() => of([] as Application[])))
        : of([] as Application[]);

    const stored = this.authService.getCurrentUser() as any;
    if (stored) return fetchFor(applyUser(stored));

    return this.authService.currentUser$.pipe(
      filter((u) => !!u),
      take(1),
      switchMap((user) => fetchFor(applyUser(user))),
    );
  }

  /** اسم القطاع: من الـcategory المعبّأ في الجائزة، وإلا جلبُه بالمعرّف. */
  private sectorNameFromAward(award: Award): Observable<string> {
    const a: any = award as any;
    if (typeof a?.category === 'object' && a.category !== null) {
      const cat: any = a.category;
      const name =
        cat.title ??
        cat.sectorName ??
        (typeof cat.sector === 'object' && cat.sector !== null
          ? cat.sector.name || cat.sector.code || cat.sector.title
          : cat.sector);
      if (name) return of(String(name));
    }
    if (!this.categoryId) return of('');
    return this.categoryService.getCategoryById(this.categoryId).pipe(
      map((res) => {
        const cat: any = (res as any)?.data ?? res;
        if (!cat) return '';
        const name =
          cat.title ??
          cat.sectorName ??
          (typeof cat.sector === 'object' && cat.sector !== null
            ? cat.sector.name || cat.sector.code || cat.sector.title
            : cat.sector);
        return name ? String(name) : '';
      }),
      catchError(() => of('')),
    );
  }

  /**
   * التحميل كتلة واحدة: الجائزة + طلبات المستخدم + كل الجوائز بالتوازي،
   * ثم القطاع والأهلية (تعتمد على الجائزة) — لا فورم ولا كروت قبل اكتمالها
   * (كانت الأهلية وحالة «سبق التقديم» تصلان بعد رسم الصفحة).
   */
  loadAward(): void {
    this.isLoading = true;
    this.error = '';
    this.isDescExpanded = false;
    this.isDescOverflowing = false;

    forkJoin({
      awardRes: this.awardService.getAwardById(this.awardId),
      userApps: this.fetchUserApplications(),
      allAwardsRes: settled(this.awardService.getAwards(), null),
    })
      .pipe(
        takeUntil(this.destroy$),
        switchMap(({ awardRes, userApps, allAwardsRes }) => {
          this.userApplications = userApps || [];

          if (!awardRes.success || !awardRes.data?.award) {
            this.error = awardRes.message || 'تعذر تحميل بيانات الجائزة';
            return of({ ok: false as const });
          }

          this.award = awardRes.data.award;
          this.awardAvailability = this.computeAvailability(this.award);
          this.deriveContextFromAward();

          return this.sectorNameFromAward(this.award).pipe(
            switchMap((sectorName) => {
              this.currentSectorName = sectorName;
              // الإدارة للاطلاع فقط — فحص الأهلية خاص بالمتقدم/المحكّم.
              const eligibility$ = this.isManagerArea
                ? of(null)
                : this.fetchEligibilityFor(this.award!, sectorName || null);
              return eligibility$.pipe(
                map((eligibility) => ({
                  ok: true as const,
                  eligibility,
                  allAwardsRes,
                })),
              );
            }),
          );
        }),
        finalize(() => {
          this.isLoading = false;
          this.cdr.markForCheck();
        }),
      )
      .subscribe({
        next: (result) => {
          if (!result.ok) {
            this.cdr.markForCheck();
            return;
          }
          this.eligibility = result.eligibility;
          this.awards =
            result.allAwardsRes?.success && result.allAwardsRes.data
              ? this.buildAwardsList(result.allAwardsRes.data)
              : [];
          this.updateApplicationState();
          this.measureDescOverflowSoon();
          this.cdr.markForCheck();
        },
        error: (err) => {
          this.error = getComponentErrorMessage(
            err,
            'حدث خطأ أثناء تحميل بيانات الجائزة',
          );
          this.cdr.markForCheck();
        },
      });
  }

  private deriveContextFromAward(): void {
    if (!this.award) return;

    if (!this.prizeId) {
      const derivedPrizeId = awardTypeIdOf(this.award);
      if (derivedPrizeId) {
        this.prizeId = derivedPrizeId;
      }
    }

    if (!this.categoryId) {
      const derivedCategoryId = awardCategoryIdOf(this.award);
      if (derivedCategoryId) {
        this.categoryId = derivedCategoryId;
      }
    }
  }

  /**
   * ✅ استخرج اسم القطاع من الكاتيجوري.
   *
   * الـ `Category` في هذا النظام ليس له حقل `sector` — الـ **`title`**
   * هو اسم القطاع نفسه، مثال:
   *   title: "العلوم الإنسانية والتربوية والتجارية"
   *   title: "قطاع العلوم والبحوث العلمية"
   *
   * فنأخذ `cat.title` ونحفظه في `currentSectorName`، ثم
   * يطابق `isHumanitiesSector` عليه بالـ regex.
   */
  private resolveSectorFromCategory(): void {
    const a: any = this.award as any;

    // 1) الكاتيجوري populated في الـaward؟ استخرج الـtitle مباشرة
    if (typeof a?.category === 'object' && a.category !== null) {
      const cat: any = a.category;
      const name =
        cat.title ??
        cat.sectorName ??
        (typeof cat.sector === 'object' && cat.sector !== null
          ? cat.sector.name || cat.sector.code || cat.sector.title
          : cat.sector);

      if (name) {
        this.currentSectorName = String(name);
        return;
      }
    }

    // 2) غير populated → نجلبه من الـservice بالـcategoryId
    if (!this.categoryId) return;

    this.categoryService
      .getCategoryById(this.categoryId)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          // ✅ response shape: { success, data: Category } مباشرة
          const cat: any = (res as any)?.data ?? res;
          if (!cat) return;

          // ✅ الـtitle هو اسم القطاع في هذا النظام
          const name =
            cat.title ??
            cat.sectorName ??
            (typeof cat.sector === 'object' && cat.sector !== null
              ? cat.sector.name || cat.sector.code || cat.sector.title
              : cat.sector);

          if (name) {
            this.currentSectorName = String(name);
            this.cdr.markForCheck();
          } else {
            console.warn('⚠️ لم يتم العثور على اسم القطاع في الكاتيجوري:', cat);
          }
        },
        error: (err) => {
          console.warn('⚠️ فشل جلب الكاتيجوري:', err);
        },
      });
  }

  /* ============================================================
     Load Application
  ============================================================ */
  loadApplication(): void {
    if (!this.awardId || !this.currentUserId) {
      this.application = {
        ...createBlankApplication(),
        awardId: this.awardId,
      };
      return;
    }

    if (this.userApplications.length === 0) {
      this.loadUserApplications();
      return;
    }

    this.updateApplicationState();
  }

  /* ============================================================
     Load Awards
  ============================================================ */
  /** بناء كروت الجوائز الفرعية من القائمة الكاملة في سياق الجائزة الحالي. */
  private buildAwardsList(all: Award[]): any[] {
    const filtered = all.filter((a) => this.matchesCurrentContext(a));

    return filtered.map((a) => {
            const availability = this.computeAvailability(a);

            const submitted = this.userApplications.some((app) => {
              const appAwardId =
                typeof (app as any).awardId === 'object'
                  ? (app as any).awardId?._id
                  : (app as any).awardId;
              return (
                String(appAwardId) === String(a._id) &&
                app.status !== APPLICATION_STATUS.DRAFT
              );
            });

            const draft = this.userApplications.some((app) => {
              const appAwardId =
                typeof (app as any).awardId === 'object'
                  ? (app as any).awardId?._id
                  : (app as any).awardId;
              return (
                String(appAwardId) === String(a._id) &&
                app.status === APPLICATION_STATUS.DRAFT
              );
            });

            return {
              _id: a._id,
              title: a.title || 'جائزة بدون اسم',
              description: a.description || '',
              icon: this.getAwardIcon(a),
              isOpen: availability === 'open',
              availability,
              hasApplied: submitted,
              hasDraft: draft,
              applicationStatus: submitted
                ? 'submitted'
                : draft
                  ? 'draft'
                  : undefined,
              startDate: a.startDate,
              endDate: a.endDate,
              year: (a as any).year ? String((a as any).year) : undefined,
            };
    });
  }

  loadAwards(): void {
    this.awardService
      .getAwards()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (response) => {
          this.awards =
            response.success && response.data ? this.buildAwardsList(response.data) : [];
          this.cdr.markForCheck();
        },
        error: () => {
          this.awards = [];
        },
      });
  }

  private matchesCurrentContext(award: Award): boolean {
    return matchesAwardScope(award, {
      prizeId: this.prizeId,
      categoryId: this.categoryId,
    });
  }

  private getAwardIcon(award: Award): string {
    const title = award.title || '';
    if (/نشر|بحث/.test(title)) return 'fa-solid fa-book';
    if (/تقدير/.test(title)) return 'fa-solid fa-trophy';
    if (/تشجيع/.test(title)) return 'fa-solid fa-award';
    if (/تفوق/.test(title)) return 'fa-solid fa-medal';
    return 'fa-solid fa-trophy';
  }

  getAwardItemStatus(item: AwardItem): string {
    if (item.hasDraft) return 'مسودة';
    if (item.hasApplied) return 'تم التقديم';

    const map: Record<AwardAvailability, string> = {
      open: 'متاح',
      closed: 'مغلق',
      not_started: 'لم يبدأ',
      ended: 'انتهى',
      inactive: 'غير متاح',
    };
    return map[item.availability];
  }

  getAwardItemStatusClass(item: AwardItem): string {
    if (item.hasDraft) return 'draft';
    if (item.hasApplied) return 'applied';
    return item.availability;
  }

  /* ============================================================
     وصف الجائزة
  ============================================================ */
  private measureDescOverflowSoon(): void {
    if (this.descMeasureTimer !== null) {
      clearTimeout(this.descMeasureTimer);
    }
    this.descMeasureTimer = setTimeout(() => {
      this.descMeasureTimer = null;
      this.measureDescOverflow();
    });
  }

  private measureDescOverflow(): void {
    const el = this.descEl?.nativeElement;
    if (!el || this.isDescExpanded) return;

    const overflowing = el.scrollHeight > el.clientHeight + 1;
    if (overflowing === this.isDescOverflowing) return;

    this.isDescOverflowing = overflowing;
    this.cdr.markForCheck();
  }

  toggleDesc(): void {
    this.isDescExpanded = !this.isDescExpanded;
    if (!this.isDescExpanded) this.measureDescOverflowSoon();
    this.cdr.markForCheck();
  }

  @HostListener('window:resize')
  onWindowResize(): void {
    this.measureDescOverflowSoon();
  }

  /* ============================================================
     Accordion Toggles
  ============================================================ */
  toggleAward(item: AwardItem): void {
    this.awards = this.awards.map((a) => ({
      ...a,
      isOpen: a._id === item._id ? !a.isOpen : a.isOpen,
    }));
  }

  toggleShowAll(): void {
    this.showAllAwards = !this.showAllAwards;
  }

  /* ============================================================
     Actions
  ============================================================ */

  /**
   * ✅ بدء / استكمال طلب — للعلمي/غيره (الإنساني له زر منفصل).
   */
  startNewApplication(): void {
    if (this.isManagerArea) return;

    if (!this.isAwardOpen) {
      this.notificationService.showError(
        `لا يمكن التقديم: الجائزة ${this.awardStatusLabel}`,
        'غير متاح',
      );
      return;
    }

    if (!this.hasExistingApplication && this.isEligibilityBlocked) {
      this.notificationService.showError(this.eligibility?.message || '', 'غير متاح');
      return;
    }

    if (this.hasExistingApplication && this.application?._id) {
      this.navigateToDraft(this.application._id);
      return;
    }

    const route = this.applicationBaseRoute();

    this.router.navigate([`/${this.roleArea}/${route}/new`], {
      queryParams: {
        awardId: this.awardId,
        ...(this.prizeId ? { prizeId: this.prizeId } : {}),
        ...(this.categoryId ? { categoryId: this.categoryId } : {}),
      },
    });
  }

  /** ✅ القاعدة المناسبة لمسار الطلب حسب نوع الجائزة. */
  private applicationBaseRoute(): string {
    switch (this.currentPrizeKind) {
      case 'appreciation':
        return 'appreciation';
      case 'encouraging':
        return 'encouraging';
      case 'superiority':
      case 'superiority-human':
        return 'superiority';
      default:
        return 'scientific-publishing';
    }
  }

  /**
   * ✅ بدء / استكمال طلب على جوائز **القطاع الإنساني**
   * (التقديرية / التشجيعية / التفوق) حسب نوع الجائزة الحالية.
   */
  startHumanAwardApplication(): void {
    if (this.isManagerArea) return;

    const base = this.humanAwardBase;
    if (!base) return;

    if (!this.isAwardOpen) {
      this.notificationService.showError(
        `لا يمكن التقديم: الجائزة ${this.awardStatusLabel}`,
        'غير متاح',
      );
      return;
    }

    if (!this.hasExistingApplication && this.isEligibilityBlocked) {
      this.notificationService.showError(this.eligibility?.message || '', 'غير متاح');
      return;
    }

    if (this.hasExistingApplication && this.application?._id) {
      const url = `/${this.roleArea}/${base}/${this.application._id}/edit`;
      this.router.navigate([url]);
      return;
    }

    const url = `/${this.roleArea}/${base}/new`;
    this.router.navigate([url], {
      queryParams: {
        awardId: this.awardId,
        ...(this.prizeId ? { prizeId: this.prizeId } : {}),
        ...(this.categoryId ? { categoryId: this.categoryId } : {}),
      },
    });
  }

  private navigateToDraft(applicationId: string): void {
    const kind = this.currentPrizeKind;

    if (kind === 'appreciation') {
      this.router.navigate([
        `/${this.roleArea}/appreciation/${applicationId}/edit`,
      ]);
      return;
    }

    if (kind === 'encouraging') {
      this.router.navigate([
        `/${this.roleArea}/encouraging/${applicationId}/edit`,
      ]);
      return;
    }

    // ✅ جوائز القطاع الإنساني (تقديرية/تشجيعية/تفوق) — وحداتها الخاصة
    const humanBase = this.humanAwardBase;
    if (humanBase) {
      this.router.navigate([
        `/${this.roleArea}/${humanBase}/${applicationId}/edit`,
      ]);
      return;
    }

    let route: string;

    if (this.isSuperiorityAward) {
      route = `/${this.roleArea}/superiority/${applicationId}/edit`;
    } else {
      route = `/${this.roleArea}/scientific-publishing/${applicationId}/edit`;
    }

    this.router.navigate([route]);
  }

  navigateTo(route: string): void {
    const target = route.startsWith('/applicant/')
      ? route.replace('/applicant/', `/${this.roleArea}/`)
      : route;
    this.router.navigate([target]);
  }

  openAward(item: AwardItem): void {
    if (!item?._id) return;

    if (item.availability !== 'open') {
      const labelMap: Record<AwardAvailability, string> = {
        open: '',
        closed: 'الجائزة مغلقة حالياً',
        not_started: 'لم يبدأ التقديم على هذه الجائزة بعد',
        ended: 'انتهى وقت التقديم على هذه الجائزة',
        inactive: 'هذه الجائزة غير متاحة',
      };
      this.notificationService.showError(
        labelMap[item.availability],
        'غير متاح',
      );
      return;
    }

    this.router.navigate([`/${this.roleArea}/award-details`], {
      queryParams: { awardId: item._id },
    });
  }

  goToSelectAward(): void {
    if (!this.prizeId && !this.getPrizeId()) {
      this.router.navigate([`/${this.roleArea}/select-prize`]);
      return;
    }
    this.router.navigate([`/${this.roleArea}/select-award`]);
  }

  /* ============================================================
     Save Draft
  ============================================================ */
  saveDraft(): void {
    if (!this.application || !this.isAwardOpen) return;

    this.isSaving = true;
    this.errors = {};
    this.serverErrors.clearAll();
    this.successMessage = '';

    const payload: Application = {
      ...this.application,
      status: APPLICATION_STATUS.DRAFT,
    };

    const req$ = this.application._id
      ? this.spService.updateApplication({
          id: this.application._id,
          application: payload,
        })
      : this.spService.createApplication({ application: payload });

    req$.pipe(takeUntil(this.destroy$)).subscribe({
      next: (result) => {
        this.isSaving = false;
        this.application = result.application;
        this.successMessage = result.message || 'تم حفظ المسودة بنجاح';
        this.loadUserApplications();
        setTimeout(() => (this.successMessage = ''), 3000);
      },
      error: (err) => {
        this.isSaving = false;
        this.handleSaveError(err, 'فشل حفظ المسودة');
      },
    });
  }

  /* ============================================================
     Submit Pending
  ============================================================ */
  submitPending(): void {
    if (!this.application || !this.isAwardOpen) return;

    this.isSaving = true;
    this.errors = {};
    this.serverErrors.clearAll();
    this.successMessage = '';

    const payload: Application = {
      ...this.application,
      status: APPLICATION_STATUS.PENDING,
    };

    const req$ = this.application._id
      ? this.spService.updateApplication({
          id: this.application._id,
          application: payload,
        })
      : this.spService.createApplication({ application: payload });

    req$.pipe(takeUntil(this.destroy$)).subscribe({
      next: (result) => {
        this.isSaving = false;
        this.application = result.application;
        this.isSubmitted = true;
        this.hasExistingApplication = false;
        this.successMessage = result.message || 'تم تقديم الطلب بنجاح';
        this.loadUserApplications();
        setTimeout(() => (this.successMessage = ''), 3000);
      },
      error: (err) => {
        this.isSaving = false;
        this.handleSaveError(err, 'فشل تقديم الطلب');
      },
    });
  }

  /* ============================================================
     Delete Application
  ============================================================ */
  async deleteApplication(): Promise<void> {
    if (!this.application?._id) return;

    const confirmed = await this.confirmationService.confirm(
      'هل أنت متأكد من حذف الطلب بالكامل؟',
      {
        title: 'تأكيد حذف الطلب',
        confirmText: 'حذف الطلب',
        tone: 'danger',
      },
    );
    if (!confirmed) return;

    this.isSaving = true;

    this.spService
      .deleteApplication(this.application._id)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          this.isSaving = false;
          this.application = {
            ...createBlankApplication(),
            awardId: this.awardId,
          };
          this.isSubmitted = false;
          this.hasExistingApplication = false;
          this.successMessage = res?.message || 'تم حذف الطلب بنجاح';
          this.loadUserApplications();
          setTimeout(() => (this.successMessage = ''), 3000);
        },
        error: (err) => {
          this.isSaving = false;
          this.handleSaveError(err, 'فشل حذف الطلب');
        },
      });
  }

  /* ============================================================
     Delete Journal Entry
  ============================================================ */
  async deleteJournalEntry(idx: number): Promise<void> {
    if (!this.application) return;

    const evalData: any = this.application.internationalResearchEvaluation;
    const journals: JournalEntry[] = Array.isArray(evalData)
      ? evalData
      : evalData?.journals || [];

    if (!journals[idx]) return;

    const entry = journals[idx];

    const confirmed = await this.confirmationService.confirm(
      'هل أنت متأكد من حذف هذا البحث؟',
      {
        title: 'تأكيد حذف البحث',
        confirmText: 'حذف',
        tone: 'danger',
      },
    );
    if (!confirmed) return;

    if (entry._id && this.application._id) {
      this.spService
        .deleteJournalEntry({
          applicationId: this.application._id,
          journal_id: entry._id,
        })
        .pipe(takeUntil(this.destroy$))
        .subscribe({
          next: (app) => (this.application = app),
          error: (err) => {
            this.handleSaveError(err, 'فشل حذف البحث');
          },
        });
    } else {
      const updatedJournals = [...journals];
      updatedJournals.splice(idx, 1);

      this.application = {
        ...this.application,
        internationalResearchEvaluation: updatedJournals,
      };
    }
  }

  /* ============================================================
     Navigation
  ============================================================ */
  goBack(): void {
    this.router.navigate([`/${this.roleArea}/select-award`]);
  }

  private getPrizeId(): string {
    if (!this.award) return this.prizeId || '';
    return awardTypeIdOf(this.award) || this.prizeId || '';
  }

  retry(): void {
    // الكتلة الواحدة في loadAward تشمل الطلبات والجوائز أصلًا
    this.loadAward();
  }

  /* ============================================================
     Helpers
  ============================================================ */
  formatDate(value: string | Date | null | undefined, fallback = '—'): string {
    if (!value) return fallback;
    const d = new Date(value);
    if (isNaN(d.getTime())) return fallback;
    return d.toLocaleDateString('ar-EG', {
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
    });
  }

  get journals(): JournalEntry[] {
    const evalData: any = this.application?.internationalResearchEvaluation;
    if (Array.isArray(evalData)) return evalData;
    return evalData?.journals || [];
  }

  /* ============================================================
     أخطاء الحقول
  ============================================================ */
  get fieldErrorList(): string[] {
    const out: string[] = [];
    const seen = new Set<string>();

    const push = (path: string, message: string) => {
      const line = `${describeField(path)}: ${message}`;
      if (seen.has(line)) return;
      seen.add(line);
      out.push(line);
    };

    for (const [path, message] of Object.entries(this.errors)) {
      if (path === '_form' || !message) continue;
      push(path, message);
    }

    for (const [path, message] of Object.entries(this.serverErrors.snapshot())) {
      push(path, message);
    }

    return out;
  }

  get alertMessage(): string {
    if (this.errors['_form']) return this.errors['_form'];
    if (this.error) return this.error;
    return this.fieldErrorList[0] || '';
  }

  get hasFieldErrors(): boolean {
    return this.fieldErrorList.length > 0;
  }

  private handleSaveError(err: unknown, fallback: string): void {
    const banner = this.serverErrors.apply(err, fallback);
    this.errors = { _form: banner };
  }
}
