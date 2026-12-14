// Firebase Messaging مُعطّل بالكامل بناءً على طلب المالك.
// الكود الأصلي محفوظ كتعليقات بالأسفل كما هو، بدون أي حذف.
// لإعادة التفعيل: فك التعليق عن هذا الملف وارجع استيراده في
// app.component.ts و notification-toggle.service.ts.

// import { Injectable } from '@angular/core';
//
// import { initializeApp } from 'firebase/app';
//
// import {
//   getMessaging,
//   isSupported,
//   onMessage,
//   getToken,
//   Messaging,
//   deleteToken
// } from 'firebase/messaging';
//
// import { HttpClient } from '@angular/common/http';
// import { firstValueFrom } from 'rxjs';
//
// import { environment } from '../../environments/environment';
// import { firebaseConfig, firebaseVapidKey } from '../../config/firebase.config';
// import { InAppNotificationStore } from './in-app-notification.store';
// import { NotificationNavigationService } from './notification-navigation.service';
//
// @Injectable({
//   providedIn: 'root',
// })
// export class FirebaseMessagingService {
//   private messaging: Messaging | null = null;
//
//   constructor(
//     private http: HttpClient,
//     private notificationStore: InAppNotificationStore,
//     private notificationNavigation: NotificationNavigationService
//   ) {
//     this.initialize();
//   }
//
//   private async initialize(): Promise<void> {
//     try {
//       const supported = await isSupported();
//
//       if (!supported) {
//         console.warn('Firebase Messaging is not supported in this browser.');
//         return;
//       }
//
//       const app = initializeApp(firebaseConfig);
//       this.messaging = getMessaging(app);
//
//       console.log('Firebase Messaging initialized.');
//
//       this.listenForForegroundMessages();
//     } catch (error) {
//       console.error('Firebase Messaging initialization failed:', error);
//     }
//   }
//
//   // =========================================================
//   // Send the FCM token to the backend
//   // =========================================================
//   private registerTokenWithBackend(token: string): void {
//     this.http
//       .post(`${environment.apiUrl}/notifications/register-fcm-token`, { fid: token })
//       .subscribe({
//         next: (response) => {
//           console.log('FCM token saved in backend:', response);
//         },
//         error: (error) => {
//           console.error('Failed to register FCM token with backend:', error);
//         },
//       });
//   }
//
//   // =========================================================
//   // Foreground messages: الـ tab مفتوح والمستخدم يعمل عليه
//   // بما أن الـ payload يحتوي notification field، لا يعرضه المتصفح تلقائيًا
//   // في الـ foreground، لذا علينا عرضه يدويًا
//   // =========================================================
//   private listenForForegroundMessages(): void {
//     if (!this.messaging) return;
//
//     onMessage(this.messaging, (payload) => {
//       console.log('Foreground notification:', payload);
//
//       const notif = payload.notification;
//       const data = payload.data || {};
//
//       // ✅ ─────────────────────────────────────────────────────────────
//       // 🎯 الربط بين Firebase و In-App Notifications
//       //
//       // الباك ينشئ `Notification.create()` في MongoDB **قبل** أن يبعث
//       // الـpush، فنحن هنا لا ننشئ أي Notification — بل نطلب من الـstore
//       // أن يعمل refresh ويجيب البيانات مرة أخرى من الباك.
//       //
//       // الـstore هو المصدر الوحيد المسؤول: ويعمل request واحد للـ
//       // unread-count + الـlist، ويحدّث الـbadge والـdropdown.
//       // ولا يعمل أي component HTTP من عنده.
//       // ─────────────────────────────────────────────────────────────
//       this.notificationStore.notifyPushReceived();
//
//       /**
//        * ⚠️ أصبح البـach يبعث `data` **فقط** (من غير حقل `notification`)،
//        *    فلا يعرض المتصفح شيئًا لوحده في الـforeground — نحن من
//        *    يعرضها. وهذا مقصود: جهة واحدة مسؤولة عن كل حالة.
//        *
//        *    `title`/`body` قادمين من `data` الآن.
//        */
//       const title = data['title'] || notif?.title || 'إشعار جديد';
//       const body = data['body'] || notif?.body || '';
//
//       const notification = new Notification(title, {
//         body,
//         icon: 'assets/img/logo-1024.png',
//         // ⚠️ نفس `tag` الخاصة بالـSW — إذا أعاد نفس الإشعار
//         //    لن يتحدث مرتين جنبًا إلى جنب
//         tag: data['notificationId'] ? `notif-${data['notificationId']}` : undefined,
//       });
//
//       notification.onclick = () => {
//         window.focus();
//
//         /**
//          * ⚠️⚠️ كان فيه bug هنا: `router.navigateByUrl(data['link'])`
//          * والـlinks في الداتابيز **من غير** slash في الأول
//          * (مثال: `applicant/my-applications`).
//          * `navigateByUrl` يتوقّع URL مطلقًا، فكان يعيد promise
//          * مرفوضة وتمَّ تجاهل الـresult → **الضغط لن يعمل شيئًا**
//          * من غير أي error ظاهر للمستخدم.
//          *
//          * ✅ نستخدم الآن نفس `NotificationNavigationService` الخاص به
//          *    الـdropdown وصفحة الإشعارات، وهو يعمل normalization
//          *    + يتعامل مع الرفض (guard / لا route) بوضوح.
//          *    يعني مصدر واحد للـnavigate في كل الحالات.
//          */
//         if (data['link']) {
//           /**
//            * ✅ يبعث الإشعار أيضًا (ليس الـlink فقط) لكي
//            *    يستطيع `NotificationNavigationService` تصحيح مسار
//            *    إشعارات الطلبات حسب نوع الجائزة والدور.
//            *    إشعارات FCM تصل بـ`awardId` و`notificationType` في الـ`data`.
//            */
//           this.notificationNavigation.open(data['link'], {
//             awardId: data['awardId'] ?? null,
//             notificationType: data['notificationType'] ?? null,
//             link: data['link'] ?? null,
//           });
//         }
//
//         notification.close();
//       };
//     });
//   }
//
//   // =========================================================
//   // Ask for browser permission + get FCM token
//   // =========================================================
// async requestPermission(): Promise<boolean> {
//   if (!this.messaging) {
//     console.warn('Firebase Messaging is not initialized.');
//     return false;
//   }
//
//   try {
//     const permission = await Notification.requestPermission();
//
//     if (permission !== 'granted') {
//       console.warn('Notification permission was not granted.');
//       return false;
//     }
//
//     // سجّل الـ Firebase Service Worker المستقل صراحة
//     const registration = await navigator.serviceWorker.register(
//       '/firebase-messaging-sw.js',
//       { scope: '/firebase-cloud-messaging-push-scope' }
//     );
//
//     console.log('Firebase Service Worker registered:', registration);
//
//     const token = await getToken(this.messaging, {
//       vapidKey: firebaseVapidKey,
//       serviceWorkerRegistration: registration,
//     });
//
//     if (!token) {
//       console.warn('No registration token available.');
//       return false;
//     }
//
//     this.registerTokenWithBackend(token);
//     return true;
//
//   } catch (error) {
//     console.error('Firebase Messaging registration failed:', error);
//     return false;
//   }
// }
//
//   // =============================
//   // delete token
//   // =============================
//
// async disableNotifications(): Promise<boolean> {
//   if (!this.messaging) {
//     return false;
//   }
//
//   try {
//     const registration = await navigator.serviceWorker.register(
//       '/firebase-messaging-sw.js',
//       { scope: '/firebase-cloud-messaging-push-scope' }
//     );
//
//     const token = await getToken(this.messaging, {
//       vapidKey: firebaseVapidKey,
//       serviceWorkerRegistration: registration,
//     });
//
//     if (!token) {
//       console.log('No FCM token found.');
//       return true;
//     }
//
//     await firstValueFrom(
//       this.http.delete(`${environment.apiUrl}/notifications/unregister`, { body: { fid: token } }),
//     );
//
//     await deleteToken(this.messaging);
//     console.log('FCM token deleted successfully');
//     return true;
//   } catch (error) {
//     console.error('Failed to disable notifications:', error);
//     return false;
//   }
// }
//
// }
