// core/guards/role.guard.ts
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
  Router,
  CanMatch
} from '@angular/router';
import { Observable } from 'rxjs';
import { map, take } from 'rxjs/operators';
import { AuthService } from '../services/auth.service';

@Injectable({
  providedIn: 'root'
})
export class RoleGuard implements CanActivate, CanActivateChild, CanLoad, CanMatch {

  constructor(
    private authService: AuthService,
    private router: Router
  ) {}

  canActivate(
    route: ActivatedRouteSnapshot,
    state: RouterStateSnapshot
  ): Observable<boolean | UrlTree> | Promise<boolean | UrlTree> | boolean | UrlTree {
    const allowedRoles = route.data['roles'] as string[];
    return this.checkRole(allowedRoles);
  }

  canActivateChild(
    childRoute: ActivatedRouteSnapshot,
    state: RouterStateSnapshot
  ): Observable<boolean | UrlTree> | Promise<boolean | UrlTree> | boolean | UrlTree {
    const allowedRoles = childRoute.data['roles'] as string[];
    return this.checkRole(allowedRoles);
  }

  canLoad(
    route: Route,
    segments: UrlSegment[]
  ): Observable<boolean | UrlTree> | Promise<boolean | UrlTree> | boolean | UrlTree {
    const allowedRoles = route.data?.['roles'] as string[];
    return this.checkRole(allowedRoles);
  }

  canMatch(
    route: Route,
    segments: UrlSegment[]
  ): Observable<boolean | UrlTree> | Promise<boolean | UrlTree> | boolean | UrlTree {
    const allowedRoles = route.data?.['roles'] as string[];
    return this.checkRole(allowedRoles);
  }

  private checkRole(allowedRoles: string[]): Observable<boolean | UrlTree> | boolean | UrlTree {
    if (!allowedRoles || allowedRoles.length === 0) {
      return true;
    }

    return this.authService.isAuthenticated$.pipe(
      take(1),
      map(isAuthenticated => {
        if (!isAuthenticated) {
          this.router.navigate(['/signin']);
          return false;
        }

        const user = this.authService.getCurrentUser();
        if (user && allowedRoles.includes(user.role)) {
          return true;
        }

        // إذا لم يكن لديه الصلاحية المطلوبة
        this.router.navigate(['/unauthorized']);
        return false;
      })
    );
  }
}
