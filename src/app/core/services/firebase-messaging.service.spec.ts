// Firebase مُعطّل: الاختبارات الخاصة به معطّلة معه.
// import { TestBed } from '@angular/core/testing';
// import { EMPTY, of } from 'rxjs';
// import { provideHttpClient } from '@angular/common/http';
// import { provideHttpClientTesting } from '@angular/common/http/testing';
// import { provideRouter } from '@angular/router';
// import { ToastrModule } from 'ngx-toastr';
//
// import { FirebaseMessagingService } from './firebase-messaging.service';
// import { InAppNotificationStore } from '../../core/services/in-app-notification.store';
// import { NotificationNavigationService } from '../../core/services/notification-navigation.service';
//
// /**
//  * ✅ الـservice أصبح يحتاج `InAppNotificationStore` (وهو يبعث
//  * إشعار "وصل Notification جديدة" للـin-app system).
//  * ضع stubًا له هنا حتى لا يؤدي spec طلبات network.
//  */
// const storeStub = {
//   notifyPushReceived: jasmine.createSpy('notifyPushReceived'),
//   refreshCompleted$: EMPTY,
//   unreadCount$: of(0),
//   load: jasmine.createSpy('load'),
//   loadMore: jasmine.createSpy('loadMore'),
//   refresh: jasmine.createSpy('refresh'),
//   refreshUnreadCount: jasmine.createSpy('refreshUnreadCount'),
//   startPolling: jasmine.createSpy('startPolling'),
//   stopPolling: jasmine.createSpy('stopPolling'),
//   enableLiveUpdates: jasmine.createSpy('enableLiveUpdates'),
//   markAsSeen: jasmine.createSpy('markAsSeen'),
//   markAllAsSeen: jasmine.createSpy('markAllAsSeen'),
// };
//
// const navigationStub = {
//   open: jasmine.createSpy('open'),
// };
//
// describe('FirebaseMessagingService', () => {
//   let service: FirebaseMessagingService;
//
//   beforeEach(() => {
//     TestBed.configureTestingModule({
//       // ✅ `NotificationNavigationService` بيحتاج `ToastrModule` (الـtoast)
//       imports: [ToastrModule],
//       providers: [
//         provideHttpClient(),
//         provideHttpClientTesting(),
//         provideRouter([]),
//         { provide: InAppNotificationStore, useValue: storeStub },
//         // ✅ نستبدلها بـstub حتى لا يُجري spec أي Router navigation
//         { provide: NotificationNavigationService, useValue: navigationStub },
//       ],
//     });
//     service = TestBed.inject(FirebaseMessagingService);
//   });
//
//   it('should be created', () => {
//     expect(service).toBeTruthy();
//   });
// });
