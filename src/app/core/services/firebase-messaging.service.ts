import { Injectable } from '@angular/core';

import { initializeApp } from 'firebase/app';

import {
  getMessaging,
  isSupported,
  onMessage,
  getToken,
  Messaging,
  deleteToken
} from 'firebase/messaging';

import { HttpClient } from '@angular/common/http';

import { environment } from '../../environments/environment';
import { firebaseConfig, firebaseVapidKey } from '../../config/firebase.config';
import { InAppNotificationStore } from './in-app-notification.store';
import { NotificationNavigationService } from './notification-navigation.service';

@Injectable({
  providedIn: 'root',
})
export class FirebaseMessagingService {
  private messaging: Messaging | null = null;

  constructor(
    private http: HttpClient,
    private notificationStore: InAppNotificationStore,
    private notificationNavigation: NotificationNavigationService
  ) {
    this.initialize();
  }

  private async initialize(): Promise<void> {
    try {
      const supported = await isSupported();

      if (!supported) {
        console.warn('Firebase Messaging is not supported in this browser.');
        return;
      }

      const app = initializeApp(firebaseConfig);
      this.messaging = getMessaging(app);

      console.log('Firebase Messaging initialized.');

      this.listenForForegroundMessages();
    } catch (error) {
      console.error('Firebase Messaging initialization failed:', error);
    }
  }

  // =========================================================
  // Send the FCM token to the backend
  // =========================================================
  private registerTokenWithBackend(token: string): void {
    this.http
      .post(`${environment.apiUrl}/notifications/register-fcm-token`, { fid: token })
      .subscribe({
        next: (response) => {
          console.log('FCM token saved in backend:', response);
        },
        error: (error) => {
          console.error('Failed to register FCM token with backend:', error);
        },
      });
  }

  // =========================================================
  // Foreground messages: الـ tab مفتوح والمستخدم شغال عليه
  // بما إن الـ payload فيه notification field، المتصفح مش بيعرضها تلقائيًا
  // في الـ foreground، فلازم نعرضها إحنا يدويًا
  // =========================================================
  private listenForForegroundMessages(): void {
    if (!this.messaging) return;

    onMessage(this.messaging, (payload) => {
      console.log('Foreground notification:', payload);

      const notif = payload.notification;
      const data = payload.data || {};

      // ✅ ─────────────────────────────────────────────────────────────
      // 🎯 الربط بين Firebase و In-App Notifications
      //
      // الباك بيعمل `Notification.create()` في MongoDB **قبل** ما يبعت
      // الـpush، فإحنا هنا مش بنعمل أي Notification — بنطلب من الـstore
      // يعمل refresh ويجيب البيانات تاني من الباك.
      //
      // الـstore هو المصدر الوحيد المسؤول: بيعمل request واحد للـ
      // unread-count + الـlist، ويحدّث الـbadge والـdropdown.
      // مافيش أي component بيعمل HTTP من عنده.
      // ─────────────────────────────────────────────────────────────
      this.notificationStore.notifyPushReceived();

      /**
       * ⚠️ الـBach بقى بيبعت `data` **فقط** (من غير حقل `notification`)،
       *    فالمتصفح مش بيعرض حاجة لوحده في الـforeground — إحنا اللي
       *    بنعرض. وده مقصود: جهة واحدة مسؤولة عن كل حالة.
       *
       *    `title`/`body` جايين من `data` دلوقتي.
       */
      const title = data['title'] || notif?.title || 'إشعار جديد';
      const body = data['body'] || notif?.body || '';

      const notification = new Notification(title, {
        body,
        icon: 'assets/img/logo-1024.png',
        // ⚠️ نفس `tag` بتاع الـSW — لو رجع نفس الإشعار
        //    متحدثش مرتين جنب بعض
        tag: data['notificationId'] ? `notif-${data['notificationId']}` : undefined,
      });

      notification.onclick = () => {
        window.focus();

        /**
         * ⚠️⚠️ كان فيه bug هنا: `router.navigateByUrl(data['link'])`
         * والـlinks في الداتابيز **من غير** slash في الأول
         * (مثال: `applicant/my-applications`).
         * `navigateByUrl` بتتوقع URL مطلق، فكانت بترجع promise
         * مرفوضة والـresult كان متجاهل → **الضغط مبيعملش حاجة**
         * من غير أي error ظاهر للمستخدم.
         *
         * ✅ بقى بنستخدم نفس `NotificationNavigationService` بتاع
         *    الـdropdown وصفحة الإشعارات، وهو بيعمل normalization
         *    + بيتعامل مع الرفض (guard / مافيش route) بوضوح.
         *    يعني مصدر واحد للـnavigate في كل الحالات.
         */
        if (data['link']) {
          /**
           * ✅ بيبعتّا الإشعار كمان (مش الـlink بس) عشان
           *    `NotificationNavigationService` يقدر يصلّح مسار
           *    إشعارات الطلبات حسب نوع الجائزة والدور.
           *    إشعارات FCM بتوصّل `awardId` و`notificationType` في الـ`data`.
           */
          this.notificationNavigation.open(data['link'], {
            awardId: data['awardId'] ?? null,
            notificationType: data['notificationType'] ?? null,
            link: data['link'] ?? null,
          });
        }

        notification.close();
      };
    });
  }

  // =========================================================
  // Ask for browser permission + get FCM token
  // =========================================================
async requestPermission(): Promise<boolean> {
  if (!this.messaging) {
    console.warn('Firebase Messaging is not initialized.');
    return false;
  }

  try {
    const permission = await Notification.requestPermission();

    if (permission !== 'granted') {
      console.warn('Notification permission was not granted.');
      return false;
    }

    // سجّل الـ Firebase Service Worker المستقل صراحة
    const registration = await navigator.serviceWorker.register(
      '/firebase-messaging-sw.js',
      { scope: '/firebase-cloud-messaging-push-scope' }
    );

    console.log('Firebase Service Worker registered:', registration);

    const token = await getToken(this.messaging, {
      vapidKey: firebaseVapidKey,
      serviceWorkerRegistration: registration,
    });

    if (!token) {
      console.warn('No registration token available.');
      return false;
    }

    this.registerTokenWithBackend(token);
    return true;

  } catch (error) {
    console.error('Firebase Messaging registration failed:', error);
    return false;
  }
}

  // =============================
  // delete token
  // =============================

async disableNotifications(): Promise<boolean> {
  if (!this.messaging) {
    return false;
  }

  try {
    const registration = await navigator.serviceWorker.register(
      '/firebase-messaging-sw.js',
      { scope: '/firebase-cloud-messaging-push-scope' }
    );

    const token = await getToken(this.messaging, {
      vapidKey: firebaseVapidKey,
      serviceWorkerRegistration: registration,
    });

    if (!token) {
      console.log('No FCM token found.');
      return true;
    }

    await this.http
      .delete(`${environment.apiUrl}/notifications/unregister`, { body: { fid: token } })
      .toPromise();

    await deleteToken(this.messaging);
    console.log('FCM token deleted successfully');
    return true;
  } catch (error) {
    console.error('Failed to disable notifications:', error);
    return false;
  }
}

}