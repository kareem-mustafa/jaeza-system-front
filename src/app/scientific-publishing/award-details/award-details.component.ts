// prize-award-details.component.ts — مشترك بين Applicant و Judge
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
import { Subject, takeUntil, filter, take } from 'rxjs';

import { AwardService } from '../../core/services/award.service';
import { Award } from '../../core/models/award';
import { ScientificPublishingService } from '../../core/services/scientific-publishing.service';
import { AuthService } from '../../core/services/auth.service';
import { ConfirmationService } from '../../core/services/confirmation.service';
import { getComponentErrorMessage } from '../../core/utils/error-presentation';
import { ServerFieldErrorState } from '../../core/utils/server-field-error-state';
import { NotificationService } from '../../core/services/notification.service';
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
  validateApplication,
} from '../../core/models/scientificPublishingFiles';

type RoleArea = 'applicant' | 'judge';

/** حالة الجائزة الفعلية بناءً على isActive + status + التواريخ */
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
  /** حالة الجائزة الفعلية */
  availability: AwardAvailability;
  /** هل المستخدم قدّم طلب مُقدَّم (مش مسودة)؟ */
  hasApplied: boolean;
  /** هل فيه مسودة قابلة للاستكمال؟ */
  hasDraft: boolean;
  /** 'submitted' | 'draft' | undefined */
  applicationStatus?: string;
}

/** أسماء الحقول بالعربي، علشان كل سبب يوصل للمستخدم بجملة مفهومة. */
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

/**
 * يحوّل أي مفتاح لاسم عربي مقروء.
 * بنقبل تلات أشكال: مفاتيح الـclient بالشرطة `entry-0-journalTitle`،
 * والنسخة القديمة بالشرطة السفلية `entry_0_journalTitle`،
 * ومسارات الباك زي `internationalResearchEvaluation.0.journalTitle`.
 */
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

  /** أخطاء الحقول من الباك — مفيش فورم هنا، فبتتعرض كقائمة */
  readonly serverErrors = new ServerFieldErrorState();

  fullName = 'مرحباً بك';
  isSubmitted = false;

  /** ✅ حالة الجائزة الحالية (open/closed/not_started/ended/inactive) */
  awardAvailability: AwardAvailability = 'open';

  /** ✅ فيه مسودة قابلة للاستكمال على الجائزة الحالية؟ */
  hasExistingApplication = false;

  /** ✅ قائمة الطلبات السابقة للمستخدم (لكل الجوائز) */
  private userApplications: Application[] = [];

  /* -------------------- Awards List -------------------- */
  awards: AwardItem[] = [];
  showAllAwards = false;

  /* -------------------- وصف الجائزة (مختصر / كامل) -------------------- */
  @ViewChild('descEl') descEl?: ElementRef<HTMLElement>;
  isDescOverflowing = false;
  isDescExpanded = false;
  private descMeasureTimer: ReturnType<typeof setTimeout> | null = null;

  private destroy$ = new Subject<void>();
  private currentUserId = '';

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
    if (area === 'applicant' || area === 'judge') return area;

    const role = this.authService.getCurrentUser()?.role;
    return role === 'judge' ? 'judge' : 'applicant';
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

      if (this.currentUserId) {
        this.loadUserApplications();
      }
    });

  this.route.queryParams
    .pipe(takeUntil(this.destroy$))
    .subscribe((params) => {
      this.awardId = params['awardId'] || '';
      this.categoryId = params['categoryId'] || '';
      this.prizeId = params['prizeId'] || '';

      if (!this.awardId) {
        this.error = 'لم يتم تحديد الجائزة';
        return;
      }

      // ✅ حمّل الجائزة الأول (بتستخرج الـcontext من الجائزة)
      // والجوائز بتتحمّل بعدها جوه loadAward()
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
     Award Availability — التحقق من حالة الجائزة
  ============================================================ */
  /**
   * ✅ تحديد حالة الجائزة الفعلية:
   * - `inactive`    : isActive = false (معطّلة من الأدمن)
   * - `not_started` : التواريخ لسه ما بدأتش
   * - `ended`       : التواريخ خلصت
   * - `closed`      : status مش 'open' (مغلقة يدوياً)
   * - `open`        : متاحة للتقديم
   */
  private computeAvailability(award: Award): AwardAvailability {
    if (!award) return 'inactive';
    if (!award.isActive) return 'inactive';

    const now = new Date().getTime();

    if (award.startDate) {
      const start = new Date(award.startDate).getTime();
      if (!isNaN(start) && now < start) return 'not_started';
    }

    if (award.endDate) {
      const end = new Date(award.endDate).getTime();
      if (!isNaN(end) && now > end) return 'ended';
    }

    if (award.status && award.status !== 'open') return 'closed';

    return 'open';
  }

  /** هل الجائزة الحالية متاحة للتقديم؟ */
  get isAwardOpen(): boolean {
    return this.awardAvailability === 'open';
  }

  /** نص وصفي لحالة الجائزة */
  get awardStatusLabel(): string {
    const map: Record<AwardAvailability, string> = {
      open: 'مفتوح للتقديم',
      closed: 'مغلق',
      not_started: 'لم يبدأ بعد',
      ended: 'انتهى التقديم',
      inactive: 'غير متاح',
    };
    return map[this.awardAvailability];
  }

  /** أيقونة حالة الجائزة */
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

  /** CSS class لحالة الجائزة */
  get awardStatusClass(): string {
    return `status-${this.awardAvailability}`;
  }

  /** ✅ هل المستخدم قدّم قبل كده (طلب مُقدَّم مش مسودة)؟ */
  get hasSubmittedBefore(): boolean {
    return this.previousApplicationsCount > 0;
  }

  /** ✅ عدد الطلبات المُقدَّمة على الجائزة الحالية */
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
     Load User Applications — كل طلبات المستخدم مرة واحدة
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

  /** تحديث حالة المسودة + حالة كل جائزة في القائمة */
  private updateApplicationState(): void {
    if (!this.awardId) return;

    // ✅ ندوّر على مسودة قابلة للتعديل فقط (مش طلب مُقدَّم)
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

    // ✅ حدّث حالة كل جائزة في القائمة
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
loadAward(): void {
  this.isLoading = true;
  this.error = '';
  this.isDescExpanded = false;
  this.isDescOverflowing = false;

  this.awardService
    .getAwardById(this.awardId)
    .pipe(takeUntil(this.destroy$))
    .subscribe({
      next: (response) => {
        this.isLoading = false;

        if (response.success && response.data?.award) {
          this.award = response.data.award;
          this.awardAvailability = this.computeAvailability(this.award!);

          // ✅ استخرج الـprizeId والـcategoryId من الجائزة لو مش موجودين في الـURL
          this.deriveContextFromAward();

          // ✅ أعد فلترة الجوائز بعد ما الـcontext اتحدّث
          this.loadAwards();

          this.measureDescOverflowSoon();
        } else {
          this.error = response.message || 'تعذر تحميل بيانات الجائزة';
        }
        this.cdr.markForCheck();
      },
      error: (err) => {
        this.isLoading = false;
        this.error = getComponentErrorMessage(
          err,
          'حدث خطأ أثناء تحميل بيانات الجائزة',
        );
      },
    });
}

/**
 * ✅ استخرج الـprizeId والـcategoryId من الجائزة لو مش موجودين في الـURL.
 * ده بيسمح لصفحة الجوائز إنها تعرض الجوائز المتعلقة بنفس الجائزة والكاتيجوري.
 */
private deriveContextFromAward(): void {
  if (!this.award) return;

  const anyAward = this.award as any;

  // استخرج الـprizeId من award.type
  if (!this.prizeId) {
    const derivedPrizeId =
      typeof anyAward.type === 'object'
        ? anyAward.type?._id
        : anyAward.type;
    if (derivedPrizeId) {
      this.prizeId = String(derivedPrizeId);
    }
  }

  // استخرج الـcategoryId من award.category (لو موجود)
  if (!this.categoryId) {
    const derivedCategoryId =
      typeof anyAward.category === 'object'
        ? anyAward.category?._id
        : anyAward.category;
    if (derivedCategoryId) {
      this.categoryId = String(derivedCategoryId);
    }
  }
}

  /* ============================================================
     Load Application — إعادة الحساب من الطلبات المحمّلة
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
/* ============================================================
   Load Awards — فقط الجوائز اللي تنتمي للـprize والـcategory الحاليين
============================================================ */
loadAwards(): void {
  this.awardService
    .getAwards()
    .pipe(takeUntil(this.destroy$))
    .subscribe({
      next: (response) => {
        if (!response.success) {
          this.awards = [];
          return;
        }

        const all = response.data || [];

        // ✅ فلترة الجوائز حسب الـprize والـcategory الحاليين
        const filtered = all.filter((a) => this.matchesCurrentContext(a));

        this.awards = filtered.map((a) => {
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
          };
        });

        this.cdr.markForCheck();
      },
      error: () => {
        this.awards = [];
      },
    });
}

/**
 * ✅ هل الجائزة تنتمي للـprize والـcategory الحاليين؟
 *
 * الـ`award.type` ممكن يبقى:
 *   - string (ObjectId) للـprize
 *   - object populated { _id, name, ... }
 *
 * الـ`award.category` ممكن يبقى:
 *   - string (ObjectId)
 *   - object populated { _id, title, ... }
 *   - مش موجود (لو الجائزة مش مرتبطة بكاتيجوري)
 */
private matchesCurrentContext(award: Award): boolean {
  const anyAward = award as any;

  // فلترة بالـprize (award.type = prize)
  if (this.prizeId) {
    const awardPrizeId =
      typeof anyAward.type === 'object'
        ? anyAward.type?._id
        : anyAward.type;

    if (String(awardPrizeId || '') !== String(this.prizeId)) {
      return false;
    }
  }

  // فلترة بالـcategory
  if (this.categoryId) {
    const awardCategoryId =
      typeof anyAward.category === 'object'
        ? anyAward.category?._id
        : anyAward.category;

    if (String(awardCategoryId || '') !== String(this.categoryId)) {
      return false;
    }
  }

  return true;
}

  private getAwardIcon(award: Award): string {
    const title = award.title || '';
    if (/نشر|بحث/.test(title)) return 'fa-solid fa-book';
    if (/تقدير/.test(title)) return 'fa-solid fa-trophy';
    if (/تشجيع/.test(title)) return 'fa-solid fa-award';
    if (/تفوق/.test(title)) return 'fa-solid fa-medal';
    return 'fa-solid fa-trophy';
  }

  /** ✅ نص حالة الجائزة في القائمة */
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

  /** ✅ CSS class للجائزة في القائمة */
  getAwardItemStatusClass(item: AwardItem): string {
    if (item.hasDraft) return 'draft';
    if (item.hasApplied) return 'applied';
    return item.availability;
  }

  /* ============================================================
     وصف الجائزة — سطرين + "اقرأ المزيد"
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
   * ✅ بدء طلب جديد — يمنع فقط لو الجائزة مش open.
   * المستخدم يقدر يقدم أكثر من طلب على نفس الجائزة.
   */
  startNewApplication(): void {
    if (!this.isAwardOpen) {
      this.notificationService.showError(
        `لا يمكن التقديم: الجائزة ${this.awardStatusLabel}`,
        'غير متاح',
      );
      return;
    }

    this.router.navigate([`/${this.roleArea}/scientific-publishing/new`], {
      queryParams: {
        awardId: this.awardId,
        prizeId: this.prizeId || this.getPrizeId(),
        categoryId: this.categoryId || undefined,
      },
    });
  }

  navigateTo(route: string): void {
    const target = route.startsWith('/applicant/')
      ? route.replace('/applicant/', `/${this.roleArea}/`)
      : route;
    this.router.navigate([target]);
  }

  /**
   * ✅ فتح جائزة من القائمة.
   * يمنع فقط لو الجائزة مش open.
   */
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
      queryParams: {
        awardId: item._id,
        prizeId: this.prizeId || this.getPrizeId() || undefined,
        categoryId: this.categoryId || undefined,
      },
    });
  }

  goToSelectAward(): void {
    const prize = this.prizeId || this.getPrizeId();
    if (!prize) {
      this.router.navigate([`/${this.roleArea}/select-prize`]);
      return;
    }
    this.router.navigate([`/${this.roleArea}/select-award`], {
      queryParams: {
        prizeId: prize,
        categoryId: this.categoryId || undefined,
      },
    });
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

    const { valid, errors } = validateApplication(this.application, {
      requireComplete: true,
    });

    if (!valid) {
      this.errors = errors;
      return;
    }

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
     Delete Journal Entry — array مباشر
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
          journal_ISSN: entry._id,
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
    this.router.navigate([`/${this.roleArea}/select-award`], {
      queryParams: {
        prizeId: this.prizeId || this.getPrizeId(),
        categoryId: this.categoryId || undefined,
      },
    });
  }

  private getPrizeId(): string {
    if (!this.award) return this.prizeId || '';
    if (typeof this.award.type === 'string') return this.award.type;
    if (typeof this.award.type === 'object') {
      return (this.award.type as any)?._id || this.prizeId || '';
    }
    return this.prizeId || '';
  }

  retry(): void {
    this.loadAward();
    this.loadUserApplications();
    this.loadAwards();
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

  /* ============================================================
     ✅ Getter: journals — array مباشر
  ============================================================ */
  get journals(): JournalEntry[] {
    const evalData: any = this.application?.internationalResearchEvaluation;
    if (Array.isArray(evalData)) return evalData;
    return evalData?.journals || [];
  }

  /* ============================================================
     أخطاء الحقول — صفحة عرض، فمافيش input نربط الخطأ بيه
  ============================================================ */

  /**
   * كل أسباب الـvalidation في قائمة واحدة: من الـclient
   * (validateApplication) ومن الباك (serverErrors).
   */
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

  /** رسالة الـalert العامة، وأول سبب مفصّل لو مفيش عامة */
  get alertMessage(): string {
    if (this.errors['_form']) return this.errors['_form'];
    if (this.error) return this.error;
    return this.fieldErrorList[0] || '';
  }

  get hasFieldErrors(): boolean {
    return this.fieldErrorList.length > 0;
  }

  /**
   * يوزّع خطأ الحفظ: الرسالة العامة في errors['_form']، وأسباب الحقول
   * بتتحفظ في serverErrors عشان تبان في القائمة.
   */
  private handleSaveError(err: unknown, fallback: string): void {
    const banner = this.serverErrors.apply(err, fallback);
    this.errors = { _form: banner };
  }
}