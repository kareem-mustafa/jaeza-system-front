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

// =========================================================
// Background messages: التطبيق مقفول أو في تاب تاني
// ------------------------------------------------------------
// 🎯 المسؤول الوحيد عن إظهار إشعار سطح المكتب في الـbackground.
//
// الباك بيبعت `data` **بس** (من غير حقل `notification`) — وده مقصود:
// لو الـpayload فيه `notification`، المتصفح بيعرض إشعار تلقائي
// **و** إحنا بنعرض واحد تاني هنا → إشعارين لنفس الحدث.
//
//   FCM EVENT واحد → Desktop Notification واحد
//
// `title` و `body` جايين جوه `data` (مش `payload.notification`).
// =========================================================
messaging.onBackgroundMessage((payload) => {
  console.log("[firebase-messaging-sw.js] Background message:", payload);

  const data = payload.data || {};

  const notificationTitle = data.title || "إشعار جديد";
  const notificationOptions = {
    body: data.body || "",
    icon: "assets/icons/icon-192x192.png",
    badge: "assets/icons/icon-72x72.png",
    // ⚠️ لازم نحط الـdata هنا عشان نقرا `link` وقت الضغط
    data: data,
    // `tag` بيمنع تكديس إشعارين لنفس الـnotificationId
    tag: data.notificationId ? `notif-${data.notificationId}` : undefined,
  };

  self.registration.showNotification(notificationTitle, notificationOptions);
});

// =========================================================
// الضغط على الإشعار
// ------------------------------------------------------------
// المسؤول الوحيد عن توجيه المستخدم بعد الضغط (البack حذف
// `webpush.fcmOptions.link` عشان مافيش مينافس).
// =========================================================

/**
 * ✅ يحوّل `notification.data.link` لـ URL جوه نفس الـorigin.
 *
 * قواعد مهمة:
 *  - `link` ممكن يبقى **من غير** slash في الأول
 *    (مثال: `applicant/my-applications` — وده اللي في الداتابيز فعلاً).
 *    `new URL()` مع `self.location.origin` كـbase بيشتغل مع الاتنين.
 *  - **مش** بنسمح برابط خارجي (protocol أو `//`) — security:
 *    link جاي من الداتابيز، وفتح أي domain تاني كان هيفتح
 *    باب لـopen-redirect.
 *  - مافيش link → نستخدم root التطبيق (مش `/dashboard` تحديداً).
 */
const resolveTargetUrl = (rawLink) => {
  const link = typeof rawLink === "string" ? rawLink.trim() : "";
  if (!link) return self.location.origin + "/";

  // رابط خارجي أو protocol-relative → نتجاهله
  if (/^[a-z][a-z0-9+.-]*:/i.test(link) || link.startsWith("//")) {
    return self.location.origin + "/";
  }

  // `new URL` بيضمن إن الناتج جوه نفس الـorigin
  const resolved = new URL(link, self.location.origin);
  if (resolved.origin !== self.location.origin) {
    return self.location.origin + "/";
  }
  return resolved.href;
};

self.addEventListener("notificationclick", (event) => {
  event.notification.close();

  const targetUrl = resolveTargetUrl(event.notification.data?.link);

  event.waitUntil(
    (async () => {
      const windowClients = await clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });

      // 1) فيه تاب مفتوح بالفعل على نفس اللينك → ركّز عليه بس
      //    (من غير ما نفتح تبويب زيادة)
      for (const client of windowClients) {
        if ("focus" in client) {
          const current = new URL(client.url);
          if (current.origin + current.pathname + current.search === targetUrl) {
            return client.focus();
          }
        }
      }

      // 2) فيه تاب مفتوح على نفس التطبيق → وجّهه للينك المطلوب
      //    (SPA بيرد على navigation event بالـAngular Router)
      for (const client of windowClients) {
        if ("focus" in client && new URL(client.url).origin === self.location.origin) {
          await client.focus();
          if ("navigate" in client) {
            return client.navigate(targetUrl);
          }
          return client;
        }
      }

      // 3) مفيش أي تاب (التطبيق مغلق) → افتحه على اللينك مباشرة
      return clients.openWindow(targetUrl);
    })(),
  );
});