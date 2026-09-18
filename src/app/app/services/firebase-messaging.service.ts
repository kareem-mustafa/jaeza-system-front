import { Injectable } from '@angular/core';
import { initializeApp } from 'firebase/app';
import {
  getMessaging,
  isSupported,
  onMessage,
  onRegistered,
  register,
  Messaging
} from 'firebase/messaging';

import {
  firebaseConfig,
  firebaseVapidKey
} from '../../config/firebase.config';

@Injectable({
  providedIn: 'root'
})
export class FirebaseMessagingService {

  private messaging: Messaging | null = null;

  constructor() {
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

      this.listenForRegistration();

      this.listenForForegroundMessages();

    } catch (error) {
      console.error(
        'Firebase Messaging initialization failed:',
        error
      );
    }
  }

  private listenForRegistration(): void {
    if (!this.messaging) {
      return;
    }

    onRegistered(this.messaging, (installationId: string) => {
  console.log('================================');
  console.log('FCM REGISTERED');
  console.log('FID:', installationId);
  console.log('================================');

      // لاحقًا:
      // this.sendFIDToBackend(installationId);
    });
  }

  private listenForForegroundMessages(): void {
    if (!this.messaging) {
      return;
    }

    onMessage(
      this.messaging,
      (payload) => {

        console.log(
          'Foreground notification:',
          payload
        );

        // المرحلة القادمة:
        // إظهار notification داخل الموقع
      }
    );
  }

  async requestPermission(): Promise<void> {

    if (!this.messaging) {
      console.warn(
        'Firebase Messaging is not initialized.'
      );
      return;
    }

    try {

      const permission =
        await Notification.requestPermission();

      console.log(
        'Notification permission:',
        permission
      );

      if (permission !== 'granted') {
        console.warn(
          'Notification permission was not granted.'
        );
        return;
      }

      const registration =
        await navigator.serviceWorker.ready;

      console.log(
        'Service Worker ready:',
        registration
      );

      await register(this.messaging, {
        vapidKey: firebaseVapidKey,
        serviceWorkerRegistration: registration
      });

      console.log(
        'Firebase Messaging registration started.'
      );

    } catch (error) {

      console.error(
        'Firebase Messaging registration failed:',
        error
      );

    }
  }
}