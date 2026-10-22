import { Component, EventEmitter, Input, Output } from '@angular/core';

export type FileItemStatus = 'ready' | 'uploading' | 'success' | 'error';

@Component({
  selector: 'app-file-item',
  templateUrl: './file-item.component.html',
  styleUrls: ['./file-item.component.css'],
})
export class FileItemComponent {
  @Input() name = '';
  @Input() size: number | string | null = null;
  @Input() url = '';
  @Input() status: FileItemStatus = 'ready';
  @Input() removable = true;
  @Input() error = '';

  @Output() remove = new EventEmitter<void>();

  get icon(): string {
    const name = this.name.toLowerCase();
    if (name.endsWith('.pdf')) return 'fa-file-pdf';
    if (/\.(doc|docx)$/.test(name)) return 'fa-file-word';
    if (/\.(xls|xlsx|csv)$/.test(name)) return 'fa-file-excel';
    if (/\.(png|jpe?g|gif|webp|svg)$/.test(name)) return 'fa-file-image';
    return 'fa-file-lines';
  }

  get statusIcon(): string {
    switch (this.status) {
      case 'uploading':
        return 'fa-spinner fa-spin';
      case 'success':
        return 'fa-circle-check';
      case 'error':
        return 'fa-circle-exclamation';
      default:
        return '';
    }
  }

  get formattedSize(): string {
    if (this.size === null || this.size === '') return '';
    if (typeof this.size === 'string') return this.size;

    const units = ['بايت', 'ك.ب', 'م.ب', 'ج.ب'];
    let value = this.size;
    let unit = 0;

    while (value >= 1024 && unit < units.length - 1) {
      value /= 1024;
      unit++;
    }

    return `${value.toFixed(unit === 0 ? 0 : 1)} ${units[unit]}`;
  }
}
