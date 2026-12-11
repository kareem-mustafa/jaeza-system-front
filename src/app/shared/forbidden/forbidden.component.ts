import { Component } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { UserRole } from '../../core/models/auth';
import { globalErrorHint, globalErrorMessage } from '../../core/utils/global-error-messages';

/** صفحة 403 — المستخدم مسجّل لكن دوره غير مسموح له بالمسار. */
@Component({
  selector: 'app-forbidden',
  templateUrl: './forbidden.component.html',
  styleUrls: ['./forbidden.component.css'],
})
export class ForbiddenComponent {
  /** ✅ الرسالة والهينت من الباك (globalErrors.FORBIDDEN). */
  readonly title = globalErrorMessage('forbidden');
  readonly hint = globalErrorHint('forbidden');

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