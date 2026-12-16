import { Component, EventEmitter, Input, Output } from '@angular/core';
import { FILE_STATUS_CONFIG, fileIconForName } from './file-item.config';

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
    return fileIconForName(this.name);
  }

  get statusIcon(): string {
    return FILE_STATUS_CONFIG[this.status]?.icon ?? '';
  }

  get statusLabel(): string {
    return FILE_STATUS_CONFIG[this.status]?.label ?? '';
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
