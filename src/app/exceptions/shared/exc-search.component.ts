import {
  Component,
  EventEmitter,
  HostListener,
  Input,
  OnChanges,
  OnDestroy,
  Output,
  SimpleChanges,
  ElementRef,
} from '@angular/core';

import { OverlayStackService } from '../../core/services/overlay-stack.service';
import { DropdownPortal } from '../../core/utils/dropdown-portal';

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
 * القائمة تُنقل لـ <body> (portal) وتظهر دائمًا تحت الحقل فوق كل العناصر،
 * وتُغلق فور الاختيار أو الضغط في أي مكان خارجها.
 */
@Component({
  selector: 'app-exc-search',
  templateUrl: './exc-search.component.html',
  styleUrls: ['./exc-search.component.css'],
})
export class ExcSearchComponent implements OnChanges, OnDestroy {
  @Input() label = 'البحث';
  @Input() value = '';
  @Input() suggestions: ExcSearchSuggestion[] = [];
  @Input() loadingSuggestions = false;

  @Output() queryChange = new EventEmitter<string>();
  @Output() suggestionSelected = new EventEmitter<ExcSearchSuggestion>();

  readonly inputId = `exc-search-${++excSearchId}`;

  open = false;
  activeIndex = 0;

  private _portal: DropdownPortal | null = null;
  private unregisterEscape: (() => void) | null = null;

  constructor(
    private readonly host: ElementRef<HTMLElement>,
    private readonly stack: OverlayStackService,
  ) {}

  private get portal(): DropdownPortal {
    return (this._portal ??= new DropdownPortal(
      this.host.nativeElement,
      '.exc-search-menu',
      { minWidth: 260, maxWidth: 340, maxHeight: 300 },
    ));
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (!changes['suggestions'] && !changes['loadingSuggestions']) return;
    if (this.showMenu) {
      this.portal.schedule();
    } else if (this._portal?.isAttached) {
      /* النتائج خلصت/اختفت — رجّع العقدة مكانها قبل ما *ngIf يشيلها */
      this.portal.detach();
    }
  }

  ngOnDestroy(): void {
    this.unregisterEscape?.();
    this._portal?.destroy();
  }

  /** Escape عبر المكدّس الموحّد متى فُتحت القائمة (لا من الحقل فقط). */
  private syncEscapeRegistration(): void {
    this.unregisterEscape?.();
    this.unregisterEscape = null;
    if (this.open) {
      this.unregisterEscape = this.stack.register(() => this.closeMenu());
    }
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    if (!this.open) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest('.exc-search-menu')) return;
    if (this.portal.containsTarget(target)) return;
    if (target && this.host.nativeElement.contains(target)) return;
    this.closeMenu();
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
    this.portal.schedule();
    this.syncEscapeRegistration();
  }

  onFocus(): void {
    if (this.value.trim().length >= 2) {
      this.open = true;
      this.portal.schedule();
      this.syncEscapeRegistration();
    }
  }

  onKeydown(event: KeyboardEvent): void {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (!this.showMenu) {
        this.open = true;
        this.portal.schedule();
        this.syncEscapeRegistration();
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
      this.closeMenu();
    }
  }

  onSuggestionEnter(index: number): void {
    this.activeIndex = index;
  }

  selectSuggestion(suggestion: ExcSearchSuggestion): void {
    this.value = suggestion.value;
    this.closeMenu();
    this.suggestionSelected.emit(suggestion);
  }

  clearValue(event?: Event): void {
    if (event) event.stopPropagation();
    this.value = '';
    this.closeMenu();
    this.queryChange.emit('');
  }

  private closeMenu(): void {
    this.unregisterEscape?.();
    this.unregisterEscape = null;
    this.portal.detach();
    this.open = false;
  }

  trackByValue(_index: number, suggestion: ExcSearchSuggestion): string {
    return suggestion.value + suggestion.label;
  }
}
