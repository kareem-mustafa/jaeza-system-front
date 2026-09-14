import { Component, OnInit, OnDestroy } from '@angular/core';
import { Router } from '@angular/router';
import { Subject, takeUntil } from 'rxjs';

import { AwardService } from '../../core/services/award.service';
import { Award } from '../../core/models/award';
import { ScientificPublishingService } from '../../core/services/scientific-publishing.service';
import {
  Application,
  APPLICATION_STATUS,
} from '../../core/models/scientificPublishingFiles';

interface FilterOption {
  value: string;
  label: string;
}

interface StatCard {
  key: string;
  label: string;
  value: number;
  icon: string;
  color: 'gray' | 'green' | 'blue' | 'red' | 'gold';
}

@Component({
  selector: 'app-available-awards',
  templateUrl: './available-awards.component.html',
  styleUrls: ['./available-awards.component.css'],
})
export class AvailableAwardsComponent implements OnInit, OnDestroy {
  /* -------------------- State -------------------- */
  awards: Award[] = [];
  filteredAwards: Award[] = [];
  myApplications: Application[] = [];

  isLoading = false;
  error = '';

  /* -------------------- Filters -------------------- */
  searchTerm = '';
  selectedCategory = 'all';
  selectedStatus = 'all';

  statusOptions: FilterOption[] = [
    { value: 'all', label: 'جميع الحالات' },
    { value: 'open', label: 'مفتوح للتقديم' },
    { value: 'closed', label: 'مغلق' },
    { value: 'upcoming', label: 'قادم قريباً' },
  ];

  categoryOptions: FilterOption[] = [
    { value: 'all', label: 'جميع القطاعات' },
  ];

  /* -------------------- Stats -------------------- */
  stats: StatCard[] = [];

  private destroy$ = new Subject<void>();

  constructor(
    private router: Router,
    private awardService: AwardService,
    private spService: ScientificPublishingService
  ) {}

  /* ============================================================
     Lifecycle
  ============================================================ */
  ngOnInit(): void {
    this.loadMyApplications();
    this.loadAwards();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  /* ============================================================
     Load My Applications
  ============================================================ */
  private loadMyApplications(): void {
    this.spService
      .getAllApplications()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (apps) => (this.myApplications = apps || []),
        error: () => (this.myApplications = []),
      });
  }

  /* ============================================================
     Load Awards
  ============================================================ */
  loadAwards(): void {
  this.isLoading = true;
  this.error = '';

  this.awardService
    .getAwards()                                    // ✅ بدل getAllAwards
    .pipe(takeUntil(this.destroy$))
    .subscribe({
      next: (response: any) => {                    // ✅ type
        this.isLoading = false;

        const list: Award[] =
          response?.data?.awards ||
          response?.data ||
          (Array.isArray(response) ? response : []);

        this.awards = list;
        this.buildCategoryOptions();
        this.computeStats();
        this.applyFilters();
      },
      error: (err: any) => {                        // ✅ type
        this.isLoading = false;
        this.error =
          err?.error?.message ||
          err?.message ||
          'حدث خطأ أثناء تحميل الجوائز';
      },
    });
}
  /* ============================================================
     Build Category Options
  ============================================================ */
  private buildCategoryOptions(): void {
    const map = new Map<string, string>();

    this.awards.forEach((award: any) => {
      const cat = award.category;
      if (cat) {
        const id = cat._id || cat;
        const title = cat.name || cat.title || 'قطاع';
        if (id && !map.has(id)) map.set(id, title);
      }
    });

    this.categoryOptions = [
      { value: 'all', label: 'جميع القطاعات' },
      ...Array.from(map, ([value, label]) => ({ value, label })),
    ];
  }

  /* ============================================================
     Compute Stats
  ============================================================ */
  private computeStats(): void {
    const open = this.awards.filter((a) => this.getAwardStatus(a) === 'open')
      .length;
    const closed = this.awards.filter(
      (a) => this.getAwardStatus(a) === 'closed'
    ).length;
    const upcoming = this.awards.filter(
      (a) => this.getAwardStatus(a) === 'upcoming'
    ).length;

    this.stats = [
      {
        key: 'total',
        label: 'إجمالي الجوائز',
        value: this.awards.length,
        icon: 'fa-solid fa-trophy',
        color: 'gold',
      },
      {
        key: 'open',
        label: 'مفتوحة للتقديم',
        value: open,
        icon: 'fa-solid fa-circle-check',
        color: 'green',
      },
      {
        key: 'upcoming',
        label: 'قادمة قريباً',
        value: upcoming,
        icon: 'fa-regular fa-clock',
        color: 'blue',
      },
      {
        key: 'closed',
        label: 'مغلقة',
        value: closed,
        icon: 'fa-solid fa-lock',
        color: 'red',
      },
    ];
  }

  /* ============================================================
     Filters
  ============================================================ */
  applyFilters(): void {
    const term = this.searchTerm.trim().toLowerCase();

    this.filteredAwards = this.awards.filter((award: any) => {
      // Status
      if (
        this.selectedStatus !== 'all' &&
        this.getAwardStatus(award) !== this.selectedStatus
      ) {
        return false;
      }

      // Category
      if (this.selectedCategory !== 'all') {
        const catId = award.category?._id || award.category;
        if (catId !== this.selectedCategory) return false;
      }

      // Search
      if (term) {
        const title = (award.title || award.name || '').toLowerCase();
        const desc = (award.description || '').toLowerCase();
        if (!title.includes(term) && !desc.includes(term)) return false;
      }

      return true;
    });
  }

  onSearchChange(): void {
    this.applyFilters();
  }

  onFilterChange(): void {
    this.applyFilters();
  }

  clearFilters(): void {
    this.searchTerm = '';
    this.selectedStatus = 'all';
    this.selectedCategory = 'all';
    this.applyFilters();
  }

  /* ============================================================
     Award Status (based on dates)
  ============================================================ */
  getAwardStatus(award: any): 'open' | 'closed' | 'upcoming' {
    const now = new Date();
    const start = award.startDate ? new Date(award.startDate) : null;
    const end = award.endDate ? new Date(award.endDate) : null;

    if (start && now < start) return 'upcoming';
    if (end && now > end) return 'closed';
    return 'open';
  }

  getAwardStatusLabel(award: any): string {
    const status = this.getAwardStatus(award);
    return {
      open: 'مفتوح للتقديم',
      closed: 'مغلق',
      upcoming: 'قادم قريباً',
    }[status];
  }

  getAwardStatusIcon(award: any): string {
    const status = this.getAwardStatus(award);
    return {
      open: 'fa-solid fa-circle-check',
      closed: 'fa-solid fa-lock',
      upcoming: 'fa-regular fa-clock',
    }[status];
  }

  /* ============================================================
     Check if user already applied
  ============================================================ */
  hasApplied(award: any): boolean {
    return this.myApplications.some((app) => app.awardId === award._id);
  }

  getApplicationForAward(award: any): Application | undefined {
    return this.myApplications.find((app) => app.awardId === award._id);
  }

  /* ============================================================
     Actions
  ============================================================ */
  viewAward(award: any): void {
    this.router.navigate(['/applicant/award-details'], {
      queryParams: { awardId: award._id },
    });
  }

  applyToAward(award: any): void {
    this.router.navigate(['/applicant/dashboard'], {
      queryParams: { awardId: award._id },
    });
  }

  continueApplication(award: any): void {
    const app = this.getApplicationForAward(award);
    if (!app) return this.applyToAward(award);

    this.router.navigate(['/applicant/dashboard'], {
      queryParams: { awardId: award._id },
    });
  }

  retry(): void {
    this.loadAwards();
    this.loadMyApplications();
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
      month: 'short',
      day: 'numeric',
    });
  }

  getAwardTitle(award: any): string {
    return award.title || award.name || 'جائزة بدون عنوان';
  }

  getAwardCategory(award: any): string {
    if (!award.category) return '—';
    if (typeof award.category === 'object')
      return award.category.name || award.category.title || '—';
    return '—';
  }

  trackById(_: number, award: any): string {
    return award._id || String(_);
  }
}
