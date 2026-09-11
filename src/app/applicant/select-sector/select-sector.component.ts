import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';

import { AwardService } from '../../core/services/award.service';
import { CategoryService } from '../../core/services/category.service';

import { Award } from '../../core/models/award';
import { Category } from '../../core/models/category';

@Component({
  selector: 'app-select-sector',
  templateUrl: './select-sector.component.html',
  styleUrls: ['./select-sector.component.css']
})
export class SelectSectorComponent implements OnInit {

  awardId = '';
  award: Award | null = null;

  sectors: Category[] = [];

  isLoading = true;
  error = '';

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private awardService: AwardService,
    private categoryService: CategoryService
  ) {}

  ngOnInit(): void {
    this.route.queryParams.subscribe(params => {
      this.awardId = params['awardId'];

      if (!this.awardId) {
        this.error = 'لم يتم تحديد الجائزة';
        this.isLoading = false;
        return;
      }

      this.loadAward();
    });
  }

  /**
   * تحميل بيانات الجائزة
   */
  loadAward(): void {
    this.isLoading = true;
    this.error = '';

    this.awardService.getAwardById(this.awardId).subscribe({
      next: (response) => {
        if (!response.success || !response.data?.award) {
          this.error = response.message || 'تعذر تحميل بيانات الجائزة';
          this.isLoading = false;
          return;
        }

        this.award = response.data.award;

        // 1) لو الجائزة مش محتاجة قطاع → روح للفورم مباشرة
        if (this.isNoSectorAward(this.award)) {
          this.goToNextStep();
          return;
        }

        // 2) لو الجائزة ليها قطاع محدد (populated object)
        if (this.award.category && typeof this.award.category === 'object') {
          this.sectors = [this.award.category as Category];
          this.isLoading = false;
          return;
        }

        // 3) لو الجائزة ليها category كـ ID → نجيبه
        if (this.award.category && typeof this.award.category === 'string') {
          this.loadCategoryById(this.award.category as string);
          return;
        }

        // 4) fallback: جيب كل قطاعات النوع
        this.loadSectors();
      },
      error: (error) => {
        this.isLoading = false;
        this.error =
          error?.error?.message ||
          error?.message ||
          'حدث خطأ أثناء تحميل بيانات الجائزة';
      }
    });
  }

  /**
   * تحميل القطاعات الخاصة بنوع الجائزة
   */
  loadSectors(): void {
    if (!this.award) return;

    const typeId =
      typeof this.award.type === 'object'
        ? (this.award.type as any)._id
        : this.award.type;

    if (!typeId) {
      this.error = 'لم يتم تحديد نوع الجائزة';
      this.isLoading = false;
      return;
    }

    this.categoryService.getCategoriesByTypeId(typeId).subscribe({
      next: (response) => {
        this.isLoading = false;

        if (response.success) {
          this.sectors = response.data || [];

          if (this.sectors.length === 0) {
            this.error = 'لا توجد قطاعات متاحة لهذه الجائزة';
          }
        } else {
          this.sectors = [];
          this.error = response.message || 'تعذر تحميل قطاعات الجائزة';
        }
      },
      error: (error) => {
        this.isLoading = false;
        this.sectors = [];
        this.error =
          error?.error?.message ||
          error?.message ||
          'حدث خطأ أثناء تحميل القطاعات';
      }
    });
  }

  /**
   * تحميل قطاع واحد بواسطة ID (لو الجائزة ليها category كـ string)
   */
  loadCategoryById(categoryId: string): void {
    this.categoryService.getCategoryById(categoryId).subscribe({
      next: (response) => {
        this.isLoading = false;
        if (response.success && response.data) {
          this.sectors = [response.data];
        } else {
          this.error = response.message || 'تعذر تحميل القطاع';
        }
      },
      error: (error) => {
        this.isLoading = false;
        this.error =
          error?.error?.message ||
          error?.message ||
          'حدث خطأ أثناء تحميل القطاع';
      }
    });
  }

  /**
   * هل الجائزة لا تحتاج إلى قطاع؟
   */
  isNoSectorAward(award: Award): boolean {
    return award.title === 'جائزة مساهمة تكليف النشر العلمى';
  }

  /**
   * اختيار القطاع
   */
  selectSector(category: Category): void {
    if (!category?._id || !this.awardId) return;

    this.router.navigate(['/application-form'], {
      queryParams: {
        awardId: this.awardId,
        categoryId: category._id
      }
    });
  }

  /**
   * الانتقال المباشر للجائزة التي لا تحتاج قطاع
   */
  goToNextStep(): void {
    this.router.navigate(['/application-form'], {
      queryParams: { awardId: this.awardId }
    });
  }

  /**
   * إعادة المحاولة
   */
  retry(): void {
    this.loadAward();
  }

  /**
   * عنوان القطاع
   */
  getSectorTitle(category: Category): string {
    return category?.title || '';
  }

  /**
   * وصف القطاع
   */
  getSectorDescription(category: Category): string {
    if (category.title === 'العلوم الإنسانية والتربوية والتجارية') {
      return 'يشمل تخصصات العلوم الإنسانية والاجتماعية والتربية والإدارة والاقتصاد.';
    }
    if (category.title === 'العلوم والبحث العلمى التطبيقى') {
      return 'يشمل تخصصات العلوم الطبيعية والتطبيقية والهندسة والطب والحاسوب.';
    }
    return 'القطاع المرتبط بهذه الجائزة.';
  }
}
