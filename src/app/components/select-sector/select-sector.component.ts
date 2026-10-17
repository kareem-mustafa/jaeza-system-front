import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';

import { AuthService } from '../../core/services/auth.service';
import { CategoryService } from '../../core/services/category.service';
import { SelectedPrizeService } from '../../core/services/selected-prize.service';
import { Category } from '../../core/models/category';
import { getComponentErrorMessage } from '../../core/utils/error-presentation';

interface SectorMeta {
  icon: string;
  description: string;
}

const HUMANITIES: SectorMeta = {
  icon: 'fa-book-open',
  description: 'يشمل تخصصات العلوم الإنسانية والاجتماعية والتربية والإدارة والاقتصاد.',
};

const SCIENCES: SectorMeta = {
  icon: 'fa-flask',
  description: 'يشمل تخصصات العلوم الطبيعية والتطبيقية والهندسة والطب والحاسوب.',
};

const DEFAULT_META: SectorMeta = {
  icon: 'fa-layer-group',
  description: 'القطاع المرتبط بهذه الجائزة.',
};

/** توحيد الحروف عشان اختلاف (ى/ي) و(ة/ه) و(أ/ا) ميأثرش على المطابقة */
const normalize = (text: string): string =>
  (text || '')
    .replace(/[\u064B-\u0652]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .trim();

@Component({
  selector: 'app-select-sector',
  templateUrl: './select-sector.component.html',
  styleUrls: ['./select-sector.component.css'],
})
export class SelectSectorComponent implements OnInit {
  prizeId = '';
  prizeTitle = '';
  sectors: Category[] = [];

  isLoading = true;
  error = '';

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private authService: AuthService,
    private categoryService: CategoryService,
    private selectedPrizeService: SelectedPrizeService
  ) {}

  ngOnInit(): void {
    this.route.queryParams.subscribe((params) => {
      this.prizeId = params['prizeId'] ?? '';
      this.prizeTitle = params['prizeTitle'] ?? '';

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

        if (!response.success) {
          this.sectors = [];
          this.error = response.message || 'تعذر تحميل القطاعات';
          return;
        }

        this.sectors = response.data || [];
        if (this.sectors.length === 0) {
          this.error = 'لا توجد قطاعات متاحة لهذه الجائزة';
        }
      },
      error: (err) => {
        this.isLoading = false;
        this.sectors = [];
        this.error = getComponentErrorMessage(err, 'حدث خطأ أثناء تحميل القطاعات');
      },
    });
  }

  /** بيكمّل لصفحة الداشبورد — والقطاع بيتحفظ في الخدمة عشان أي تنقل بعدها يفضل مفلتر بيه. */
  selectSector(category: Category): void {
    if (!category?._id || !this.prizeId) return;

    const role = this.authService.getCurrentUser()?.role;
    if (!role) {
      this.router.navigate(['/sign-in']);
      return;
    }

    this.selectedPrizeService.selectSector(category);

    this.router.navigate([`/${role}/dashboard`], {
      queryParams: { prizeId: this.prizeId, categoryId: category._id },
    });
  }

  retry(): void {
    this.loadSectors();
  }

  getSectorTitle(category: Category): string {
    return category?.title || '';
  }

  getSectorDescription(category: Category): string {
    return this.getMeta(category).description;
  }

  getSectorIcon(category: Category): string {
    return this.getMeta(category).icon;
  }

  private getMeta(category: Category): SectorMeta {
    const title = normalize(category?.title);

    if (title.includes('الانسانيه')) return HUMANITIES;
    if (title.includes('التطبيقي')) return SCIENCES;
    return DEFAULT_META;
  }
}