import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { FormControl } from '@angular/forms';
import { Router } from '@angular/router';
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
import { NotificationService } from '../../core/services/notification.service';
import { UserRole } from '../../core/models/auth';
import { getComponentErrorMessage } from '../../core/utils/error-presentation';

/**
 * صفحة "التظلمات" الموحّدة — مكوّن واحد يخدم الأدوار الأربعة
 * (admin / supervisor / judge / applicant).
 *
 * الباك `GET /grievance/list` يفلتر النتائج حسب الدور تلقائيًا:
 *   - applicant: ملفه فقط
 *   - judge: الطلبات المسندة إليه
 *   - admin/supervisor: كل التظلمات
 */
@Component({
  selector: 'app-grievance-list',
  templateUrl: './grievance-list.component.html',
  styleUrls: ['./grievance-list.component.css'],
})
export class GrievanceListComponent implements OnInit, OnDestroy {
  private readonly service = inject(ScientificPublishingService);
  private readonly awardService = inject(AwardService);
  private readonly auth = inject(AuthService);
  private readonly notificationService = inject(NotificationService);
  private readonly router = inject(Router);
  private readonly destroy$ = new Subject<void>();

  readonly getStatusLabel = getStatusLabel;

  applications: Application[] = [];
  loading = true;
  role: UserRole | null = null;

  searchControl = new FormControl('', { nonNullable: true });
  currentPage = 1;
  readonly pageSize = 10;

  /* ✅ فلتر الجائزة */
  awardOptions: { id: string; label: string }[] = [];
  selectedAwardId = '';
  awardsLoading = false;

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

  load(): void {
    this.loading = true;
    this._error = null;

    this.service
      .listGrievanceApplications()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (apps) => {
          this.applications = apps;
          this.loading = false;
        },
        error: (err) => {
          this.applications = [];
          this.loading = false;
          this.error = getComponentErrorMessage(
            err,
            'تعذر تحميل قائمة التظلمات'
          );
        },
      });
  }

  /* ============================================================
     ✅ تحميل الجوائز (للفلتر)
  ============================================================ */
  loadAwards(): void {
    this.awardsLoading = true;

    this.awardService
      .getAwards()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          this.awardOptions = (res?.data || []).map((a: any) => ({
            id: a._id,
            label: a.title || '—',
          }));
          this.awardsLoading = false;
        },
        error: () => {
          this.awardOptions = [];
          this.awardsLoading = false;
        },
      });
  }

  onAwardFilterChange(): void {
    this.selectedAwardId = this.selectedAwardId || '';
    this.currentPage = 1;
  }

  /* ============================================================
     Filtering / Pagination
  ============================================================ */

  get filteredApplications(): Application[] {
    let list = this.applications;

    /* ✅ فلتر حسب الجائزة */
    if (this.selectedAwardId) {
      list = list.filter(
        (app) => this.getAwardId(app) === this.selectedAwardId
      );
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
    return Math.max(1, Math.ceil(this.filteredApplications.length / this.pageSize));
  }

  get paginatedApplications(): Application[] {
    const start = (this.currentPage - 1) * this.pageSize;
    return this.filteredApplications.slice(start, start + this.pageSize);
  }

  goToPage(page: number): void {
    this.currentPage = Math.min(Math.max(1, page), this.totalPages);
  }

  get hasActiveFilters(): boolean {
    return (
      this.searchControl.value.trim().length > 0 || !!this.selectedAwardId
    );
  }

  clearFilters(): void {
    this.searchControl.reset('');
    this.selectedAwardId = '';
    this.currentPage = 1;
  }

  /* ============================================================
     Stats
  ============================================================ */

  get stats(): { total: number } {
    return { total: this.applications.length };
  }

  /* ============================================================
     Actions
  ============================================================ */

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

  /* ============================================================
     Row Helpers
  ============================================================ */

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
