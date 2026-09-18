import { Injectable } from '@angular/core';
import {
  CanActivate,
  ActivatedRouteSnapshot,
  RouterStateSnapshot,
  Router
} from '@angular/router';
import { AuthService } from '../services/auth.service';

@Injectable({ providedIn: 'root' })
export class AuthGuard implements CanActivate {

  constructor(
    private authService: AuthService,
    private router: Router
  ) {}

  canActivate(
    route: ActivatedRouteSnapshot,
    state: RouterStateSnapshot
  ): boolean {

    // ✅ اتغيرت من isAuthenticated() إلى isLoggedIn()
    if (this.authService.isLoggedIn()) {
      return true;
    }

    // غير مسجل → روح sign-in مع الاحتفاظ بالمسار المطلوب
    this.router.navigate(['/sign-in'], {
      queryParams: { returnUrl: state.url }
    });
    return false;
  }
}
