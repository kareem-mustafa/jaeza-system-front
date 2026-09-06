// core/guards/complete-registration.guard.ts
import { Injectable } from '@angular/core';
import {
  CanActivate,
  CanActivateChild,
  ActivatedRouteSnapshot,
  RouterStateSnapshot,
  UrlTree,
  Router
} from '@angular/router';
import { Observable } from 'rxjs';
import { AuthService } from '../services/auth.service';

@Injectable({
  providedIn: 'root'
})
export class CompleteRegistrationGuard implements CanActivate, CanActivateChild {

  constructor(
    private authService: AuthService,
    private router: Router
  ) {}

  canActivate(
    route: ActivatedRouteSnapshot,
    state: RouterStateSnapshot
  ): Observable<boolean | UrlTree> | Promise<boolean | UrlTree> | boolean | UrlTree {
    return this.checkRegistrationComplete();
  }

  canActivateChild(
    childRoute: ActivatedRouteSnapshot,
    state: RouterStateSnapshot
  ): Observable<boolean | UrlTree> | Promise<boolean | UrlTree> | boolean | UrlTree {
    return this.canActivate(childRoute, state);
  }

  private checkRegistrationComplete(): boolean | UrlTree {
    const user = this.authService.getCurrentUser();

    // إذا كان المستخدم مسجل الدخول ومكمل التسجيل
    if (user && user.isRegistrationComplete) {
      return true;
    }

    // إذا كان هناك userId مؤقت في sessionStorage
    const tempUserId = sessionStorage.getItem('temp_userId');
    if (tempUserId) {
      // السماح بالوصول لإكمال التسجيل
      return true;
    }

    // إذا لم يكمل التسجيل وليس لديه معرف مؤقت
    this.router.navigate(['/signup']);
    return false;
  }
}
