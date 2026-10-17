import { Injectable } from '@angular/core';
import { BehaviorSubject, Observable } from 'rxjs';
import { Prize } from '../models/prize';
import { Category } from '../models/category';

const STORAGE_KEY = 'selected_prize';
const SECTOR_STORAGE_KEY = 'selected_sector';

/**
 * القطاع المختار — بنحتفظ بأقل شكل محتاجينه في الفلترة
 * (العنوان للعرض، و`typeId` للتأكد إن القطاع تابع للجائزة المختارة).
 */
export interface SelectedSector {
  _id: string;
  title: string;
  /** ObjectId بتاع الجائزة (Prize) اللي القطاع ده تابع لها. */
  typeId: string;
}

/** `Category.type` ممكن يكون ObjectId أو Prize كامل بعد الـpopulate. */
const readRefId = (value: unknown): string => {
  if (!value) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'object') {
    const id = (value as Record<string, unknown>)['_id'];
    return id ? String(id) : '';
  }
  return '';
};

/**
 * مصدر الحقيقة لـ "المستخدم اختار إيه": الجائزة + القطاع.
 *
 * الجائزة كانت متخزنة لوحدها فكانت بتعدي بعد أي تنقل، لكن القطاع كان
 * بيجي كـ`?categoryId=` مرة واحدة في صفحة الداشبورد وبيتمسح بعدها —
 * فالسايد بار وأي صفحة كانو بيفلتروا بجائزة بس. دلوقti الاتنين محفوظين
 * مع بعض، وتغيير الجائزة بيبطل القطاع تلقائيًا.
 */
@Injectable({ providedIn: 'root' })
export class SelectedPrizeService {
  private selectedPrizeSubject = new BehaviorSubject<Prize | null>(null);
  public selectedPrize$: Observable<Prize | null> =
    this.selectedPrizeSubject.asObservable();

  private selectedSectorSubject = new BehaviorSubject<SelectedSector | null>(
    null
  );
  public selectedSector$: Observable<SelectedSector | null> =
    this.selectedSectorSubject.asObservable();

  constructor() {
    this.loadFromStorage();
  }

  /** تحميل الجائزة والقطاع من localStorage عند بدء التطبيق */
  private loadFromStorage(): void {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        this.selectedPrizeSubject.next(JSON.parse(raw) as Prize);
      }
    } catch {
      localStorage.removeItem(STORAGE_KEY);
    }

    try {
      const raw = localStorage.getItem(SECTOR_STORAGE_KEY);
      if (raw) {
        this.selectedSectorSubject.next(JSON.parse(raw) as SelectedSector);
      }
    } catch {
      localStorage.removeItem(SECTOR_STORAGE_KEY);
    }

    // قطاع متخزّن من جائزة تانية عن اللي مختارة دلوقتي → غير صالح.
    if (
      !this.isSectorForPrize(
        this.selectedSectorSubject.value,
        this.selectedPrizeSubject.value
      )
    ) {
      this.clearSector();
    }
  }

  // =========================================================
  // ✅ الجائزة
  // =========================================================

  /** حفظ الجائزة المختارة (وبتلغي أي قطاع قديم). */
  selectPrize(prize: Prize): void {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prize));
    this.selectedPrizeSubject.next(prize);

    if (!this.isSectorForPrize(this.selectedSectorSubject.value, prize)) {
      this.clearSector();
    }
  }

  /** الجائزة الحالية */
  getSelectedPrize(): Prize | null {
    return this.selectedPrizeSubject.value;
  }

  /** هل تم اختيار جائزة؟ */
  hasSelectedPrize(): boolean {
    return !!this.selectedPrizeSubject.value;
  }

  // =========================================================
  // ✅ القطاع
  // =========================================================

  /**
   * حفظ القطاع المختار — لازم يكون تابع للجائزة الحالية، وإلا بنرفضه
   * وبنمسح القديم عشان ما نفلترش بقطاع من جائزة تانية.
   */
  selectSector(sector: Category | SelectedSector | null): void {
    const prizeId = this.selectedPrizeSubject.value?._id;

    if (!sector?._id || !prizeId) {
      this.clearSector();
      return;
    }

    const typeId =
      readRefId((sector as Category).type) ||
      (sector as SelectedSector).typeId ||
      '';

    if (typeId && String(typeId) !== String(prizeId)) {
      this.clearSector();
      return;
    }

    const selected: SelectedSector = {
      _id: String(sector._id),
      title: (sector.title as string) || '',
      typeId: String(prizeId),
    };

    localStorage.setItem(SECTOR_STORAGE_KEY, JSON.stringify(selected));
    this.selectedSectorSubject.next(selected);
  }

  /** القطاع الحالي */
  getSelectedSector(): SelectedSector | null {
    return this.selectedSectorSubject.value;
  }

  /** هل تم اختيار قطاع؟ */
  hasSelectedSector(): boolean {
    return !!this.selectedSectorSubject.value;
  }

  /** مسح القطاع (تغيير الجائزة أو تسجيل الخروج). */
  clearSector(): void {
    localStorage.removeItem(SECTOR_STORAGE_KEY);
    this.selectedSectorSubject.next(null);
  }

  // =========================================================
  // ✅ مسح الاختيار
  // =========================================================

  /** مسح الاختيار كامل (عند تسجيل الخروج مثلاً) */
  clear(): void {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(SECTOR_STORAGE_KEY);
    this.selectedPrizeSubject.next(null);
    this.selectedSectorSubject.next(null);
  }

  /** هل القطاع ده تابع للجائزة دي؟ */
  private isSectorForPrize(
    sector: SelectedSector | null,
    prize: Prize | null
  ): boolean {
    if (!sector || !prize) return false;
    return String(sector.typeId) === String(prize._id);
  }
}
