import { Injectable, NgZone } from '@angular/core';
import { BehaviorSubject } from 'rxjs';

/**
 * ✅ حالة معاينة المرفق، مشتركة بين كل Components الـعرض/التحميل.
 *
 * ── لماذا service وليس component per page؟ ──
 * المشروع فيه أكتر من component يعمل نفس الشيء بالضبط
 * (عرض مرفق / تحميل تقرير PDF) وكان ذلك يُكرَّر في كل مكان
 * `window.open('', '_blank')` + `newWindow.location.href = objectUrl`.
 *
 * ❌ هذا الباترن **لا يعمل في Chrome**:
 *    يفتح Chrome التبويب الفارغ، ثم **يتجاهل بصمت** تعيين
 *    `location.href` للـblob URL (تأكدنا باختبار A/B: أعاد التعيين
 *    "ok" وبقي الـhref على `about:blank`). النتيجة: تبويب فارغ
 *    يبدو كأنه ريلود + يعمل الـspinner بلا قيمة. Firefox أرحم
 *    فيظهر أنه يعمل — وهذا بالضبط الفرق الذي شاهده المستخدم.
 *
 * ✅ الحل: Modal واحد shared، يُركّب مرة واحدة في `app.component.html`
 *    وأي component يستطيع فتحه بـ`previewService.open(blob, name)`.
 *    لا popups، لا ريلود، لا حجب من الـpopup blocker.
 */
export interface AttachmentPreviewState {
  /** رابط الـblob المعروض (نص خام — للـdownload محتاج href عادي) */
  url: string | null;
  name: string | null;
  mime: string | null;
  size: number | null;
}

const EMPTY_STATE: AttachmentPreviewState = {
  url: null,
  name: null,
  mime: null,
  size: null,
};

@Injectable({ providedIn: 'root' })
export class AttachmentPreviewService {
  constructor(private readonly zone: NgZone) {}

  private readonly state$ = new BehaviorSubject<AttachmentPreviewState>(
    EMPTY_STATE
  );

  /**
   * الانبعاث دايمًا جوه Angular zone — منادي `open()` ممكن يكون بره الـzone
   * (Promise/FileReader/async callback من مصدر خارجي)، وبدون ده الـstate
   * بيتحدّث بس مفيش change-detection tick فالمودال مبيترسمش أبدًا.
   */
  private emit(state: AttachmentPreviewState): void {
    this.zone.run(() => this.state$.next(state));
  }

  /** الـObject URL الحالي — نغلق به لعمل revoke */
  private objectUrl: string | null = null;

  readonly preview$ = this.state$.asObservable();

  /** ✅ آخر حالة (للاستخدام المتزامن) */
  get snapshot(): AttachmentPreviewState {
    return this.state$.value;
  }

  get isOpen(): boolean {
    return this.state$.value.url !== null;
  }

  /**
   * ✅ فتح المعاينة من Blob.
   * يقتني ملكية الـObject URL التي أنشأها ونعمله revoke أول ما نقفل.
   */
  open(blob: Blob, name?: string | null): void {
    this.releaseUrl();

    this.objectUrl = URL.createObjectURL(blob);
    this.emit({
      url: this.objectUrl,
      name: name || 'attachment',
      mime: blob.type || null,
      size: blob.size ?? null,
    });
  }

  /** ✅ فتح المعاينة من رابط موجود (دون ملكية — لا يستطيع عمله revoke) */
  openUrl(url: string, name?: string | null, mime?: string | null): void {
    this.releaseUrl();
    this.objectUrl = null;
    this.emit({ url, name: name || 'attachment', mime: mime || null, size: null });
  }

  close(): void {
    this.releaseUrl();
    this.emit(EMPTY_STATE);
  }

  /** ✅ تحرير الـObject URL (idempotent) */
  private releaseUrl(): void {
    if (!this.objectUrl) return;
    URL.revokeObjectURL(this.objectUrl);
    this.objectUrl = null;
  }

  /** ✅ هل المعروض صورة؟ */
  isImage(state: AttachmentPreviewState): boolean {
    return !!state.mime?.startsWith('image/');
  }

  /** ✅ هل المعروض PDF؟ */
  isPdf(state: AttachmentPreviewState): boolean {
    return (
      state.mime === 'application/pdf' ||
      !!state.name?.toLowerCase().endsWith('.pdf')
    );
  }

  /** ✅ تحميل الملف المعروض */
  download(state: AttachmentPreviewState): void {
    if (!state.url) return;
    const link = document.createElement('a');
    link.href = state.url;
    link.download = state.name || 'attachment';
    document.body.appendChild(link);
    link.click();
    link.remove();
  }
}
