import {
  Component,
  OnInit,
  OnDestroy,
} from '@angular/core';
import { Subject, takeUntil } from 'rxjs';

import {
  PwaInstallService,
  InstallOutcome,
} from '../../core/services/pwa-install.service';

/**
 * ✅ زر "تثبيت التطبيق"
 * ------------------------------------------------------------
 * نفس فكرة `<app-notification>`: component مستقل بـCSS لوحده،
 * فمفيش أي تعديل على `.nav-bar` أو تصميم الـnavbar.
 *
 * ⚠️ الزر بيظهر **بس** لو المتصفح بعت `beforeinstallprompt`
 *    والتطبيق مش مثبّت بالفعل. أي browser مادعموش (Safari /
 *    Firefox / iOS) → الزرار مش بيظهر خالص، ومن غير error.
 */
@Component({
  selector: 'app-pwa-install',
  templateUrl: './pwa-install.component.html',
  styleUrls: ['./pwa-install.component.css'],
})
export class PwaInstallComponent implements OnInit, OnDestroy {
  /** ✅ نعرض الزر ولا لأ — المصدر الوحيد هو توافر الـprompt */
  canInstall = false;

  /** ⏳ أثناء استدعاء الـprompt، عشان نمنع ضغطة مزدوجة */
  isPrompting = false;

  private readonly destroy$ = new Subject<void>();

  constructor(private pwa: PwaInstallService) {}

  ngOnInit(): void {
    this.pwa.available$
      .pipe(takeUntil(this.destroy$))
      .subscribe((canInstall) => (this.canInstall = canInstall));
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  /**
   * ✅ الضغط على الزر → نفس الـnative prompt بتاع المتصفح.
   *
   * مافيش modal، ومافيش `window.location`، ومافيش redirect.
   * المستخدم هو اللي بيقرر (Install / Cancel) من dialog المتصفح.
   */
  async onInstallClick(): Promise<InstallOutcome> {
    if (this.isPrompting) return 'unavailable';

    this.isPrompting = true;
    try {
      return await this.pwa.install();
    } finally {
      this.isPrompting = false;
    }
  }
}
