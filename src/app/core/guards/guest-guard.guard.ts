import { Injectable } from '@angular/core';
import { CanActivate, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';
import { UserRole } from '../models/auth';

@Injectable({ providedIn: 'root' })
export class GuestGuard implements CanActivate {

  constructor(
    private authService: AuthService,
    private router: Router
  ) {}

  canActivate(): boolean {

    // ✅ اتغيرت من isAuthenticated() إلى isLoggedIn()
    if (!this.authService.isLoggedIn()) {
      return true; // مسموح لغير المسجل
    }

    // مسجل → رجّعه لصفحته
    const user = this.authService.getCurrentUser();

    if (user) {
      this.router.navigate([this.getHomeByRole(user.role)]);
    } else {
      this.router.navigate(['/sign-in']);
    }

    return false;
  }

  private getHomeByRole(role: UserRole): string {
    switch (role) {
      case 'admin':      return '/admin/dashboard';
      case 'supervisor': return '/supervisor/dashboard';
      case 'judge':      return '/judge/dashboard';
      case 'applicant':  return '/applicant/dashboard';
      default:           return '/sign-in';
    }
  }
}
