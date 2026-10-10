// award-details.component.ts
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

import { AwardService } from '../../../core/services/award.service';
import { Award } from '../../../core/models/award';
import { ScientificPublishingService } from '../../../core/services/scientific-publishing.service';
import { AuthService } from '../../../core/services/auth.service';
import { ConfirmationService } from '../../../core/services/confirmation.service';
import { getComponentErrorMessage } from '../../../core/utils/error-presentation';
import { ServerFieldErrorState } from '../../../core/utils/server-field-error-state';
import { NotificationService } from '../../../core/services/notification.service';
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
} from '../../../core/models/scientificPublishingFiles';

interface AwardItem {
  _id: string;
  title: string;
  description: string;
  icon: string;
  isOpen: boolean;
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
 * بنقبل تلات أشكال: مفاتيح الـclient بالشرطة `entry-0-journalTitle`
 * (اللي `errorFor()` في صفحة التقديم بيقراها)، والنسخة القديمة
 * بالشرطة السفلية `entry_0_journalTitle`، ومسارات الباك زي
 * `internationalResearchEvaluation.0.journalTitle`.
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
  selector: 'app-award-details',
  templateUrl: './award-details.component.html',
  styleUrls: ['./award-details.component.css'],
})
export class AwardDetailsComponent implements OnInit, OnDestroy {
  /* -------------------- Route Params -------------------- */
  awardId = '';
  categoryId = '';
  prizeId = '';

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

  /* -------------------- Awards List -------------------- */
  awards: AwardItem[] = [];
  showAllAwards = false;

  /* -------------------- وصف الجائزة (مختصر / كامل) -------------------- */
  /** مرجع عنصر الوصف — بنقيسه عشان نعرف النص أطول من السطرين ولا لأ */
  @ViewChild('descEl') descEl?: ElementRef<HTMLElement>;
  /** هل الوصف أطول من السطرين؟ (= لازم نعرض زر "اقرأ المزيد") */
  isDescOverflowing = false;
  /** الوصف مفتوح بالكامل؟ */
  isDescExpanded = false;
  /** مؤقّت القياس الواحد-shot (بيتغيّر بـresize/تحميل) */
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
  ) {}

  /* ============================================================
     Lifecycle
  ============================================================ */
  ngOnInit(): void {
    // ✅ الحصول على المستخدم من AuthService
    this.authService.currentUser$
      .pipe(
        filter((u) => !!u),
        take(1),
        takeUntil(this.destroy$),
      )
      .subscribe((user: any) => {
        this.currentUserId = String(user?.id || user?._id || '');
        this.fullName = user?.fullName || 'مرحباً بك';

        // بعد ما نعرف الـ user، نحمّل الطلبات
        if (this.awardId) this.loadApplication();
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

        this.loadAward();
        this.loadAwards();

        // تحميل الطلب لو الـ user معروف
        if (this.currentUserId) this.loadApplication();
      });
  }

  ngOnDestroy(): void {
    // ⚠️ لازم ننضّف المؤقّت — وإلا هيعمل setTimeout بعد ما
    //    المكوّن يموت ويمسك الـViewChild القديم
    if (this.descMeasureTimer !== null) {
      clearTimeout(this.descMeasureTimer);
      this.descMeasureTimer = null;
    }

    this.destroy$.next();
    this.destroy$.complete();
  }

  /* ============================================================
     وصف الجائزة — سطرين + "اقرأ المزيد"
     ============================================================ */

  /**
   * ✅ قياس الوصف **مرة واحدة** بـ`setTimeout` — مش في
   * `ngAfterViewChecked`.
   *
   * ⚠️⚠️ ليه لأLifecycle hook خالص؟
   *   أي `Promise.resolve().then(...)` جوه `ngAfterViewChecked` بيعمل
   *   infinite loop قاتل: الـzone بيعمل tick لما الـmicrotask queue
   *   يفضى، والـtick ده بيرجّع `ngAfterViewChecked` تاني اللي بيجدول
   *   microtask جديد → الـqueue مش بيفضّى أبداً → الـCD ما بيقفش
   *   → الصفحة بتعلّق تماماً ("This page isn't responding")
   *   و المستخدم مش بيقدر يعمل حاجة.
   *
   *   فبنتقييس عند moments محددة بس: تحميل الجائزة / فتح-طيّ /
   *   تغيير حجم الشاشة.
   */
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

    // الـclamp بيقصّ العرض بس، و`scrollHeight` بيفضل بيفيد الطول
    // الطبيعي — فالمقارنة دي بتكشف إن النص أطول من السطرين.
    const overflowing = el.scrollHeight > el.clientHeight + 1;
    if (overflowing === this.isDescOverflowing) return;

    this.isDescOverflowing = overflowing;
    this.cdr.markForCheck();
  }

  /** فتح/طيّ الوصف */
  toggleDesc(): void {
    this.isDescExpanded = !this.isDescExpanded;

    // رجعنا للمقطوع → نعيد القياس (العرض اتغيّر)
    if (!this.isDescExpanded) this.measureDescOverflowSoon();

    this.cdr.markForCheck();
  }

  /** ⚠️ تغيّر حجم الشاشة ممكن يخلّي النص يتّسع/يضيق في سطرين */
  @HostListener('window:resize')
  onWindowResize(): void {
    this.measureDescOverflowSoon();
  }

  /* ============================================================
     Load Award
  ============================================================ */
  loadAward(): void {
    this.isLoading = true;
    this.error = '';

    // 🔄 الجائزة اتغيّرت → نطوي الوصف تاني ونعيد القياس
    this.isDescExpanded = false;
    this.isDescOverflowing = false;

    this.awardService
      .getAwardById(this.awardId)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (response) => {
          this.isLoading = false;

          // ✅ الباك بيرجع data: { award }
          if (response.success && response.data?.award) {
            this.award = response.data.award;
            // الوصف اتعرسم دلوقتي → نقيس هل أطول من السطرين
            this.measureDescOverflowSoon();
          } else {
            this.error = response.message || 'تعذر تحميل بيانات الجائزة';
          }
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

    this.isLoadingApplication = true;

    this.spService
      .getApplicationsByUserId(this.currentUserId)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (apps) => {
          this.isLoadingApplication = false;

          // ✅ مطابقة awardId (يدعم string و populated object)
          const found = (apps || []).find((a) => {
            const appAwardId =
              typeof (a as any).awardId === 'object'
                ? (a as any).awardId?._id
                : (a as any).awardId;
            return String(appAwardId) === String(this.awardId);
          });

          if (found) {
            this.application = found;
            this.isSubmitted = found.status !== APPLICATION_STATUS.DRAFT;
          } else {
            this.application = {
              ...createBlankApplication(),
              awardId: this.awardId,
            };
          }
        },
        error: () => {
          this.isLoadingApplication = false;
          this.application = {
            ...createBlankApplication(),
            awardId: this.awardId,
          };
        },
      });
  }

  /* ============================================================
     Load Awards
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
          this.awards = (response.data || []).map((a) => ({
            _id: a._id,
            title: a.title || 'جائزة بدون اسم',
            description: a.description || '',
            icon: this.getAwardIcon(a),
            isOpen: a.isActive && a.status === 'open',
          }));
        },
        error: () => {
          this.awards = [];
        },
      });
  }

  private getAwardIcon(award: Award): string {
    // ✅ الباك بيرجع award.type كـ ObjectId (string)، نعتمد على title
    const title = award.title || '';
    if (/نشر|بحث/.test(title)) return 'fa-solid fa-book';
    if (/تقدير/.test(title)) return 'fa-solid fa-trophy';
    if (/تشجيع/.test(title)) return 'fa-solid fa-award';
    if (/تفوق/.test(title)) return 'fa-solid fa-medal';
    return 'fa-solid fa-trophy';
  }

  getAwardItemStatus(item: AwardItem): string {
    return item.isOpen ? 'متاح' : 'غير متاح';
  }

  /* ============================================================
     ✅ Getter: journals — array مباشر
  ============================================================ */
  get journals(): JournalEntry[] {
    const evalData: any = this.application?.internationalResearchEvaluation;
    if (Array.isArray(evalData)) return evalData;
    // fallback قديم
    return evalData?.journals || [];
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
  startNewApplication(): void {
    this.router.navigate(['/applicant/scientific-publishing/new'], {
      queryParams: {
        awardId: this.awardId,
        prizeId: this.prizeId || this.getPrizeId(),
        categoryId: this.categoryId || undefined,
      },
    });
  }

  navigateTo(route: string): void {
    this.router.navigate([route]);
  }

  /**
   * ✅ فتح الجائزة من قسم "الجوائز المتاحة".
   *
   * ⚠️ الزرار ده كان مربوط بيه **مفيش handler خالص** — ضغطة عليه
   *    كانت بتعمل ولا حاجة. دلوقتي بيفتح الجائزة اللي صفها.
   *
   * بنستخدم `queryParams` على نفس الـroute، والـcomponent بيسمع
   * على `route.queryParams` فيـ`ngOnInit`، فالتغيير هيتلتقط
   * وهيتحميل awardId الجديد من غير إعادة تحميل الصفحة.
   */
  openAward(item: AwardItem): void {
    if (!item?._id) return;

    this.router.navigate(['/applicant/award-details'], {
      queryParams: {
        awardId: item._id,
        prizeId: this.prizeId || this.getPrizeId() || undefined,
        categoryId: this.categoryId || undefined,
      },
    });
  }

  /* ============================================================
     عرض جوائز نفس الجائزة الحالية
  ============================================================ */
  goToSelectAward(): void {
    const prize = this.prizeId || this.getPrizeId();
    if (!prize) {
      this.router.navigate(['/applicant/select-prize']);
      return;
    }
    this.router.navigate(['/applicant/select-award'], {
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
    if (!this.application) return;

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
    if (!this.application) return;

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
        this.successMessage = result.message || 'تم تقديم الطلب بنجاح';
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
          this.successMessage = res?.message || 'تم حذف الطلب بنجاح';
          setTimeout(() => (this.successMessage = ''), 3000);
        },
        error: (err) => {
          this.isSaving = false;
          this.handleSaveError(err, 'فشل حذف الطلب');
        },
      });
  }

  /* ============================================================
     ✅ Delete Journal Entry — array مباشر
  ============================================================ */
  async deleteJournalEntry(idx: number): Promise<void> {
    if (!this.application) return;

    // ✅ array مباشر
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
      // إزالة من الـ array مباشرة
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
    this.router.navigate(['/applicant/select-award'], {
      queryParams: {
        prizeId: this.prizeId || this.getPrizeId(),
        categoryId: this.categoryId || undefined,
      },
    });
  }

  private getPrizeId(): string {
    if (!this.award) return this.prizeId || '';
    // ✅ award.type كـ string (ObjectId)
    if (typeof this.award.type === 'string') return this.award.type;
    if (typeof this.award.type === 'object') {
      return (this.award.type as any)?._id || this.prizeId || '';
    }
    return this.prizeId || '';
  }

  retry(): void {
    this.loadAward();
    this.loadApplication();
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
     أخطاء الحقول — صفحة عرض، فمافيش input نربط الخطأ بيه
     ============================================================ */

  /**
   * كل أسباب الـvalidation في قائمة واحدة: من الـclient (validateApplication)
   * ومن الباك (serverErrors).
   *
   * قبل كده الـHTML كان بيعرض errors['_form'] بس، فأي سبب تاني
   * كان بيتمسح في الصمت والمستخدم مش شايف ولا واحد.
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

    for (const [path, message] of Object.entries(
      this.serverErrors.snapshot(),
    )) {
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
