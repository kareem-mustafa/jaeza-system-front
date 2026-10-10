import { Component } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { UserRole } from '../../core/models/auth';

/** صفحة 404 — أي مسار غير معروف في التطبيق يقع هنا. */
@Component({
  selector: 'app-not-found',
  templateUrl: './not-found.component.html',
  styleUrls: ['./not-found.component.css'],
})
export class NotFoundComponent {
  constructor(
    private authService: AuthService,
    private router: Router
  ) {}

  goHome(): void {
    const user = this.authService.getCurrentUser();
    this.router.navigate(user ? [this.homeByRole(user.role)] : ['/sign-in']);
  }

  goBack(): void {
    window.history.back();
  }

  private homeByRole(role: UserRole): string {
    switch (role) {
      case 'admin':      return '/admin/dashboard';
      case 'supervisor': return '/supervisor/dashboard';
      case 'judge':      return '/judge/dashboard';
      case 'applicant':  return '/applicant/dashboard';
      default:           return '/sign-in';
    }
  }
}
