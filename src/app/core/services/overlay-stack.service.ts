import { DOCUMENT } from '@angular/common';
import { Inject, Injectable, OnDestroy } from '@angular/core';

interface OverlayEntry {
  id: number;
  onEscape: () => void;
}

/**
 * مكدّس موحّد لكل الطبقات القابلة للإغلاق (قوائم، popovers، مودالات، حوارات تأكيد):
 * زر Escape يغلق الطبقة الأعلى فقط — مثلًا حوار «الإغلاق دون حفظ؟» فوق المودال
 * يراه أولًا، ولا يُغلق المودال تحته في نفس الضغطة.
 *
 * المستمع الوحيد على `document` هنا يعمل في طور الالتقاط (capture) فيسبق أي
 * `document:keydown.escape` آخر؛ ولهذا أوقفتُ الانتشار عند وجود طبقة مسجّلة،
 * فلا تصل الضغطة لمستمعي الطبقات الأدنى. عند خلو المكدّس لا يُلمَس الحدث أصلًا.
 */
@Injectable({ providedIn: 'root' })
export class OverlayStackService implements OnDestroy {
  private entries: OverlayEntry[] = [];
  private nextId = 1;

  private readonly onDocumentKeyDown = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape') return;
    const top = this.entries[this.entries.length - 1];
    if (!top) return;
    event.preventDefault();
    event.stopPropagation();
    top.onEscape();
  };

  constructor(@Inject(DOCUMENT) private readonly document: Document) {
    this.document?.addEventListener('keydown', this.onDocumentKeyDown, true);
  }

  /** تسجيل طبقة مفتوحة حاليًا؛ يعيد دالة إلغاء التسجيل (تُستدعى عند الإغلاق/التدمير). */
  register(onEscape: () => void): () => void {
    const entry: OverlayEntry = { id: this.nextId++, onEscape };
    this.entries.push(entry);
    return () => {
      this.entries = this.entries.filter((e) => e.id !== entry.id);
    };
  }

  ngOnDestroy(): void {
    this.document?.removeEventListener('keydown', this.onDocumentKeyDown, true);
    this.entries = [];
  }
}
