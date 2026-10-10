import { Injectable } from '@angular/core';
import {
  CanActivate,
  ActivatedRouteSnapshot,
  RouterStateSnapshot,
  Router
} from '@angular/router';
import { AuthService } from '../services/auth.service';
import { UserRole } from '../models/auth';

@Injectable({ providedIn: 'root' })
export class RoleGuard implements CanActivate {

  constructor(
    private authService: AuthService,
    private router: Router
  ) {}

  canActivate(
    route: ActivatedRouteSnapshot,
    state: RouterStateSnapshot
  ): boolean {

    const user = this.authService.getCurrentUser();

    // مش مسجل → AuthGuard المفروض يكون تدخّل قبل كده، بس للأمان
    if (!user) {
      this.router.navigate(['/sign-in'], {
        queryParams: { returnUrl: state.url }
      });
      return false;
    }

    // الأدوار المسموح لها من الراوت
    const allowedRoles: UserRole[] | undefined =
      route.data?.['roles'];

    // لو مفيش roles محددة → اسمح
    if (!allowedRoles || allowedRoles.length === 0) {
      return true;
    }

    // المستخدم من الدور المسموح → اسمح
    if (allowedRoles.includes(user.role)) {
      return true;
    }

    // المستخدم من دور تاني → صفحة 403
    this.router.navigate(['/forbidden']);
    return false;
  }
}
