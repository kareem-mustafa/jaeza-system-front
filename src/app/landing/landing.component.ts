import { Component } from '@angular/core';

interface PortalAward {
  title: string;
  icon: string;
}

/**
 * الصفحة التعريفية العامة لنظام تميز للجوائز الجامعية (جامعة قنا).
 * لا تتصل بأي API ولا تعتمد على حالة تسجيل الدخول — المحتوى ثابت
 * وبيانات فريق العمل تُقرأ من ملف الإعداد team-members.config.ts.
 */
@Component({
  selector: 'app-landing',
  templateUrl: './landing.component.html',
  styleUrls: ['./landing.component.css'],
})
export class LandingComponent {
  /** الجوائز الأربع المتاحة في البوابة */
  readonly portalAwards: readonly PortalAward[] = [
    { title: 'جائزة الجامعة للتفوق', icon: 'fa-solid fa-medal' },
    { title: 'جائزة الجامعة التقديرية', icon: 'fa-solid fa-award' },
    { title: 'جائزة الجامعة التشجيعية', icon: 'fa-solid fa-star' },
    { title: 'جائزة مساهمة تكليف النشر العلمي', icon: 'fa-solid fa-book-open-reader' },
  ];

  trackByTitle(_index: number, item: PortalAward): string {
    return item.title;
  }

  /** الانتقال السلس إلى قسم فريق العمل (يحترم prefers-reduced-motion) */
  scrollToTeam(event: Event): void {
    event.preventDefault();
    const target = document.getElementById('team');
    if (!target) {
      return;
    }
    target.scrollIntoView({ behavior: this.prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
  }

  /** رابط تجاوز المحتوى: ينقل التركيز فعليًا إلى <main> لقارئات الشاشة */
  skipToMain(event: Event): void {
    event.preventDefault();
    const main = document.getElementById('main-content');
    if (!main) {
      return;
    }
    // العنصر <main> يحمل tabindex="-1" أصلًا في القالب؛ نضمن ذلك برمجيًا إذا لزم.
    if (!main.hasAttribute('tabindex')) {
      main.setAttribute('tabindex', '-1');
    }
    main.focus({ preventScroll: true });
    main.scrollIntoView({ behavior: this.prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
  }

  private prefersReducedMotion(): boolean {
    return typeof window !== 'undefined'
      && typeof window.matchMedia === 'function'
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }
}
