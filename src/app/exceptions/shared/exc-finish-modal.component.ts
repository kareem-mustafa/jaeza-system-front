import { Component, EventEmitter, Input, OnChanges, Output, SimpleChanges } from '@angular/core';
import { SearchableSelectOption } from '../../shared/ui/searchable-select/searchable-select.component';

export interface ExcFinishLine {
  label: string;
  value: string;
}

export interface ExcFinishConfirm {
  verdict: string | null;
  reason: string | null;
}

/**
 * مودال «إنهاء تحكيم»: ملخص الدرجة النهائية وبنودها + حالة التحكيم (بدأ ← أنهى)
 * + حكم التحكيم + سبب/ملاحظة + «تأكيد الإنهاء» (save).
 */
@Component({
  selector: 'app-exc-finish-modal',
  templateUrl: './exc-finish-modal.component.html',
  styleUrls: ['./exc-finish-modal.component.css'],
})
export class ExcFinishModalComponent implements OnChanges {
  @Input() visible = false;
  @Input() busy = false;
  @Input() finalScore: number | string | null = null;
  @Input() lines: ExcFinishLine[] = [];
  /** نص حالة التحكيم الحالية (مثل «بدأ التحكيم») لعرض «… ← أنهى التحكيم». */
  @Input() currentStatusLabel = 'بدأ التحكيم';
  @Input() verdictOptions: SearchableSelectOption[] = [];
  @Input() initialVerdict: string | null = null;
  /** هل يُطلب سبب الإنهاء؟ صفحات التعديلات الاستثنائية تُدخله بلا سبب. */
  @Input() showReason = true;

  @Output() close = new EventEmitter<void>();
  @Output() confirmed = new EventEmitter<ExcFinishConfirm>();

  verdictFilters: string[] = [];
  reason = '';

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['visible'] && this.visible) {
      this.verdictFilters = this.initialVerdict ? [this.initialVerdict] : [];
      this.reason = '';
    }
  }

  get verdict(): string | null {
    return this.verdictFilters[this.verdictFilters.length - 1] || null;
  }

  onVerdictChange(values: string[]): void {
    this.verdictFilters = values.length ? [values[values.length - 1]] : [];
  }

  confirm(): void {
    if (this.busy || !this.verdict) return;
    if (this.showReason && !this.reason.trim()) return;
    this.confirmed.emit({
      verdict: this.verdict,
      reason: this.showReason && this.reason.trim() ? this.reason.trim() : null,
    });
  }

  trackByLabel(_index: number, line: ExcFinishLine): string {
    return line.label;
  }
}
