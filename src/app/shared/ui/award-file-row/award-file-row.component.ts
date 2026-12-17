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
  /** ترتيب الملف بين ملفات البند نفسه (1-based) وعددها. */
  @Input() position: number | null = null;
  @Input() total: number | null = null;
  /** عدد ملفات البند نفسه — يظهر بجانب التسمية القصيرة «× N». */
  @Input() count: number | null = null;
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

  /** سطر التسمية أعلى الاسم، مثل «الملف الخاص بشهادة النشر». يُخفى إن لم تُمرَّر تسمية. */
  get caption(): string {
    const label = this.shortLabel;
    if (!label) return '';
    const count = Number(this.count ?? this.total ?? 1) || 1;
    return `${label} × ${count}`;
  }

  /** تسمية قصيرة للبند: «جائزة عالمية» بدل الجملة الكاملة. */
  private get shortLabel(): string {
    const label = String(this.label || '').trim();
    if (!label) return '';
    const tier = label.match(/^(?:جائزة أو منحة أو براءة اختراع)\s+(.+)$/);
    if (tier) return `جائزة ${tier[1]}`;
    return label;
  }

  /**
   * الاسم كما يُعرض: يُقصّ من المنتصف عند الطول، والامتداد (.png / .pdf) يبقى ظاهرًا دائمًا.
   */
  get displayName(): string {
    let name = this.fileName;
    const rawLabel = String(this.label || '').trim();
    if (rawLabel && name.startsWith(rawLabel)) name = name.slice(rawLabel.length).trim();
    if (!name) name = this.fileName;
    const dot = name.lastIndexOf('.');
    const hasExt = dot > 0 && name.length - dot <= 6;
    const ext = hasExt ? name.slice(dot) : '';
    const base = hasExt ? name.slice(0, dot) : name;
    if (base.length <= 34) return name;
    const head = base.slice(0, 20).trim();
    const tail = base.slice(-10).trim();
    return `${head}…${tail}${ext}`;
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
