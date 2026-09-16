import { Injectable } from '@angular/core';
import { BehaviorSubject, Observable } from 'rxjs';
import { Prize } from '../models/prize';

const STORAGE_KEY = 'selected_prize';

@Injectable({ providedIn: 'root' })
export class SelectedPrizeService {
  private selectedPrizeSubject = new BehaviorSubject<Prize | null>(null);
  public selectedPrize$: Observable<Prize | null> =
    this.selectedPrizeSubject.asObservable();

  constructor() {
    this.loadFromStorage();
  }

  /** تحميل من localStorage عند بدء التطبيق */
  private loadFromStorage(): void {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const prize = JSON.parse(raw) as Prize;
        this.selectedPrizeSubject.next(prize);
      }
    } catch {
      localStorage.removeItem(STORAGE_KEY);
    }
  }

  /** حفظ الجائزة المختارة */
  selectPrize(prize: Prize): void {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prize));
    this.selectedPrizeSubject.next(prize);
  }

  /** الجائزة الحالية */
  getSelectedPrize(): Prize | null {
    return this.selectedPrizeSubject.value;
  }

  /** هل تم اختيار جائزة؟ */
  hasSelectedPrize(): boolean {
    return !!this.selectedPrizeSubject.value;
  }

  /** مسح الاختيار (عند تسجيل الخروج مثلاً) */
  clear(): void {
    localStorage.removeItem(STORAGE_KEY);
    this.selectedPrizeSubject.next(null);
  }


}
