import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  OnDestroy,
  OnInit,
  inject,
} from '@angular/core';
import { Router } from '@angular/router';
import { Subject, takeUntil, forkJoin, of, combineLatest } from 'rxjs';
import { catchError, distinctUntilChanged } from 'rxjs/operators';

import { AuthService } from '../core/services/auth.service';
import { AwardService } from '../core/services/award.service';
import { SelectedPrizeService, SelectedSector } from '../core/services/selected-prize.service';

import { User, UserStats } from '../core/models/auth';
import {
  Award,
  AwardStatus,
  getAwardStatusLabel,
  getAwardStatusColor,
} from '../core/models/award';
import { Prize, isScientificPublishingPrize } from '../core/models/prize';
import { getComponentErrorMessage } from '../core/utils/error-presentation';
import { matchesAwardScope } from '../core/utils/award-scope';
import {
  getEffectiveAwardStatus,
  getEffectiveAwardStatusLabel,
} from '../core/utils/award-status';
import { NotificationService } from '../core/services/notification.service';

interface DashboardCard {
  title: string;
  value: number | string;
  icon: string;
  color: string;
  route: string;
  subtitle?: string;
}

@Component({
  selector: 'app-admin-dashboard',
  templateUrl: './admin-dashboard.component.html',
  styleUrls: ['./admin-dashboard.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminDashboardComponent implements OnInit, OnDestroy {

  // ===== User & Prize =====
  currentUser: User | null = null;
  selectedPrize: Prize | null = null;
  selectedSector: SelectedSector | null = null;

  // ===== Stats =====
  userStats: UserStats | null = null;
  totalPrizes = 0;
  totalCategories = 0;
  totalAwards = 0;

  // ===== Lists =====
  recentAwards: Award[] = [];
  recentUsers: User[] = [];
  awardsByStatus: {
    status: AwardStatus;
    label: string;
    count: number;
    color: string;
  }[] = [];

  // ===== State =====
  isLoading = false;
  private _errorMessage = '';
  private readonly notificationService = inject(NotificationService);

  get errorMessage(): string {
    return this._errorMessage;
  }

  set errorMessage(value: string) {
    this._errorMessage = value;
    if (value) {
      this.notificationService.showError(value, value);
    }
  }

  // ===== Cards =====
  cards: DashboardCard[] = [];

  private destroy$ = new Subject<void>();

  constructor(
    private authService: AuthService,
    private awardService: AwardService,
    private selectedPrizeService: SelectedPrizeService,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.currentUser = this.authService.getCurrentUser();

    combineLatest([
      this.authService.currentUser$,
      this.selectedPrizeService.selectedPrize$,
      this.selectedPrizeService.selectedSector$,
    ])
      .pipe(
        // بلا هذا كانت اللوحة تُعاد بالكامل عند كل انبعاث (حتى بلا تغيير فعلي بالنطاق)
        distinctUntilChanged(
          ([prevUser, prevPrize, prevSector], [user, prize, sector]) =>
            String(prevUser?.id ?? '') === String(user?.id ?? '') &&
            String(prevPrize?._id ?? '') === String(prize?._id ?? '') &&
            String(prevSector?._id ?? '') === String(sector?._id ?? ''),
        ),
        takeUntil(this.destroy$),
      )
      .subscribe(([user, prize, sector]) => {
        this.currentUser = user;
        this.selectedPrize = prize;
        this.selectedSector = sector;
        this.loadDashboard();
      });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  // =========================================================
  // Route حسب نوع الجائزة
  // =========================================================
  getAwardsRoute(): string {
    if (!this.selectedPrize?._id) {
      return '/admin/awards/scientific-publishing';
    }

    const title = (this.selectedPrize.title || '').trim();

    if (title.includes('تقديرية')) return '/admin/awards/appreciation';
    if (title.includes('تشجيعية')) return '/admin/awards/encouraging';
    if (title.includes('تفوق')) return '/admin/awards/superiority';
    if (isScientificPublishingPrize(this.selectedPrize)) {
      return '/admin/awards/scientific-publishing';
    }

    return '/admin/awards/scientific-publishing';
  }

  // =========================================================
  // Load all data in parallel
  // =========================================================
  loadDashboard(): void {
    this.isLoading = true;
    this.errorMessage = '';
    this.cdr.markForCheck();

    forkJoin({
      users:      this.authService.getUserStats().pipe(catchError(() => of(null))),
      usersList:  this.authService.getAllUsers(1, 5).pipe(catchError(() => of(null))),
      awardStats: this.awardService.getStats().pipe(catchError(() => of(null))),
      awards:     this.awardService.getAwards().pipe(catchError(() => of(null))),
    })
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          if (res.users) {
            this.userStats = res.users.data;
          }

          if (res.usersList) {
            this.recentUsers = res.usersList.users || [];
          }

          if (res.awardStats) {
            this.totalPrizes     = res.awardStats.data?.prizes     || 0;
            this.totalCategories = res.awardStats.data?.categories || 0;
          }

          const allAwards = res.awards?.data || [];
          const filteredAwards = this.filterAwardsBySelectedPrize(allAwards);

          this.recentAwards = [...filteredAwards]
            .sort((a, b) => {
              const da = new Date(a.createdAt || 0).getTime();
              const db = new Date(b.createdAt || 0).getTime();
              return db - da;
            })
            .slice(0, 5);

          this.totalAwards = filteredAwards.length;
          this.computeAwardsByStatus(filteredAwards);

          this.buildCards();
          this.isLoading = false;
          this.cdr.markForCheck();
        },
        error: (err) => {
          this.errorMessage = getComponentErrorMessage(
            err,
            'فشل تحميل بيانات الداشبورد'
          );
          this.isLoading = false;
          this.cdr.markForCheck();
        },
      });
  }

  // =========================================================
  // فلترة الجوائز الفرعية حسب نطاق الاختيار (الجائزة + القطاع)
  // =========================================================
  private filterAwardsBySelectedPrize(awards: Award[]): Award[] {
    const prizeId = this.selectedPrize?._id || null;
    const categoryId = this.selectedSector?._id || null;

    if (!prizeId) return awards;

    // مطابقة عبر المصدر المشترك — بيتعامل مع الـ refs بالشكلين
    // (ObjectId string أو Category/Prize populated).
    return awards.filter((award) =>
      matchesAwardScope(award, { prizeId, categoryId })
    );
  }

  // =========================================================
  // Cards
  // =========================================================
  private buildCards(): void {
    const s = this.userStats;

    this.cards = [
      {
        title: 'إجمالي المستخدمين',
        value: s?.totalUsers ?? 0,
        icon: 'fas fa-users',
        color: 'blue',
        route: '/admin/users',
      },
      {
        title: 'المتقدمين',
        value: s?.usersByRole.applicants ?? 0,
        icon: 'fas fa-user-graduate',
        color: 'green',
        route: '/admin/users?role=applicant',
      },
      {
        title: 'المحكّمين',
        value: s?.usersByRole.judges ?? 0,
        icon: 'fas fa-gavel',
        color: 'orange',
        route: '/admin/users?role=judge',
      },
      {
        title: 'رؤساء اللجان',
        value: s?.usersByRole.supervisors ?? 0,
        icon: 'fas fa-user-tie',
        color: 'purple',
        route: '/admin/users?role=supervisor',
      },
      {
        title: 'المديرين',
        value: s?.usersByRole.admins ?? 0,
        icon: 'fas fa-user-shield',
        color: 'cyan',
        route: '/admin/users?role=admin',
      },
      {
        title: 'الجوائز',
        value: this.totalPrizes,
        icon: 'fas fa-trophy',
        color: 'yellow',
        route: '/admin/prizes',
      },
      {
        title: 'الفئات',
        value: this.totalCategories,
        icon: 'fas fa-folder-tree',
        color: 'cyan',
        route: '/admin/categories',
      },
      {
        title: this.selectedPrize
          ? `جوائز فرعية ${this.selectedPrize.title}`
          : 'جوائز فرعية',
        value: this.totalAwards,
        icon: 'fas fa-medal',
        color: 'pink',
        route: this.getAwardsRoute(),
      },
    ];
  }

  // =========================================================
  // Awards by status
  // =========================================================
  private computeAwardsByStatus(awards: Award[]): void {
    const counts: Record<AwardStatus, number> = {
      draft: 0,
      open: 0,
      closed: 0,
      grievance: 0,
      finished: 0,
    };

    awards.forEach((a) => {
      const status = getEffectiveAwardStatus(a);
      if (counts[status] !== undefined) counts[status]++;
    });

    this.awardsByStatus = (Object.keys(counts) as AwardStatus[]).map((key) => ({
      status: key,
      label: getAwardStatusLabel(key),
      count: counts[key],
      color: getAwardStatusColor(key),
    }));
  }

  // =========================================================
  // Navigation
  // =========================================================
  goTo(route: string): void {
    this.router.navigateByUrl(route);
  }

  // =========================================================
  // Helpers
  // =========================================================
  getUserDisplayName(user: User | null): string {
    if (!user) return 'مستخدم';

    if (user.fullName && user.fullName.trim()) return user.fullName.trim();

    if (user.email) {
      const prefix = user.email.split('@')[0];
      return prefix || user.email;
    }

    return 'مستخدم';
  }

  getUserInitial(user: User | null): string {
    const name = this.getUserDisplayName(user);
    return (name.charAt(0) || '?').toUpperCase();
  }

  getRoleLabel(role: string): string {
    const map: Record<string, string> = {
      applicant: 'متقدم',
      judge: 'محكّم',
      supervisor: 'رئيس لجنة',
      admin: 'مدير نظام',
    };
    return map[role] || role;
  }

  getStatusLabel(status: AwardStatus): string {
    return getAwardStatusLabel(status);
  }

  /** الحالة الفعلية للجائزة (تعتمد على التواريخ) */
  getEffectiveLabel(award: Award): string {
    return getEffectiveAwardStatusLabel(award);
  }

  getEffectiveColor(award: Award): string {
    return getAwardStatusColor(getEffectiveAwardStatus(award));
  }

  getStatusColor(status: AwardStatus): string {
    return getAwardStatusColor(status);
  }

  formatDate(date?: string): string {
    if (!date) return '-';
    const d = new Date(date);
    if (isNaN(d.getTime())) return '-';
    return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`;
  }

  get greeting(): string {
    const hour = new Date().getHours();
    if (hour < 12) return 'صباح الخير';
    return 'مساء الخير';
  }

  get todayLabel(): string {
    try {
      return new Intl.DateTimeFormat('ar-EG', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }).format(new Date());
    } catch {
      return '';
    }
  }

  get maxAwardStatusCount(): number {
    return Math.max(1, ...this.awardsByStatus.map((s) => s.count));
  }

  getStatusBarWidth(count: number): string {
    return `${(count / this.maxAwardStatusCount) * 100}%`;
  }

  // =========================================================
  // TrackBy
  // =========================================================
  trackByCard(_: number, card: DashboardCard): string {
    return card.title;
  }

  trackByAwardId(_: number, award: Award): string {
    return award._id;
  }

  trackByUserId(_: number, user: User): string {
    return user.id;
  }

  trackByStatus(_: number, item: { status: AwardStatus }): string {
    return item.status;
  }
}