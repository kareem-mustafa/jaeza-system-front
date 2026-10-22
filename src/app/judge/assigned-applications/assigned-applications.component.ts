import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  OnDestroy,
  OnInit,
  inject,
} from '@angular/core';
import { Subject, combineLatest } from 'rxjs';
import { distinctUntilChanged, map, takeUntil } from 'rxjs/operators';

import { SelectedPrizeService } from '../../core/services/selected-prize.service';
import { isSuperiorityPrizeRef } from '../../core/utils/prize-kind';

/**
 * AssignedApplicationsComponent — موزّع "الطلبات المسندة إليه"
 * ==================================================================
 * ليه الملف ده موجود؟
 * `/judge/assigned-applications` كان بيعرض `ApplicationListComponent`
 * ودي النشر العلمي 100% (`ScientificPublishingService.getJudgeApplications()`)،
 * فالمحكّم كان بيشوف طلبات تفوق في المكان الغلط، أو تظهر له صفحة النشر العلمي.
 *
 * الحل: component صغير بيقرّر حسب الجائزة المختارة ويعرض المكوّن الصح:
 *   • جائزة تفوق    → `SuperiorityJudgeApplicationsComponent`
 *                      (SuperiorityService.getApplicationsByJudge())
 *   • أي حاجة تانية → `ScientificJudgeApplicationsComponent`
 *                      (ScientificPublishingService.getJudgeApplications())
 *
 * ⚠️ الـsidebar بقى بيستخدم رابط لكل نظام بجائزة مستقلة:
 *   `/judge/scientific-judge-applications` (النشر العلمي) و
 *   `/judge/superiority-judge-applications` (التفوق).
 *   المسار ده بيفضل شغّال كـfallback.
 *
 * مفيش business logic هنا: كل حاجة خاصة بالـ feature جوّه المكوّن بتاعها،
 * والملف ده للتوزيع (dispatch) بس.
 */
@Component({
  selector: 'app-assigned-applications',
  templateUrl: './assigned-applications.component.html',
  styles: [':host { display: block; }'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AssignedApplicationsComponent implements OnInit, OnDestroy {
  private readonly selectedPrizeService = inject(SelectedPrizeService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly destroy$ = new Subject<void>();

  /** `null` = لسه بنقرّر (لحظات) */
  isSuperiority: boolean | null = null;

  ngOnInit(): void {
    combineLatest([
      this.selectedPrizeService.selectedPrize$,
      this.selectedPrizeService.selectedSector$,
    ])
      .pipe(
        map(([prize]) => (prize ? isSuperiorityPrizeRef(prize) : false)),
        // مانعيدش الرسم لو القيمة ما اتغيرتش (مثلاً لما القطاع بس هو اللي اتغيّر)
        distinctUntilChanged(),
        takeUntil(this.destroy$),
      )
      .subscribe((isSuperiority) => {
        this.isSuperiority = isSuperiority;
        this.cdr.markForCheck();
      });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }
}