import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';

import { CategoryService } from '../../../core/services/category.service';
import { Category } from '../../../core/models/category';
import { getComponentErrorMessage } from '../../../core/utils/error-presentation';

@Component({
  selector: 'app-select-sector',
  templateUrl: './select-sector.component.html',
  styleUrls: ['./select-sector.component.css']
})
export class SelectSectorComponent implements OnInit {

  prizeId = '';
  sectors: Category[] = [];

  isLoading = true;
  error = '';

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private categoryService: CategoryService
  ) {}

  ngOnInit(): void {
    this.route.queryParams.subscribe(params => {
      this.prizeId = params['prizeId'];

      if (!this.prizeId) {
        this.error = 'لم يتم تحديد الجائزة';
        this.isLoading = false;
        return;
      }

      this.loadSectors();
    });
  }

  loadSectors(): void {
    this.isLoading = true;
    this.error = '';

    this.categoryService.getCategoriesByTypeId(this.prizeId).subscribe({
      next: (response) => {
        this.isLoading = false;

        if (response.success) {
          this.sectors = response.data || [];

          if (this.sectors.length === 0) {
            this.error = 'لا توجد قطاعات متاحة لهذه الجائزة';
          }
        } else {
          this.sectors = [];
          this.error = response.message || 'تعذر تحميل القطاعات';
        }
      },
      error: (err) => {
        this.isLoading = false;
        this.sectors = [];
        this.error = getComponentErrorMessage(
          err,
          'حدث خطأ أثناء تحميل القطاعات'
        );
      }
    });
  }

  selectSector(category: Category): void {
    if (!category?._id || !this.prizeId) return;

    this.router.navigate(
      ['/applicant/select-award'],
      {
        queryParams: {
          prizeId: this.prizeId,
          categoryId: category._id
        }
      }
    );
  }

  getSectorTitle(category: Category): string {
    return category?.title || '';
  }

  getSectorDescription(category: Category): string {
    if (category.title === 'العلوم الإنسانية والتربوية والتجارية') {
      return 'يشمل تخصصات العلوم الإنسانية والاجتماعية والتربية والإدارة والاقتصاد.';
    }
    if (category.title === 'العلوم والبحث العلمى التطبيقى') {
      return 'يشمل تخصصات العلوم الطبيعية والتطبيقية والهندسة والطب والحاسوب.';
    }
    return 'القطاع المرتبط بهذه الجائزة.';
  }

  retry(): void {
    this.loadSectors();
  }
}
