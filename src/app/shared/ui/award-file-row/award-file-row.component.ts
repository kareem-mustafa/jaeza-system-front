import { Component, EventEmitter, Input, Output } from '@angular/core';

/** ملف واحد قابل للعرض/التحميل (اسم ورابط اختياريان كما تأتي من بيانات الطلب). */
export interface AwardFileRef {
  name?: string | null;
  label?: string | null;
  url?: string | null;
  loading?: boolean;
}

/**
 * صف ملف موحّد لصفحات تفاصيل الجوائز الست.
 * يستقبل الملف ويُصدر حدثَي المعاينة والتحميل؛
 * والصفحة صاحبة البيانات تربط الحدثين بدالتيها الحاليتين (viewFile / viewStoredReport).
 * الشكل: أيقونة نوع + اسم الملف + شريحة النوع، وتحتها زران متساويا العرض: «معاينة» أساسي و«تحميل» ثانوي بنص صريح.
 */
@Component({
  selector: 'app-award-file-row',
  templateUrl: './award-file-row.component.html',
  styleUrls: ['./award-file-row.component.css'],
})
export class AwardFileRowComponent {
  /** الملف: كائن {url, name/label} أو رابط مباشر. */
  @Input() file: AwardFileRef | string | null = null;
  /** حالة تحميل/فتح الملف (من الصفحة عبر isFileLoading أو عبر حقل loading في المرجع). */
  @Input() loading = false;
  @Input() disabled = false;
  @Input() disabledReason = '';
  /** سطر إضافي اختياري تحت الاسم (مثل تاريخ التقرير). */
  @Input() meta = '';
  /** تسمية صغيرة اختيارية فوق الاسم (مثل «ملف الإثبات»). */
  @Input() label = '';
  @Input() showDownload = true;

  @Output() preview = new EventEmitter<void>();
  @Output() download = new EventEmitter<void>();

  get fileUrl(): string {
    if (typeof this.file === 'string') return this.file;
    return this.file?.url ?? '';
  }

  get fileName(): string {
    const ref = typeof this.file === 'string' ? null : this.file;
    const direct = ref?.name || ref?.label || '';
    if (direct) return direct;
    const url = this.fileUrl;
    if (!url) return 'ملف';
    let decoded = '';
    try {
      decoded = decodeURIComponent(url.split('/').pop() || '');
    } catch {
      decoded = url.split('/').pop() || '';
    }
    return decoded || 'ملف';
  }

  get busy(): boolean {
    return this.loading || (typeof this.file === 'object' && !!this.file?.loading);
  }

  get isImage(): boolean {
    const source = (this.fileUrl || this.fileName).split('?')[0];
    return /\.(png|jpe?g|gif|webp|bmp|svg)$/i.test(source);
  }

  get icon(): string {
    return this.isImage ? 'fa-file-image' : 'fa-file-pdf';
  }

  get typeLabel(): string {
    return this.isImage ? 'صورة' : 'PDF';
  }
}
