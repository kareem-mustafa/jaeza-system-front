import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { EMPTY, of, Subject } from 'rxjs';

import { NotificationComponent } from './notification.component';
import { InAppNotificationStore } from '../../core/services/in-app-notification.store';
import { InAppNotificationService } from '../../core/services/in-app-notification.service';
import { NotificationNavigationService } from '../../core/services/notification-navigation.service';

/**
 * ✅ تم تحديث الـspec بعد تطوير الـstub.
 * الـcomponent بقى محتاج Service + Store + Router.
 */
describe('NotificationComponent', () => {
  let component: NotificationComponent;
  let fixture: ComponentFixture<NotificationComponent>;

  /**
   * ✅ تبنى الـstubs **من جديد** في كل `beforeEach`.
   *
   * ⚠️ لماذا؟ لأن Jasmine يشغّل الـspecs بترتيب عشوائي (لا يوجد
   *    karma.conf.js فالـCLI يرتّب `random: true`). لو عُرّفت الـspies
   *    مرة واحدة خارجهما، تسربت النداءات=test بينهما —
   *    أي `expect(navigateByUrl).not.toHaveBeenCalled()` قد يفشل
   *    بحسب الترتيب. الـrebuilding يعزل كل test عن الآخر.
   */
  let serviceStub: any;
  let storeStub: any;
  let routerStub: any;
  let navigationStub: any;

  const buildStubs = () => {
    serviceStub = {
      getNotifications: jasmine
        .createSpy('getNotifications')
        .and.returnValue(
          of({ success: true, data: [], total: 0, page: 1, pages: 1 })
        ),
    };

    storeStub = {
      unreadCount$: of(0),
      // ✅ حدث "البيانات اتحدّثت" — يحدّث الـdropdown نفسه به وهو مفتوح
      refreshCompleted$: new Subject<void>(),
      load: jasmine.createSpy('load'),
      loadMore: jasmine.createSpy('loadMore'),
      refresh: jasmine.createSpy('refresh'),
      refreshUnreadCount: jasmine.createSpy('refreshUnreadCount'),
      startPolling: jasmine.createSpy('startPolling'),
      stopPolling: jasmine.createSpy('stopPolling'),
      enableLiveUpdates: jasmine.createSpy('enableLiveUpdates'),
      markAsSeen: jasmine.createSpy('markAsSeen'),
      markAllAsSeen: jasmine.createSpy('markAllAsSeen'),
    };

    routerStub = {
      navigateByUrl: jasmine.createSpy('navigateByUrl'),
    };

    navigationStub = {
      open: jasmine.createSpy('open'),
    };
  };

  beforeEach(() => {
    buildStubs();

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      declarations: [NotificationComponent],
      providers: [
        { provide: InAppNotificationService, useValue: serviceStub },
        { provide: InAppNotificationStore, useValue: storeStub },
        { provide: NotificationNavigationService, useValue: navigationStub },
        { provide: Router, useValue: routerStub },
      ],
    });
    fixture = TestBed.createComponent(NotificationComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should request only 5 notifications for the dropdown', () => {
    expect(serviceStub.getNotifications).toHaveBeenCalledWith({
      page: 1,
      limit: 5,
    });
  });

  it('should read the badge from unread-count, not from the page', () => {
    expect(storeStub.refreshUnreadCount).toHaveBeenCalled();
  });

  it('should toggle the dropdown', () => {
    expect(component.isOpen).toBeFalse();
    component.toggle();
    expect(component.isOpen).toBeTrue();
    component.close();
    expect(component.isOpen).toBeFalse();
  });

  it('should mark as seen and navigate via the link on click', () => {
    const n = { _id: '1', seen: false, link: '/applicant/my-applications' } as any;

    component.onNotificationClick(n);

    expect(storeStub.markAsSeen).toHaveBeenCalledWith('1');
    /**
     * ✅ التنقّل عن طريق الـservice المشترك.
     * الـlink هو المصدر… + بنبعتّ_notification_ كمان لأن
     * `NotificationNavigationService` بيصلّح مسار إشعارات الطلبات
     * حسب نوع الجائزة والدور (إشعار التفوق كان بيروح لمسار النشر العلمي).
     */
    expect(navigationStub.open).toHaveBeenCalledWith(
      '/applicant/my-applications',
      n
    );
  });

  it('should not navigate directly on the Router (no silent failure)', () => {
    const n = { _id: '1', seen: false, link: '/applications/123' } as any;

    component.onNotificationClick(n);

    // لا ينتقل الـcomponent نفسه — الـservice هو المسؤول عن التنقّل
    expect(routerStub.navigateByUrl).not.toHaveBeenCalled();
  });

  it('should still mark as seen when there is no link', () => {
    const n = { _id: '9', seen: false, link: null } as any;

    component.onNotificationClick(n);

    expect(storeStub.markAsSeen).toHaveBeenCalledWith('9');
    expect(navigationStub.open).toHaveBeenCalledWith(null, n);
  });

  it('should go to /notifications from the footer button', () => {
    component.goToAll();
    expect(routerStub.navigateByUrl).toHaveBeenCalledWith('/notifications');
  });

  /* ================= Live updates ================= */

  it('should enable live updates (Firebase + tab return) on init', () => {
    expect(storeStub.enableLiveUpdates).toHaveBeenCalled();
  });

  it('should reload the open dropdown when the store signals a refresh', () => {
    component.toggle(); // open
    const before = serviceStub.getNotifications.calls.count();

    storeStub.refreshCompleted$.next();

    expect(serviceStub.getNotifications.calls.count()).toBe(before + 1);
  });

  it('should NOT reload the dropdown when it is closed', () => {
    const before = serviceStub.getNotifications.calls.count();

    storeStub.refreshCompleted$.next();

    // ✅ يحدَّث الـbadge فحسب — ولا طلب إضافي، والـdropdown مغلق
    expect(serviceStub.getNotifications.calls.count()).toBe(before);
  });

  it('should not re-request on destroy (store owns the polling)', () => {
    fixture.destroy();
    expect(storeStub.stopPolling).not.toHaveBeenCalled();
  });
});
