import { Component, inject } from '@angular/core';

import { AuthService } from '../../core/services/auth.service';
import { UserRole } from '../../core/models/auth';

/**
 * هيدر الصفحات العامة (الرئيسية، فريق العمل، المساعدة).
 * للزائر: زر «تسجيل الدخول» → /sign-in.
 * للمستخدم المسجّل: زر «لوحة التحكم» → لوحة دوره.
 */
@Component({
  selector: 'app-public-header',
  templateUrl: './public-header.component.html',
  styleUrls: ['./public-header.component.css'],
})
export class PublicHeaderComponent {
  private readonly auth = inject(AuthService);

  get portalCta(): { label: string; icon: string; link: string } {
    if (!this.auth.isLoggedIn()) {
      return {
        label: 'تسجيل الدخول',
        icon: 'fa-solid fa-arrow-right-to-bracket',
        link: '/sign-in',
      };
    }

    return {
      label: 'لوحة التحكم',
      icon: 'fa-solid fa-gauge-high',
      link: this.homeByRole(this.auth.getCurrentUser()?.role),
    };
  }

  private homeByRole(role?: UserRole): string {
    switch (role) {
      case 'admin':
        return '/admin/dashboard';
      case 'supervisor':
        return '/supervisor/dashboard';
      case 'judge':
        return '/judge/dashboard';
      case 'applicant':
        return '/applicant/dashboard';
      default:
        return '/sign-in';
    }
  }
}
