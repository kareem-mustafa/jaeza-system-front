import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { FormControl } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Subject } from 'rxjs';
import {
  debounceTime,
  distinctUntilChanged,
  takeUntil,
} from 'rxjs/operators';

import {
  Application,
  getStatusLabel,
} from '../../core/models/scientificPublishingFiles';
import { ScientificPublishingService } from '../../core/services/scientific-publishing.service';
import { AwardService } from '../../core/services/award.service';
import { AuthService } from '../../core/services/auth.service';
import { SelectedPrizeService } from '../../core/services/selected-prize.service';
import { NotificationService } from '../../core/services/notification.service';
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

  /** ✅ عنوان البانر = عنوان الـ prize المختار */
  get prizeTitle(): string {
    return this.selectedPrize?.title || 'كل الجوائز';
  }

  /** awardId → typeId (prizeId) — بنستخدمها لو الـ award مش جاى populated بالنوع */
  private awardTypeById = new Map<string, string>();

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

    this.selectedPrizeService.selectedPrize$
      .pipe(takeUntil(this.destroy$))
      .subscribe((prize) => {
        this.selectedPrize = prize;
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

  /** ✅ بنجيب الجوائز علشان نعرف كل جائزة تابعة لأنهى prize */
  private loadAwards(): void {
    this.awardsLoaded = false;

    this.awardService
      .getAwards()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          const map = new Map<string, string>();
          for (const a of res?.data || []) {
            const typeId = this.extractRefId((a as any).type);
            if (a._id && typeId) map.set(a._id, typeId);
          }
          this.awardTypeById = map;
          this.awardsLoaded = true;
        },
        error: () => {
          this.awardTypeById = new Map();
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

  /**
   * ✅ الفلترة:
   * 1. لو في prize مختار → التظلمات التابعة له بس
   * 2. بعد كده فلترة البحث
   */
  get filteredApplications(): Application[] {
    let list = this.applications;

    if (this.selectedPrize?._id) {
      const prizeId = this.selectedPrize._id;
      list = list.filter((app) => this.getPrizeId(app) === prizeId);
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
      this.role === 'judge'
    );
  }

  viewDetails(app: Application): void {
    if (!app._id || !this.canViewDetails) return;

    const prefix =
      this.role === 'admin'
        ? '/admin'
        : this.role === 'supervisor'
          ? '/supervisor'
          : '/judge';

    this.router.navigate([prefix, 'applications', app._id]);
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