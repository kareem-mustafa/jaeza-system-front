import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Observable, catchError, map, of, switchMap } from 'rxjs';

import { AwardService } from '../services/award.service';
import { NotificationService } from '../services/notification.service';
import { ScientificPublishingService } from '../services/scientific-publishing.service';
import { SuperiorityService } from '../../superiority/services/superiority.service';
import { SuperiorityHumanService } from '../../superiority-human/services/superiority-human.service';
import { AppreciationService } from '../../appreciation/services/appreciation.service';
import { HumanAppreciationService } from '../../appreciation-human/services/appreciation-human.service';
import { EncouragingService } from '../../encouraging/services/encouraging.service';
import { HumanEncouragingService } from '../../encouraging-human/services/encouraging-human.service';
import { getEffectiveAwardStatus } from '../utils/award-status';

const awardIdOf = (application: unknown): string => {
  const raw = (application as any)?.awardId ?? (application as any)?.award;
  if (!raw) return '';
  return typeof raw === 'object' ? String(raw._id || raw.id || '') : String(raw);
};

/**
 * حارس مسارات نماذج التقديم:
 * يمنع الدخول إلى نموذج الطلب (new أو edit) إذا كانت الجائزة غير مفتوحة فعليًا
 * (انتهى تاريخ النهاية أو حالتها المخزّنة ليست مفتوحة).
 */
export const awardOpenGuard: CanActivateFn = (route, state) => {
  const router = inject(Router);
  const awardService = inject(AwardService);
  const notification = inject(NotificationService);
  const scientificPublishing = inject(ScientificPublishingService);
  const superiority = inject(SuperiorityService);
  const superiorityHuman = inject(SuperiorityHumanService);
  const appreciation = inject(AppreciationService);
  const appreciationHuman = inject(HumanAppreciationService);
  const encouraging = inject(EncouragingService);
  const encouragingHuman = inject(HumanEncouragingService);

  const awardOpen = (awardId: string): Observable<boolean> => {
    if (!awardId) return of(true);

    return awardService.getAwardById(awardId).pipe(
      map((response) => {
        const award = response?.data?.award;
        if (!award) return true;

        if (getEffectiveAwardStatus(award) === 'open') return true;

        notification.showError(
          'التقديم على هذه الجائزة مغلق حاليًا.',
          'الجائزة مغلقة',
        );
        // صفحة تفاصيل الجائزة تحت بادئة دور المستخدم الحالي لا المتقدم دائمًا
        const area = state.url.split('?')[0].split('/').filter(Boolean)[0] || 'applicant';
        void router.navigate([`/${area}/award-details`], {
          queryParams: { awardId },
        });
        return false;
      }),
      // فشل التحقق لا يمنع المستخدم من متابعة طلبه — الشاشة نفسها تعرض الخطأ.
      catchError(() => of(true)),
    );
  };

  const queryAwardId = route.queryParamMap.get('awardId');
  if (queryAwardId) return awardOpen(queryAwardId);

  const applicationId = route.paramMap.get('id');
  if (!applicationId) return of(true);

  const feature = featureSegmentOf(state.url);
  const loader = applicationLoaderFor(feature, {
    scientificPublishing,
    superiority,
    superiorityHuman,
    appreciation,
    appreciationHuman,
    encouraging,
    encouragingHuman,
  });

  if (!loader) return of(true);

  return loader(applicationId).pipe(
    switchMap((application) => awardOpen(awardIdOf(application))),
    catchError(() => of(true)),
  );
};

function featureSegmentOf(url: string): string {
  const path = (url || '').split('?')[0].split('#')[0];
  const segments = path.split('/').filter(Boolean);
  return segments.length > 1 ? segments[1] : '';
}

interface ApplicationLoaders {
  scientificPublishing: ScientificPublishingService;
  superiority: SuperiorityService;
  superiorityHuman: SuperiorityHumanService;
  appreciation: AppreciationService;
  appreciationHuman: HumanAppreciationService;
  encouraging: EncouragingService;
  encouragingHuman: HumanEncouragingService;
}

function applicationLoaderFor(
  feature: string,
  services: ApplicationLoaders,
): ((id: string) => Observable<unknown>) | null {
  switch (feature) {
    case 'scientific-publishing':
      return (id) => services.scientificPublishing.getApplication(id);
    case 'superiority':
    case 'superiority-applications':
      return (id) => services.superiority.getApplication(id);
    case 'superiority-human':
    case 'superiority-human-applications':
      return (id) => services.superiorityHuman.getApplication(id);
    case 'appreciation':
    case 'appreciation-applications':
      return (id) => services.appreciation.getApplication(id);
    case 'appreciation-human':
    case 'appreciation-human-applications':
      return (id) => services.appreciationHuman.getApplication(id);
    case 'encouraging':
    case 'encouraging-applications':
      return (id) => services.encouraging.getApplication(id);
    case 'encouraging-human':
    case 'encouraging-human-applications':
      return (id) => services.encouragingHuman.getApplication(id);
    default:
      return null;
  }
}
