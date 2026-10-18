import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  OnDestroy,
  OnInit,
  inject,
} from '@angular/core';
import { Subject, combineLatest } from 'rxjs';
import { takeUntil } from 'rxjs/operators';

import { SelectedPrizeService } from '../../core/services/selected-prize.service';
import { isSuperiorityPrizeRef } from '../../core/utils/prize-kind';

/**
 * ✅ AssignedApplicationsComponent — موزّع "الطلبات المسندة إليه"
 * ==================================================================
 * ⚠️ ليه الملف ده موجود؟
 * `/judge/assigned-applications` كان بيعرض
 * `ApplicationsManagementComponent` ودي **النشر العلمي 100%**
 * (`ScientificPublishingService.getJudgeApplications()`)،
 * فمحكّم بيشوف طلبات تفوق مكانها غلط أو تفص��ل صفحة النشر العلمي.
 *
 * ✅ الحل: component صغير بيقرّر حسب **الجائزة المختارة**
 *    ويعرض المكوّن الصح:
 *      • جائزة تفوق        → `SuperiorityJudgeApplicationsComponent`
 *                             (SuperiorityService.getApplicationsByJudge())
 *      • أي حاجة تانية     → `ApplicationsManagementComponent`
 *                             (ScientificPublishingService.getJudgeApplications())
 *
 * ⚠️ **مافيش business logic هنا خالص** — كل حاجة.feature-specific
 *    جوّه المكوّن الخاص بها. الملف ده routing/feature-dispatch بس.
 */
@Component({
  selector: 'app-assigned-applications',
  templateUrl: './assigned-applications.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AssignedApplicationsComponent implements OnInit, OnDestroy {
  private readonly selectedPrizeService = inject(SelectedPrizeService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly destroy$ = new Subject<void>();

  /** ✅ `null` = لسه بنقرّر (لحظات) */
  isSuperiority: boolean | null = null;

  ngOnInit(): void {
    combineLatest([
      this.selectedPrizeService.selectedPrize$,
      this.selectedPrizeService.selectedSector$,
    ])
      .pipe(takeUntil(this.destroy$))
      .subscribe(([prize]) => {
        this.isSuperiority = prize ? isSuperiorityPrizeRef(prize) : false;
        this.cdr.markForCheck();
      });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }
}