import {
  Component,
  ElementRef,
  EventEmitter,
  HostBinding,
  HostListener,
  Input,
  OnChanges,
  OnDestroy,
  Output,
  SimpleChanges,
} from '@angular/core';
import { OverlayStackService } from '../../../core/services/overlay-stack.service';
import { applicationStatusDotColor } from '../../../core/utils/status-tone';

export interface SearchableSelectOption {
  value: string;
  label: string;
  /** لون نقطة الخيار في القايمة — اختياري؛ وبدونه تُلوَّن خيارات حالات الطلب تلقائيًا. */
  color?: string;
}

/** تطبيع البحث العربي: أ/إ/آ→ا، ى→ي، ة→ه، حذف التشكيل والتطويل، وتجاهل الحالة والمسافات الزائدة. */
export function normalizeArabicSearch(value: string | null | undefined): string {
  return (value || '')
    .replace(/[ـً-ٰٟ]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function arabicSearchIncludes(text: string, query: string | null | undefined): boolean {
  const q = normalizeArabicSearch(query || '');
  return !q || normalizeArabicSearch(text).includes(q);
}

let searchableSelectId = 0;

@Component({
  selector: 'app-searchable-select',
  templateUrl: './searchable-select.component.html',
  styleUrls: ['./searchable-select.component.css'],
})
export class SearchableSelectComponent implements OnChanges, OnDestroy {
  @Input() label = '';
  @Input() allLabel = 'كل الخيارات';
  @Input() options: SearchableSelectOption[] = [];
  @Input() selected: string[] = [];
  @Input() disabled = false;
  /** القائمة تختفي عند تحديد أي اختيار (افتراضيًا). مرّري false فقط للاختيار المتعدد المفتوح. */
  @Input() closeOnSelect = true;

  @Output() selectedChange = new EventEmitter<string[]>();

  readonly inputId = `searchable-select-${++searchableSelectId}`;
  readonly menuId = `${this.inputId}-menu`;

  open = false;
  closing = false;
  query = '';
  activeIndex = 0;
  selectedValues: string[] = [];

  private rawInput = '';
  private openedDisplay = '';
  private closeTimer: ReturnType<typeof setTimeout> | null = null;
  /* القائمة المفتوحة تُنقل لـ <body> (portal) بعرض/ارتفاع محسوبين من الحقل:
     كده مفيش overflow ولا transform عند أي أب يقدر يقصّها أو يدفنها تحت عناصر تانية. */
  private portalMenuEl: HTMLElement | null = null;
  private portalAnchorEl: HTMLElement | null = null;
  private portalFrame: number | null = null;
  private readonly onViewportChange = (): void => this.positionPortalMenu();
  private unregisterEscape: (() => void) | null = null;

  constructor(
    private readonly host: ElementRef<HTMLElement>,
    private readonly stack?: OverlayStackService,
  ) {}

  @HostBinding('style.minInlineSize.px')
  get controlMinPx(): number {
    // عرض موحّد من الأب (flex-basis) — من غير min-width ديناميكي يلخبط المسافات
    return 0;
  }

  get menuWidthPx(): number {
    const widest = Math.max(
      this.allLabel.length,
      1,
      ...this.options.map((o) => (o.label || '').length),
    );
    return Math.min(420, Math.max(220, Math.round(widest * 8) + 56));
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['selected']) {
      this.selectedValues = [...(this.selected || [])];
    }
    if (changes['disabled'] && this.disabled && this.open) {
      this.closeMenu();
    }
    if (changes['options'] && this.open) {
      this.schedulePortal();
    }
  }

  ngOnDestroy(): void {
    this.unregisterEscape?.();
    this.unregisterEscape = null;
    if (this.closeTimer) clearTimeout(this.closeTimer);
    if (this.portalFrame !== null) cancelAnimationFrame(this.portalFrame);
    this.detachPortalMenu();
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    if (!this.open || this.closing) return;
    const target = event.target as HTMLElement | null;
    if (!target) return;
    if (target.closest('.ss-menu')) return;
    if (this.host.nativeElement.contains(target)) return;
    this.closeMenu();
  }

  /**
   * الحقل المقفول يعرض حاجة واحدة بس (قاعدة v7):
   * فاضي = العنصر النائب فقط (القيمة فارغة)، اختيار واحد = قيمته،
   * أكتر من اختيار = «N محدَّد» — من غير أي «تم» أو عدّاد حالة.
   */
  get displayText(): string {
    if (!this.selectedValues.length) return '';
    const labels = this.selectedLabels();
    if (labels.length <= 1) return labels[0] || '';
    return `${this.selectedValues.length} محدَّد`;
  }

  get inputValue(): string {
    return this.open || this.closing ? this.rawInput : this.displayText;
  }

  get filteredOptions(): SearchableSelectOption[] {
    const q = this.query;
    if (!normalizeArabicSearch(q)) return this.options;
    return this.options.filter((option) => arabicSearchIncludes(option.label, q));
  }

  selectedLabels(): string[] {
    return this.selectedValues
      .map((value) => this.options.find((o) => o.value === value)?.label)
      .filter((label): label is string => !!label);
  }

  isSelected(value: string): boolean {
    return this.selectedValues.includes(value);
  }

  trackByValue(_index: number, option: SearchableSelectOption): string {
    return option.value;
  }

  onFocus(): void {
    this.openMenu();
  }

  onInput(event: Event): void {
    const raw = (event.target as HTMLInputElement).value;
    this.rawInput = raw;
    this.query =
      this.openedDisplay && raw.startsWith(this.openedDisplay)
        ? raw.slice(this.openedDisplay.length)
        : raw;
    this.open = true;
    this.closing = false;
    this.activeIndex = 0;
    this.schedulePortal();
    this.syncEscapeRegistration();
  }

  onKeydown(event: KeyboardEvent): void {
    if (this.disabled) return;
    const list = this.filteredOptions;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (!this.open) {
        this.openMenu();
        return;
      }
      if (list.length) this.activeIndex = (this.activeIndex + 1) % list.length;
      this.scrollActiveIntoView();
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (!this.open) {
        this.openMenu();
        return;
      }
      if (list.length) {
        this.activeIndex = (this.activeIndex - 1 + list.length) % list.length;
      }
      this.scrollActiveIntoView();
    } else if (event.key === 'Enter') {
      if (this.open && list[this.activeIndex]) {
        event.preventDefault();
        this.toggleOption(list[this.activeIndex]);
      }
    } else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      this.query = '';
      this.rawInput = this.displayText;
      this.closeMenu();
    } else if (event.key === 'Tab') {
      this.query = '';
      this.closeMenu();
    }
  }

  openMenu(): void {
    if (this.disabled) return;
    if (this.closeTimer) {
      clearTimeout(this.closeTimer);
      this.closeTimer = null;
    }
    this.openedDisplay = this.displayText;
    this.rawInput = this.displayText;
    this.query = '';
    const firstSelected = this.filteredOptions.findIndex((o) =>
      this.isSelected(o.value),
    );
    this.activeIndex = firstSelected >= 0 ? firstSelected : 0;
    this.open = true;
    this.closing = false;
    this.schedulePortal();
    this.syncEscapeRegistration();
  }

  /** Escape من أي مكان (لا الحقل فقط) عبر المكدّس: يغلق هذه القائمة كأعلى طبقة. */
  private syncEscapeRegistration(): void {
    this.unregisterEscape?.();
    this.unregisterEscape = null;
    if (!this.open || !this.stack) return;
    this.unregisterEscape = this.stack.register(() => {
      this.query = '';
      this.rawInput = this.displayText;
      this.closeMenu();
    });
  }

  closeMenu(): void {
    if (!this.open && !this.closing) return;
    this.unregisterEscape?.();
    this.unregisterEscape = null;
    this.closing = true;
    if (this.closeTimer) clearTimeout(this.closeTimer);
    this.closeTimer = setTimeout(() => {
      /* رجوع القائمة لمكانها الأصلي قبل ما Angular يشيلها من الشجرة نهائيًا. */
      this.detachPortalMenu();
      this.open = false;
      this.closing = false;
      this.query = '';
      this.rawInput = this.displayText;
      this.closeTimer = null;
    }, 120);
  }

  /** نقل القائمة المفتوحة لـ <body> بعد رسمها، ثم تثبيتها فوق الحقل بموضع محسوب. */
  private schedulePortal(): void {
    if (typeof document === 'undefined' || this.portalFrame !== null) return;
    this.portalFrame = requestAnimationFrame(() => {
      this.portalFrame = null;
      if (!this.open && !this.closing) return;
      this.attachPortalMenu();
    });
  }

  private attachPortalMenu(): void {
    const menu = this.host.nativeElement.querySelector('.ss-menu') as HTMLElement | null;
    if (!menu) return;
    if (!this.portalMenuEl && menu.parentElement !== document.body) {
      this.portalMenuEl = menu;
      this.portalAnchorEl = menu.parentElement;
      menu.classList.add('ss-menu--portal');
      document.body.appendChild(menu);
      window.addEventListener('scroll', this.onViewportChange, true);
      window.addEventListener('resize', this.onViewportChange);
    }
    this.positionPortalMenu();
  }

  private detachPortalMenu(): void {
    window.removeEventListener('scroll', this.onViewportChange, true);
    window.removeEventListener('resize', this.onViewportChange);
    const menu = this.portalMenuEl;
    const anchor = this.portalAnchorEl;
    this.portalMenuEl = null;
    this.portalAnchorEl = null;
    if (!menu) return;
    menu.classList.remove('ss-menu--portal');
    menu.style.removeProperty('top');
    menu.style.removeProperty('bottom');
    menu.style.removeProperty('left');
    menu.style.removeProperty('right');
    menu.style.removeProperty('inline-size');
    menu.style.removeProperty('max-block-size');
    /* إعادة العقدة لأبّيها الأصلي عشان إزالة Angular من الشجرة تتم من غير خطأ. */
    if (anchor && menu.parentElement === document.body) {
      anchor.appendChild(menu);
    } else if (menu.parentElement === document.body) {
      menu.remove();
    }
  }

  private positionPortalMenu(): void {
    const menu = this.portalMenuEl;
    if (!menu || (!this.open && !this.closing)) return;
    const anchor = this.portalAnchorEl;
    if (!anchor || !anchor.isConnected) return;
    const rect = anchor.getBoundingClientRect();
    if (!rect.width && !rect.height) return;
    const viewportW = window.innerWidth;
    const viewportH = window.innerHeight;
    const margin = 12;
    const gap = 6;
    const rtl = getComputedStyle(this.host.nativeElement).direction === 'rtl';
    const width = Math.min(
      Math.max(rect.width, this.menuWidthPx),
      viewportW - margin * 2,
      420,
    );
    let left = rtl ? rect.right - width : rect.left;
    left = Math.min(Math.max(left, margin), Math.max(margin, viewportW - width - margin));
    // القائمة دايمًا تحت الحقل مباشرة — مفيش انقلاب لفوق أبدًا؛
    // والارتفاع يُقصّ على المساحة المتاحة تحت الحقل (بحد أدنى 140px مع سكرول داخلي).
    const top = rect.bottom + gap;
    const below = viewportH - top - margin;
    menu.style.inlineSize = `${Math.round(width)}px`;
    menu.style.left = `${Math.round(left)}px`;
    menu.style.top = `${Math.round(top)}px`;
    menu.style.removeProperty('bottom');
    menu.style.maxBlockSize = `${Math.min(330, Math.max(140, Math.floor(below)))}px`;
    menu.style.right = 'auto';
  }

  /** إبقاء الخيار النشط بالكيبورد داخل نافذة القائمة المرئية. */
  private scrollActiveIntoView(): void {
    requestAnimationFrame(() => {
      const menu = this.portalMenuEl || this.host.nativeElement.querySelector('.ss-menu');
      const active = menu?.querySelector('.ss-option-active') as HTMLElement | null;
      if (!menu || !active) return;
      const top = active.offsetTop;
      const bottom = top + active.offsetHeight;
      if (top < menu.scrollTop) {
        menu.scrollTop = Math.max(0, top - 6);
      } else if (bottom > menu.scrollTop + menu.clientHeight) {
        menu.scrollTop = bottom - menu.clientHeight + 6;
      }
    });
  }

  toggleOption(option: SearchableSelectOption, event?: Event): void {
    if (event) event.stopPropagation();
    if (this.disabled || !option) return;
    const next = this.isSelected(option.value)
      ? this.selectedValues.filter((value) => value !== option.value)
      : [...this.selectedValues, option.value];
    this.emitSelection(next);
    if (this.closeOnSelect) {
      // تختفي القايمة فور تحديد أي اختيار — واختيار «الكل» بيُفرّغ الاختيارات ويقفل كذلك.
      this.closeMenu();
      return;
    }
    // الاختيار المتعدد المفتوح (closeOnSelect=false) يطبّق فورًا والقايمة تفضل مفتوحة.
  }

  /** لون نقطة الخيار: لونه الصريح ثم لون حالة الطلب التلقائي ثم رمادي هادئ. */
  optionDotColor(option: SearchableSelectOption): string {
    return option.color || applicationStatusDotColor(option.value) || '#8fa3bd';
  }

  /** الضغط على السهم يبدّل القايمة: مفتوحة تُقفل، ومقفلة تُفتح بتركيز الحقل. */
  onChevronClick(event: Event): void {
    event.stopPropagation();
    if (this.disabled) return;
    if (this.open) {
      this.closeMenu();
      return;
    }
    this.host.nativeElement.querySelector('input')?.focus();
  }

  clearFromMenu(event?: Event): void {
    if (event) event.stopPropagation();
    if (this.disabled) return;
    this.emitSelection([]);
  }

  clearSelection(event?: Event): void {
    if (event) event.stopPropagation();
    if (this.disabled) return;
    this.emitSelection([]);
    this.closeMenu();
  }

  onOptionMouseEnter(index: number): void {
    this.activeIndex = index;
  }

  private emitSelection(next: string[]): void {
    this.selectedValues = [...next];
    this.selectedChange.emit([...next]);
  }
}
