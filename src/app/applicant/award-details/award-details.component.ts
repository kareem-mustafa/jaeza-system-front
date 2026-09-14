import { Component, OnInit, OnDestroy } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { Subject, takeUntil } from 'rxjs';

import { AwardService } from '../../core/services/award.service';
import { Award } from '../../core/models/award';
import { ScientificPublishingService } from '../../core/services/scientific-publishing.service';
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

interface AwardItem {
  _id: string;
  title: string;
  description: string;
  icon: string;
  isOpen: boolean;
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
  successMessage = '';
  errors: Record<string, string> = {};

  userName = 'مرحباً بك';
  isSubmitted = false;

  /* -------------------- Accordion -------------------- */
  isConditionsOpen = false;
  isDocumentsOpen = false;

  /* -------------------- Awards List -------------------- */
  awards: AwardItem[] = [
    {
      _id: '1',
      title: 'جائزة الجامعة التقديرية',
      description: 'التقدير للتميز العلمي',
      icon: 'fa-solid fa-trophy',
      isOpen: true,
    },
    {
      _id: '2',
      title: 'جائزة الجامعة التشجيعية',
      description: 'تشجيع البحث العلمي',
      icon: 'fa-solid fa-award',
      isOpen: false,
    },
    {
      _id: '3',
      title: 'جائزة الجامعة للتفوق',
      description: 'التفوق العلمي',
      icon: 'fa-solid fa-medal',
      isOpen: false,
    },
    {
      _id: '4',
      title: 'جائزة الجامعة للنشر العلمي',
      description: 'النشر في المجلات العلمية',
      icon: 'fa-solid fa-book',
      isOpen: false,
    },
  ];
  showAllAwards = false;

  private destroy$ = new Subject<void>();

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
    private spService: ScientificPublishingService
  ) {}

  /* ============================================================
     Lifecycle
  ============================================================ */
  ngOnInit(): void {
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
        this.loadApplication();
      });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  /* ============================================================
     Load Award
  ============================================================ */
  loadAward(): void {
    this.isLoading = true;
    this.error = '';

    this.awardService
      .getAwardById(this.awardId)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (response) => {
          this.isLoading = false;

          if (response.success && response.data?.award) {
            this.award = response.data.award;
          } else {
            this.error = response.message || 'تعذر تحميل بيانات الجائزة';
          }
        },
        error: (err) => {
          this.isLoading = false;
          this.error =
            err?.error?.message ||
            err?.message ||
            'حدث خطأ أثناء تحميل بيانات الجائزة';
        },
      });
  }

  /* ============================================================
     Load Application
  ============================================================ */
  loadApplication(): void {
    const userId = this.getCurrentUserId();

    if (!userId) {
      console.warn('لا يوجد userId — سيتم عرض حالة افتراضية');
      this.application = {
        ...createBlankApplication(),
        awardId: this.awardId,
      };
      return;
    }

    this.isLoadingApplication = true;

    this.spService
      .getApplicationsByUserId(userId)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (apps) => {
          this.isLoadingApplication = false;

          const found = apps.find((a) => {
            const appAwardId =
              typeof a.awardId === 'object'
                ? (a.awardId as any)?._id
                : a.awardId;
            return appAwardId === this.awardId;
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
        error: (err) => {
          this.isLoadingApplication = false;
          console.warn(
            'loadApplication failed:',
            err?.status,
            err?.error?.message || err?.message
          );
          this.application = {
            ...createBlankApplication(),
            awardId: this.awardId,
          };
        },
      });
  }

  /* ============================================================
     Helper: get userId
  ============================================================ */
  private getCurrentUserId(): string {
    try {
      const raw =
        localStorage.getItem('user') ||
        localStorage.getItem('currentUser') ||
        localStorage.getItem('auth');

      if (raw) {
        const parsed = JSON.parse(raw);
        const user = parsed?.user || parsed;
        return user?._id || user?.id || user?.userId || '';
      }
    } catch (e) {
      console.warn('فشل قراءة المستخدم من localStorage', e);
    }
    return '';
  }

  /* ============================================================
     ✅ Helper: الوصول الآمن لمصفوفة الأبحاث
     لأن internationalResearchEvaluation بقت object
  ============================================================ */
  get journals(): JournalEntry[] {
    return this.application?.internationalResearchEvaluation?.journals || [];
  }

  /* ============================================================
     Accordion Toggles
  ============================================================ */
  toggleConditions(): void {
    this.isConditionsOpen = !this.isConditionsOpen;
  }

  toggleDocuments(): void {
    this.isDocumentsOpen = !this.isDocumentsOpen;
  }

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

  /* ============================================================
     Save Draft
  ============================================================ */
  saveDraft(): void {
    if (!this.application) return;

    this.isSaving = true;
    this.errors = {};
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
      next: (app) => {
        this.isSaving = false;
        this.application = app;
        this.successMessage = 'تم حفظ المسودة بنجاح';
        setTimeout(() => (this.successMessage = ''), 3000);
      },
      error: (err) => {
        this.isSaving = false;
        this.errors['_form'] =
          err?.error?.message || err?.message || 'فشل حفظ المسودة';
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
      next: (app) => {
        this.isSaving = false;
        this.application = app;
        this.isSubmitted = true;
        this.successMessage = 'تم تقديم الطلب بنجاح';
        setTimeout(() => (this.successMessage = ''), 3000);
      },
      error: (err) => {
        this.isSaving = false;
        this.errors['_form'] =
          err?.error?.message || err?.message || 'فشل تقديم الطلب';
      },
    });
  }

  /* ============================================================
     Delete Application
  ============================================================ */
  deleteApplication(): void {
    if (!this.application?._id) return;
    if (!confirm('هل أنت متأكد من حذف الطلب بالكامل؟')) return;

    this.isSaving = true;

    this.spService
      .deleteApplication(this.application._id)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: () => {
          this.isSaving = false;
          this.application = {
            ...createBlankApplication(),
            awardId: this.awardId,
          };
          this.isSubmitted = false;
          this.successMessage = 'تم حذف الطلب بنجاح';
          setTimeout(() => (this.successMessage = ''), 3000);
        },
        error: (err) => {
          this.isSaving = false;
          this.errors['_form'] =
            err?.error?.message || err?.message || 'فشل حذف الطلب';
        },
      });
  }

  /* ============================================================
     ✅ Delete Journal Entry — معدّل للتعامل مع object
  ============================================================ */
  deleteJournalEntry(idx: number): void {
    if (!this.application) return;

    const journals = this.application.internationalResearchEvaluation?.journals;
    if (!journals || !journals[idx]) return;

    const entry = journals[idx];

    if (!confirm('هل أنت متأكد من حذف هذا البحث؟')) return;

    // لو البحث متسجل في الباك (له _id) → احذفه من السيرفر
    if (entry._id && this.application._id) {
      this.spService
        .deleteJournalEntry({
          applicationId: this.application._id,
          journalId: entry._id,
        })
        .pipe(takeUntil(this.destroy$))
        .subscribe({
          next: (app) => (this.application = app),
          error: (err) => {
            this.errors['_form'] =
              err?.error?.message || err?.message || 'فشل حذف البحث';
          },
        });
    } else {
      // محليًا: عدّل journals array داخل الـ evaluation object
      const updatedJournals = [...journals];
      updatedJournals.splice(idx, 1);

      this.application = {
        ...this.application,
        internationalResearchEvaluation: {
          ...this.application.internationalResearchEvaluation,
          journals: updatedJournals,
        },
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
    if (typeof this.award.type === 'object')
      return (this.award.type as any)?._id || this.prizeId || '';
    return (this.award.type as string) || this.prizeId || '';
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
}
