importScripts("https://www.gstatic.com/firebasejs/10.13.2/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/10.13.2/firebase-messaging-compat.js");

firebase.initializeApp({
  apiKey: "AIzaSyDWEuYOlLbjfu9IGmKQ4TvQgbdrS6xHtvk",
  authDomain: "jayza-notifications.firebaseapp.com",
  projectId: "jayza-notifications",
  storageBucket: "jayza-notifications.firebasestorage.app",
  messagingSenderId: "690993439634",
  appId: "1:690993439634:web:b0fa400148d6d84d9c574b",
  measurementId: "G-FV8H28CNSH"
});

const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
  console.log("[firebase-messaging-sw.js] Background message:", payload);
   const notificationTitle = payload.notification?.title || 'إشعار جديد';
  const notificationOptions = {
    body: payload.notification?.body || '',
    icon: 'assets/img/jayza_university_awards_logo_vector.png',
  };

  self.registration.showNotification(notificationTitle, notificationOptions);
});