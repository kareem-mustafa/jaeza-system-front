# إشعارات الجهاز (Device / Push Notifications)

**النظام:** جائزة الجائزة (JAYZA) — الواجهة الأمامية

**آخر تحديث:** 2026-11-19

---

## المحتويات

1. [نظرة عامة](#1-نظرة-عامة)
2. [المكونات الأساسية](#2-المكونات-الأساسية)
3. [تدفق التفعيل (Enable Flow)](#3-تدفق-التفعيل-enable-flow)
4. [تدفق الإيقاف (Disable Flow)](#4-تدفق-الإيقاف-disable-flow)
5. [استقبال الإشعارات](#5-استقبال-الإشعارات)
6. [الضغط على الإشعار والتوجيه](#6-الضغط-على-الإشعار-والتوجيه)
7. [حالة التفعيل المشتركة بين الزرين](#7-حالة-التفعيل-المشتركة-بين-الزرين)
8. [الـ Endpoints الخاصة بالإشعارات](#8-الـ-endpoints-الخاصة-بإشعارات-الجهاز)
9. [دعم المتصفحات والأنظمة](#9-دعم-المتصفحات-والأنظمة)
10. [ملاحظات مهمة وحالات خاصة](#10-ملاحظات-مهمة-وحالات-خاصة)

---

## 1. نظرة عامة

النظام يرسل نوعين من الإشعارات لكل مستخدم، والاثنين يشتغلان معًا من نفس الحدث:

| النوع | مظهره | مصدره |
|---|---|---|
| **إشعارات الجهاز (Push)** | إشعار سطح المكتب/الجهاز حتى لو التطبيق مقفول أو في تاب تاني | Firebase Cloud Messaging (FCM) |
| **الإشعارات داخل التطبيق (In-App)** | الجرس + الـ dropdown + صفحة الإشعارات + الـ badge | MongoDB عبر `/api/notifications` |

**الفكرة الجوهرية:** الباك يُنشئ سجل `Notification` في قاعدة البيانات **أولًا**، ثم يبعث push عبر FCM. الفرونت عند استلام الـpush **لا ينشئ** أي إشعار محلي — فقط يطلب من الـstore عمل refresh للسحب من الباك تاني. ده بيضمن إن مصدر الحقيقة واحد (الداتابيز).

**Payload الـpush كله جوه `data`:** الباك يبعث `data` **فقط** (من غير حقل `notification`) — ده مقصود عشان المتصفح ميعرضش إشعار تلقائي + إشعار تاني مننا = إشعارين لنفس الحدث. الحقول:

```json
{
  "data": {
    "title": "عنوان الإشعار",
    "body": "نص الإشعار",
    "link": "applicant/my-applications",
    "notificationId": "xxx",
    "awardId": "yyy",
    "notificationType": "..."
  }
}
```

---

## 2. المكونات الأساسية

```
src/
├── firebase-messaging-sw.js                  ← الـService Worker (إشعارات الـbackground)
├── app/core/services/
│   ├── firebase-messaging.service.ts         ← التهيئة + التفعيل/الإيقاف + رسائل الـforeground
│   ├── notification-toggle.service.ts        ← حالة التفعيل المشتركة (navbar ↔ الملف الشخصي)
│   ├── in-app-notification.service.ts        ← HTTP calls للإشعارات داخل التطبيق
│   ├── in-app-notification.store.ts          ← مصدر حالة الـdropdown والـbadge
│   └── notification-navigation.service.ts    ← توجيه الضغط على الإشعار (foreground + dropdown)
├── app/config/firebase.config.ts             ← firebaseConfig + firebaseVapidKey
└── app/components/nav-bar/                   ← زر تفعيل/إيقاف الإشعارات
```

### أ. `FirebaseMessagingService`
الخدمة المركزية لإشعارات الجهاز:

- **التهيئة** (`initialize()`): تُنفَّذ مرة واحدة عند إنشاء الـservice (providedIn: root). تتحقق من `isSupported()` ثم تنشئ Firebase app وتستمع لرسائل الـforeground.
- **`requestPermission(): Promise<boolean>`** — تفعيل الإشعارات (شرح كامل في القسم 3).
- **`disableNotifications(): Promise<boolean>`** — إيقاف الإشعارات (شرح كامل في القسم 4).
- **رسائل الـforeground** (`listenForForegroundMessages()`): لما التطبيق مفتوح قدام المستخدم، يعرض `new Notification(...)` يدويًا (لأن المتصفح لا يعرض شيئًا تلقائيًا في الـforeground عندما الـpayload في `data`)، ويرسل إشارة `notifyPushReceived()` للـstore عشان الـdropdown والـbadge يتحدثوا.

### ب. `firebase-messaging-sw.js` (Service Worker)
مسؤول إشعارات الـbackground — التطبيق مقفول أو في تاب تاني. سجّل بـ scope خاص: `/firebase-cloud-messaging-push-scope`. تفاصيل الضغط عليه في القسم 6.

### ج. `NotificationToggleService`
مصدر واحد لحالة التفعيل/الإيقاف — مشترك بين زر الـnavbar وزر الملف الشخصي (شرح كامل في القسم 7).

---

## 3. تدفق التفعيل (Enable Flow)

يبدأ من **زر تفعيل الإشعارات** — في الـnavbar أو صفحة الملف الشخصي (الاثنان يستدعيان نفس الـ`NotificationToggleService.toggle()`):

```
المستخدم يضغط الزر
        │
        ▼
Notification.requestPermission()          ← المتصفح يعرض مربع طلب الإذن
        │
        ├── غير granted → return false    ← رسالة خطأ للمستخدم
        ▼
granted ✓
        │
        ▼
تسجيل الـService Worker '/firebase-messaging-sw.js'
بـ scope '/firebase-cloud-messaging-push-scope'
        │
        ▼
getToken(messaging, { vapidKey, serviceWorkerRegistration })
        │
        ├── لا token → return false
        ▼
POST /api/notifications/register-fcm-token { fid: token }
        │                                    ← الباك يخزن الـtoken مع حساب المستخدم
        ▼
حفظ الحالة في localStorage ('notificationsEnabled' = '1')
        │
        ▼
return true → توست نجاح + الزر يتحول للحالة "مفعّلة"
```

**ملحوظات:**

- الـ`vapidKey` جاي من `src/app/config/firebase.config.ts`.
- الـtoken **ليس** مرتبط بالـauth token — هو معرّف الجهاز عند FCM.
- كل جهاز/متصفح له token خاص — التفعيل على جهاز لا يعني تفعيل على كل الأجهزة.

## 4. تدفق الإيقاف (Disable Flow)

```
المستخدم يضغط الزر وهو مفعّل
        │
        ▼
إعادة جلب الـtoken الحالي (نفس SW + vapidKey)
        │
        ├── لا يوجد token → return true (موقفة أصلًا)
        ▼
DELETE /api/notifications/unregister { fid: token }
        │                                    ← الباك يحذف الـtoken فلا تبعتش push لهذا الجهاز
        ▼
deleteToken(messaging)                       ← حذف الـtoken من المتصفح وFCM
        │
        ▼
حفظ الحالة في localStorage ('notificationsEnabled' = '0')
        │
        ▼
return true → توست نجاح + الزر يتحول للحالة "موقفة"
```

**ملحوظة مهمة:** سحب إذن المتصفح برمجيًا **غير ممكن** — الإيقاف الحقيقي بيحصل في السيرفر (حذف الـtoken من قائمة المستلمين). إذن المتصفح يفضل `granted`، وده بالظبط سبب وجود الـlocalStorage (القسم 7).

## 5. استقبال الإشعارات

| الحالة | المسؤول | ماذا يحدث |
|---|---|---|
| **Foreground** (التطبيق مفتوح قدام المستخدم) | `FirebaseMessagingService.onMessage` | يعرض `new Notification()` يدويًا + يبلّغ الـstore (`notifyPushReceived()`) فيتحدث الـbadge والـdropdown |
| **Background** (تاب تاني / التطبيق مقفول) | `firebase-messaging-sw.js` `onBackgroundMessage` | `self.registration.showNotification()` — إشعار جهاز بعنوان ونص وأيقونة وbadge |

**منع التكرار:** الفريمورك يستخدم `tag: notif-<notificationId>` — لو نفس الإشعار وصلك مرتين، المتصفح يستبدل الأول بدل ما يعرض اتنين جنب بعض.

**أيقونات الإشعار:**
- Foreground: `assets/img/logo-1024.png`
- Background (SW): `assets/icons/icon-192x192.png` + badge `assets/icons/icon-72x72.png`

## 6. الضغط على الإشعار والتوجيه

### في الـforeground (`firebase-messaging.service.ts`)
`notification.onclick` → `window.focus()` → لو فيه `data.link` يستدعي `NotificationNavigationService.open()` اللي يعمل normalization للمسار (الروابط في الداتابيز من غير slash في الأول زي `applicant/my-applications`) ويتعامل مع الرفض (guard / مسار غير موجود) بوضوح.

### في الـbackground (`firebase-messaging-sw.js` `notificationclick`)
قواعد أمان في `resolveTargetUrl()`:

- `link` من غير slash في الأول → يشتغل (بيتبني على `self.location.origin`).
- **أي رابط خارجي أو protocol-relative (`//`) → يُتجاهل** — الـlink جاي من الداتابيز وفتح domain تاني يفتح باب open-redirect.
- مفيش link → يفتح root التطبيق.

سلوك التوجيه بالترتيب:
1. فيه تاب مفتوح بالفعل على نفس الـURL → يركّز عليه (من غير تاب زيادة).
2. فيه تاب مفتوح على نفس التطبيق → يوجّهه للـlink (الـSPA يرد على الـnavigation).
3. مفيش أي تاب → يفتح نافذة جديدة على الـlink مباشرة.

## 7. حالة التفعيل المشتركة بين الزرين

`NotificationToggleService` (providedIn: root) — زر الـnavbar وزر الملف الشخصي بيقرأوا من نفس الـ`BehaviorSubject`، فأي تفعيل/إيقاف من جهة يظهر فورًا في التانية، ومفيش عمليتين في نفس الوقت (الـ`toggle()` محمية).

**ليش الحالة في localStorage وليس `Notification.permission` بس؟**

المتصفح يبقي الإذن `granted` حتى بعد ما نحذف الـtoken (لا يمكن سحبه برمجيًا). لو اعتمدنا على الإذن بس، المستخدم اللي وقف الإشعارات هيلاقي الزر رجع "مفعّلة" غلط أول ما يفتح الصفحة تاني. لذا:

```
readState():
  localStorage 'notificationsEnabled' = '1' → مفعّلة بشرط Notification.permission === 'granted'
  localStorage 'notificationsEnabled' = '0' → موقفة
  لا يوجد شيء محفوظ                          → نبدأ من إذن المتصفح (سلوك قديم متوافق)
```

- التفعيل الناجح يكتب `'1'`، والإيقاف الناجح يكتب `'0'`.
- لو المستخدم سحب الإذن يدويًا من إعدادات المتصفح، الحالة المحفوظة `'1'` هتنصحّح تلقائيًا لـ"موقفة" (الشرط في السطر الأول).

## 8. الـ Endpoints الخاصة بإشعارات الجهاز

كل الـrequests بتحمل `Authorization: Bearer` تلقائيًا من الـ`auth.interceptor`، ومفيش `userId` في أي request — الباك يفلتر بـ`req.user._id`.

| Method | Endpoint | الوظيفة | يُستدعى من |
|---|---|---|---|
| POST | `/api/notifications/register-fcm-token` | تسجيل token الجهاز — body: `{ fid }` | `FirebaseMessagingService.requestPermission()` |
| DELETE | `/api/notifications/unregister` | حذف token الجهاز — body: `{ fid }` | `FirebaseMessagingService.disableNotifications()` |

وهذه endpoints الإشعارات داخل التطبيق (نفس الـcontroller في الباك):

| Method | Endpoint | الوظيفة |
|---|---|---|
| GET | `/api/notifications` | إشعارات المستخدم الحالي (الأحدث أولًا) — params: `page`, `limit` |
| GET | `/api/notifications/unread-count` | عدد غير المقروء — `{ success, count }` |
| PATCH | `/api/notifications/:id/seen` | تعليم إشعار واحد كمقروء |
| PATCH | `/api/notifications/mark-all-seen` | تعليم الكل كمقروء (المستخدم الحالي فقط) |

## 9. دعم المتصفحات والأنظمة

- **`isSupported()`** من Firebase SDK بيحدد لو المتصفح بيدعم FCM — لو لأ، الخدمة تتحول لوضع خامل (الإشعارات داخل التطبيق شغالة عادي).
- **زر الإشعارات بيختفي تمامًا** لو `typeof Notification === 'undefined'` (متصفح لا يدعم الـNotifications API).
- **iOS / iPadOS:** إشعارات الويب تشتغل فقط إذا كان التطبيق **مثبتًا** على الشاشة الرئيسية (iOS 16.4+، PWA standalone). صفحة الملف الشخصي بتكشف ده (`detectIOS()` + `detectStandalone()`) وبتعرض رسالة إرشادية ("أضف إلى الشاشة الرئيسية") بدل طلب الإذن والفشل بصمت. زر الـnavbar في الحالة دي هيفشل برسالة خطأ عادية — التفعيل على آيفون من صفحة الملف الشخصي أفضل.

## 10. ملاحظات مهمة وحالات خاصة

1. **التوكن لكل جهاز:** إيقاف الإشعارات من جهاز معين يوقفها على الجهاز ده فقط — الأجهزة التانية اللي سجلت token بتستمر.
2. **الإذن المرفوض نهائيًا:** لو المستخدم رفض الإذن من المتصفح، مينفعش نطلب تاني برمجيًا — الزر هيعرض رسالة "لم يتم منح إذن الإشعارات. تأكد من إعدادات المتصفح." والحل الوحيد من إعدادات المتصفح.
3. **التوست الموحد:** نجاح/فشل التفعيل من أي زر (navbar أو الملف الشخصي) بيظهر كتوست عام بنفس الشكل (`NotificationService`) — مفيش رسائل inline مختلفة بين الصفحتين.
4. **الـrefresh للحالة:** `NotificationToggleService.refresh()` تُستدعى عند تهيئة الزرين — بتعيد القراءة من localStorage مع تصحيح إذن المتصفح.
5. **الـ`tag` في كل المسارات:** الـforeground والـbackground بيستخدموا نفس صيغة `notif-<notificationId>` — لو الإشعار وصلك في الحالتين مش هيتكرر بصريًا.
6. **وضع التصفح الخاص:** لو `localStorage` محجوب، القراءة/الحفظ بيسقطوا بأمان على إذن المتصفح — النظام لا يكسر.
7. **مفاتيح Firebase موجودة في:** `src/app/config/firebase.config.ts` (التطبيق) و`src/firebase-messaging-sw.js` (الـSW) — محتاجة تتزامن لو اتغير المشروع.
