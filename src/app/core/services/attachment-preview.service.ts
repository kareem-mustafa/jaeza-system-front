import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';

/**
 * ✅ حالة معاينة المرفق، مشتركة بين كل Components الـعرض/التحميل.
 *
 * ── ليه service مش component per page؟ ──
 * المشروع فيه أكتر من component بيعمل نفس الحاجة دي بالظبط
 * (عرض مرفق / تحميل تقرير PDF) وكل واحد كان بيكرر
 * `window.open('', '_blank')` + `newWindow.location.href = objectUrl`.
 *
 * ❌ الباترن ده **مش بيشتغل في Chrome**:
 *    كروم بيفتح التاب الفاضي، وبعدين **بيتجاهل بصمت** تعيين
 *    `location.href` للـblob URL (اتأكدت بإختبار A/B: التعيين
 *    رجع "ok" والـhref فضل `about:blank`). النتيجة: تاب فاضي
 *    بيبان كأنه ريلود + الـspinner مايفضلش يشتغل. Firefox أبقى
 *    أرحم فبيبان إنه شغال — وده بالظبط الفرق اللي المستخدم شافه.
 *
 * ✅ الحل: Modal واحد shared، يتركّب مرة واحدة في `app.component.html`
 *    وأي component يقدر يفتحه بـ`previewService.open(blob, name)`.
 *    مافيش popups، مافيش ريلود، مافيش حجب من الـpopup blocker.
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
  private readonly state$ = new BehaviorSubject<AttachmentPreviewState>(
    EMPTY_STATE
  );

  /** الـObject URL الحالي — بنحتفظ بيه عشان نعمله revoke */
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
   * بياخد ملكية الـObject URL اللي بيعملها ونعمله revoke أول ما نقفل.
   */
  open(blob: Blob, name?: string | null): void {
    this.releaseUrl();

    this.objectUrl = URL.createObjectURL(blob);
    this.state$.next({
      url: this.objectUrl,
      name: name || 'attachment',
      mime: blob.type || null,
      size: blob.size ?? null,
    });
  }

  /** ✅ فتح المعاينة من رابط موجود (من غير ملكية — مينفعش نعمله revoke) */
  openUrl(url: string, name?: string | null, mime?: string | null): void {
    this.releaseUrl();
    this.objectUrl = null;
    this.state$.next({ url, name: name || 'attachment', mime: mime || null, size: null });
  }

  close(): void {
    this.releaseUrl();
    this.state$.next(EMPTY_STATE);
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
