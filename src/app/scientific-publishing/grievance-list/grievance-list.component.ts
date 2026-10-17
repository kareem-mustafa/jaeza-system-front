import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { FormControl } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Subject, combineLatest } from 'rxjs';
import {
  debounceTime,
  distinctUntilChanged,
  takeUntil,
} from 'rxjs/operators';

import {
  Application,
  APPLICATION_STATUS,
  getStatusLabel,
} from '../../core/models/scientificPublishingFiles';
import { ScientificPublishingService } from '../../core/services/scientific-publishing.service';
import { AwardService } from '../../core/services/award.service';
import { AuthService } from '../../core/services/auth.service';
import { SelectedPrizeService, SelectedSector } from '../../core/services/selected-prize.service';
import { NotificationService } from '../../core/services/notification.service';
import { ConfirmationService } from '../../core/services/confirmation.service';
import { Prize } from '../../core/models/prize';
import { UserRole } from '../../core/models/auth';
import { getComponentErrorMessage } from '../../core/utils/error-presentation';

@Component({
  selector: 'app-grievance-list',
  templateUrl: './grievance-list.component.html',
  styleUrls: ['./grievance-list.component.css'],
})
export class GrievanceListComponent implements OnInit, OnDestroy {
  private readonly service = inject(ScientificPublishingService);
  private readonly awardService = inject(AwardService);
  private readonly auth = inject(AuthService);
  private readonly selectedPrizeService = inject(SelectedPrizeService);
  private readonly notificationService = inject(NotificationService);
  private readonly confirmationService = inject(ConfirmationService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroy$ = new Subject<void>();

  readonly scope: string | null = this.route.snapshot.data['scope'] ?? null;

  get pageTitle(): string {
    return this.scope === 'assigned' ? 'تظلمات مسندة' : 'التظلمات';
  }

  readonly getStatusLabel = getStatusLabel;

  applications: Application[] = [];
  role: UserRole | null = null;

  searchControl = new FormControl('', { nonNullable: true });
  currentPage = 1;
  readonly pageSize = 10;

  /* ✅ الـ prize اللى المستخدم واقف فيه حاليًا */
  selectedPrize: Prize | null = null;
  /* ✅ القطاع المختار مع الجائزة */
  selectedSector: SelectedSector | null = null;

  /** ✅ عنوان البانر = نطاق الاختيار الحالي */
  get prizeTitle(): string {
    const prize = this.selectedPrize?.title || 'كل الجوائز';
    return this.selectedSector?.title
      ? `${prize} — ${this.selectedSector.title}`
      : prize;
  }

  /** awardId → typeId (prizeId) — بنستخدمها لو الـ award مش جاى populated بالنوع */
  private awardTypeById = new Map<string, string>();
  /** awardId → categoryId (sectorId) — نفس السبب فوق بس للقطاع */
  private awardCategoryById = new Map<string, string>();

  // ============ Loading ============
  private appsLoaded = false;
  private awardsLoaded = false;

  get loading(): boolean {
    return !(this.appsLoaded && this.awardsLoaded);
  }

  private _error: string | null = null;
  get error(): string | null {
    return this._error;
  }
  set error(value: string | null) {
    this._error = value;
    if (value) {
      this.notificationService.showError(value, value);
    }
  }

  ngOnInit(): void {
    this.role = this.auth.getCurrentUser()?.role || null;

    combineLatest([
      this.selectedPrizeService.selectedPrize$,
      this.selectedPrizeService.selectedSector$,
    ])
      .pipe(takeUntil(this.destroy$))
      .subscribe(([prize, sector]) => {
        this.selectedPrize = prize;
        this.selectedSector = sector;
        this.currentPage = 1;
      });

    this.searchControl.valueChanges
      .pipe(debounceTime(250), distinctUntilChanged(), takeUntil(this.destroy$))
      .subscribe(() => {
        this.currentPage = 1;
      });

    this.loadAwards();
    this.load();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  // =========================================================
  // Load
  // =========================================================

  load(): void {
    this.appsLoaded = false;
    this._error = null;

    this.service
      .listGrievanceApplications(this.scope ?? undefined)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (apps) => {
          this.applications = apps;
          this.appsLoaded = true;
        },
        error: (err) => {
          this.applications = [];
          this.appsLoaded = true;
          this.error = getComponentErrorMessage(
            err,
            'تعذر تحميل قائمة التظلمات'
          );
        },
      });
  }

  /** ✅ بنجيب الجوائز علشان نعرف كل جائزة تابعة لأنهى prize / sector */
  private loadAwards(): void {
    this.awardsLoaded = false;

    this.awardService
      .getAwards()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          const typeMap = new Map<string, string>();
          const categoryMap = new Map<string, string>();

          for (const a of res?.data || []) {
            if (!a._id) continue;

            const typeId = this.extractRefId((a as any).type);
            if (typeId) typeMap.set(a._id, typeId);

            const categoryId = this.extractRefId((a as any).category);
            if (categoryId) categoryMap.set(a._id, categoryId);
          }

          this.awardTypeById = typeMap;
          this.awardCategoryById = categoryMap;
          this.awardsLoaded = true;
        },
        error: () => {
          this.awardTypeById = new Map();
          this.awardCategoryById = new Map();
          this.awardsLoaded = true;
        },
      });
  }

  private extractRefId(ref: any): string | null {
    if (!ref) return null;
    if (typeof ref === 'string') return ref;
    return ref._id || ref.id || null;
  }

  // =========================================================
  // Filtering / Pagination
  // =========================================================

  /** ✅ نوع (prize) الطلب: من الـ award لو populated، وإلا من خريطة الجوائز */
  private getPrizeId(app: Application): string | null {
    const award: any = (app as any).award || (app as any).awardId;
    if (!award) return null;

    if (typeof award === 'object') {
      const direct = this.extractRefId(award.type);
      if (direct) return direct;
    }

    const awardId = this.getAwardId(app);
    return awardId ? this.awardTypeById.get(awardId) || null : null;
  }

  /** ✅ sector الطلب: من الـ award لو populated، وإلا من خريطة الجوائز */
  private getCategoryId(app: Application): string | null {
    const award: any = (app as any).award || (app as any).awardId;
    if (!award) return null;

    if (typeof award === 'object') {
      const direct = this.extractRefId(award.category);
      if (direct) return direct;
    }

    const awardId = this.getAwardId(app);
    return awardId ? this.awardCategoryById.get(awardId) || null : null;
  }

  /**
   * ✅ الفلترة:
   * 1. لو في prize مختار → التظلمات التابعة له بس
   * 2. لو في sector مختار → تظلمات القطاع ده بس
   * 3. بعد كده فلترة البحث
   */
  get filteredApplications(): Application[] {
    let list = this.applications;

    if (this.selectedPrize?._id) {
      const prizeId = this.selectedPrize._id;
      list = list.filter((app) => this.getPrizeId(app) === prizeId);
    }

    if (this.selectedSector?._id) {
      const sectorId = this.selectedSector._id;
      list = list.filter((app) => this.getCategoryId(app) === sectorId);
    }

    const q = this.searchControl.value.trim().toLowerCase();
    if (!q) return list;

    return list.filter((app) =>
      [
        app.referenceCode,
        this.getAwardTitle(app),
        this.getApplicantName(app),
        this.getApplicantEmail(app),
        app.grievanceReason,
      ]
        .filter((v): v is string => !!v)
        .some((v) => v.toLowerCase().includes(q))
    );
  }

  get totalPages(): number {
    return Math.max(
      1,
      Math.ceil(this.filteredApplications.length / this.pageSize)
    );
  }

  get paginatedApplications(): Application[] {
    const start = (this.currentPage - 1) * this.pageSize;
    return this.filteredApplications.slice(start, start + this.pageSize);
  }

  goToPage(page: number): void {
    this.currentPage = Math.min(Math.max(1, page), this.totalPages);
  }

  /** ✅ مفيش فلتر جائزة في الـUI — بس البحث */
  get hasActiveFilters(): boolean {
    return this.searchControl.value.trim().length > 0;
  }

  clearFilters(): void {
    this.searchControl.reset('');
    this.currentPage = 1;
  }

  // =========================================================
  // Stats
  // =========================================================

  get stats(): { total: number } {
    return { total: this.filteredApplications.length };
  }

  // =========================================================
  // Actions
  // =========================================================

  get canViewDetails(): boolean {
    return (
      this.role === 'admin' ||
      this.role === 'supervisor' ||
      this.role === 'judge' ||
      this.role === 'applicant'
    );
  }

  viewDetails(app: Application): void {
    if (!app._id || !this.role) return;

    // ✅ المتقدم بيفتح الطلب في صفحة النشر العلمي
    // (وضع العرض أو التعديل حسب حالة الطلب)
    if (this.role === 'applicant') {
      this.router.navigate(['/applicant/scientific-publishing', app._id]);
      return;
    }

    const prefix =
      this.role === 'admin'
        ? '/admin'
        : this.role === 'supervisor'
          ? '/supervisor'
          : '/judge';

    this.router.navigate([prefix, 'applications', app._id]);
  }

  // =========================================================
  // السماح بالتعديل بعد التظلم
  // =========================================================

  /** رئيس اللجنة/الإدارة بس هما اللى يقدروا يفتحوا الطلب للتعديل */
  get canAllowEditing(): boolean {
    return this.role === 'admin' || this.role === 'supervisor';
  }

  allowEditTarget: Application | null = null;
  allowEditBusy = false;

  /** الطلب مفتوح للمتقدم للتعديل بعد التظلم حاليًا؟ */
  isEditAllowed(app: Application): boolean {
    return app.status === APPLICATION_STATUS.GRIEVANCE_EDITING;
  }

  isAllowEditingBusy(app: Application): boolean {
    return this.allowEditBusy && this.allowEditTarget?._id === app._id;
  }

  /** يحوّل الطلب لحالة "قيد تعديل الطلب بعد التظلم" */
  async allowEditing(app: Application): Promise<void> {
    if (!app._id || !this.canAllowEditing || this.allowEditBusy) return;
    if (this.isEditAllowed(app)) return;

    const confirmed = await this.confirmationService.confirm(
      'هل تريد فتح هذا الطلب للمتقدم للتعديل بعد التظلم؟ هيستقبل إشعار ويقدر يعدّل بياناته وإرساله مرة أخرى.',
      {
        title: 'السماح بالتعديل بعد التظلم',
        confirmText: 'نعم، افتح للتعديل',
        tone: 'warning',
      }
    );
    if (!confirmed) return;

    this.allowEditTarget = app;
    this.allowEditBusy = true;

    this.service
      .updateApplicationStatus({
        applicationId: app._id,
        status: APPLICATION_STATUS.GRIEVANCE_EDITING,
      })
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: () => {
          this.allowEditBusy = false;
          this.allowEditTarget = null;
          app.status = APPLICATION_STATUS.GRIEVANCE_EDITING;
          this.notificationService.showSuccess(
            'تم فتح الطلب للمتقدم للتعديل بعد التظلم'
          );
        },
        error: (err) => {
          this.allowEditBusy = false;
          this.allowEditTarget = null;
          this.error = getComponentErrorMessage(
            err,
            'تعذر فتح الطلب للتعديل بعد التظلم'
          );
        },
      });
  }

  // =========================================================
  // Row Helpers
  // =========================================================

  private getApplicantObj(app: Application): any {
    if (!app) return null;

    const applicantId = app.applicantId as any;
    const applicant = (app as any).applicant;

    if (applicantId && typeof applicantId === 'object' && applicantId._id) {
      return applicantId;
    }
    return applicant || null;
  }

  getApplicantName(app: Application): string {
    const applicant = this.getApplicantObj(app);
    return applicant?.fullName || applicant?.email || 'متقدم غير معروف';
  }

  getApplicantEmail(app: Application): string {
    const applicant = this.getApplicantObj(app);
    return applicant?.email || '-';
  }

  getApplicantInitial(app: Application): string {
    const name = this.getApplicantName(app);
    if (!name || name === 'متقدم غير معروف') return '?';
    return name.charAt(0).toUpperCase();
  }

  getAwardTitle(app: Application): string {
    const award: any = (app as any).award || (app as any).awardId;
    return award?.title || '—';
  }

  private getAwardId(app: Application): string {
    const award: any = (app as any).award || (app as any).awardId;
    if (!award) return '';
    return typeof award === 'string' ? award : award._id || '';
  }

  getStatusBeforeLabel(app: Application): string {
    return app.statusBeforeGrievance
      ? getStatusLabel(app.statusBeforeGrievance)
      : '—';
  }

  formatDate(date?: string | null): string {
    if (!date) return '-';
    try {
      return new Intl.DateTimeFormat('ar-EG', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      }).format(new Date(date));
    } catch {
      return '-';
    }
  }

  trackByAppId(_: number, app: Application): string {
    return app._id || '';
  }
}