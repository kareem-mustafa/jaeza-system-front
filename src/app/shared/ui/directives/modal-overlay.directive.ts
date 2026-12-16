import { DOCUMENT } from '@angular/common';
import {
  Directive,
  ElementRef,
  Inject,
  Input,
  OnDestroy,
  OnInit,
} from '@angular/core';
import { ConfirmationService } from '../../../core/services/confirmation.service';
import { OverlayStackService } from '../../../core/services/overlay-stack.service';

const BYPASS = '__appModalBypass';
const CLOSE_LABELS = ['إلغاء', 'إغلاق', 'إلغاء التعديلات', 'تراجع'];
const BUSY_TEXT_RE = /جارٍ|جاري|يتم (الحفظ|الإرسال|الرفع|الحذف|التأكيد|التعديل)/;

interface ControlSnapshot {
  value: string;
  checked: boolean;
}

/**
 * حماية موحّدة لكل النوافذ اليدوية ذات الخلفية `.modal-overlay`
 * (و`.hd-modal-overlay`/`.grievance-modal-overlay`) دون لمس شيفرة كل صفحة:
 * - Escape (عبر مكدّس الطبقات) والضغط على الخلفية يمرّان من هنا أولًا.
 * - أثناء الحفظ/الرفع لا يُغلق أي شيء (لا Escape ولا خلفية ولا زر إلغاء/إغلاق).
 * - إن وُجدت بيانات مُدخلة لم تُحفظ يُسأل المستخدم «هل تريد الإغلاق دون حفظ؟».
 *
 * الإغلاق الأصلي للصفحة مربوط بـ`(click)` على عنصر الخلفية نفسه، لذا بعد
 * تجاوز الحماية نعيد إطلاق نقرة حقيقية على الخلفية/الزر فينفّذ مدوّن الصفحة
 * دالته كما هو — دون أي تغيير في منطق الصفحات.
 *
 * مدخلات اختيارية للصفحة لتحديد الحالة بدقة (إن غابت يُستدل تلقائيًا):
 * - `[appModalBusy]` : مثل `savingJudges` — وإلا يُكتشف من أيقونة دوّارة/نص «جارٍ…».
 * - `[appModalDirty]` : مثل `form.dirty` — وإلا تُلتقط قيم الحقول عند الفتح
 *   وتُقارن بها عند محاولة الإغلاق.
 */
@Directive({
  selector:
    '.modal-overlay, .hd-modal-overlay, .grievance-modal-overlay, .exc-history-backdrop',
})
export class ModalOverlayDirective implements OnInit, OnDestroy {
  @Input() appModalBusy: boolean | undefined = undefined;
  @Input() appModalDirty: boolean | undefined = undefined;

  private unregisterEscape: (() => void) | null = null;
  private snapshot = new Map<Element, ControlSnapshot>();
  private snapshotTaken = false;
  private interacted = false;
  private prompting = false;
  private observer: MutationObserver | null = null;
  private frameIds: number[] = [];

  private get hostEl(): HTMLElement {
    return this.host.nativeElement;
  }

  constructor(
    private readonly host: ElementRef<HTMLElement>,
    private readonly stack: OverlayStackService,
    private readonly confirmation: ConfirmationService,
    @Inject(DOCUMENT) private readonly document: Document,
  ) {}

  ngOnInit(): void {
    this.unregisterEscape = this.stack.register(() => this.attemptBackdropClose());
    this.document.addEventListener('click', this.onDocumentClickCapture, true);
    this.hostEl.addEventListener('input', this.onInteract, true);
    this.hostEl.addEventListener('change', this.onInteract, true);
    this.scheduleSnapshot();
    this.watchForAsyncContent();
  }

  ngOnDestroy(): void {
    this.unregisterEscape?.();
    this.document.removeEventListener('click', this.onDocumentClickCapture, true);
    this.hostEl.removeEventListener('input', this.onInteract, true);
    this.hostEl.removeEventListener('change', this.onInteract, true);
    this.observer?.disconnect();
    this.frameIds.forEach((id) => cancelAnimationFrame(id));
  }

  /* ───────────────── أسر النقرات في طور الالتقاط (قبل مدوّن الصفحة) ───────────────── */

  private readonly onDocumentClickCapture = (event: Event): void => {
    if ((event as any)[BYPASS]) return;
    const target = event.target as HTMLElement | null;
    if (!target || !this.hostEl.isConnected) return;

    if (target === this.hostEl) {
      // ضغطة على الخلفية نفسها
      if (this.isBusy()) {
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      if (this.isDirty()) {
        event.preventDefault();
        event.stopPropagation();
        this.promptThen(() => this.dispatchClick(this.hostEl));
      }
      return;
    }

    if (!this.hostEl.contains(target)) return;
    // زر إلغاء/إغلاق داخل النافذة
    const closeControl = this.closestCloseControl(target);
    if (!closeControl) return;
    if (this.isBusy()) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    if (this.isDirty()) {
      event.preventDefault();
      event.stopPropagation();
      this.promptThen(() => this.dispatchClick(closeControl));
    }
  };

  private readonly onInteract = (): void => {
    this.interacted = true;
  };

  /* ───────────────── محاولات الإغلاق ───────────────── */

  private attemptBackdropClose(): void {
    if (this.isBusy()) return;
    if (this.isDirty()) {
      this.promptThen(() => this.dispatchClick(this.hostEl));
      return;
    }
    this.dispatchClick(this.hostEl);
  }

  private promptThen(proceed: () => void): void {
    if (this.prompting) return;
    this.prompting = true;
    this.confirmation
      .confirm('هل تريد الإغلاق دون حفظ؟', {
        title: 'إغلاق دون حفظ التعديلات',
        confirmText: 'نعم، أغلق دون حفظ',
        cancelText: 'البقاء في النافذة',
        tone: 'warning',
        warningText: 'سيتم فقدان البيانات المُدخلة التي لم تُحفظ.',
      })
      .then((ok) => {
        this.prompting = false;
        if (ok) proceed();
      })
      .catch(() => {
        this.prompting = false;
      });
  }

  private dispatchClick(el: HTMLElement): void {
    const event = new MouseEvent('click', { bubbles: true, cancelable: true });
    (event as any)[BYPASS] = true;
    el.dispatchEvent(event);
  }

  private closestCloseControl(target: HTMLElement): HTMLElement | null {
    const control = target.closest('button, a, [role="button"]') as HTMLElement | null;
    if (!control || !this.hostEl.contains(control)) return null;
    const className = typeof control.className === 'string' ? control.className : '';
    if (/(^|\s)([^ ]*-)?close([^ ]*)(\s|$)/.test(className) || className.includes('modal-close')) {
      return control;
    }
    const label = (control.getAttribute('aria-label') || control.textContent || '').trim();
    return CLOSE_LABELS.some((text) => label === text || label.startsWith(`${text} `))
      ? control
      : null;
  }

  /* ───────────────── كشف الانشغال والاتساخ ───────────────── */

  private isBusy(): boolean {
    if (this.appModalBusy !== undefined) return !!this.appModalBusy;
    if (this.hostEl.querySelector('.fa-spinner')) return true;
    const buttons = Array.from(this.hostEl.querySelectorAll('button'));
    return buttons.some((b) => BUSY_TEXT_RE.test(b.textContent || ''));
  }

  private isDirty(): boolean {
    if (this.appModalDirty !== undefined) return !!this.appModalDirty;
    if (!this.snapshotTaken) return false;
    const controls = this.hostEl.querySelectorAll<HTMLElement>('input, select, textarea');
    let dirty = false;
    controls.forEach((el) => {
      // حقول البحث مجرد فلترة عرض — ليست بيانات تُحفظ، فلا تُحسب اتساخًا.
      if (this.isSearchControl(el)) return;
      const current = this.readControl(el);
      const before = this.snapshot.get(el);
      if (!before) {
        // حقل ظهر بعد الالتقاط (قائمة تُحمَّل متزامنة) ولم يُعد لقطه: أي قيمة/تحديد فيه يُحسب تعديلًا
        if (current.checked || current.value) dirty = true;
        return;
      }
      if (current.value !== before.value || current.checked !== before.checked) dirty = true;
    });
    return dirty;
  }

  private isSearchControl(el: HTMLElement): boolean {
    const input = el as HTMLInputElement;
    if (input.tagName === 'INPUT' && (input.type || '').toLowerCase() === 'search') return true;
    const label = `${el.getAttribute('aria-label') || ''} ${el.getAttribute('placeholder') || ''}`;
    return /بحث|ابحث/.test(label);
  }

  private readControl(el: HTMLElement): ControlSnapshot {
    const input = el as HTMLInputElement;
    return {
      value: 'value' in input ? String(input.value ?? '') : '',
      checked: 'checked' in input ? !!input.checked : false,
    };
  }

  private takeSnapshot(): void {
    this.snapshot = new Map();
    this.hostEl
      .querySelectorAll<HTMLElement>('input, select, textarea')
      .forEach((el) => this.snapshot.set(el, this.readControl(el)));
    this.snapshotTaken = true;
  }

  /** لقط القيم بعد رسم النافذة، وإعادة اللقط طالما لم يلمس المستخدم شيئًا (محتوى يصل متزامنًا). */
  private scheduleSnapshot(): void {
    const tick = (depth: number): void => {
      const id = requestAnimationFrame(() => {
        if (!this.hostEl.isConnected) return;
        if (!this.interacted) this.takeSnapshot();
        if (depth < 2) tick(depth + 1);
      });
      this.frameIds.push(id);
    };
    tick(0);
  }

  private watchForAsyncContent(): void {
    if (typeof MutationObserver === 'undefined') return;
    this.observer = new MutationObserver(() => {
      if (!this.interacted && this.hostEl.isConnected) this.takeSnapshot();
    });
    this.observer.observe(this.hostEl, { childList: true, subtree: true });
  }
}
