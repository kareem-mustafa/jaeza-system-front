import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';

import { AuthService } from '../../core/services/auth.service';
import { CategoryService } from '../../core/services/category.service';
import { SelectedPrizeService } from '../../core/services/selected-prize.service';
import { Category } from '../../core/models/category';
import { getComponentErrorMessage } from '../../core/utils/error-presentation';
import { displaySectorTitle, SCIENCE_SECTOR_TITLE } from '../../core/utils/sector-kind';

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
  description:
    'يشمل العلوم الأساسية والهندسية، والعلوم الزراعية والبيطرية، والعلوم الطبية.',
};

const DEFAULT_META: SectorMeta = {
  icon: 'fa-layer-group',
  description: 'القطاع المرتبط بهذه الجائزة.',
};

/** توحيد الحروف كي لا يؤثر اختلاف (ى/ي) و(ة/ه) و(أ/ا) على المطابقة */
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
    private router: Router,
    private authService: AuthService,
    private categoryService: CategoryService,
    private selectedPrizeService: SelectedPrizeService
  ) {}

  ngOnInit(): void {
    const prize = this.selectedPrizeService.getSelectedPrize();
    this.prizeId = prize?._id || '';
    this.prizeTitle = prize?.title || '';

    if (!this.prizeId) {
      this.router.navigate(['/select-prize']);
      return;
    }

    this.loadSectors();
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

  /** يكمل إلى صفحة الداشبورد — ويُحفظ القطاع في الخدمة كي يبقى أي تنقل بعده مفلترًا به. */
  selectSector(category: Category): void {
    if (!category?._id || !this.prizeId) return;

    const role = this.authService.getCurrentUser()?.role;
    if (!role) {
      this.router.navigate(['/sign-in']);
      return;
    }

    this.selectedPrizeService.selectSector(category);

    this.router.navigate([`/${role}/dashboard`]);
  }

  retry(): void {
    this.loadSectors();
  }

  getSectorTitle(category: Category): string {
    return displaySectorTitle(category?.title);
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
    if (displaySectorTitle(category?.title) === SCIENCE_SECTOR_TITLE) return SCIENCES;
    return DEFAULT_META;
  }
}