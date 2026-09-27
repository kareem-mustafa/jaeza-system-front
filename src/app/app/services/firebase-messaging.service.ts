import { Injectable } from '@angular/core';
import { Router } from '@angular/router';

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
import { firebaseConfig, firebaseVapidKey } from 'src/app/config/firebase.config';

@Injectable({
  providedIn: 'root',
})
export class FirebaseMessagingService {
  private messaging: Messaging | null = null;

  constructor(
    private http: HttpClient,
    private router: Router,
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

      if (!notif) return;

      const notification = new Notification(notif.title || 'إشعار جديد', {
      body: notif.body || '',
      icon: 'assets/img/jayza_university_awards_logo_vector.png',
    });

      notification.onclick = () => {
        window.focus();
        if (data['link']) {
          this.router.navigateByUrl(data['link']);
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