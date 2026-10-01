import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  OnDestroy,
  OnInit,
} from '@angular/core';
import { DomSanitizer, SafeResourceUrl, SafeUrl } from '@angular/platform-browser';
import { Subscription } from 'rxjs';
import {
  AttachmentPreviewService,
  AttachmentPreviewState,
} from '../../core/services/attachment-preview.service';

const EMPTY: AttachmentPreviewState = {
  url: null,
  name: null,
  mime: null,
  size: null,
};

/**
 * ✅ Modal معاينة المرفق — **shared** بين كل الصفحات.
 *
 * بيتركّب **مرة واحدة** في `app.component.html`، وأي component
 * بيفتحه بـ`AttachmentPreviewService.open(blob, name)`.
 *
 * ⚠️ ليه `bypassSecurityTrust`؟
 *   الـAngular sanitizer بيرفض `blob:` في `SecurityContext.RESOURCE_URL`
 *   (الـ`<iframe src>`) وبيطلّع `NG0904: unsafe value used in a resource
 *   URL context` — فالـPDF كان هيكسر الصفحة. إحنا بنعمل الـblob URL
 *   بنفسنا من Blob جاي بـauthenticated request، فمافيش مصدر غير موثوق.
 */
@Component({
  selector: 'app-attachment-preview',
  templateUrl: './attachment-preview.component.html',
  styleUrls: ['./attachment-preview.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AttachmentPreviewComponent implements OnInit, OnDestroy {
  state: AttachmentPreviewState = EMPTY;

  imageSrc: SafeUrl | null = null;
  frameSrc: SafeResourceUrl | null = null;

  private sub?: Subscription;

  constructor(
    private previewService: AttachmentPreviewService,
    private sanitizer: DomSanitizer,
    private cdr: ChangeDetectorRef
  ) {}

ngOnInit(): void {
  this.sub = this.previewService.preview$.subscribe((state) => {
    this.state = state;
    this.imageSrc = state.url
      ? this.sanitizer.bypassSecurityTrustUrl(state.url)
      : null;

    // ✅ الـPDF viewer بيقرا الـfragment (#zoom=100) ويفتح على 100%
    this.frameSrc = state.url
  ? this.sanitizer.bypassSecurityTrustResourceUrl(
      `${state.url}#zoom=100&navpanes=0`
    )
  : null;

    this.cdr.markForCheck();
  });
}

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
    this.previewService.close();
  }

  close(): void {
    this.previewService.close();
  }

  isImage(): boolean {
    return this.previewService.isImage(this.state);
  }

  isPdf(): boolean {
    return this.previewService.isPdf(this.state);
  }

  download(): void {
    this.previewService.download(this.state);
  }

  /** ✅ اسم الملف + حجمه بشكل مقروء */
  sizeLabel(): string {
    const bytes = this.state.size;
    if (bytes == null) return '';
    if (bytes < 1024) return `${bytes} بايت`;
    if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} كيلوبايت`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} ميجابايت`;
  }
}
