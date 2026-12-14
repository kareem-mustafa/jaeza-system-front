/**
 * نقل قائمة منسدلة مفتوحة إلى <body> (portal) وتثبيتها تحت حقلها بموضع محسوب.
 *
 * القاعدة الموحّدة لكل الدروب داون في الموقع:
 * - القائمة تظهر دايمًا تحت الحقل (تحت الـtrigger مباشرة) — مفيش قلب لفوق أبدًا.
 * - النقل لـ <body> بطبقة Z فوق المودالات (10500) يمنع القصّ بـ overflow
 *   عند أي أب ويدفنها تحت عناصر ظاهرة (بوابة النقل مأخوذة من searchable-select).
 * - الموضع يُعاد حسابه عند أي scroll/resize — القائمة تفضل لاصقة في حقلها.
 *
 * ملحوظة لصفحات ستايلاتها مبدوءة بكلاس جذري (زي .app-details .judge-dropdown-menu):
 * من غير وسيط كان النقل لـ <body> يكسر كل القواعد دي. عشان كده الخيار
 * `ancestorClass` بيحط القائمة جوه <div> وسيط لابس نفس الكلاس الجذري
 * ومنقول له نفس سمات _ngcontent بتاعة القائمة، فالستايلات الأصلية تفضل شغالة
 * زي ما هي، والتحكم في الموضع نفسه بيتم بـ inline styles (تتغلب على أي قاعدة).
 */

export interface DropdownAnchorRect {
  top: number;
  bottom: number;
  left: number;
  right: number;
  width: number;
  height: number;
}

export interface DropdownPositionOptions {
  /** مسافة بين الحقل والقائمة (افتراضي 6px). */
  gap?: number;
  /** هامش أمان من حواف الشاشة (افتراضي 12px). */
  margin?: number;
  /** أقل عرض للقائمة. */
  minWidth?: number;
  /** أقصى عرض للقائمة (افتراضي 420px). */
  maxWidth?: number;
  /** أقصى ارتفاع للقائمة قبل ما تبقى قابلة للسكرول (افتراضي 330px). */
  maxHeight?: number;
  /** اتجاه الصفحة — في RTL القائمة بتتمحاذى مع يمين الحقل. */
  rtl?: boolean;
}

export interface DropdownPosition {
  left: number;
  top: number;
  width: number;
  maxBlockSize: number;
}

/** الطبقة الموحّدة للقوائم المنقولة: فوق المودالات (9999) وتحت الحوارات والتوسات. */
export const DROPDOWN_PORTAL_Z_INDEX = 10500;
export const DROPDOWN_PORTAL_CLASS = 'dropdown-portal-menu';

/**
 * حساب موضع القائمة: دايمًا تحت الحقل مباشرة، وبعرض الحقل على الأقل
 * (أو minWidth لو أكبر) من غير ما تخرج بره الشاشة، وبارتفاع مقصوص على
 * المساحة المتاحة تحت الحقل (بحد أدنى 140px مع سكرول داخلي).
 */
export function computeDropdownPosition(
  anchor: DropdownAnchorRect,
  viewport: { width: number; height: number },
  options: DropdownPositionOptions = {},
): DropdownPosition {
  const margin = options.margin ?? 12;
  const gap = options.gap ?? 6;
  const maxWidth = options.maxWidth ?? 420;
  const maxHeight = options.maxHeight ?? 330;
  const minWidth = options.minWidth ?? 0;

  const width = Math.round(
    Math.min(
      Math.max(anchor.width, minWidth),
      maxWidth,
      Math.max(viewport.width - margin * 2, 0),
    ),
  );

  const rawLeft = options.rtl ? anchor.right - width : anchor.left;
  const maxLeft = Math.max(viewport.width - width - margin, margin);
  const left = Math.round(Math.min(Math.max(rawLeft, margin), maxLeft));

  const top = Math.round(anchor.bottom + gap);
  const availableBelow = viewport.height - top - margin;
  const maxBlockSize = Math.round(
    Math.min(maxHeight, Math.max(availableBelow, 140)),
  );

  return { left, top, width, maxBlockSize };
}

export interface DropdownPortalOptions extends DropdownPositionOptions {
  /**
   * كلاس الصفحة الجذري (مثل app-details) اللي ستايلات القائمة بتبدأ بيه —
   * يُوضع على <div> وسيط حول القائمة المنقولة كي لا تنكسر الستايلات.
   */
  ancestorClass?: string;
}

const PORTAL_INLINE_PROPS = [
  'position',
  'top',
  'bottom',
  'left',
  'right',
  'inset-inline-start',
  'inset-inline-end',
  'inline-size',
  'width',
  'max-block-size',
  'height',
  'z-index',
] as const;

export class DropdownPortal {
  private menuEl: HTMLElement | null = null;
  private anchorEl: HTMLElement | null = null;
  private wrapperEl: HTMLElement | null = null;
  private frame: number | null = null;
  private readonly onViewportChange = (): void => this.position();

  constructor(
    private readonly host: HTMLElement,
    private readonly menuSelector: string,
    private readonly options: DropdownPortalOptions = {},
  ) {}

  get isAttached(): boolean {
    return !!this.menuEl;
  }

  get menuElement(): HTMLElement | null {
    return this.menuEl;
  }

  /** هل الحدث جاي من جوه القائمة المنقولة (اللي مبقتش جوه الهوست)؟ */
  containsTarget(target: EventTarget | null): boolean {
    return !!target && !!this.menuEl && this.menuEl.contains(target as Node);
  }

  /** جدولة النقل على الإطار الجاي — Angular يكون رسم القائمة في مكانه الأصلي. */
  schedule(): void {
    if (typeof document === 'undefined' || this.frame !== null) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = null;
      this.attach();
    });
  }

  attach(): void {
    if (typeof document === 'undefined') return;
    if (this.menuEl) {
      this.position();
      return;
    }
    const menu = this.host.querySelector(this.menuSelector) as HTMLElement | null;
    if (!menu) return;

    this.menuEl = menu;
    this.anchorEl = menu.parentElement;

    if (this.options.ancestorClass) {
      const wrapper = document.createElement('div');
      wrapper.classList.add(this.options.ancestorClass);
      menu
        .getAttributeNames()
        .filter((name) => name.startsWith('_ngcontent'))
        .forEach((name) => wrapper.setAttribute(name, menu.getAttribute(name) ?? ''));
      /* تحييد قواعد الكلاس الجذري على الوسيط نفسه (min-height:100vh وخلافه) */
      wrapper.style.cssText =
        'position:fixed;top:0;left:0;width:0;height:0;min-height:0;max-width:none;' +
        'margin:0;padding:0;overflow:visible;background:transparent;box-shadow:none;container-type:normal;';
      this.wrapperEl = wrapper;
      document.body.appendChild(wrapper);
      wrapper.appendChild(menu);
    } else {
      document.body.appendChild(menu);
    }

    menu.classList.add(DROPDOWN_PORTAL_CLASS);
    menu.style.position = 'fixed';
    menu.style.zIndex = String(DROPDOWN_PORTAL_Z_INDEX);
    menu.style.right = 'auto';
    menu.style.insetInlineStart = 'auto';
    menu.style.insetInlineEnd = 'auto';
    window.addEventListener('scroll', this.onViewportChange, true);
    window.addEventListener('resize', this.onViewportChange);
    this.position();
  }

  /** إعادة تثبيت القائمة تحت الحقل — تُستدعى عند أي تغيير في العرض/الارتفاع. */
  position(): void {
    const menu = this.menuEl;
    const anchor = this.anchorEl;
    if (!menu || !anchor || !anchor.isConnected) return;
    const rect = anchor.getBoundingClientRect();
    if (!rect.width && !rect.height) return;
    const rtl = getComputedStyle(this.host).direction === 'rtl';
    const pos = computeDropdownPosition(
      { top: rect.top, bottom: rect.bottom, left: rect.left, right: rect.right, width: rect.width, height: rect.height },
      { width: window.innerWidth, height: window.innerHeight },
      { ...this.options, rtl },
    );
    menu.style.inlineSize = `${pos.width}px`;
    menu.style.left = `${pos.left}px`;
    menu.style.top = `${pos.top}px`;
    menu.style.maxBlockSize = `${pos.maxBlockSize}px`;
  }

  /**
   * إعادة العقدة لأبّيها الأصلي وتنضيف كل الـinline styles —
   * لازم تُستدعى قبل ما Angular يشيل القائمة من الشجرة (قبل *ngIf=false).
   */
  detach(): void {
    if (this.frame !== null) {
      cancelAnimationFrame(this.frame);
      this.frame = null;
    }
    window.removeEventListener('scroll', this.onViewportChange, true);
    window.removeEventListener('resize', this.onViewportChange);
    const menu = this.menuEl;
    const anchor = this.anchorEl;
    const wrapper = this.wrapperEl;
    this.menuEl = null;
    this.anchorEl = null;
    this.wrapperEl = null;
    if (!menu) return;
    menu.classList.remove(DROPDOWN_PORTAL_CLASS);
    PORTAL_INLINE_PROPS.forEach((prop) => menu.style.removeProperty(prop));
    if (anchor && anchor.isConnected) {
      anchor.appendChild(menu);
    } else {
      menu.remove();
    }
    wrapper?.remove();
  }

  destroy(): void {
    this.detach();
  }
}
