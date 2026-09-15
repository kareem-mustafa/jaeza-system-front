import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';

import { AwardService } from '../../../core/services/award.service';
import { Award, AwardStatus } from '../../../core/models/award';

@Component({
  selector: 'app-select-award',
  templateUrl: './select-award.component.html',
  styleUrls: ['./select-award.component.css']
})
export class SelectAwardComponent implements OnInit {

  awards: Award[] = [];
  prizeId = '';
  categoryId = '';

  isLoading = false;
  error = '';

  constructor(
    private awardService: AwardService,
    private route: ActivatedRoute,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.route.queryParams.subscribe(params => {
      this.prizeId = params['prizeId'];
      this.categoryId = params['categoryId'];

      if (!this.prizeId) {
        this.error = 'لم يتم تحديد الجائزة';
        return;
      }

      this.loadAwards();
    });
  }

  loadAwards(): void {
    this.isLoading = true;
    this.error = '';

    const request$ = this.categoryId
      ? this.awardService.getAwardsByCategoryId(this.categoryId)
      : this.awardService.getAwardsByTypeId(this.prizeId);

    request$.subscribe({
      next: (response) => {
        this.isLoading = false;

        if (response.success) {
          this.awards = response.data || [];
        } else {
          this.awards = [];
          this.error = response.message || 'تعذر تحميل الجوائز';
        }
      },
      error: (err) => {
        this.isLoading = false;
        this.awards = [];
        this.error =
          err?.error?.message ||
          err?.message ||
          'حدث خطأ أثناء تحميل الجوائز';
      }
    });
  }

  // select-award.component.ts
enterAward(awardId: string): void {
  if (!awardId) return;

  this.router.navigate(
    ['/applicant/award-details'],
    {
      queryParams: {
        awardId,                          // ← الـ award ID الفعلي
        prizeId: this.prizeId,            // ← نحتفظ به للرجوع
        categoryId: this.categoryId || undefined
      }
    }
  );
}

  viewResults(awardId: string): void {
    if (!awardId) return;

    this.router.navigate(
      ['/applicant/results'],
      { queryParams: { awardId } }
    );
  }

  canEnterAward(award: Award): boolean {
    return (
      award.isActive &&
      (award.status === 'open' || award.status === 'in_progress')
    );
  }

  getStatusLabel(status: AwardStatus): string {
    switch (status) {
      case 'draft': return 'مسودة';
      case 'open': return 'مفتوحة للتقديم';
      case 'in_progress': return 'جاري التقديم';
      case 'closed': return 'مغلقة';
      case 'completed': return 'مكتملة';
      default: return status;
    }
  }

  getStatusClass(status: AwardStatus): string {
    switch (status) {
      case 'open': return 'status-open';
      case 'in_progress': return 'status-progress';
      case 'closed': return 'status-closed';
      case 'completed': return 'status-completed';
      case 'draft':
      default: return 'status-draft';
    }
  }

  getTypeTitle(award: Award): string {
    if (!award.type) return '';
    if (typeof award.type === 'object') return award.type.title;
    return award.type;
  }

  getCategoryTitle(award: Award): string {
    if (!award.category) return '';
    if (typeof award.category === 'object') return award.category.title;
    return award.category;
  }

  formatDate(date: string): string {
    if (!date) return '';
    return new Intl.DateTimeFormat('ar-EG', {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    }).format(new Date(date));
  }

  retry(): void {
    this.loadAwards();
  }
}
