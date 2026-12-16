import {
  AfterViewInit,
  Component,
  HostListener,
  OnDestroy,
  inject,
} from '@angular/core';
import { Router } from '@angular/router';

import { AuthService } from '../core/services/auth.service';
import { UserRole } from '../core/models/auth';
import {
  HELP_APPLICATION_STATUSES,
  HELP_AWARDS,
  HELP_AWARD_STATUSES,
  HELP_ERROR_GROUPS,
  HELP_FAQS,
  HELP_FIELD_GROUPS,
  HELP_JUDGE_PROGRESS,
  HELP_JUDGMENT_STATUSES,
  HELP_PATTERNS,
  HELP_ROLES,
  HELP_SEARCH_INDEX,
  HELP_SECTIONS,
  HELP_WORKFLOW,
  HelpRole,
  HelpSection,
  HelpStep,
} from './help-content';

/**
 * مركز المساعدة والتوثيق — صفحة عامة (/help) بدون أي حارس.
 *
 * المحتوى ثابت ومستخرَج من الكود الفعلي (انظر help-content.ts)،
 * ومعروض كاملًا لأي زائر — من قبل إنشاء الحساب وتسجيل الدخول حتى
 * نهاية مسار الطلب (التقديم، التحكيم، التظلم، التقارير) — دون أي
 * فلترة حسب تسجيل الدخول أو الدور، في المحتوى ودليل المحتويات والبحث.
 */
@Component({
  selector: 'app-help',
  templateUrl: './help.component.html',
  styleUrls: ['./help.component.css'],
})
export class HelpComponent implements AfterViewInit, OnDestroy {
  readonly sections: readonly HelpSection[] = HELP_SECTIONS;
  readonly roles = HELP_ROLES;
  readonly awards = HELP_AWARDS;
  readonly applicationStatuses = HELP_APPLICATION_STATUSES;
  readonly awardStatuses = HELP_AWARD_STATUSES;
  readonly judgmentStatuses = HELP_JUDGMENT_STATUSES;
  readonly judgeProgress = HELP_JUDGE_PROGRESS;
  readonly workflow = HELP_WORKFLOW;
  readonly fieldGroups = HELP_FIELD_GROUPS;
  readonly patterns = HELP_PATTERNS;
  readonly errorGroups = HELP_ERROR_GROUPS;
  readonly faqs = HELP_FAQS;

  readonly currentYear = new Date().getFullYear();

  private readonly auth = inject(AuthService);

  /* ============================================================
     فلترة المحتوى حسب تسجيل الدخول والدور
     ============================================================ */

  /** دور المستخدم الحالي، أو null للزائر غير المسجّل. */
  get currentRole(): UserRole | null {
    return this.auth.getCurrentUser()?.role ?? null;
  }

  /**
   * الدليل كامل لأي زائر من قبل الدخول: لا فلترة حسب الدور أو تسجيل
   * الدخول. القيم ثابتة true كي تظهر أقسام التحكيم والإدارة والمدير
   * في المحتوى كما هي مكتوبة في القالب.
   */
  get canSeeJudgeDetails(): boolean {
    return true;
  }

  get isManagement(): boolean {
    return true;
  }

  get isAdmin(): boolean {
    return true;
  }

  /** كل أقسام الدليل ظاهرة للجميع (انظر HelpSectionVisibility في help-content.ts). */
  isSectionVisible(id: string): boolean {
    return this.sections.some((item) => item.id === id);
  }

  /** الأقسام المسموحة للمستخدم الحالي — تُستخدم في دليل المحتويات والبحث والتتبّع. */
  get visibleSections(): HelpSection[] {
    return this.sections.filter((section) => this.isSectionVisible(section.id));
  }

  /** بطاقات الأدوار الأربعة كاملة لأي زائر. */
  get visibleRoles(): HelpRole[] {
    return [...this.roles];
  }

  /** خطوات دورة حياة الطلب كاملة لأي زائر. */
  get visibleWorkflow(): HelpStep[] {
    return [...this.workflow];
  }

  /** القسم النشط حاليًا (لتمييزه في دليل المحتويات). */
  activeId = this.sections[0]?.id ?? '';

  /** نص البحث ونتائجه. */
  searchTerm = '';
  searchResults: HelpSection[] = [];
  searchOpen = false;

  /** حالة دليل المحتويات على الشاشات الصغيرة. */
  tocOpen = false;

  private observer: IntersectionObserver | null = null;
  private readonly visibleIds = new Set<string>();

  constructor(private readonly router: Router) {}

  /* ============================================================
     دليل المحتويات والتنقل
     ============================================================ */

  toggleToc(): void {
    this.tocOpen = !this.tocOpen;
  }

  /** الانتقال السلس إلى قسم مع نقل التركيز إليه (لقارئات الشاشة). */
  goToSection(id: string, event?: Event): void {
    if (event) {
      event.preventDefault();
    }

    this.tocOpen = false;

    const target =
      typeof document !== 'undefined' ? document.getElementById(id) : null;
    if (!target) {
      return;
    }

    target.scrollIntoView({
      behavior: this.prefersReducedMotion() ? 'auto' : 'smooth',
      block: 'start',
    });

    if (!target.hasAttribute('tabindex')) {
      target.setAttribute('tabindex', '-1');
    }
    target.focus({ preventScroll: true });
    this.activeId = id;
  }

  /** رابط «فريق العمل» من صفحة المساعدة → صفحة الفريق العامة. */
  goToTeam(event: Event): void {
    event.preventDefault();
    this.router.navigate(['/team']);
  }

  /** رابط تجاوز المحتوى. */
  skipToContent(event: Event): void {
    event.preventDefault();
    const main =
      typeof document !== 'undefined'
        ? document.getElementById('help-main')
        : null;
    if (!main) {
      return;
    }
    if (!main.hasAttribute('tabindex')) {
      main.setAttribute('tabindex', '-1');
    }
    main.focus({ preventScroll: true });
    main.scrollIntoView({
      behavior: this.prefersReducedMotion() ? 'auto' : 'smooth',
      block: 'start',
    });
  }

  scrollToTop(event?: Event): void {
    if (event) {
      event.preventDefault();
    }
    if (typeof window === 'undefined') {
      return;
    }
    window.scrollTo({
      top: 0,
      behavior: this.prefersReducedMotion() ? 'auto' : 'smooth',
    });
  }

  /* ============================================================
     البحث المحلي (بدون أي مكتبة خارجية)
     ============================================================ */

  onSearchInput(event: Event): void {
    const value = (event.target as HTMLInputElement | null)?.value ?? '';
    this.searchTerm = value;
    this.runSearch();
  }

  onSearchKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter' && this.searchResults.length > 0) {
      event.preventDefault();
      this.goToSection(this.searchResults[0].id);
      this.searchOpen = false;
    } else if (event.key === 'Escape') {
      this.clearSearch();
    }
  }

  /** إغلاق نتائج البحث فقط (عند الضغط خارجها) دون مسح نص البحث — سهمية حتى لا تفقد `this` عند تمريرها للدايركتف. */
  closeSearchResults = (): void => {
    this.searchOpen = false;
  };

  clearSearch(): void {
    this.searchTerm = '';
    this.searchResults = [];
    this.searchOpen = false;
  }

  private runSearch(): void {
    const query = this.normalize(this.searchTerm);
    if (!query) {
      this.searchResults = [];
      this.searchOpen = false;
      return;
    }

    const scores = new Map<string, number>();

    for (const entry of HELP_SEARCH_INDEX) {
      if (!this.normalize(entry.text).includes(query)) {
        continue;
      }

      const section = this.visibleSections.find((item) => item.id === entry.sectionId);
      if (!section) {
        continue;
      }

      const titleHit = this.normalize(section.title).includes(query);
      const keywordHit = section.keywords.some((keyword) =>
        this.normalize(keyword).includes(query),
      );

      // عنوان القسم أولًا، ثم الكلمات المفتاحية، ثم بقية النصوص.
      const score = titleHit ? 3 : keywordHit ? 2 : 1;
      scores.set(section.id, Math.max(scores.get(section.id) ?? 0, score));
    }

    this.searchResults = this.visibleSections
      .filter((section) => scores.has(section.id))
      .sort((a, b) => (scores.get(b.id) ?? 0) - (scores.get(a.id) ?? 0))
      .slice(0, 8);

    this.searchOpen = true;
  }

  /** تبسيط النص العربي للمقارنة (تشكيل، همزات، تاء مربوطة، ألف مقصورة). */
  private normalize(value: string): string {
    return (value || '')
      .toLowerCase()
      .replace(/[\u064B-\u0652\u0640]/g, '')
      .replace(/[أإآ]/g, 'ا')
      .replace(/ى/g, 'ي')
      .replace(/ة/g, 'ه')
      .replace(/\s+/g, ' ')
      .trim();
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.tocOpen) {
      this.tocOpen = false;
    }
    if (this.searchOpen) {
      this.searchOpen = false;
    }
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    if (!this.searchOpen) {
      return;
    }
    const target = event.target as HTMLElement | null;
    if (target && target.closest('.hp-search')) {
      return;
    }
    this.searchOpen = false;
  }

  /* ============================================================
     تتبّع القسم النشط
     ============================================================ */

  ngAfterViewInit(): void {
    if (
      typeof document === 'undefined' ||
      typeof IntersectionObserver === 'undefined'
    ) {
      return;
    }

    this.observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          const id = (entry.target as HTMLElement).id;
          if (entry.isIntersecting) {
            this.visibleIds.add(id);
          } else {
            this.visibleIds.delete(id);
          }
        });

        const firstVisible = this.visibleSections.find((section) =>
          this.visibleIds.has(section.id),
        );
        if (firstVisible) {
          this.activeId = firstVisible.id;
        }
      },
      { rootMargin: '-120px 0px -62% 0px', threshold: 0 },
    );

    this.visibleSections.forEach((section) => {
      const element = document.getElementById(section.id);
      if (element) {
        this.observer?.observe(element);
      }
    });
  }

  ngOnDestroy(): void {
    this.observer?.disconnect();
    this.observer = null;
    this.visibleIds.clear();
  }

  /* ============================================================
     مساعدات العرض
     ============================================================ */

  isActive(id: string): boolean {
    return this.activeId === id;
  }

  trackBySection(_index: number, section: HelpSection): string {
    return section.id;
  }

  trackByIndex(index: number): number {
    return index;
  }

  trackByTitle(_index: number, item: { title: string }): string {
    return item.title;
  }

  trackByQuestion(_index: number, item: { question: string }): string {
    return item.question;
  }

  trackByLabel(_index: number, item: { label: string }): string {
    return item.label;
  }

  private prefersReducedMotion(): boolean {
    return (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  }
}
