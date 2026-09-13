import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';

import { AwardService } from '../../core/services/award.service';
import { Award } from '../../core/models/award';

@Component({
  selector: 'app-applicant-dashboard',
  templateUrl: './applicant-dashboard.component.html',
  styleUrls: ['./applicant-dashboard.component.css']
})
export class ApplicantDashboardComponent implements OnInit {

  awardId = '';
  categoryId = '';

  award: Award | null = null;

  isLoading = false;
  error = '';

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private awardService: AwardService
  ) {}

  ngOnInit(): void {
    this.route.queryParams.subscribe(params => {
      this.awardId = params['awardId'] || '';
      this.categoryId = params['categoryId'] || '';

      if (!this.awardId) {
        this.error = 'لم يتم تحديد الجائزة';
        return;
      }

      this.loadAward();
    });
  }

  loadAward(): void {
    this.isLoading = true;
    this.error = '';

    this.awardService.getAwardById(this.awardId).subscribe({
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
      }
    });
  }

  goBack(): void {
    this.router.navigate(['/applicant/select-award'], {
      queryParams: {
        prizeId: this.getPrizeId(),
        categoryId: this.categoryId || undefined
      }
    });
  }

  private getPrizeId(): string {
    if (!this.award) return '';
    if (typeof this.award.type === 'object') return (this.award.type as any)._id;
    return this.award.type as string;
  }

  retry(): void {
    this.loadAward();
  }
}
