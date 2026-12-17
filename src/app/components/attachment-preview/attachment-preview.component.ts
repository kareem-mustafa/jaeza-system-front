import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  HostListener,
  Inject,
  OnDestroy,
  OnInit,
} from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { DomSanitizer, SafeResourceUrl, SafeUrl } from '@angular/platform-browser';
import { Subscription } from 'rxjs';
import { OverlayStackService } from '../../core/services/overlay-stack.service';
import {
  AttachmentPreviewService,
  AttachmentPreviewState,
} from '../../core/services/attachment-preview.service';
import { fileIconForName } from '../../shared/ui/file-item/file-item.config';

const EMPTY: AttachmentPreviewState = { url: null, name: null, mime: null, size: null };

/**
 * مودال معاينة المرفق (shared) — يُتركّب مرة واحدة في app.component.html
 * وأي component بيفتحه بـ AttachmentPreviewService.open(blob, name).
 *
 * بنستخدم bypassSecurityTrust لأن الـsanitizer يرفض blob: في <iframe src>
 * (NG0904)، ونحن من يكوّن الـblob URL من request موثّق فلا يوجد مصدر غير موثوق.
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
  private unregisterEscape: (() => void) | null = null;

  constructor(
    private previewService: AttachmentPreviewService,
    private sanitizer: DomSanitizer,
    private cdr: ChangeDetectorRef,
    @Inject(DOCUMENT) private document: Document,
    private stack: OverlayStackService
  ) {}

  ngOnInit(): void {
    this.sub = this.previewService.preview$.subscribe((state) => {
      const url = state.url;

      this.state = state;
      this.imageSrc = url ? this.sanitizer.bypassSecurityTrustUrl(url) : null;
      // الـfragment بيخلي عارض الـPDF يفتح على 100% من غير الـsidebar
      this.frameSrc = url
        ? this.sanitizer.bypassSecurityTrustResourceUrl(`${url}#zoom=100&navpanes=0`)
        : null;

      this.document.body.style.overflow = url ? 'hidden' : '';
      this.unregisterEscape?.();
      this.unregisterEscape = null;
      if (url) {
        this.unregisterEscape = this.stack.register(() => this.close());
      }
      this.cdr.markForCheck();
      // ضمان رسم فوري عند الفتح حتى لو انبعاث الـstate حصل بره أي zone task
      // (markForCheck لوحده بيستنى tick جاي من بره وممكن ميجيش أبدًا).
      if (url) this.cdr.detectChanges();
    });
  }

  ngOnDestroy(): void {
    this.unregisterEscape?.();
    this.sub?.unsubscribe();
    this.document.body.style.overflow = '';
    this.previewService.close();
  }

  @HostListener('document:keydown.escape')
  close(): void {
    if (this.state.url) this.previewService.close();
  }

  fileIcon(): string {
    return fileIconForName(this.state.name);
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

  sizeLabel(): string {
    const bytes = this.state.size;
    if (bytes == null) return '';
    if (bytes < 1024) return `${bytes} بايت`;
    if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} كيلوبايت`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} ميجابايت`;
  }
}