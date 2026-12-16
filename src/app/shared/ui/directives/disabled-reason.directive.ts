import { DOCUMENT } from '@angular/common';
import {
  Directive,
  ElementRef,
  Inject,
  Input,
  OnDestroy,
  Renderer2,
} from '@angular/core';

let disabledTooltipSeq = 0;

/**
 * سبب تعطيل الزر المعطّل — الحل الموحّد لكل الأزرار.
 *
 * الزر `<button disabled>` لا يستقبل أحداث ماوس/لمس أصلًا، فالـ`title` الأصلي
 * لا يظهر أبدًا فوقه عند الوقوف ولا عند اللمس. لذلك هذا الـdirective يستمع
 * على عنصر الأب (الذي يستقبل الحدث بدل الزر المعطّل) ويعرض تلميحًا مخصصًا
 * (tooltip في <body>) بنفس منطق «الغلاف wrapper» دون تغيير بنية الصفحات.
 *
 * الاستخدام على أي زر معطّل:
 *   <button [disabled]="saving || !form.valid"
 *           [appDisabledReason]="saving ? 'جارٍ الحفظ…' : 'أكمل الحقول المطلوبة'">
 * الترتيب في التعبير هو نفسه ترتيب أسباب التعطيل في `[disabled]`، فيظهر السبب
 * المنطبق فعلًا (الأول المتحقق). إن لم يُمرَّر نص، يُستخدم `title` الحالي للزر
 * كاحتياط. عند اللمس يظهر التلميح بالضغط ويختفي تلقائيًا.
 */
@Directive({ selector: 'button[appDisabledReason]' })
export class DisabledReasonDirective implements OnDestroy {
  @Input() appDisabledReason: string | null | undefined = '';

  private tooltipEl: HTMLDivElement | null = null;
  private hideTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly unlisteners: Array<() => void> = [];

  private get hostEl(): HTMLButtonElement {
    return this.host.nativeElement;
  }

  private get listenTarget(): HTMLElement {
    return this.hostEl.parentElement ?? this.hostEl;
  }

  constructor(
    private readonly host: ElementRef<HTMLButtonElement>,
    private readonly renderer: Renderer2,
    @Inject(DOCUMENT) private readonly document: Document,
  ) {
    const target = this.listenTarget;
    // mouseover يصل للأب لأن الزر المعطّل لا يكون هدف الحدث؛ وmouseleave لإخفائه.
    this.unlisteners.push(this.renderer.listen(target, 'mouseover', () => this.show()));
    this.unlisteners.push(this.renderer.listen(target, 'mouseleave', () => this.hide()));
    this.unlisteners.push(this.renderer.listen(target, 'focusin', () => this.show()));
    this.unlisteners.push(this.renderer.listen(target, 'focusout', () => this.hide()));
    // اللمس على الموبايل: الضغط على الزر المعطّل (يصل للأب) يعرض السبب مؤقتًا.
    this.unlisteners.push(
      this.renderer.listen(target, 'click', () => {
        if (this.hostEl.disabled) {
          this.show();
          this.scheduleHide();
        }
      }),
    );
    this.unlisteners.push(
      this.renderer.listen(target, 'touchstart', () => {
        if (this.hostEl.disabled) {
          this.show();
          this.scheduleHide();
        }
      }),
    );
    this.unlisteners.push(
      this.renderer.listen(this.document, 'scroll', () => this.hide()),
    );
  }

  ngOnDestroy(): void {
    this.unlisteners.forEach((unlisten) => unlisten());
    this.hide();
  }

  private resolveReason(): string {
    const explicit = (this.appDisabledReason || '').trim();
    if (explicit) return explicit;
    return (this.hostEl.getAttribute('title') || this.hostEl.title || '').trim();
  }

  private show(): void {
    if (!this.hostEl.disabled || !this.hostEl.isConnected) return;
    const reason = this.resolveReason();
    if (!reason) return;

    if (!this.tooltipEl) {
      const el = this.document.createElement('div');
      el.className = 'app-disabled-tooltip';
      el.setAttribute('role', 'tooltip');
      el.id = `app-disabled-reason-${++disabledTooltipSeq}`;
      this.tooltipEl = el;
    }
    const tooltip = this.tooltipEl;
    tooltip.textContent = reason;
    if (tooltip.parentElement !== this.document.body) {
      this.document.body.appendChild(tooltip);
    }
    this.hostEl.setAttribute('aria-describedby', tooltip.id);
    this.position(tooltip);
  }

  private scheduleHide(): void {
    if (this.hideTimer) clearTimeout(this.hideTimer);
    this.hideTimer = setTimeout(() => this.hide(), 2600);
  }

  private hide(): void {
    if (this.hideTimer) {
      clearTimeout(this.hideTimer);
      this.hideTimer = null;
    }
    if (this.tooltipEl) {
      this.tooltipEl.remove();
      this.hostEl.removeAttribute('aria-describedby');
    }
  }

  /** تثبيت التلميح فوق/تحت الزر مع قصّ موضعه داخل الشاشة (موبايل وسطح مكتب). */
  private position(tooltip: HTMLDivElement): void {
    const rect = this.hostEl.getBoundingClientRect();
    const margin = 12;
    const gap = 8;
    const viewportW = this.document.documentElement?.clientWidth || window.innerWidth;
    const viewportH = this.document.documentElement?.clientHeight || window.innerHeight;
    const maxWidth = Math.min(320, Math.max(viewportW - margin * 2, 0));
    tooltip.style.maxWidth = `${maxWidth}px`;
    const tipRect = tooltip.getBoundingClientRect();
    let left = rect.right - tipRect.width; // محاذاة لليمين في RTL
    left = Math.min(Math.max(left, margin), Math.max(margin, viewportW - tipRect.width - margin));
    const aboveTop = rect.top - tipRect.height - gap;
    const top = aboveTop >= margin ? aboveTop : rect.bottom + gap;
    const clampedTop = Math.min(Math.max(top, margin), Math.max(margin, viewportH - tipRect.height - margin));
    tooltip.style.left = `${Math.round(left)}px`;
    tooltip.style.top = `${Math.round(clampedTop)}px`;
  }
}
