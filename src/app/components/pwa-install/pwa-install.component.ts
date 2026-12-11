import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  OnDestroy,
  OnInit,
} from '@angular/core';
import { Subject, takeUntil } from 'rxjs';

import {
  InstallOutcome,
  PwaInstallService,
} from '../../core/services/pwa-install.service';

/**
 * زر "تثبيت التطبيق" — يظهر فقط عندما يرسل المتصفح `beforeinstallprompt`
 * والتطبيق غير مثبّت. في Safari / iOS لا يظهر أبدًا.
 */
@Component({
  selector: 'app-pwa-install',
  templateUrl: './pwa-install.component.html',
  styleUrls: ['./pwa-install.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PwaInstallComponent implements OnInit, OnDestroy {
  canInstall = false;
  isPrompting = false;

  private readonly destroy$ = new Subject<void>();

  constructor(
    private pwa: PwaInstallService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.pwa.available$
      .pipe(takeUntil(this.destroy$))
      .subscribe((canInstall) => {
        this.canInstall = canInstall;
        this.cdr.markForCheck();
      });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  async onInstallClick(): Promise<InstallOutcome> {
    if (this.isPrompting) return 'unavailable';

    this.isPrompting = true;
    this.cdr.markForCheck();

    try {
      return await this.pwa.install();
    } finally {
      this.isPrompting = false;
      this.cdr.markForCheck();
    }
  }
}