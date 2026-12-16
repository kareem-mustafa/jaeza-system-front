import { DOCUMENT } from '@angular/common';
import {
  Directive,
  ElementRef,
  Inject,
  Input,
  OnChanges,
  OnDestroy,
  SimpleChanges,
} from '@angular/core';
import { OverlayStackService } from '../../../core/services/overlay-stack.service';

/**
 * إغلاق موحّد عند الضغط خارج العنصر وبزر Escape (الحل المشترك لكل القوائم/popovers).
 *
 * الاستخدام:
 *   <div class="wrapper"
 *        [appClickOutside]="closeMenu"
 *        [appClickOutsideEnabled]="menuOpen"
 *        appClickOutsideSelectors=".portal-menu">
 *
 * - `[appClickOutside]` : دالة الإغلاق (بلا وسائط أو بحدث اختياريًا).
 * - `[appClickOutsideEnabled]` : اربطه بحالة الفتح — عند التفعيل تُسجَّل الطبقة
 *   في مكدّس Escape فتُغلق هي فقط عند الضغط (لا الطبقات أسفلها)، وعند التعطيل
 *   يُلغى التسجيل والمستمع لا يفعل شيئًا.
 * - `appClickOutsideSelectors` : محددات CSS لأعنصر تُعدّ «داخلًا» رغم أنها خارج
 *   الـhost (مثل قائمة منقولة لـ<body> بـ portal).
 */
@Directive({ selector: '[appClickOutside]' })
export class ClickOutsideDirective implements OnChanges, OnDestroy {
  @Input() appClickOutside: ((event?: Event) => void) | null = null;
  @Input() appClickOutsideEnabled = true;
  @Input() appClickOutsideSelectors = '';

  private unregisterEscape: (() => void) | null = null;

  private readonly onDocumentClick = (event: Event): void => {
    if (!this.appClickOutsideEnabled || !this.appClickOutside) return;
    const target = event.target as HTMLElement | null;
    if (!target) return;
    if (this.host.nativeElement.contains(target)) return;
    if (this.selectors.length && target.closest(this.selectors.join(', '))) return;
    this.appClickOutside(event);
  };

  private get selectors(): string[] {
    return this.appClickOutsideSelectors
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }

  constructor(
    private readonly host: ElementRef<HTMLElement>,
    private readonly stack: OverlayStackService,
    @Inject(DOCUMENT) document: Document,
  ) {
    document?.addEventListener('click', this.onDocumentClick);
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['appClickOutsideEnabled'] || changes['appClickOutside']) {
      this.syncEscapeRegistration();
    }
  }

  ngOnDestroy(): void {
    this.unregisterEscape?.();
    this.unregisterEscape = null;
  }

  private syncEscapeRegistration(): void {
    this.unregisterEscape?.();
    this.unregisterEscape = null;
    if (!this.appClickOutsideEnabled || !this.appClickOutside) return;
    this.unregisterEscape = this.stack.register(() => this.appClickOutside?.());
  }
}
