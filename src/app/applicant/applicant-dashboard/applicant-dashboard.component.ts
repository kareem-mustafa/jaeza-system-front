import { Component, OnInit, OnDestroy } from '@angular/core';
import { Router } from '@angular/router';
import { Subject, takeUntil, of } from 'rxjs';
import { catchError, switchMap } from 'rxjs/operators';

import { AuthService } from '../../core/services/auth.service';
import { ScientificPublishingService } from '../../core/services/scientific-publishing.service';
import {
  Application,
  APPLICATION_STATUS,
  getStatusLabel,
  getStatusColor,
} from '../../core/models/scientificPublishingFiles';

interface StatCard {
  key: string;
  label: string;
  value: number;
  icon: string;
  color: 'gray' | 'green' | 'blue' | 'red' | 'gold';
}

interface QuickAction {
  label: string;
  description: string;
  icon: string;
  route: string;
  color: 'primary' | 'gold' | 'blue' | 'green';
}

interface RecentApplication {
  _id: string;
  awardTitle: string;
  referenceCode: string | null;
  status: string;
  statusLabel: string;
  statusColor: string;
  createdAt: string;
  entriesCount: number;
}

@Component({
  selector: 'app-applicant-dashboard',
  templateUrl: './applicant-dashboard.component.html',
  styleUrls: ['./applicant-dashboard.component.css'],
})
export class ApplicantDashboardComponent implements OnInit, OnDestroy {
  /* -------------------- User -------------------- */
  userName = '';
  userInitial = '؟';
  userId = '';

  /* -------------------- State -------------------- */
  applications: Application[] = [];
  recentApplications: RecentApplication[] = [];

  isLoading = false;
  error = '';

  /* -------------------- Stats -------------------- */
  stats: StatCard[] = [];

  /* -------------------- Quick Actions -------------------- */
  quickActions: QuickAction[] = [
    {
      label: 'الجوائز المتاحة',
      description: 'استعرض جميع الجوائز المتاحة للتقديم',
      icon: 'fa-solid fa-trophy',
      route: '/applicant/available-awards',
      color: 'gold',
    },
    {
      label: 'طلباتي',
      description: 'تابع جميع طلبات التقديم الخاصة بك',
      icon: 'fa-solid fa-clipboard-list',
      route: '/applicant/my-applications',
      color: 'primary',
    },
    {
      label: 'بدء طلب جديد',
      description: 'اختر جائزة وابدأ التقديم',
      icon: 'fa-solid fa-plus',
      route: '/applicant/select-prize',
      color: 'green',
    },
    {
      label: 'الملف الشخصي',
      description: 'عرض وتعديل بياناتك',
      icon: 'fa-solid fa-user-circle',
      route: '/applicant/profile',
      color: 'blue',
    },
  ];

  private destroy$ = new Subject<void>();

  constructor(
    private router: Router,
    private authService: AuthService,
    private spService: ScientificPublishingService
  ) {}

  /* ============================================================
     Lifecycle
  ============================================================ */
  ngOnInit(): void {
    this.initUserAndLoad();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  /* ============================================================
     Init User + Load Applications (بالترتيب)
  ============================================================ */
  private initUserAndLoad(): void {
    this.isLoading = true;
    this.error = '';

    this.authService.currentUser$
      .pipe(
        takeUntil(this.destroy$),
        switchMap((user) => {
          if (!user) {
            return of([]);
          }

          // بيانات المستخدم
          this.userName = user.fullName || user.username || 'المتقدم';
          this.userInitial = (
            this.userName.charAt(0) || '؟'
          ).toUpperCase();
          this.userId = String((user as any)._id || (user as any).id || '');

          if (!this.userId) {
            return of([]);
          }

          // ✅ جلب طلبات المستخدم الحالي فقط
          return this.spService
            .getApplicationsByUserId(this.userId)
            .pipe(
              catchError((err) => {
                this.error =
                  err?.error?.message ||
                  err?.message ||
                  'حدث خطأ أثناء تحميل البيانات';
                return of([]);
              })
            );
        }),
        takeUntil(this.destroy$)
      )
      .subscribe((apps: Application[]) => {
        this.isLoading = false;
        this.applications = apps || [];
        this.computeStats();
        this.buildRecentApplications();
      });
  }

  /* ============================================================
     Stats
  ============================================================ */
  private computeStats(): void {
    const count = (status: string) =>
      this.applications.filter((a) => a.status === status).length;

    this.stats = [
      {
        key: 'total',
        label: 'إجمالي الطلبات',
        value: this.applications.length,
        icon: 'fa-solid fa-list-check',
        color: 'gray',
      },
      {
        key: 'draft',
        label: 'مسودات',
        value: count(APPLICATION_STATUS.DRAFT),
        icon: 'fa-regular fa-file-lines',
        color: 'gray',
      },
      {
        key: 'under_review',
        label: 'قيد المراجعة',
        value: count(APPLICATION_STATUS.UNDER_REVIEW),
        icon: 'fa-regular fa-clock',
        color: 'blue',
      },
      {
        key: 'accepted',
        label: 'مقبولة',
        value: count(APPLICATION_STATUS.ACCEPTED),
        icon: 'fa-solid fa-circle-check',
        color: 'green',
      },
      {
        key: 'rejected',
        label: 'مرفوضة',
        value: count(APPLICATION_STATUS.REJECTED),
        icon: 'fa-solid fa-circle-xmark',
        color: 'red',
      },
    ];
  }

  /* ============================================================
     Recent Applications
  ============================================================ */
  private buildRecentApplications(): void {
    this.recentApplications = this.applications
      .slice()
      .sort(
        (a, b) =>
          new Date(b.updatedAt || b.createdAt || '').getTime() -
          new Date(a.updatedAt || a.createdAt || '').getTime()
      )
      .slice(0, 5)
      .map((app) => ({
        _id: app._id || '',
        awardTitle:
          app.award?.title ||
          app.award?.name ||
          'جائزة بدون اسم',
        referenceCode: app.referenceCode,
        status: app.status,
        statusLabel: getStatusLabel(app.status),
        statusColor: getStatusColor(app.status),
        createdAt: app.createdAt || '',
        entriesCount:
          app.internationalResearchEvaluation?.length || 0,
      }));
  }

  /* ============================================================
     Actions
  ============================================================ */
  navigateTo(route: string): void {
    this.router.navigate([route]);
  }

  openApplication(app: RecentApplication): void {
    if (!app._id) return;
    this.router.navigate(['/applicant/dashboard'], {
      queryParams: { applicationId: app._id },
    });
  }

  retry(): void {
    this.initUserAndLoad();
  }

  /* ============================================================
     Helpers
  ============================================================ */
  formatDate(
    value: string | Date | null | undefined,
    fallback = '—'
  ): string {
    if (!value) return fallback;
    const d = new Date(value);
    if (isNaN(d.getTime())) return fallback;
    return d.toLocaleDateString('ar-EG', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  }

  trackByKey(_: number, item: StatCard): string {
    return item.key;
  }

  trackByAction(_: number, item: QuickAction): string {
    return item.route;
  }

  trackById(_: number, item: RecentApplication): string {
    return item._id;
  }

  get hasApplications(): boolean {
    return this.applications.length > 0;
  }

  get isEmpty(): boolean {
    return (
      !this.isLoading && !this.error && this.applications.length === 0
    );
  }
}
