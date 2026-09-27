import { Component, OnInit, OnDestroy } from '@angular/core';
import { Router } from '@angular/router';
import { Subject, takeUntil, forkJoin, of, combineLatest } from 'rxjs';
import { catchError } from 'rxjs/operators';

import { AuthService } from '../../../core/services/auth.service';
import { AwardService } from '../../../core/services/award.service';
import { SelectedPrizeService } from '../../../core/services/selected-prize.service';

import { User, UserStats } from '../../../core/models/auth';
import { Award, AwardStatus } from '../../../core/models/award';
import { Prize } from '../../../core/models/prize';
import { getComponentErrorMessage } from '../../../core/utils/error-presentation';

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
  styleUrls: ['./admin-dashboard.component.css']
})
export class AdminDashboardComponent implements OnInit, OnDestroy {

  // User
  currentUser: User | null = null;

  // ✅ الجائزة المختارة
  selectedPrize: Prize | null = null;

  // Stats
  userStats: UserStats | null = null;
  totalPrizes = 0;
  totalCategories = 0;
  totalAwards = 0;

  // Lists
  recentAwards: Award[] = [];
  recentUsers: User[] = [];
  awardsByStatus: { status: AwardStatus; label: string; count: number; color: string }[] = [];

  // State
  isLoading = false;
  errorMessage = '';

  // Cards
  cards: DashboardCard[] = [];

  // Status labels
  private statusLabels: Record<AwardStatus, { label: string; color: string }> = {
    draft:       { label: 'مسودة',       color: 'gray' },
    open:        { label: 'مفتوح',       color: 'blue' },
    in_progress: { label: 'قيد التنفيذ', color: 'orange' },
    closed:      { label: 'مغلق',        color: 'red' },
    completed:   { label: 'مكتمل',       color: 'green' }
  };

  private destroy$ = new Subject<void>();

  constructor(
    private authService: AuthService,
    private awardService: AwardService,
    private selectedPrizeService: SelectedPrizeService,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.currentUser = this.authService.getCurrentUser();

    combineLatest([
      this.authService.currentUser$,
      this.selectedPrizeService.selectedPrize$,
    ])
      .pipe(takeUntil(this.destroy$))
      .subscribe(([user, prize]) => {
        this.currentUser = user;
        this.selectedPrize = prize;
        this.loadDashboard();
      });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  // =========================================================
  // ✅ Route حسب نوع الجائزة المختارة
  // =========================================================

  /**
   * بيرجّع مسار إدارة الجوائز المناسب حسب نوع الجائزة المختارة
   */
  getAwardsRoute(): string {
  if (!this.selectedPrize?._id) {
    return '/admin/awards/scientific-publishing';
  }

  const title = (this.selectedPrize.title || '').trim();

  // ✅ شيلنا "ال" عشان تمسك كل الصيغ
  if (title.includes('تقديرية')) {
    return '/admin/awards/appreciation';
  }
  if (title.includes('تشجيعية')) {
    return '/admin/awards/encouraging';
  }
  if (title.includes('تفوق')) {        // ← دلوقتي هتمسك "للتفوق" و "التفوق"
    return '/admin/awards/superiority';
  }
  if (title.includes('النشر العلم') || title.includes('النشر العلمى')) {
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

    forkJoin({
      users:      this.authService.getUserStats()
                    .pipe(catchError(() => of(null))),
      usersList:  this.authService.getAllUsers(1, 5)
                    .pipe(catchError(() => of(null))),
      awardStats: this.awardService.getStats()
                    .pipe(catchError(() => of(null))),
      awards:     this.awardService.getAwards()
                    .pipe(catchError(() => of(null))),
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
        },
        error: (err) => {
          this.errorMessage = getComponentErrorMessage(
            err,
            'فشل تحميل بيانات الداشبورد'
          );
          this.isLoading = false;
        }
      });
  }

  // =========================================================
  // ✅ فلترة الجوائز حسب الجائزة المختارة
  // =========================================================

  private filterAwardsBySelectedPrize(awards: Award[]): Award[] {
    if (!this.selectedPrize?._id) {
      return awards;
    }

    const selectedId = this.selectedPrize._id;

    return awards.filter((award) => {
      const typeId =
        typeof award.type === 'object' && award.type !== null
          ? (award.type as any)._id
          : award.type;

      return typeId === selectedId;
    });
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
        route: '/admin/users'
      },
      {
        title: 'المتقدمين',
        value: s?.usersByRole.applicants ?? 0,
        icon: 'fas fa-user-graduate',
        color: 'green',
        route: '/admin/users?role=applicant'
      },
      {
        title: 'المحكّمين',
        value: s?.usersByRole.judges ?? 0,
        icon: 'fas fa-gavel',
        color: 'orange',
        route: '/admin/users?role=judge'
      },
      {
        title: 'المشرفين',
        value: s?.usersByRole.supervisors ?? 0,
        icon: 'fas fa-user-tie',
        color: 'purple',
        route: '/admin/users?role=supervisor'
      },
      {
        title: 'المديرين',
        value: s?.usersByRole.admins ?? 0,
        icon: 'fas fa-user-shield',
        color: 'cyan',
        route: '/admin/users?role=admin'
      },
      {
        title: 'انواع الجوائز',
        value: this.totalPrizes,
        icon: 'fas fa-trophy',
        color: 'yellow',
        route: '/admin/prizes'
      },
      {
        title: 'الفئات',
        value: this.totalCategories,
        icon: 'fas fa-folder-tree',
        color: 'cyan',
        route: '/admin/categories'
      },

      // ✅ الجوائز — مفلترة حسب الجائزة المختارة
      {
        title: this.selectedPrize
          ? `جوائز ${this.selectedPrize.title}`
          : 'الجوائز',
        value: this.totalAwards,
        icon: 'fas fa-medal',
        color: 'pink',
        route: this.getAwardsRoute()   // ✅ بتروح للمسار المناسب
      }
    ];
  }

  private computeAwardsByStatus(awards: Award[]): void {
    const counts: Record<AwardStatus, number> = {
      draft: 0, open: 0, in_progress: 0, closed: 0, completed: 0
    };
    awards.forEach((a) => {
      if (counts[a.status] !== undefined) counts[a.status]++;
    });

    this.awardsByStatus = (Object.keys(counts) as AwardStatus[]).map((key) => ({
      status: key,
      label: this.statusLabels[key].label,
      count: counts[key],
      color: this.statusLabels[key].color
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
    if (user.username && user.username.trim()) return user.username.trim();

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
      supervisor: 'مشرف',
      admin: 'مدير نظام'
    };
    return map[role] || role;
  }

  getStatusLabel(status: AwardStatus): string {
    return this.statusLabels[status]?.label || status;
  }

  getStatusColor(status: AwardStatus): string {
    return this.statusLabels[status]?.color || 'gray';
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

  get maxAwardStatusCount(): number {
    return Math.max(1, ...this.awardsByStatus.map((s) => s.count));
  }

  getStatusBarWidth(count: number): string {
    return `${(count / this.maxAwardStatusCount) * 100}%`;
  }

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
