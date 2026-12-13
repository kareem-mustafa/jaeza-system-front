import {
  Component,
  EventEmitter,
  HostListener,
  Input,
  Output,
  ElementRef,
} from '@angular/core';

export interface ExcSearchSuggestion {
  label: string;
  sub?: string | null;
  /** قيمة البحث عند الاختيار (الاسم أو البريد أو الكود). */
  value: string;
}

let excSearchId = 0;

/**
 * بحث typeahead موحّد: الاقتراحات تأتي من الباك (كل السجلات) عبر الأب،
 * والاختيار يفلتر الجدول على هذا الشخص/السجل. كيبورد: Up/Down/Enter/Esc.
 */
@Component({
  selector: 'app-exc-search',
  templateUrl: './exc-search.component.html',
  styleUrls: ['./exc-search.component.css'],
})
export class ExcSearchComponent {
  @Input() label = 'البحث';
  @Input() value = '';
  @Input() suggestions: ExcSearchSuggestion[] = [];
  @Input() loadingSuggestions = false;

  @Output() queryChange = new EventEmitter<string>();
  @Output() suggestionSelected = new EventEmitter<ExcSearchSuggestion>();

  readonly inputId = `exc-search-${++excSearchId}`;

  open = false;
  activeIndex = 0;

  constructor(private readonly host: ElementRef<HTMLElement>) {}

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    if (!this.open) return;
    const target = event.target as HTMLElement | null;
    if (target && this.host.nativeElement.contains(target)) return;
    this.open = false;
  }

  get showMenu(): boolean {
    return this.open && (this.loadingSuggestions || this.suggestions.length > 0);
  }

  onInput(event: Event): void {
    const text = (event.target as HTMLInputElement).value;
    this.value = text;
    this.open = true;
    this.activeIndex = 0;
    this.queryChange.emit(text);
  }

  onFocus(): void {
    if (this.value.trim().length >= 2) this.open = true;
  }

  onKeydown(event: KeyboardEvent): void {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (!this.showMenu) {
        this.open = true;
        return;
      }
      if (this.suggestions.length) this.activeIndex = (this.activeIndex + 1) % this.suggestions.length;
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (this.suggestions.length) {
        this.activeIndex = (this.activeIndex - 1 + this.suggestions.length) % this.suggestions.length;
      }
    } else if (event.key === 'Enter') {
      if (this.open && this.suggestions[this.activeIndex]) {
        event.preventDefault();
        this.selectSuggestion(this.suggestions[this.activeIndex]);
      }
    } else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      this.open = false;
    }
  }

  onSuggestionEnter(index: number): void {
    this.activeIndex = index;
  }

  selectSuggestion(suggestion: ExcSearchSuggestion): void {
    this.value = suggestion.value;
    this.open = false;
    this.suggestionSelected.emit(suggestion);
  }

  clearValue(event?: Event): void {
    if (event) event.stopPropagation();
    this.value = '';
    this.open = false;
    this.queryChange.emit('');
  }

  trackByValue(_index: number, suggestion: ExcSearchSuggestion): string {
    return suggestion.value + suggestion.label;
  }
}
