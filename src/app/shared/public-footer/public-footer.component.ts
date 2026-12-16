import { Component, inject } from '@angular/core';

import { AuthService } from '../../core/services/auth.service';
import { UserRole } from '../../core/models/auth';

/**
 * فوتر الصفحات العامة المشترك (الرئيسية، فريق العمل، المساعدة).
 * نسخة واحدة مستخرجة من فوتر الصفحة الرئيسية الأصلي وتُستخدم في العام كله.
 */
@Component({
  selector: 'app-public-footer',
  templateUrl: './public-footer.component.html',
  styleUrls: ['./public-footer.component.css'],
})
export class PublicFooterComponent {
  readonly currentYear = new Date().getFullYear();

  private readonly auth = inject(AuthService);

  get portalCta(): { label: string; link: string } {
    if (!this.auth.isLoggedIn()) {
      return { label: 'تسجيل الدخول', link: '/sign-in' };
    }

    return {
      label: 'لوحة التحكم',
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
