import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';

import { AwardService } from '../../core/services/award.service';
import { Award, AwardStatus } from '../../core/models/award';

@Component({
  selector: 'app-select-award',
  templateUrl: './select-award.component.html',
  styleUrls: ['./select-award.component.css']
})
export class SelectAwardComponent implements OnInit {

  awards: Award[] = [];

  isLoading = false;
  error = '';

  constructor(
    private awardService: AwardService,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.loadAwards();
  }

  loadAwards(): void {

    this.isLoading = true;
    this.error = '';

    this.awardService.getAwards().subscribe({

      next: (response) => {

        this.isLoading = false;

        if (response.success) {

          this.awards = response.data || [];

        } else {

          this.awards = [];

          this.error =
            response.message ||
            'تعذر تحميل الجوائز';
        }
      },

      error: (error) => {

        this.isLoading = false;
        this.awards = [];

        this.error =
          error?.error?.message ||
          error?.message ||
          'حدث خطأ أثناء تحميل الجوائز';
      }

    });
  }

  enterAward(awardId: string): void {

    if (!awardId) {
      return;
    }

    this.router.navigate(
      ['/select-sector'],
      {
        queryParams: {
          awardId
        }
      }
    );
  }

  viewResults(awardId: string): void {

    if (!awardId) {
      return;
    }

    this.router.navigate(
      ['/results'],
      {
        queryParams: {
          awardId
        }
      }
    );
  }

  canEnterAward(award: Award): boolean {

    return (
      award.isActive &&
      (
        award.status === 'open' ||
        award.status === 'in_progress'
      )
    );
  }

  getStatusLabel(status: AwardStatus): string {

    switch (status) {

      case 'draft':
        return 'مسودة';

      case 'open':
        return 'مفتوحة للتقديم';

      case 'in_progress':
        return 'جاري التقديم';

      case 'closed':
        return 'مغلقة';

      case 'completed':
        return 'مكتملة';

      default:
        return status;
    }
  }

  getStatusClass(status: AwardStatus): string {

    switch (status) {

      case 'open':
        return 'status-open';

      case 'in_progress':
        return 'status-progress';

      case 'closed':
        return 'status-closed';

      case 'completed':
        return 'status-completed';

      case 'draft':
      default:
        return 'status-draft';
    }
  }

  getTypeTitle(award: Award): string {
  if (!award.type) {
    return '';
  }

  if (typeof award.type === 'object') {
    return award.type.title;
  }

  return award.type;
}

getCategoryTitle(award: Award): string {
  if (!award.category) {
    return '';
  }

  if (typeof award.category === 'object') {
    return award.category.title;
  }

  return award.category;
}

  formatDate(date: string): string {

    if (!date) {
      return '';
    }

    return new Intl.DateTimeFormat(
      'ar-EG',
      {
        year: 'numeric',
        month: 'long',
        day: 'numeric'
      }
    ).format(new Date(date));
  }

  retry(): void {
    this.loadAwards();
  }
}
