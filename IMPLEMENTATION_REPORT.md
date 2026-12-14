# تقرير تنفيذ التحديث النهائي لتصميم «نظام تميز»

## ملخص النتيجة

نُفِّذ التحديث النهائي دفعة واحدة على نسخة الفرونت الموجودة (`front-end-jaeza-system`)، بترتيب: التوكنز والـShell والـUI kit أولًا (§1)، ثم الدخول والتسجيل والاستعادة (§2)، ثم الداشبوردات الأربعة (§3)، ثم صفحات الإدارة الخمس (§4)، ثم قوايم وتفاصيل وفورم وتحكيم الجوائز (§5)، ثم فحص خفيف وبناء وتقرير (§6).

ملاحظة مهمة عن نقطة البداية: وُجدت في الـworktree شغل سابق غير مُسلَّم يغطي أغلب §1–§3 (توكنز، تذكرني، هيروز الداشبوردات). تم الاحتفاظ به بعد مطابقته بالقرارات النهائية هنا (لم يُعد بناؤه)، واستُكمل §4 و§5 بالكامل في هذا التشغيل، مع إصلاحات صغيرة عند التحقق (شريط مراحل الاستعادة، مسافة زائدة، وbacktick زائد في CSS كان سيكسر قاعدة الـprimary).

**حدود الالتزام:**

- لم تُدمج أو تُحذف أي component، ولم تتغير أي selectors أو مدخلات/مخرجات أو bindings أو handlers أو شروط عرض/تعطيل/تنقل إلا التصريحات الصريحة في هذا التقرير.
- الـbackend والراوتات والصلاحيات (guards/interceptors) وعقود الـAPI والـpayloads كما هي تمامًا. كل award flow احتفظ بملفاته وراوته وخدمته وقواعده وأسماء حالاته وqueryParams الخاصة به.
- لم يُعمل أي commit أو push. تعديل `package-lock.json` كان موجودًا في الـworktree قبل بدء هذا التشغيل ولم يُمسّ في هذا التشغيل.

**ليه التصميم بقى أوضح وأسهل (باختصار):** مصدر ألوان واحد بالتوكنز (`--tm-*` في `design-system.css` ومتغيرات `styles.css`) بدل hex موزع، فأي تغيير هوية يتم من مكان واحد؛ زر أساسي واحد بصيغة (ج) ثابتة (navy + حد gold) في كل هيرو فالقارئ يعرف فورًا الإجراء الأساسي الوحيد، والحذف أحمر معزول دائمًا؛ الإحصائيات كروت منفصلة بأرقام كبيرة (28px/800) فوق لابل خافت فتُقرأ كأرقام لا كشريط؛ و«تذكرني» صار native checkbox شغال فعليًا (انظر توصيلات TypeScript) بدل نص زخرفي. التكرار قلّ بالاعتماد على الـshared CSS والتوكنز والكلاسات المشتركة الموجودة أصلًا (`.btn-primary` الجلوبال، `.welcome-header/.page-header`، `.hd-actions__*` في التفاصيل، `shared/ui/`، `award-details-dossier.css`) مع overrides محدودة لكل flow عند اللزوم، من غير نسخ كتل كبيرة ومن غير طيّ components داخل بعض.

## جدول الملفات المعدّلة

> المسارات من جذر الريبو (`front-end-jaeza-system/`). «شغل سابق مطابق» = كان موجودًا في الـworktree قبل هذا التشغيل وطُوبق مع القرارات النهائية واحتُفظ به.

### §1 Design system + Shell + UI kit

| المسار | اللي اتغير فيه |
|---|---|
| `src/styles/design-system.css` | توكنز `--tm-*` محددة النطاق (navy `#0F1E3D→#1B2F5C`، gold `#E3B44B`، page `#F5F7FB`، ink `#0F172A`، muted `#64748B`، `--tm-card-shadow` طبقتين، `--tm-hero-bg`، `--tm-focus-ring`)؛ ربط `--ds-canvas/--ds-ink/--ds-muted/--ds-banner*` بها؛ `--ds-radius-card:20px` و`--ds-radius-control:14px`؛ شريط accent الكروت `4px`؛ قسم جديد (11): `.welcome-actions` (فاصل رفيع أعلى الأكشنز) و`.btn-hero-primary` بصيغة (ج) مع hover/focus/disabled محايد. شغل سابق مطابق، احتُفظ به. |
| `src/styles.css` | Cairo 400/600/700/800 مع fallback IBM Plex؛ `--bg-page:#f5f7fb`؛ `--gold-bright:#e3b44b`؛ `--radius-btn:14px` و`--input-radius:14px`؛ focus rings ذهبية؛ `.btn-primary` صيغة (ج) (navy صريح + حد gold ‏1.5px، من غير gradient، و`:disabled` محايد)؛ هيرو `.page-header` بتدرج navy الجديد مع إلغاء التعبئة الذهبية لزر الهيرو العادي؛ دوائر الهيرو `inset-inline-end:-90px; inset-block-start:-130px`؛ `--duration-base:180ms`. شغل سابق مطابق، احتُفظ به. |
| `src/app/components/sidebar/sidebar.component.css` | سطح navy الجديد، استبدال `#fbbf24` بالتوكن الذهبي، focus ذهبي واضح لحالات active/focus. أماكن/أسماء عناصر التنقل كما هي (بما فيها «إدارة التقارير» في الـsidebar — خارج الهيدر، ومسموحة). شغل سابق مطابق. |
| `src/app/shared/ui/pagination/pagination.component.css` | إزالة hex محلي مكرر والاعتماد على توكنز الجلوبال؛ أزرار 44px؛ الصفحة الحالية navy (ج)؛ focus-visible ذهبي 3px. شغل سابق مطابق. |
| `src/app/shared/ui/stepper/stepper.component.css` | خلفية من توكن الصفحة، radius ‏20px، أيقونة الخطوة النشطة navy، focus ذهبي. شغل سابق مطابق. |
| `src/app/app.component.{html,css}`، `src/app/components/nav-bar/*` | الـShell كما هو (بنية وأماكن العناصر) — لم يحتج تغييرًا؛ التحقق أكد خلوّ الـnav-bar من الهكسات القديمة (`#0f1e33/#fbbf24`). بلا تعديل. |

### §2 الدخول والتسجيل والاستعادة + توصيلات TypeScript

| المسار | اللي اتغير فيه |
|---|---|
| `src/app/auth/auth-shared.css` | Panel ‏46% / فورم ‏54%، كارت الفورم `max-width:436px` وradius ‏20px، زر الإرسال صيغة (ج)، كروت الجوائز الأربع glass بتوزيع 2×2 مع مربعات أيقونات ذهبية (تعريف فقط، مش روابط/أزرار)، كلاس `.auth-stages` لشريط «١ تقديم / ٢ تحكيم / ٣ نتائج». شغل سابق مطابق. |
| `src/app/auth/sign-in/sign-in.component.html` | عنوان «نظام تميز» + «لإدارة الجوائز والتقديم الإلكتروني»، الكروت الأربع بالترتيب النهائي، شريط المراحل، وnative checkbox «تذكرني» (label كامل قابل للضغط) جنب «نسيت كلمة المرور؟» — من غير switch ومن غير أي نص/badge «متعلّم/مش متعلّم». شغل سابق مطابق. |
| `src/app/auth/sign-in/sign-in.component.css` | صيغة (ج) للزر، وستايل checkbox مخصص 18×18 radius ‏6px (أبيض/حد رمادي؛ مختار: navy + حد gold + علامة صح بيضا؛ focus-visible ring ذهبي 3px)، توزيع `.form-options`. شغل سابق مطابق. |
| `src/app/auth/sign-in/sign-in.component.ts` | **TS (توصيل «تذكرني»):** إضافة control `rememberMe` ‏(default ‏false) في الـreactive form؛ تمريره كـargument ثالث اختياري لـ`AuthService.login`؛ إزالة قراءة `saved_email`/`remember_me` القديمة (بقت dead). الـHTTP body لم يتغير (`{email,password}`) لأن الـrequest يُبنى من email/password فقط. |
| `src/app/core/services/auth.service.ts` | **TS (توصيل «تذكرني»):** `login(..., rememberMe=false)` — الاختيار داخلي لتحديد وسيلة التخزين فقط ولا يظهر في الـbody. `setAuthData(token,user,remember?)`: مختار → `localStorage`، غير مختار → `sessionStorage`، مع مسح الزوج القديم من الوسيلة الأخرى فقط (مش كل مفاتيحها). `getStoredPair()`: الزوج من نفس الوسيلة حصرًا، session أولًا لو الاتنين موجودين، من غير خلط token/user من مكانين — ويدعم جلسات localStorage القديمة. `clearAuthData()` (logout/انتهاء/فساد) يمسح `auth_token`+`user_data` من الاتنين ويحدّث الـsubjects كالمعتاد. `updateStoredUser()` واستبدال التوكن في `updateUser()` يحدّثان نفس وسيلة الجلسة القائمة (session لا تتحول إلى local). فحص `exp` كما هو؛ الـguard والـinterceptor لم يُمسّا (يقرآن من الخدمة). لا refresh token ولا تغيير عمر JWT ولا تخزين كلمة سر. عنصر الواجهة المحتاج: checkbox «تذكرني»؛ مصدر الداتا: رد `AuthService.login` الحالي؛ النتيجة: الجلسة تستمر بعد إعادة الفتح عند الاختيار، وتبقى جلسة تبويب عند عدمه. شغل سابق مطابق للقرارات، احتُفظ به. |
| `src/app/auth/sign-up/sign-up.component.html` | نفس الـpanel الثابت بصريًا (نظام تميز + الكروت الأربع + شريط المراحل). كل الحقول والتحقق والموافقة الحالية كما هي — لم يُضف حقل ولا موافقة من الموك. شغل سابق مطابق. |
| `src/app/auth/sign-up/sign-up.component.css` | خلفية الـpanel navy النهائية، كارت radius ‏20px، حقول radius ‏14px، زر (ج) مع disabled محايد. شغل سابق مطابق. |
| `src/app/auth/forgot-password/forgot-password.component.html` | نفس الـpanel والـflow (بريد → رمز → كلمة جديدة → نجاح)؛ زر الخطوة الأولى بقى «إرسال الرمز» (من غير كلام عن رابط)؛ إضافة مدة «الرمز صالح 10 دقائق من الإرسال» في خطوة الرمز و«بعد التحقق الناجح لديك 10 دقائق لإكمال تعيين كلمة المرور» في خطوتها — من غير تغيير أي تايمر أو route. **في هذا التشغيل:** أُضيف شريط المراحل `.auth-stages` المفقود هنا (كان في sign-in/sign-up فقط) لتوحيد الـpanel بصريًا بين الشاشات الثلاث. |
| `src/app/auth/forgot-password/forgot-password.component.css` | صيغة (ج) لزر الإرسال (كان gold gradient)، radius ‏20px/14px، ظل التوكن. شغل سابق مطابق. |

### §3 الداشبوردات الأربعة

| المسار | اللي اتغير فيه |
|---|---|
| `src/app/Admin/admin-dashboard.component.html` | هيرو بالبنية الأصلية (أفاتار/ميدالية يمين، عنوان تحية + اسم من الـbindings، chips حقيقية) + `.welcome-actions` بزر أساسي (ج) واحد «إدارة الجوائز الفرعية» بنفس `goTo(getAwardsRoute())`. لا «إدارة التقارير» في الهيرو (رابطها داخل كروت الإجراءات السريعة بقي مكانه، وهو مسموح). |
| `src/app/Admin/admin-dashboard.component.css` | كتلة توحيد نهائية: هيرو navy ‏`--tm-hero-bg` مع dot pattern ‏22px ودوائر عند `inset-block-start:-130px`، كروت إحصائيات radius ‏20px + ظل طبقتين + شريط 4px، الرقم 28px، و`.btn-gold` أُعيد تعريفه بصيغة (ج) (navy + حد gold) مع disabled محايد. |
| `src/app/supervisor/supervisor-dashboard.component.html` | هيرو أصلي + زر (ج) واحد «الطلبات» بـ`[routerLink]="getApplicationsRoute()"` بنفس الراوت الحالي. |
| `src/app/supervisor/supervisor-dashboard.component.css` | نفس كتلة التوحيد النهائية (§1/§3) كما في الأدمن. |
| `src/app/applicant/applicant-dashboard.component.html` | هيرو أصلي + زر (ج) واحد يُبنى من نفس عنصر «بدء طلب جديد» بشرطه الحالي، وإزالة «btn-gold» من نسخة الإجراءات السريعة لنفس الـCTA (منع التكرار كأساسي مرتين) — باقي الإجراءات السريعة كما هي. |
| `src/app/applicant/applicant-dashboard.component.css` | نفس كتلة التوحيد النهائية. |
| `src/app/applicant/applicant-dashboard.component.ts` | **TS:** getter ‏`primaryQuickAction` يجد نفس عنصر «بدء طلب جديد» من `quickActions` الحالية (نفس الـroute والشرط) لعرضه مرة واحدة في الهيرو. لا routes/handlers جديدة. |
| `src/app/judge/judge-dashboard/judge-dashboard.component.html` | هيرو أصلي + زر (ج) واحد «الطلبات المسندة إليّ» بـ`goTo(getBaseRoute())` كما كان. |
| `src/app/judge/judge-dashboard/judge-dashboard.component.css` | نفس كتلة التوحيد النهائية. |

ملاحظة §3: لا يوجد في أي هيرو داشبورد chip تاريخ/ساعة/«موسم 2026» (تحقق بالبحث — التواريخ الباقية تواريخ عناصر في القوايم كما هي). كروت الإحصائيات منفصلة، وبانلات المحتوى الحقيقي لكل دور (جوائز فرعية/أحدث مستخدمين، أحدث طلبات/متقدمين/محكّمين، آخر طلبات، توزيع حالات/مسندة) وحالات الـempty والأرقام والروابط لم تُمس.

### §4 صفحات الإدارة الخمس (نُفِّذت في هذا التشغيل — CSS فقط عدا إعادة ترتيب أزرار هيرو واحدة)

مشترك بين الخمس: خلفية `--tm-page`، هيرو `--tm-hero-bg`، زر الإضافة في الهيرو وزر الحفظ الأساسي في المودالات بصيغة (ج)، حقول radius ‏14px مع focus ذهبي، حاويات الجداول/Filters radius ‏20px بظل التوكن، رأس جدول هادئ وخطوط رفيعة من غير zebra، وعمود الإجراءات آخر عنصر في الـDOM (أقصى الشمال في RTL) — تحقق في كل جدول أنه كان كذلك أصلًا فلم تُنقل أزرار. لا «إدارة التقارير» في أي هيرو (بحث: صفر نتائج في `management/`). المودالات بنفس حقولها وسلوكها.

| المسار | اللي اتغير فيه |
|---|---|
| `src/app/management/awards-management/awards-management.component.css` | زر إضافة الجائزة الفرعية وزر حفظ المودال (ج)؛ شريط الإحصائيات المتداخل ذو الفواصل حُوِّل إلى شبكة كروت منفصلة (~102px، gap ‏14px، شريط علوي 4px بألوان الحالة الحالية، رقم 28px/800 فوق لابل 12px يمين الحافة)؛ إزالة تداخل الهيرو القديم. |
| `src/app/management/categories-management/categories-management.component.css` | زر «إضافة فئة» وحفظ المودال (ج)؛ جدول هادئ. لا قسم إحصائيات أصلًا (العدد في سطر الهيرو بقي كما هو). |
| `src/app/management/college-department-management/college-department-management.component.html` | إعادة ترتيب أزرار الهيرو فقط: الجامعة (أساسي) ← كلية ← قسم (ثانويان)، بنفس الـhandlers والنصوص. الشجرة الأكاديمية (جامعة/كلية/قسم + توسيع/طي) كما هي تمامًا. |
| `src/app/management/college-department-management/college-department-management.component.css` | الـprimary في الهيرو (ج)، باقات الشجرة radius ‏20px، حفظ المودال (ج). |
| `src/app/management/users-management/users-management.component.css` | زر «إضافة مستخدم» وحفظ المودال (ج)؛ كروت الإحصائيات القابلة للنقر بالمواصفات (102px، شريط علوي 4px بدل جانبي، ترتيب بصري رقم/لابل من غير تغيير DOM/handlers/`selected`)؛ إلغاء تلوين الـzebra في الجدول. |
| `src/app/management/prizes-management/prizes-management.component.css` | زر «إضافة جائزة» وحفظ المودال (ج)؛ جدول هادئ. لا قسم إحصائيات ولا زر تبديل جائزة أصلًا فلم يُخترع شيء. |

### §5 القوايم (CSS فقط — كل HTML والـbindings كما هي حرفيًا)

مشترك: الهيرو navy بالتوكن مع إبقاء الزخارف الحالية، الإحصائيات (حيث توجد أصلًا) كروت منفصلة من غير شريط/فواصل، كروت الطلبات radius ‏20px بشريط علوي 4px وظل التوكن، الأزرار الأساسية المحلية بصيغة (ج) مع disabled محايد، وزر «طلباتي» (`.ma-cta`) صار (ج) على الهيرو بنفس الـhandler/الشرط. لا «إدارة التقارير» في أي هيرو ضمن النطاق (بحث شامل: موجودة فقط خارج النطاق في الـsidebar والداشبورد). لم تُوحَّد أي queryParams أو export أو أسماء حالات بين الجوائز.

| المسار | اللي اتغير فيه |
|---|---|
| `src/app/appreciation/appreciation-list/appreciation-list.component.css` | نمط `.sup-*`: هيرو navy + إحصائيات كروت منفصلة + كروت + زر (ج). |
| `src/app/appreciation-human/appreciation-human-list/appreciation-human-list.component.css` | نفس النمط `.sup-*`. |
| `src/app/superiority/superiority-list/superiority-list.component.css` | نفس النمط `.sup-*`. |
| `src/app/superiority-human/superiority-human-list/superiority-human-list.component.css` | نفس النمط `.sup-*`. |
| `src/app/encouraging/encouraging-list/encouraging-list.component.css` | نفس النمط `.sup-*`. |
| `src/app/encouraging-human/encouraging-human-list/encouraging-human-list.component.css` | نفس النمط `.sup-*`. |
| `src/app/appreciation/appreciation-my-applications/appreciation-my-applications.component.css` | نمط `.ma-*`: هيرو navy + `.ma-cta` (ج) + كروت بشريط علوي. لا إحصائيات جديدة (chips الفلاتر كما هي). |
| `src/app/appreciation-human/appreciation-human-my-applications/appreciation-human-my-applications.component.css` | نفس نمط `.ma-*`. |
| `src/app/superiority/superiority-my-applications/superiority-my-applications.component.css` | نفس نمط `.ma-*`. |
| `src/app/superiority-human/superiority-human-my-applications/superiority-human-my-applications.component.css` | نفس نمط `.ma-*`. |
| `src/app/encouraging/encouraging-my-applications/encouraging-my-applications.component.css` | نفس نمط `.ma-*`. |
| `src/app/encouraging-human/encouraging-human-my-applications/encouraging-human-my-applications.component.css` | نفس نمط `.ma-*`. |
| `src/app/scientific-publishing/my-applications/my-applications.component.css` | نفس نمط `.ma-*`. |
| `src/app/appreciation/appreciation-judge-applications/appreciation-judge-applications.component.css` | نمط المحكّم: هيرو navy + إحصائيات كروت منفصلة + كروت + زر (ج). |
| `src/app/appreciation-human/appreciation-human-judge-applications/appreciation-human-judge-applications.component.css` | نفس نمط المحكّم. |
| `src/app/superiority/superiority-judge-applications/superiority-judge-applications.component.css` | نفس نمط المحكّم. |
| `src/app/superiority-human/superiority-human-judge-applications/superiority-human-judge-applications.component.css` | نفس نمط المحكّم. |
| `src/app/encouraging/encouraging-judge-applications/encouraging-judge-applications.component.css` | نفس نمط المحكّم. |
| `src/app/encouraging-human/encouraging-human-judge-applications/encouraging-human-judge-applications.component.css` | نفس نمط المحكّم. |
| `src/app/scientific-publishing/application-list/application-list.component.css` | الهيرو كان أبيض ← navy (مع تلوين العنوان/الأيقونة/الوصف)، شريط الإحصاءات الجانبي ← علوي 4px، رقم 28px، كروت 20px، أزرار (ج)؛ زر «تحديث» بقي ثانويًا. |
| `src/app/scientific-publishing/scientific-judge-applications/scientific-judge-applications.component.css` | الهيرو مطابق أصلًا (جلوبال) فلم يُمس؛ أُضيف الشريط العلوي للإحصائيات/الكروت، تصحيح رقم الإحصائية 18px←28px واللابل 11px←12px، أزرار (ج). |
| `src/app/judge/assigned-applications/` | بلا أي ملف (لا CSS أصلًا؛ الـHTML موزّع يستدعي صفحتي المحكّم المشمولتين أعلاه). إنشاء stylesheet كان سيتطلب تعديل TS‏ (`styleUrls`) خارج الحد — تُرك كما هو. |

### §5 التفاصيل (هيرو `.hd-actions__main/__rail`)

مشترك: الختم والشيبس والدرجة وشريط الـread-only/progress والمرفقات كما هي. الصف المسطح داخل الهيرو بلا عناوين مجموعات: `.hd-actions__main` يمينًا (تقييم المحكّم أو «تغيير حالة الطلب» كـprimary (ج) وحيد، ثم التقارير المسموحة، ثم الإدارة/تعيين المحكّمين، ثم «تعديل البيانات» أخيرًا) و`.hd-actions__rail` شمالًا («رجوع» ← «تحديث» ← «حذف الطلب» الأحمر المعزول)، فواصل `.hd-actions__divider` شرطية بـ`aria-hidden` بين الكتل الموجودة فقط، و`role=group`+`aria-label` لكل كتلة، وترتيب DOM = ترتيب قراءة/كيبورد. على الضيق الـrail ينزل سطرًا كاملًا أو يمرر محليًا — بلا overflow للصفحة. المحكّم الرابع outline دائمًا (نقطة التوفر كما هي) — لم يعد primary ثانيًا في أي flow.

| المسار | اللي اتغير فيه |
|---|---|
| `src/app/appreciation/appreciation-application-details/appreciation-application-details.component.html` | نقل «تغيير حالة الطلب» قبل أزرار التقارير (الـprimary أولًا للمشرف/الأدمن)؛ المحكّم الرابع من primary إلى outline. باقي الأزرار وشروطها حرفيًا. |
| `src/app/appreciation/appreciation-application-details/appreciation-application-details.component.css` | `.hd-btn--primary` بصيغة (ج) بدل الـgold gradient. |
| `src/app/appreciation-human/appreciation-human-application-details/appreciation-human-application-details.component.html` | نفس نقل زر الحالة + المحكّم الرابع outline. |
| `src/app/appreciation-human/appreciation-human-application-details/appreciation-human-application-details.component.css` | صيغة (ج) للـprimary. |
| `src/app/superiority/superiority-application-details/superiority-application-details.component.html` | نقل زر الحالة قبل التقارير. (لا زر محكّم رابع في هيرو هذا الـflow أصلًا — لم يُخترع.) |
| `src/app/superiority/superiority-application-details/superiority-application-details.component.css` | صيغة (ج) للـprimary. |
| `src/app/superiority-human/superiority-human-application-details/human-superiority-application-details.component.html` | نقل زر الحالة + المحكّم الرابع outline. |
| `src/app/superiority-human/superiority-human-application-details/human-superiority-application-details.component.css` | صيغة (ج) للـprimary. |
| `src/app/encouraging-human/encouraging-human-application-details/encouraging-human-application-details.component.html` | نقل زر الحالة قبل التقارير (المحكّم الرابع كان outline أصلًا). |
| `src/app/encouraging-human/encouraging-human-application-details/encouraging-human-application-details.component.css` | صيغة (ج) للـprimary. |
| `src/app/encouraging/encouraging-application-details/encouraging-application-details.component.html` | **إعادة تجميع كاملة للهيرو:** استبدال `.hd-action-groups` المعنونة بـ`.hd-actions__main`/`__rail` المسطحتين بنفس ترتيب/شروط كل زر قائم (تقييم/بدء/إنهاء تحكيم ← تغيير حالة primary ← إنشاء/عرض تقرير ← إدارة محكّمين ← رابع outline ← تعديل أخيرًا؛ والـrail: فاصل شرطي ← رجوع ← تحديث ← حذف (draft فقط، كما كان)). |
| `src/app/encouraging/encouraging-application-details/encouraging-application-details.component.css` | حذف كتل `.hd-action-group(s)`، إضافة ستايلات main/rail/divider وأزرار الهيرو (primary (ج)، ثانوي، حذف أحمر) مع التفاف الـrail على ‏900px وتمرير محلي على ‏720px. |
| `src/app/scientific-publishing/application-details/application-details.component.html` | **إعادة تجميع الهيرو:** زر الرجوع نُقل إلى الـrail؛ «تغيير الحالة» أول الـmain وبكلاس primary (ج) بنفس شرطه؛ ثم عرض التقرير ← رفع التقرير الموقّع ← PDF ← المحكّمون ← «تعديل البيانات» أخيرًا بشرط كلاس ديناميكي (primary فقط لو «تغيير الحالة» غير مرئي — من غير فرض primary ومن غير اختراع زر تقييم غير موجود في هذا الهيدر). الـrail: فاصل شرطي ← رجوع ← (فاصل + حذف أحمر بشرطه الحالي). لا زر تحديث في هذا الـflow فلم يُضف. |
| `src/app/scientific-publishing/application-details/application-details.component.css` | ستايلات `.app-details .hd-actions/__main/__rail/__divider` مقيدة النطاق مع قواعد ‏900px/640px. (وفي هذا التشغيل أُزيلت مسافة زائدة في سطر خالٍ ظهرت في `git diff --check`.) |
| `src/app/shared/styles/award-details-dossier.css` | قاعدة `.hd-btn--primary` في `.hd-hero--dossier` (كانت الفائزة فعليًا لكونها لاحقة وأعلى خصوصية) حُوِّلت لصيغة (ج) + hover. **إصلاح في هذا التشغيل:** إزالة backtick زائد قبل القاعدة كان يكسرها ويُظهر تحذير `css-syntax-error` في البناء. |

### §5 الفورم والتحكيم (توكنز فقط — لا حقول/validation/حسابات)

| المسار | اللي اتغير فيه |
|---|---|
| `src/app/appreciation/appreciation-application-form/appreciation-application-form.component.css` | زر الإرسال/الحفظ الأساسي صيغة (ج)؛ focus-visible ذهبي. الحقول والقيم والـuploads والـrequired كما هي. |
| `src/app/appreciation-human/appreciation-human-application-form/appreciation-human-application-form.component.css` | نفس التعديلين. |
| `src/app/superiority/superiority-application-form/superiority-application-form.component.css` | نفس التعديلين. |
| `src/app/superiority-human/superiority-human-application-form/human-superiority-application-form.component.css` | نفس التعديلين. |
| `src/app/encouraging/encouraging-application-form/encouraging-application-form.component.css` | نفس التعديلين. |
| `src/app/encouraging-human/encouraging-human-application-form/encouraging-human-application-form.component.css` | نفس التعديلين. |
| `src/app/appreciation/appreciation-evaluation/appreciation-evaluation.component.css` | زر حفظ/إنهاء التقييم (ج)؛ focus ذهبي. الدرجات والتعليقات والمرفقات والإجمالي وشروط submit/finish والـread-only كما هي. |
| `src/app/appreciation-human/appreciation-human-evaluation/appreciation-human-evaluation.component.css` | نفس التعديلين. |
| `src/app/superiority/superiority-evaluation/superiority-evaluation.component.css` | نفس التعديلين. |
| `src/app/superiority-human/superiority-human-evaluation/human-superiority-evaluation.component.css` | نفس التعديلين. |
| `src/app/encouraging/encouraging-evaluation/encouraging-evaluation.component.css` | نفس التعديلين. |
| `src/app/encouraging-human/encouraging-human-evaluation/encouraging-human-evaluation.component.css` | نفس التعديلين. |

## بنود كانت متنفذة أصلًا أو اتخطّت وليه

**كانت متنفذة أصلًا (احتُفظ بها وطُوبقت، لم تُعد):**

- توكنز §1 الأساسية وصيغة (ج) في الجلوبال، الـsidebar، pagination/stepper، لوحات الدخول الثلاث (ما عدا شريط مراحل الاستعادة — أُضيف في هذا التشغيل)، هيروز الداشبوردات الأربعة بأزرارها الأساسية، وبنية `.hd-actions__main/__rail` في تفاصيل appreciation وappreciation-human وsuperiority وsuperiority-human وencouraging-human (عُدِّل فيها ترتيب زر الحالة وكلاس الرابع والـprimary فقط).
- فورم النشر العلمي (`scientific-publishing/scientific-publishing/`) و`shared/ui/award-form/`: مطابقان أصلًا للتوكنز والـ`.btn-primary` الجلوبال — بلا تعديل.
- هيرو النشر العلمي للمحكّم: مطابق أصلًا (جلوبال) — عُدِّل فيه ستايل الإحصائيات/الأزرار المحلي فقط.
- في صفحات الإدارة: أعمدة إجراءات الجداول كانت أصلًا آخر عنصر في الـDOM في الجداول الأربعة، وفلاتر/بحث/ترقيم كل الصفحات كما هي.
- «إدارة التقارير»: لا وجود لها في أي هيرو/هيدر في النطاق كله (الموجود فقط: عنصر الـsidebar، عنوان صفحة التقارير نفسها، ورابط كارت في داشبورد الأدمن — وكلها خارج الهيدر ومسموحة صراحةً). أزرار تقارير الطلب (إنشاء/عرض) بقيت حسب شروط كل دور.

**اتخطّت/لم تُنفَّذ وليه:**

- `judge/assigned-applications/`: لا ملف CSS له أصلًا (موزِّع لصفحتي محكّم مشمولتين)؛ إنشاء stylesheet يحتاج تغيير TS خارج نطاق هذا البند.
- تحويل قوايم الطلبات إلى جداول `<table>`: لا توجد جداول في أي قائمة؛ النمط القائم كروت وبلوك الإجراءات آخر عنصر في كل كارت (تحقق آلي في القوالب الـ21). التحويل كان سيتطلب إعادة كتابة شاملة مخالفة لقيود الحفاظ على الـbindings والكلاسات — وُحِّد الشكل بدل البنية.
- هيروز الإدارة: أُبقيت صفًا واحدًا قائمًا (أفاتار ← نص ← أكشنز بلفّ) ولم تُبنَactions-row منفصلة — تغيير الشكل إلى (ج) كان هو المطلوب، وإعادة الهيكلة كانت ستخاطر بالـtooltips/التخطيط الحالي من غير مكسب وظيفي.
- لا إحصائيات جديدة في categories/prizes/college (لا توجد أصلًا؛ أعدادها المضمنة في سطر الهيرو بقيت) — التزامًا بـ«القيم الموجودة أصلًا فقط».
- شاشات تعيين المحكّمين داخل التفاصيل/التقييم: طُوبق شكل الحقول/الصفوف/المودالات/الـCTA فقط؛ لم تتغير فلاتر أو أدوار أو أعداد أو شروط تعيين أو المحكّم الرابع.
- قواعد قديمة لم تُمس: صفحة 404، الـaudit log، سماح الأدمن بتعديل الطلب، حساب الدرجات وحالات التحكيم.

## توصيلات TypeScript (ملخص منفصل عن شغل التصميم)

| التغيير | عنصر الواجهة اللي محتاجه | مصدر الداتا/الخدمة | اللي بقى يشتغل بسببه |
|---|---|---|---|
| `rememberMe` control + تمريره لاحتياريًا لاحقًا في `sign-in.component.ts` (default ‏false) | Checkbox «تذكرني» في صفحة الدخول | اختيار المستخدم المحلي فقط | قيمة الاختيار تصل لخدمة المصادقة من دون أن تظهر في جسم الـHTTP (الـbody ‏`{email,password}` كما هو) |
| `AuthService.login(..., rememberMe)` + `setAuthData/getStoredPair/clearAuthData/updateStoredUser` في `auth.service.ts` | استمرارية جلسة تسجيل الدخول بعد إعادة الفتح/التبويب، والخروج، وتحديث بيانات المستخدم | رد `login` الحالي (`token`+`user`) وفحص `exp` الحالي | مختار ← الزوج في localStorage؛ غير مختار ← sessionStorage (جلسة تبويب)؛ مسح الزوج المقابل عند التبديل؛ قراءة الزوج من نفس الوسيلة (session أولًا)؛ دعم جلسات localStorage القديمة؛ logout/انتهاء يمسح الاتنين؛ تحديثات `updateUser` تبقى في نفس وسيلة الجلسة |
| `primaryQuickAction` getter في `applicant-dashboard.component.ts` | زر (ج) هيرو «إنشاء طلب جديد» في داشبورد المتقدم | `quickActions` المبنية أصلًا في المكوّن (نفس الـroute/label/الشرط) | نفس الإجراء الحقيقي يظهر مرة واحدة كأساسي في الهيرو بدل تلوينه ذهبيًا داخل الإجراءات السريعة (أُزيل التكرار)، من غير routes/handlers جديدة |

خلاف ذلك لا تغيير TS في هذا التشغيل: كل §4 و§5 (قوايم/تفاصيل/فورم/تحكيم) كان HTML/CSS فقط.

## أوامر الفحص ونتايجها الحقيقية

| الأمر | النتيجة |
|---|---|
| `git diff --check` | المرة الأولى: exit ‏2 (مسافة زائدة في `scientific-publishing/application-details/application-details.component.html:32`) — أُصلحت. المرة الأخيرة: **exit ‏0** (باستثناء تحذيرات LF→CRLF المعتادة من git على ويندوز، وهي ليست أخطاء فحص). |
| `npm run build` (البناء العادي، من غير تغيير config أو budgets) | **exit ‏0**. البناء الأول كشف تحذير `css-syntax-error` في `award-details-dossier.css:356` (backtick زائد) — أُصلح، وأعيد البناء: **exit ‏0** ومن غير تحذير الـcss-syntax. التحذير الوحيد المتبقي: تجاوز الـinitial bundle للـbudget ‏(5.50MB، الحالي 6.67MB) — تحذير سابق على هذا التغيير، ولم يُمسّ الـconfig تنفيذًا للتعليمات. |
| سمومك حيّ على البيئة الشغالة (فرونت 4200 + باك 3000 كانا يعملان) | فُتح الدخول فحوّلت الجلسة الحالية الموجودة في المتصفح إلى داشبورد المحكّم (جلسة localStorage قديمة صالحة — مقروءة كما هو متوقع من مسار دعم الجلسات القديمة). على داشبورد المحكّم: الـhero primary واحد فقط («الطلبات المسندة إليّ»)، بلا «إدارة التقارير» في الهيدر، وبلا overflow أفقي. بعد refresh بقيت الجلسة والداشبورد (استمرارية الجلسة عند إعادة التحميل مُتحقق منها). التنقل لصفحة طلبات المحكّم (Appreciation) من زر الهيرو: بلا overflow وبلا «إدارة التقارير» وبلا primary وهمي في الهيرو. console: صفر أخطاء. |
| بحث شامل عن «إدارة التقارير» في `src` | 3 نتائج فقط، كلها خارج الهيدرز (sidebar، عنوان صفحة التقارير، كارت داشبورد الأدمن) — مطابق للقرارات. |
| بحث `saved_email`/`remember_me` في `src` | صفر نتائج (المسار القديم أُزيل بالكامل). |

**اللي ما اتفحصش (بصراحة):**

- حالتا «تذكرني» بتسجيل دخول جديد (local بعد إعادة فتح عادية، وsession بعد إغلاق التبويب) و`logout` وتحديث بيانات المستخدم بحساب حقيقي: **لم تُنفَّذ حيًا** — التعليمات تمنع استخدام بيانات دخول حقيقية، وجلسة المتصفح الحالية جلسة مستخدم قائمة لم يُسمح بتسجيل الخروج منها أو استبدالها. المُتحقق حيًا: دعم الجلسة القديمة + الاستمرار بعد refresh. بقية السلوك مُتحقق منه كوديًا في `auth.service.ts`.
- عينتا العرض 1440 و390: **لم تُنفَّذا بهذين المقاسين الدقيقين** (أداة المتصفح لا توفر تغيير مقاس الـviewport، والعرض الفعلي كان 992px). المُتحقق حيًا عند 992: لا overflow، CTA واحد، لا «إدارة التقارير» في الهيدر. قواعد الضيق (rail يلتف تحت، تمرير محلي) كُتبت في CSS لكن لم تُشاهَد بصريًا عند 390.
- صفحات الإدارة وصف تفاصيل بحسابات أدمن/مشرف، وداشبوردات الأدمن/المشرف/المتقدم حيًا: لم تُفتح (لا حسابات مصرح بها) — مُتحقق منها بالبناء ومراجعة الكود والبحث فقط.
- لم يُطبع أي token أو بيانات دخول في هذا التقرير أو في التقرير السابق، ولم تُستخدم أي بيانات حقيقية.

## اختلافات ومخاطر باقية

- **Layout هيروز الإدارة:** بقيت صفًا واحدًا بلفّ (لم تُفصل أكشنز الهيرو في سطر ثانٍ) — لو كان المطلوب سطر أكشنز مستقلًا بنيويًا فهذا اختلاف مقصود موثّق أعلاه، والشكل البصري (primary يمينًا بصيغة ج) متحقق.
- **قوايم الطلبات كروت لا جداول:** النمط القائم كروت، وبلوك الإجراءات آخر DOM فيها (يسار في RTL)؛ لو كان المطلوب جدولًا صفوفًا حرفيًا فهذا انحراف موثّق سببه قيود الحفاظ على البنية/الكلاسات.
- **ودائع CSS قديمة:** بقيت في `award-details-dossier.css` قواعد `.hd-action-group` الميتة (غير ضارة، ليست من هذا التغيير) و`package-lock.json` المعدَّل من قبل هذا التشغيل — لم يُمسّا.
- **حجم الـbundle:** تجاوز الـbudget سابق أصلًا؛ هذا التحديث CSS-heavy ولم يضف اعتماديات، لكنه لم يعالج الحجم (خارج النطاق وممنوع تغيير الـbudgets).
- لا مخاطر معروفة على الـbackend أو العقود أو الصلاحيات: لم يُمسّ أيٌّ منها، والبناء ناجح، والتغييرات الـTS الثلاثة الموثقة أعلاه فقط.

---

## ملحق تنفيذي لاحق — §3 اختيار الجائزة/القطاع + §4 الصفحة الشخصية + §8 الاستثناءات

> هذا الملحق يغطي تشغيلاً لاحقًا على نفس الـworktree. شغل التشغيل السابق (§1–§2 والداشبوردات والإدارة والقوايم في الأقسام أعلاه) احتُفظ به كما هو وطُوبق مع القرارات النهائية. لم يُعمل commit/push، ولم يُمس backend أو routes أو guards/interceptors أو payloads قائمة.

### §3 — اختيار الجائزة والقطاع + الـshell

| المسار | اللي اتغير |
|---|---|
| `src/app/app.component.ts` | نقل `'/select-prize'` من `blankRoutes` إلى `noSidebarRoutes` — النافبار يظهر والشريط الجانبي مخفي، بلا تغيير في `isLoggedIn`/الـguards. |
| `src/app/app.component.html` | `[class.no-rail]="!showSidebar"` و`[showBrand]="!showSidebar"` على `app-nav-bar`. |
| `src/app/components/nav-bar/nav-bar.component.ts` | Input جديد `showBrand` (default false). |
| `src/app/components/nav-bar/nav-bar.component.html` | بلوك براند (لوجو `assets/icons/icon-96x96.png` + «نظام الجوائز»/«جامعه قنا») بـ`*ngIf="showBrand"` في بداية النافبار؛ التحية والأزرار كما هي. |
| `src/app/components/nav-bar/nav-bar.component.css` | `:host(.no-rail) .nav-bar{padding-inline-start:24px}` (14px تحت 768، 12px تحت 480)؛ وصف البراند يختفي تحت 768 وكلامه كله تحت 480 مع لوجو 34px؛ focus ذهبي لأزرار النافبار. |
| `src/app/components/select-prize/select-prize.component.html` | هيرو §1: ميدالية ذهبية يمين، «الجوائز الجامعية» + خط ذهبي 4px، «نظام إدارة الجوائز الجامعية»، وبيل العدد الحقيقي في الطرف المقابل. عنوان قسم «أنظمة الجوائز». حذف chip «متاح الآن» من الكروت، وإضافة سطر «للحصول على » + `prize.title` نفسه لكل كارت. الـhandler والتنقل كما هما (النشر العلمي للداشبورد، الباقي للقطاع). |
| `src/app/components/select-prize/select-prize.component.css` | كتلة نهائية: hero navy بتدرج التوكنز ونقاط 22px ودوائر عند `inset-inline-end:-90px; inset-block-start:-130px`؛ شبكة 4/2/1 عند 1000/590؛ كروت `min-block-size:316px` (232px تحت 590) radius 20 وظل طبقتين وشريط 4px؛ ميدالية 64px/radius 19 بتدرج `#F8EAC7→#E3B44B` (49px/radius 14 تحت 590)؛ اسم 20px/800؛ سطر «للحصول على» 13px `#475569`؛ CTA عرض الكارت 48px (46px موبايل) navy بحد gold inset 1.5px، hover `#1B2F5C`، focus ring ذهبي 3px. |
| `src/app/components/select-sector/select-sector.component.html` | هيرو: breadcrumb «الجوائز › القطاعات» (الجوائز لينك للراوت الموجود، القطاعات `aria-current`)، ميدالية ذهبية، «القطاعات»، «الجائزة المختارة: {{prizeTitle}}». عنوان قسم «القطاعات الأكاديمية» بدل «اختر القطاع». حذف رقم الكارت والهينت السفلي. كل كارت: ميدالية + الاسم + سطر «للحصول على » + الاسم + الوصف الحقيقي من الكود، وCTA «الدخول للقطاع» بنفس مواصفات زر الجوائز؛ الكارت كله هو الـcontrol القابل للضغط كما كان. |
| `src/app/components/select-sector/select-sector.component.css` | كتلة نهائية بنفس نظام الجوائز: عمودان (واحد تحت 650px)، hero navy + breadcrumb، ميدالية ذهبية، CTA (ج) بعرض الكارت. |

### §4 — الصفحة الشخصية

الحقول والـpayload والسلوك كانوا مطابقين أصلًا (الاسم القابل للتعديل، البريد للعرض للمتقدم مع القفل، الأكاديمية للمتقدم/المحكّم مع تفريغ الكلية/القسم عند تغيير الجامعة، الهاتف/الرقم القومي، كلمة المرور في وضع التعديل فقط بلا حقل قطاع) — لم يُمس أيٌّ منها. التعديل البصري فقط:

| المسار | اللي اتغير |
|---|---|
| `src/app/shared/profiles/profiles.component.html` | نقل زر «تعديل البيانات» من الكوفر إلى صف الهوية تحت الكوفر في الطرف المقابل للاسم (نفس `*ngIf="!isEditing"` والـhandler)؛ «وضع التعديل» في هيدر الكارت كما كان. |
| `src/app/shared/profiles/profiles.component.css` | كتلة نهائية: كوفر navy التوكنز مع الحلقات عند `-90px/-130px`، أفاتار 92px بحد أبيض متداخل مع الكوفر، الاسم 24px بخط ذهبي 4px، الزر ذهبي `#F2D27E→#E3B44B` بنص `#3B2A05` ‏800/15px وارتفاع 50px وradius 14px (عرض الكارت كامل تحت الاسم والشرائح على الموبايل)، كروت radius 20 وظل التوكن، حقول radius 14 مع focus ذهبي، حفظ أساسي (ج) وdisabled محايد. |

### §8 — تعديلات استثنائية (الخمس شاشات)

مشترك: الفلترة **client-side على الصفوف المحمّلة** بلا params جديدة (التحميلات القائمة `limit:100/200` وهي params موجودة في العقود أصلًا). شريط فلاتر واحد: بحث `flex:1 1 220px` (حد أدنى 190px)، فاصل، «كل الجوائز»، «كل القطاعات»، فلتر الحالة، فلاتر الشاشة، «مسح الفلاتر» (`btn-soft`)؛ كل select ‏`flex:0 0 150px`، gap 10px، ويلف على الموبايل صفًا لكل فلتر. تحته سطر التاريخ («التاريخ» + من/إلى + بريسيتس + هينت) وسطر «المدى المطبّق من … إلى …» يمين و«الصفوف المعروضة n من m» شمال — الرقمان من داتا الجدول المحمّلة نفسها. المدى الافتراضي: `01/11/2026→30/11/2026` («هذا الشهر») للأهلية والتحكيم والملاحظات وتفاصيل التحكيم (السجل)، و`01/10/2026→30/11/2026` («آخر شهرين») للطلبات. البريسيتس مثبتة على مرساة 30/11/2026 حتى لا ينزلق المدى الافتراضي مع تاريخ اليوم ويُستبعد صفوف حقيقية. RTL: كل قيمة مركبة داخل `.ltr-num` (`direction:ltr;unicode-bidi:isolate;tabular-nums`)، السقف رقم صريح، أيقونات الأزرار 15px بـ`flex:0 0 15px` و`stroke:currentColor`. تحت 900px الجداول كروت بعنوان من `data-l` لكل خلية. الهيدر الموحّد لكل شاشة (أفاتار ذهبي + h1 بخط ذهبي 4px + سطر معلومات، والأساسي يمين)، ورأس سيكشن موحّد (رقم 01/02/03 في مربع ذهبي، eyebrow ذهبي 12px، عنوان 18px/800، العدد و«آخر …» في الطرف)، وعمود الإجراءات آخر عنصر في الـDOM (أقصى الشمال في RTL).

| المسار | اللي اتغير |
|---|---|
| `src/styles/design-system.css` | قسم (12) أدوات RTL (`.ltr-num`) وأيقونات 15px؛ وقسم (13) **كتلة موحّدة واحدة** لشاشات الاستثناءات (هيدرز، زر (ج)، شريط الفلاتر الموحّد، سطر التاريخ، سطر المدى، رؤوس الأقسام، كروت الإحصائيات، chips/أفاتار/بلوك المحرّر، موبايل `data-l`) ببادئات صفحات الاستثناءات بدل نسخ الكتلة في ملفات المكونات (توفير حجم البندل — انظر الفحص). |
| `src/app/core/utils/date-input.ts` | Helpers مشتركة: ثوابت المدى الافتراضي، `formatDdMmYyyy`، `dateInRange`، `rangeForPreset` (7d/30d/month/2m). |
| `src/app/core/services/exceptions.service.ts` | توسيع نوع جسم `updateEvaluation` بحقل اختياري `statusOfJudgment` فقط (الباك الحالي يقبله)؛ لا تغيير في أي endpoint أو payload قائم. |
| `src/app/core/models/exceptions.ts` | حقول اختيارية `notesCount`/`updatedAt` في قائمة/تفاصيل التحكيم (يرجعها الباك الحالي). |
| `exceptions-landing.component.{html,css}` | أربع كروت متساوية الارتفاع (4/2/1 عند 1360/760) بلون مميّز لكل كارت (شريط علوي 4px + أيقونة وزر من نفس اللون): ذهبي لقيود التقديم، كحلي لدرجات التحكيم، بنفسجي للملاحظات، مخضرّ لسجل الطلبات. مسميات موحّدة مع الشاشات الداخلية: «تقييد التقديم»، «درجات التحكيم وحالة التحكيم»، «ملاحظات الطلبات والتحكيم»، «سجل تعديلات الطلبات»، وعدّاد مسمّى من `/counts` بالإجماليات الكلية لكل الأنواع (قيود مسجّلة/تحكيمات/ملاحظات مسجّلة/طلبات؛ «—» أثناء التحميل بدل 0)، وارتفاع محجوز للعنوان (سطرين) والوصف (3 أسطر) والـchips (صفّان) لمحاذاة موحّدة، وزر بعرض الكارت يقول وجهته («إدارة قيود التقديم»، «مراجعة التحكيمات»، «عرض الملاحظات»، «عرض سجلّ التعديلات») بدل «فتح القائمة» العام. |
| `exception-locks.component.ts` | فلترة client-side (بحث/جائزة/قطاع/**حالة معدّلة إداريًا/بدون تعديل**/مدى بتاريخ الإنشاء أو آخر تعديل)؛ إحصائيات من `/counts` + عدّ من الصفوف (معدّلة = `updatedBy≠createdBy` أو `updatedAt>createdAt`)؛ `releaseYearOptions` ‏2024–2032 (+ القيمة الحالية لو خارج النطاق)؛ بحث متقدم محلي؛ `releaseBeforeStart` guard؛ الحفظ يبني `openedEarlyFrom` = أول يناير من سنة الإفراج؛ سبب التعديل إلزامي في الفورم؛ «السجل» لكل صف يفلتر سجل القسم على قفل الصف ويمرر إليه. |
| `exception-locks.component.html/.css` | زر «إضافة متقدم» أساسي (ج) في الهيرو. كروت إحصائيات (إجمالي/معدّلة/بدون تعديل) منفصلة. جدول ستة أعمدة: المتقدم (أفاتار بحلقة ذهبية + اسم + بريد + chips الجائزة/القطاع)، سنة البداية (قراءة)، سنة الإفراج (رقم `tabular-nums` بلا أي تعليق)، عدّلها (بلوك كريمي `#FDF8EC` بحد ذهبي 3px: الاسم + «الدور · التاريخ»)، السبب (آخر سبب مسجل في سجل القفل من الداتا الحقيقية، وإلا «—»)، الإجراءات («تعديل» + «السجل» فقط). **حُذف زرار الحذف ومودال تأكيد الحذف من الواجهة** (`deleteLock` في الخدمة بلا استدعاء من الواجهة). مودال الإضافة: بحث في المتقدم (اسم/بريد) + selects المتقدم/الجائزة/القطاع (القطاع مفلتر بالجائزة) + سنة البداية + سنة الإفراج select بسطر «يُفتح التقديم في أول يناير من السنة المختارة» + «سبب التعديل *» و«إضافة القفل». مودال التعديل: هيدر بالاسم والـchips وسطر «سنة الإفراج الحالية · يُفتح في 1 يناير»، ثم «سنة الإفراج *» select ‏2024–2032 بسطر «السنة هي التي تحدد الفتح: يُفتح التقديم في أول يناير من السنة المختارة»، ثم selects المتقدم/الجائزة/القطاع، «سبب التعديل *»، «حفظ التعديل» + «إلغاء». التحقق: سنة الإفراج ≥ سنة البداية، والسبب إلزامي. |
| `exception-evaluations.component.ts/.html/.css` | فلترة client-side (بحث/جائزة/قطاع/حالة تحكيم/مدى بتاريخ التحكيم) وهينت «يُفلتر بتاريخ التحكيم». سيكشنان «أنهى التحكيم» و«بدأ التحكيم أو لم يبدأ» بعنوان وعدد و«آخر تعديل». جدول سبعة أعمدة بدءًا من المتقدم (أفاتار + اسم + بريد + chips الجائزة/القطاع/الكود) ثم المحكم (الاسم + الدور + مؤشر ملاحظة: أيقونة + العدد من `notesCount` الباك، يفتح نص الملاحظات من `getNotes` الموجود داخل الخلية — بلا مودال)، الدرجة النهائية، تفصيل الدرجات (chips الجائزة/القطاع الحقيقية؛ التفصيل الرقمي الكامل في شاشة التفاصيل لأن قائمة الباك لا ترجع بنودًا)، حالة التحكيم، حالة الحكم (`statusOfJudgment`)، الإجراءات. الصف clickable كما كان. Checkbox «متوسط الطلب» يظهر عمودًا بمتوسط درجات نفس الطلب (عرض فقط، باستبعاد «مرفوض»/«مستبدل») وسطر ليجند: «سلم الدرجات: 100 = 40 + 40 + 20 — التحكيمات المرفوضة والمستبدلة لا تدخل في متوسط الطلب». سجل التحكيمات أسفل بالجدول المشترك والاسترجاع. |
| `exception-evaluation-detail.component.ts/.html/.css` | هيدر بالرجوع والاسم والكود والدرجة النهائية + «بطاقة التحكيم» بأربع حقائق (المحكم؛ حالة التحكيم + «قفل المحكم <تاريخ» من `lockedByJudgeAt`؛ حالة الحكم + «داخل في متوسط الطلب»/«غير داخل…» حسب قيمتي الاستبعاد؛ تاريخ التحكيم + «آخر تعديل»). كارت «حالة التحكيم والحكم»: قائمة التحكيم القائمة + **قائمة حالة الحكم** (`قيد المراجعة/مقبول/مرفوض/مستبدل` — تُحفظ عبر `statusOfJudgment` في نفس نداء الحفظ الحالي) + «سبب التعديل (اختياري)» + تنبيه الإرجاع بنصه. مجموعات البنود (01/02/03) برأس فيه الإجمالي `<total> / <tmax>` معزول الاتجاه، والسقف رقمًا صريحًا، وحقل `step=0.5` و`max` من الداتا كما كانا، وفوتر لكل مجموعة: الإجمالي + `<pct>% من السقف` + شريط نسبة. كارت الدرجة النهائية: `<total> / 100` معزول + تفصيل المجموعات + سطر أن الدرجة تُحسب في الخادم (المعاينة الحالية باقية موسومة كمعاينة، وقيمة الحفظ من رد الخادم كما كانت) + «حفظ التعديلات» و«إرجاع للتحكيم». سجل التعديلات بفلاتر بحث + مدى تاريخ وسطر «البنود المعروضة n من m» وزر «فتح السجل الكامل» يوسّع العرض الأولي (5 بنود) لباقي السجل المحمّل — من غير راوت جديد. |
| `exception-notes.component.ts/.html` | فلاتر client-side: بحث + جائزة + قطاع + «كل حالات الظهور» + «كل الأنواع» + «كل حالات الإشعار» + مدى بتاريخ الملاحظة وهينته. سيكشنان «ملاحظات المحكمين» (محكم/تحكيم) و«ملاحظات الطلبات» بسبعة أعمدة (الهدف chip + الاسم/الكود من `targetLabel`، المتقدم من خريطة المتقدمين المحمّلين وإلا «—»، النص، الظهور، الإشعار، أنشأها، التاريخ). «إضافة ملاحظة» هو الزر الأساسي الوحيد تحت الشريط يمينًا ويفتح **مودال** فيه: نوع الهدف radio cards (محكم/تحكيم/طلب)، الهدف من الداتا، النص بعدّاد، سويتشا الظهور (افتراضي true) والإشعار (افتراضي false) وتحت كلٍّ سطر «مين هيشوف إيه» بنصوص القرار. السجل أسفلها (`getRecentHistory('note', 50)`) كما كان. |
| `exception-applications.component.ts/.html/.css` | فلاتر client-side (بحث/جائزة/قطاع/«كل حالات الطلب»/مدى بتاريخ التقديم وهينته «والمدى الحالي يغطي كل الطلبات المعروضة»). سيكشنان «تم تقييمها أو مُنجزة» (`evaluated`/`finished`) و«معلقة أو قيد المراجعة» (الباقي — حتى لا يختفي أي صف من العرض/العدّ). ستة أعمدة: المتقدم، كود الطلب، الجائزة والقطاع، حالة الطلب (ليبل ولون من `APPLICATION_STATUS_LABELS/COLORS`)، تاريخ التقديم، إجراء («السجل» في كل صف؛ والصف clickable كما كان). |
| `exception-application-history.component.ts/.html` | رجوع قائم، والهيدر يعرض اسم المتقدم وكود الطلب من قائمة الطلبات المحمّلة بنفس الخدمة (وإلا سطر المعرّف السابق)، والجدول المشترك بـ`[showRestore]="false"` كما كان. |
| `exception-history-table.component.{html,css}` | أعمدة: من قام بالتعديل، الدور، الوقت، الحقل، قبل ← بعد، السبب، وإجراء شرطي (استرجاع) — مع الحفاظ على `fieldLabel`/`formatValue`/`roleLabel`؛ ليبلا «سنة البداية»/«سنة الإفراج» منفصلان؛ قيم قبل/بعد معزولة الاتجاه؛ تحت 900px كروت بعناوين `data-l`. الاسترجاع في شاشة الأهلية (والتقييم) فقط؛ وصفحة سجل الطلب بـ`showRestore=false`. |

### ملاحظة عقد (باك موجود في الـworktree، لم يُعدَّل من هذا التشغيل)

وُجد في `back-end-jaeza-system` شغل غير مُسلّم متوازٍ أثناء التنفيذ: مدى `from/to` اختياري لبعض قوائم الاستثناءات، و`notesCount` في قائمة/تفاصيل التحكيم، وقبول `statusOfJudgment`/`verdict` في تحديث التحكيم بقيم `قيد المراجعة/مقبول/مرفوض/مستبدل`، و`notifyJudge` في الملاحظات، وكونترولر `listLockCandidates` (منه `GET /locks/candidates` المذكورة في القرار). رُبط الفرونت على ما هو موجود فعليًا في العقد الحالي: `statusOfJudgment` في حفظ التفاصيل، و`notesCount` في مؤشر الملاحظة. لم تُستخدم `from/to` الجديدة (القرار §8: فلترة client-side وبلا params جديدة)، ولم يُستخدم `/locks/candidates` لأن **الراوت `/locks/candidates` غير مسجّل حاليًا في `routes/global/exceptions.js`** (الكونترولر موجود فقط، وإضافة راوت أو تعديل باك خارج حدود هذا الأمر) — فبقيت خيارات المتقدم من الخدمة الموجودة أصلًا `AuthService.getAllUsers` مع بحث محلي بالاسم/البريد. كما أن الباك الحالي لا يرجع `openedEarlyFrom` في الأقفال؛ الحقل يُبنى في الفرونت كما بالقرار ويُرسل في نفس الـpayload السابق ولا أثر سلبي له.

### بنود لم تُنفَّذ كما هي حرفيًا وليه

- **شريط الفلاتر الموحّد في قوائم الجوائز (§7) وصفحات الإدارة (§6):** قوائم الجوائز مربوطة بنطاق جائزة/قطاع ثابت من اختيار الجائزة والقطاع (§3) وبـqueryParams وحالات خاصة بكل flow — إضافة selects جائزة/قطاع فيها كانت ستكون زخرفية بلا داتا، وسطر تاريخ client-side كان سيكسر ترقيم/بحث الخادم القائم. بقيت فلاتر كل قائمة كما هي وظيفيًا مع توحيد الشكل في التشغيل السابق، وطُبّق الشريط الموحّد كاملًا (بحث + جوائز + قطاعات + حالة + مدى تاريخ شغالين معًا) على شاشات الاستثناءات موضوع §8/§9. صفحات الإدارة الخمس احتفظت بفلاترها/بحثها/ترقيمها القائمة بلا selects وهمية.
- **«فتح السجل الكامل» في تفاصيل التحكيم:** لا يوجد راوت سجل كامل منفصل في موديول الاستثناءات؛ نُفّذ كتوسيع فعلي لبنود السجل المحمّلة (5 بنود أولًا ثم الكل) بدل راوت/لينك وهمي.
- **عمود «المتقدم» في ملاحظات الطلبات وسجل الطلب:** `serializeNote` يرجع معرّف المتقدم فقط؛ يُعرض الاسم من خريطة القوائم المحمّلة عند توفره وإلا «—». واسم/كود الطلب في صفحة السجل من قائمة الطلبات المحمّلة (`limit:200`) عند وجود الصف فيها وإلا سطر المعرّف السابق.
- **عمود «تفصيل الدرجات» في قائمة التحكيمات:** قائمة الباك لا ترجع بنود الدرجات؛ يعرض العمود chips الجائزة/القطاع/الكود الحقيقية، والتفصيل الرقمي الكامل في شاشة التفاصيل. لم يُخترع أي رقم.
- **`judge/assigned-applications`:** لا stylesheet له أصلًا (موزّع لصفحتي محكّم مشمولتين سابقًا) — بلا تغيير.

### توصيلات TypeScript في هذا التشغيل (ملخص)

| التغيير | عنصر الواجهة | مصدر الداتا/الخدمة | النتيجة |
|---|---|---|---|
| فلترة client-side + مدى تاريخ + تجميع سيكشنز في `exception-locks/evaluations/notes/applications` | شريط الفلاتر الموحّد وسطر المدى في الخمس شاشات | صفوف التحميل القائمة من `ExceptionsService` (نفس الـendpoints) + قوائم الجوائز/القطاعات من الخدمات الحالية في الملاحظات والطلبات | كل الفلاتر تعمل معًا على نفس الصفوف، و«الصفوف المعروضة» = صفوف الجدول الفعلية، و«مسح الفلاتر» يعيد المدى الافتراضي |
| `statusOfJudgment` في حفظ تفاصيل التحكيم + قائمة حكم | كارت «حالة التحكيم والحكم» | `ExceptionsService.updateEvaluation` الحالي (الباك يقبل الحقل) | حالة الحكم تُحفظ وتظهر في السجل، ومتوسط الطلب يستبعد المرفوض/المستبدل |
| `showBrand`/`no-rail` في الـshell | نافبار صفحتي اختيار الجائزة/القطاع | `showSidebar` الحالي في `AppComponent` | براند ظاهر بدون شريط جانبي فقط، بلا تكرار مع السايدبار في باقي الصفحات |
| `notesCount` + جلب نصوص ملاحظات التحكيم | مؤشر الملاحظة في جدول التحكيمات | `getNotes({targetType:'evaluation'})` الحالي + حقل الباك | العدد يفتح نص الملاحظات داخل الخلية بلا مودال |
| بحث متقدم + سنة إفراج select + اشتقاق `openedEarlyFrom` | مودال القفل | `AuthService.getAllUsers` الحالي + `createLock/updateLock` الحاليان | إضافة/تعديل قفل بسبب إلزامي وسنة إفراج تحدد فتح أول يناير |
| اسم/كود الطلب في صفحة السجل | هيدر سجل الطلب | `getApplications({limit:200})` الحالي | عنوان بالمتقدم والكود عند توفر الصف |

### أوامر الفحص ونتايجها الحقيقية (هذا التشغيل)

| الأمر | النتيجة |
|---|---|
| `git diff --check` | **exit 0** (بلا مخرجات غير تحذيرات LF→CRLF المعتادة على ويندوز). |
| `npm run build` | أول محاولة بعد الإضافات: ترجمة ناجحة لكن **خطأ Budget** (initial ‏6.81MB > حد خطأ 6.75MB) بسبب تكرار كتلة CSS واحدة في 7 ملفات مكونات (~70KB). عولج بتوحيد الكتلة مرة واحدة في `design-system.css` (قسم 13) وحذف النسخ المكررة، فأصبح initial ‏**6.75MB** (تحت حد الخطأ، فوق تحذير 5.50MB السابق أصلًا). إعادة البناء نجحت **exit 0** مع تحذير البندل المعتاد فقط، وبلا تغيير في أي budget. (محاولة وسيطة فشلت مرة واحدة عند جلب خط Google Fonts لعدم اتصال لحظي، ثم نجحت الإعادة.) |
| فحص حي (متصفح، جلسة محكّم قائمة، عرض فعلي 1000px) | داشبورد المحكّم وصفحة اختيار الجائزة فُتحا حيًا: هيرو بلا «إدارة التقارير»، زر أساسي (ج) واحد، النافبار على صفحة الجوائز يعرض البراند («نظام الجوائز/جامعه قنا») بدون شريط جانبي، الكروت الأربع بسطر «للحصول على …» وCTA «الدخول للنظام»، وبلا overflow أفقي. التنقل من كارت لصفحة القطاعات وصل للراوت الصحيح (`/judge/select-sector`) لكن الباك لم يعد يرد على الاتصال (`ERR_CONNECTION_REFUSED` على 3000) فبقيت القطاعات فارغة بأخطاء خادم سابقة على هذا التعديل. |
| شاشات الاستثناءات حيًا على 1440/390 | **لم تُفتح حيًا**: لا توجد في المتصفح جلسة مدير/رئيس لجنة مصرح بها (الجلسة القائمة محكّم — حوّل الـguard شاشة `/admin/exceptions` إلى `/forbidden` كما هو متوقع)، وأداة المتصفح لا توفر تغيير مقاس الـviewport (العرض الفعلي 1000px). قواعد الضيق/الموبايل مكتوبة في CSS (جداول كروت `data-l` تحت 900px، مودال الملاحظة، فلاتر صف لكل فلتر) لكنها لم تُشاهَد بصريًا عند 390. |
| سطر تحقق §9 (من الكود) | في شاشات الأهلية والتحكيم والملاحظات والطلبات: بحث + كل الجوائز + كل القطاعات + فلتر حالة الشاشة + فلاتر خاصة شغالون معًا على نفس الصفوف المحمّلة، والمدى الافتراضي (نوفمبر 2026، وأكتوبر–نوفمبر للطلبات) بيغطي الصفوف المعروضة، و«الصفوف المعروضة» يُحسب من `filtered*.length` الفعلي للجدول نفسه، وزر أساسي واحد لكل شاشة («إضافة متقدم»/«إضافة ملاحظة» حيث يوجد إجراء إضافة، و«تعديل»/«السجل» ثانويان في الصفوف)، وبلا overflow من الكود (جداول بلفّ محلي على الديسكتوب وكروت على الموبايل). شاشة اللاندنج بلا فلاتر بطبيعتها (كروت تنقل)، وتفاصيل التحكيم بفلاتر بحث/تاريخ على سجلها. |

**اللي ما اتفحصش (بصراحة):** فتح شاشات الاستثناءات الخمس بحساب مدير/رئيس لجنة حقيقي (تعديل قفل فعلي، حفظ درجات، إرسال ملاحظة) — لا حسابات مصرح بها في هذه البيئة والباك توقف عن الرد أثناء الفحص. كل التوصيلات مُتحقق منها بالبناء ومراجعة العقود الحالية في الكود والباك (للقراءة فقط). لم يُطبع أي token أو بيانات دخول.
