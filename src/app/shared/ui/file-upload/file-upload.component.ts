import { Component, EventEmitter, Input, Output } from '@angular/core';
import { FileItemStatus } from '../file-item/file-item.component';

export interface UploadFileView {
  name: string;
  size?: number | string | null;
  url?: string;
  status?: FileItemStatus;
  error?: string;
}

let uploadId = 0;

@Component({
  selector: 'app-file-upload',
  templateUrl: './file-upload.component.html',
  styleUrls: ['./file-upload.component.css'],
})
export class FileUploadComponent {
  readonly inputId = `file-upload-${++uploadId}`;

  @Input() label = 'اختر ملفاً';
  @Input() hint = '';
  @Input() accept = '';
  @Input() multiple = false;
  @Input() disabled = false;
  @Input() files: UploadFileView[] = [];

  @Output() filesSelected = new EventEmitter<File[]>();
  @Output() removeFile = new EventEmitter<number>();

  onSelect(event: Event): void {
    const input = event.target as HTMLInputElement;
    const selected = input.files ? Array.from(input.files) : [];
    if (selected.length) this.filesSelected.emit(selected);
    input.value = '';
  }
}
