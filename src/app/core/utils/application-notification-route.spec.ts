import {
  awardIdOfNotification,
  resolveApplicationNotificationRoute,
  resolveAwardOpenRoute,
} from './application-notification-route';

const AWARD_ID = '507f1f77bcf86cd799439011';

describe('resolveAwardOpenRoute (مسار إشعار فتح جائزة جديدة)', () => {
  it('المتقدم والمحكّم: ينتقلان لصفحة تفاصيل الجائزة المفتوحة', () => {
    expect(resolveAwardOpenRoute('superiority-science', 'applicant', AWARD_ID)).toBe(
      `/applicant/award-details?awardId=${AWARD_ID}`,
    );
    expect(resolveAwardOpenRoute('scientific-publishing', 'judge', AWARD_ID)).toBe(
      `/judge/award-details?awardId=${AWARD_ID}`,
    );
  });

  it('الإدارة (admin/supervisor): نفس صفحة التفاصيل بمسار دورهم', () => {
    expect(resolveAwardOpenRoute('superiority-human', 'admin', AWARD_ID)).toBe(
      `/admin/award-details?awardId=${AWARD_ID}`,
    );
    expect(resolveAwardOpenRoute('encouraging-human', 'supervisor', AWARD_ID)).toBe(
      `/supervisor/award-details?awardId=${AWARD_ID}`,
    );
  });

  it('بدون awardId أو بدور غير معروف: null (يُستخدم رابط الباك الاحتياطي)', () => {
    expect(resolveAwardOpenRoute('superiority-science', 'applicant', null)).toBeNull();
    expect(resolveAwardOpenRoute('superiority-science', 'applicant', '')).toBeNull();
    expect(resolveAwardOpenRoute('superiority-science', 'unknown', AWARD_ID)).toBeNull();
    expect(resolveAwardOpenRoute('superiority-science', null, AWARD_ID)).toBeNull();
  });
});

describe('awardIdOfNotification', () => {
  it('يأخذ awardId من الإشعار نفسه أولًا', () => {
    expect(awardIdOfNotification({ awardId: AWARD_ID }, 'applicant/select-award')).toBe(
      AWARD_ID,
    );
  });

  it('يستخرجه من باراميتر awardId في الرابط عند غيابه من الإشعار', () => {
    expect(
      awardIdOfNotification({}, `judge/award-details?awardId=${AWARD_ID}`),
    ).toBe(AWARD_ID);
    expect(awardIdOfNotification(null, 'applicant/select-award')).toBeNull();
  });
});

describe('resolveApplicationNotificationRoute (AWARD_OPEN)', () => {
  it('المحكّم ينتقل لصفحة تفاصيل الجائزة المفتوحة لا لرابط المتقدم', () => {
    expect(
      resolveApplicationNotificationRoute(
        { notificationType: 'AWARD_OPEN', awardId: AWARD_ID },
        'appreciation-science',
        'judge',
        'applicant/select-award?category=x',
      ),
    ).toBe(`/judge/award-details?awardId=${AWARD_ID}`);
  });

  it('المتقدم ينتقل لصفحة تفاصيل الجائزة المفتوحة', () => {
    expect(
      resolveApplicationNotificationRoute(
        { notificationType: 'AWARD_OPEN', awardId: AWARD_ID },
        'superiority-science',
        'applicant',
        'applicant/select-award?category=x',
      ),
    ).toBe(`/applicant/award-details?awardId=${AWARD_ID}`);
  });

  it('نوع جائزة غير معروف: null كما كان', () => {
    expect(
      resolveApplicationNotificationRoute(
        { notificationType: 'AWARD_OPEN', awardId: AWARD_ID },
        null,
        'applicant',
        'applicant/select-award',
      ),
    ).toBeNull();
  });
});
