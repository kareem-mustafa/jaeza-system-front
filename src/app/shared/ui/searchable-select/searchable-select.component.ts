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

export interface SearchableSelectOption {
  value: string;
  label: string;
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
  /** عند الاختيار تُقفل القائمة فورًا بدل البقاء مفتوحة (افتراضيًا مفتوحة للاختيار المتعدد). */
  @Input() closeOnSelect = false;

  @Output() selectedChange = new EventEmitter<string[]>();

  readonly inputId = `searchable-select-${++searchableSelectId}`;

  open = false;
  closing = false;
  query = '';
  activeIndex = 0;
  selectedValues: string[] = [];

  private rawInput = '';
  private openedDisplay = '';
  private closeTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(private readonly host: ElementRef<HTMLElement>) {}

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
    return Math.min(340, Math.max(200, Math.round(widest * 7.5) + 56));
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['selected']) {
      this.selectedValues = [...(this.selected || [])];
    }
  }

  ngOnDestroy(): void {
    if (this.closeTimer) clearTimeout(this.closeTimer);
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
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (!this.open) {
        this.openMenu();
        return;
      }
      if (list.length) {
        this.activeIndex = (this.activeIndex - 1 + list.length) % list.length;
      }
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
  }

  closeMenu(): void {
    if (!this.open && !this.closing) return;
    this.closing = true;
    if (this.closeTimer) clearTimeout(this.closeTimer);
    this.closeTimer = setTimeout(() => {
      this.open = false;
      this.closing = false;
      this.query = '';
      this.rawInput = this.displayText;
      this.closeTimer = null;
    }, 120);
  }

  toggleOption(option: SearchableSelectOption, event?: Event): void {
    if (event) event.stopPropagation();
    if (this.disabled || !option) return;
    const next = this.isSelected(option.value)
      ? this.selectedValues.filter((value) => value !== option.value)
      : [...this.selectedValues, option.value];
    this.emitSelection(next);
    if (this.closeOnSelect) {
      this.closeMenu();
      return;
    }
    // الاختيار بيتطبق فورًا والقائمة تفضل مفتوحة — بتقفل بالضغط بره أو Esc (مفيش «تم»).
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
