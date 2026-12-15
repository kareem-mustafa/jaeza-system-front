import { Component, OnInit, OnDestroy, HostListener } from '@angular/core';
import { Router, NavigationEnd } from '@angular/router';
import { filter } from 'rxjs/operators';
import { AuthService } from './core/services/auth.service';
// import { FirebaseMessagingService } from './core/services/firebase-messaging.service'; // Firebase مُعطّل

@Component({
  selector: 'app-root',
  templateUrl: './app.component.html',
  styleUrls: ['./app.component.css']
})
export class AppComponent implements OnInit, OnDestroy {

  showSidebar = false;
  showNavBar  = false;
  isSidebarCollapsed = localStorage.getItem('sidebar_collapsed') === '1';

  /** 🚫 الصفحات التي لا نريدها بشريط جانبي أو شريط معلومات */
  private readonly blankRoutes = [
    // الصفحة التعريفية العامة (تُطابق بمسارها الكامل '/' فقط — انظر updateLayout)
    '/',
    // مركز المساعدة: صفحة عامة بهيدر/فوتر خاصة بها — بلا شريط جانبي أو شريط معلومات
    '/help',
    // Auth
    '/sign-in',
    '/sign-up',
    '/forgot-password',

    // '/applicant/select-sector',
    // '/applicant/select-award',
  ];

  /** 🚫 الصفحات التي لا نريدها بشريط جانبي فقط (مع إبقاء شريط المعلومات) */
  private readonly noSidebarRoutes = [
    '/select-prize',
    '/applicant/select-sector',
    '/admin/select-sector',
    '/supervisor/select-sector',
    '/judge/select-sector',
  ];

  constructor(
    private router: Router,
    private authService: AuthService,
    // private firebaseMessagingService: FirebaseMessagingService
  ) {}

  ngOnInit(): void {

    // تحديد الـ Layout أول ما التطبيق يفتح
    this.updateLayout(this.router.url);

    // تحديث الـ Layout مع كل تنقّل
    this.router.events
      .pipe(filter((e) => e instanceof NavigationEnd))
      .subscribe((event: any) => {
        this.updateLayout(event.urlAfterRedirects || event.url);
      });

    // ✅ إعادة حساب الـ Layout لما حالة الدخول تتغير (login/logout)
    this.authService.isAuthenticated$
      .subscribe(() => {
        this.updateLayout(this.router.url);
      });
  }
  
  enableNotifications(): void {
    // this.firebaseMessagingService.requestPermission(); // Firebase مُعطّل
  }

  ngOnDestroy(): void {}

  onSidebarCollapsedChange(collapsed: boolean): void {
    this.isSidebarCollapsed = collapsed;
  }

  @HostListener('window:resize')
  onResize(): void {
    if (window.innerWidth <= 1024) {
      this.isSidebarCollapsed = false;
    }
  }

  private updateLayout(url: string): void {

    const cleanUrl = url.split('?')[0]; // شيل الـ query params

    // '/' يُطابق فقط عندما يكون المسار هو الجذر نفسه؛ باقي المسارات تبدأ بـ'/'
    // فلا يجوز استخدام startsWith('/') وإلا اختفت القوائم عن كل الصفحات.
    const isBlank = this.blankRoutes.some((r) =>
      r === '/' ? cleanUrl === '/' : cleanUrl.startsWith(r)
    );

    const hideSidebar =
      isBlank || this.noSidebarRoutes.some((r) => cleanUrl.startsWith(r));

    // ✅ اتغيرت من isAuthenticated() إلى isLoggedIn()
    const authed = this.authService.isLoggedIn();

    this.showSidebar = !hideSidebar && authed;
    this.showNavBar  = !isBlank && authed;

    if (hideSidebar) {
      this.isSidebarCollapsed = false;
    }
  }
}


