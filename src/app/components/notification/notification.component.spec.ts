import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { of } from 'rxjs';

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

  const serviceStub = {
    getNotifications: jasmine
      .createSpy('getNotifications')
      .and.returnValue(
        of({ success: true, data: [], total: 0, page: 1, pages: 1 })
      ),
  };

  const storeStub = {
    unreadCount$: of(0),
    load: jasmine.createSpy('load'),
    loadMore: jasmine.createSpy('loadMore'),
    refreshUnreadCount: jasmine.createSpy('refreshUnreadCount'),
    startPolling: jasmine.createSpy('startPolling'),
    stopPolling: jasmine.createSpy('stopPolling'),
    markAsSeen: jasmine.createSpy('markAsSeen'),
    markAllAsSeen: jasmine.createSpy('markAllAsSeen'),
  };

  const routerStub = {
    navigateByUrl: jasmine.createSpy('navigateByUrl'),
  };

  const navigationStub = {
    open: jasmine.createSpy('open'),
  };

  beforeEach(() => {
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
    // ✅ التنقّل عن طريق الـservice المشترك، والـlink هو المصدر
    expect(navigationStub.open).toHaveBeenCalledWith('/applicant/my-applications');
  });

  it('should not navigate directly on the Router (no silent failure)', () => {
    const n = { _id: '1', seen: false, link: '/applications/123' } as any;

    component.onNotificationClick(n);

    // الـcomponent نفسه مابيتنقّلش — الـservice هو المسؤول
    expect(routerStub.navigateByUrl).not.toHaveBeenCalled();
  });

  it('should still mark as seen when there is no link', () => {
    const n = { _id: '9', seen: false, link: null } as any;

    component.onNotificationClick(n);

    expect(storeStub.markAsSeen).toHaveBeenCalledWith('9');
    expect(navigationStub.open).toHaveBeenCalledWith(null);
  });

  it('should go to /notifications from the footer button', () => {
    component.goToAll();
    expect(routerStub.navigateByUrl).toHaveBeenCalledWith('/notifications');
  });
});
