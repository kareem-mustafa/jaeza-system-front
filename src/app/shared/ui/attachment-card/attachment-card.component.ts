import { Component, EventEmitter, Input, Output } from '@angular/core';

/**
 * كارت مرفق في صفحات التفاصيل (نمط hd-file-card) — جاهز للعرض،
 * وأثناء فتحه/تحميله تظهر أيقونة دوّارة وتعطيل الزر كما كان.
 */
@Component({
  selector: 'app-attachment-card',
  templateUrl: './attachment-card.component.html',
  styleUrls: ['./attachment-card.component.css'],
})
export class AttachmentCardComponent {
  @Input() label = '';
  @Input() name = '';
  @Input() url: string | null = null;
  @Input() isImage = false;
  @Input() loading = false;

  @Output() view = new EventEmitter<void>();
  @Output() download = new EventEmitter<void>();

  get icon(): string {
    return this.isImage ? 'fa-file-image' : 'fa-file-pdf';
  }
}
