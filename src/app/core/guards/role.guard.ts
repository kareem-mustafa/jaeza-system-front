import { Injectable } from '@angular/core';
import {
  CanActivate,
  ActivatedRouteSnapshot,
  RouterStateSnapshot,
  Router
} from '@angular/router';
import { AuthService } from '../services/auth.service';
import { NotificationService } from '../services/notification.service';
import { UserRole } from '../models/auth';

@Injectable({ providedIn: 'root' })
export class RoleGuard implements CanActivate {

  constructor(
    private authService: AuthService,
    private router: Router,
    private notificationService: NotificationService
  ) {}

  canActivate(
    route: ActivatedRouteSnapshot,
    state: RouterStateSnapshot
  ): boolean {

    const user = this.authService.getCurrentUser();

    // غير مسجل → يُفترض أن AuthGuard قد تدخل قبل ذلك، من باب الأمان
    if (!user) {
      this.router.navigate(['/sign-in'], {
        queryParams: { returnUrl: state.url }
      });
      return false;
    }

    // الأدوار المسموح لها من الراوت
    const allowedRoles: UserRole[] | undefined =
      route.data?.['roles'];

    // إذا لم تكن هناك أدوار محددة → اسمح
    if (!allowedRoles || allowedRoles.length === 0) {
      return true;
    }

    // المستخدم من الدور المسموح → اسمح
    if (allowedRoles.includes(user.role)) {
      return true;
    }

    // محاولة فتح رابط تعديل الطلب من دور غير مسموح → تفاصيل الطلب مع الرسالة
    const adminEditMessage =
      'تعديل بيانات الطلب غير متاح لحسابك. يمكنك مراجعة الطلب من صفحة التفاصيل.';
    if (route.data?.['adminEditRedirect'] || /\/edit\/?$/.test(state.url)) {
      const detailsUrl = state.url.replace(/\/edit\/?(\?.*)?$/, '$1');
      this.notificationService.showError(adminEditMessage);
      this.router.navigateByUrl(detailsUrl, { state: { flashMessage: adminEditMessage } });
      return false;
    }

    // المستخدم من دور آخر → صفحة 403
    this.router.navigate(['/forbidden']);
    return false;
  }
}
