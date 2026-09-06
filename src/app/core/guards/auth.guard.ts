// core/guards/auth.guard.ts
import { Injectable } from '@angular/core';
import {
  CanActivate,
  CanActivateChild,
  CanLoad,
  Route,
  UrlSegment,
  ActivatedRouteSnapshot,
  RouterStateSnapshot,
  UrlTree,
  Router
} from '@angular/router';
import { Observable } from 'rxjs';
import { map, take } from 'rxjs/operators';
import { AuthService } from '../services/auth.service';

@Injectable({
  providedIn: 'root'
})
export class AuthGuard implements CanActivate, CanActivateChild, CanLoad {

  constructor(
    private authService: AuthService,
    private router: Router
  ) {}

  /**
   * منع الوصول إلى المسارات المحمية إذا لم يكن المستخدم مسجل الدخول
   */
  canActivate(
    route: ActivatedRouteSnapshot,
    state: RouterStateSnapshot
  ): Observable<boolean | UrlTree> | Promise<boolean | UrlTree> | boolean | UrlTree {
    return this.checkAuth(state.url);
  }

  /**
   * حماية المسارات الفرعية
   */
  canActivateChild(
    childRoute: ActivatedRouteSnapshot,
    state: RouterStateSnapshot
  ): Observable<boolean | UrlTree> | Promise<boolean | UrlTree> | boolean | UrlTree {
    return this.canActivate(childRoute, state);
  }

  /**
   * منع تحميل الموديولات إذا لم يكن المستخدم مسجل الدخول
   */
  canLoad(
    route: Route,
    segments: UrlSegment[]
  ): Observable<boolean | UrlTree> | Promise<boolean | UrlTree> | boolean | UrlTree {
    return this.checkAuth(route.path || '/');
  }

  /**
   * التحقق من حالة المصادقة
   */
  private checkAuth(url: string): Observable<boolean | UrlTree> | boolean | UrlTree {
    // استخدام observable للمصادقة
    return this.authService.isAuthenticated$.pipe(
      take(1),
      map(isAuthenticated => {
        if (isAuthenticated) {
          return true;
        }

        // تخزين عنوان URL المحاول للرجوع إليه بعد تسجيل الدخول
        this.router.navigate(['/signin'], { queryParams: { returnUrl: url } });
        return false;
      })
    );
  }
}
