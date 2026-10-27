import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Observable, from, map, switchMap, throwError, timeout } from 'rxjs';

import { environment } from '../../environments/environment';
import {
  AttachmentRequestParams,
  ReportRequestParams,
} from '../models/attachment';
import {
  DEFAULT_ERROR_MESSAGE,
  getSafeErrorMessage,
} from '../utils/error-message';

@Injectable({ providedIn: 'root' })
export class FileService {

  private http = inject(HttpClient);

  /** ✅ الباك يستخدم /files وليس /attachments */
  private readonly baseUrl = `${environment.apiUrl}/files`;

  /**
   * ⏱️ أقصى مدة انتظار لاستجابة الـBlob.
   *
   * ❌ لماذا؟ إذا بدأ الـresponse (200 + جزء من الـbody) وثم توقف —
   *    الـXHR **لا ينتهي أبدًا**. النتيجة: يظل الـspinner يعمل
   *    للأبد و"لا شيء ظهر".
   *
   * ✅ 12 ثانية: يرد الباك في أقل من ثانية عادي، لذا أي شيء بعدها
   *    يبقى هذا مشكلة وليست ملفًا كبيرًا. والقيمة قصيرة لكي يتحرر الـsocket
   *    بسرعة بدلًا من أن يظل lingering مغلقًا ويحبس الطلبات القادمة.
   */
  private static readonly BLOB_TIMEOUT_MS = 12_000;

  /**
   * ✅ حارس الـBlob: timeout + كشف payload الخطأ.
   *
   * `- كل الـBlob methods تمر من هنا، فالإصلاح شامل
   *   (عرض/تحميل مرفقات + تقارير) من غير تكرار.
   */
  private guardBlob<T>(source: Observable<T>): Observable<T> {
    return source.pipe(
      timeout({
        first: FileService.BLOB_TIMEOUT_MS,
        with() {
          return throwError(
            () =>
              new HttpErrorResponse({
                status: 0,
                statusText: 'timeout',
                error: {
                  message:
                    'استغرق تحميل الملف وقتاً طويلاً والاتصال مقطوع. من فضلك حاول مرة أخرى.',
                },
              })
          );
        },
      }),
      switchMap((blob: any) =>
        from(this.detectErrorPayload(blob)).pipe(
          map((message) => {
            if (message) {
              throw new HttpErrorResponse({
                status: 200,
                statusText: message,
                error: { message },
              });
            }
            return blob as T;
          })
        )
      )
    );
  }

  /**
   * ✅ إذا كان الردّ في الحقيقة **رسالة خطأ JSON** وليس ملفًا،
   *    نستخرجها بدلًا من عرض blob فارغ (فالـUI يظهر فارغًا/بلا شيء).
   */
  private async detectErrorPayload(blob: any): Promise<string | null> {
    if (!(blob instanceof Blob)) return null;
    // ملف صغير جدًا لن يكون ملفًا مفروضًا على الغالب
    if (blob.size > 2048) return null;

    try {
      const text = (await blob.text()).trim();
      if (!text.startsWith('{') && !text.startsWith('[')) return null;
      const json = JSON.parse(text);
      const message =
        json?.message || json?.error?.message || json?.error || null;
      return typeof message === 'string' && message.trim() ? message : null;
    } catch {
      return null;
    }
  }

  /* ============================================================
   * Attachments
   * ============================================================ */

  /**
   * GET /files/view?id=xxx أو ?attachmentId=xxx أو ?url=xxx
   * يعيد Blob (يقوم المستخدم بعمل ObjectURL عليه)
   *
   * ⚠️ في حالة الخطأ، Angular هيرمي error
   * والـ error.error هيكون Blob (لأن responseType: 'blob')
   * استخدم parseBlobError لاستخراج الرسالة
   */
  fetchAttachmentViewBlob(
    params: AttachmentRequestParams
  ): Observable<Blob> {
    return this.guardBlob(
      this.http.get(`${this.baseUrl}/view`, {
        params: this.buildAttachmentParams(params),
        responseType: 'blob',
      })
    );
  }

  /**
   * GET /files/download?id=xxx أو ?attachmentId=xxx أو ?url=xxx
   */
  fetchAttachmentDownloadBlob(
    params: AttachmentRequestParams
  ): Observable<Blob> {
    return this.guardBlob(
      this.http.get(`${this.baseUrl}/download`, {
        params: this.buildAttachmentParams(params),
        responseType: 'blob',
      })
    );
  }

  /* ============================================================
   * Reports
   * ============================================================ */

  /**
   * GET /files/report/view?id=xxx أو ?reportId=xxx
   *                      أو ?url=xxx أو ?filename=xxx أو ?name=xxx
   * يعيد Blob (PDF)
   */
  fetchReportViewBlob(
    params: ReportRequestParams
  ): Observable<Blob> {
    return this.guardBlob(
      this.http.get(`${this.baseUrl}/report/view`, {
        params: this.buildReportParams(params),
        responseType: 'blob',
      })
    );
  }

  /**
   * GET /files/report/download?id=xxx أو ?reportId=xxx
   *                           أو ?url=xxx أو ?filename=xxx أو ?name=xxx
   */
  fetchReportDownloadBlob(
    params: ReportRequestParams
  ): Observable<Blob> {
    return this.guardBlob(
      this.http.get(`${this.baseUrl}/report/download`, {
        params: this.buildReportParams(params),
        responseType: 'blob',
      })
    );
  }

  /* ============================================================
   * Object URL Helpers (للعرض داخل iframe/img)
   * ============================================================ */

  /**
   * إنشاء Object URL للـ Attachment (view)
   * ⚠️ المستدعي مسؤول عن URL.revokeObjectURL
   */
  createAttachmentViewUrl(
    params: AttachmentRequestParams
  ): Observable<string> {
    return this.fetchAttachmentViewBlob(params).pipe(
      map((blob) => URL.createObjectURL(blob))
    );
  }

  /**
   * إنشاء Object URL للـ Report (view)
   * ⚠️ المستدعي مسؤول عن URL.revokeObjectURL
   */
  createReportViewUrl(
    params: ReportRequestParams
  ): Observable<string> {
    return this.fetchReportViewBlob(params).pipe(
      map((blob) => URL.createObjectURL(blob))
    );
  }

  /* ============================================================
   * Direct Download (يُجبر المتصفح على التنزيل)
   * ============================================================ */

  /**
   * تحميل Attachment مباشرة
   */
  downloadAttachment(
    params: AttachmentRequestParams,
    fallbackFileName = 'attachment'
  ): Observable<void> {
    return this.fetchAttachmentDownloadBlob(params).pipe(
      map((blob) => this.triggerDownload(blob, fallbackFileName))
    );
  }

  /**
   * تحميل Report مباشرة
   */
  downloadReport(
    params: ReportRequestParams,
    fallbackFileName = 'report.pdf'
  ): Observable<void> {
    return this.fetchReportDownloadBlob(params).pipe(
      map((blob) => this.triggerDownload(blob, fallbackFileName))
    );
  }

  /* ============================================================
   * Error Handling Helper
   * ============================================================ */

  /**
   * ✅ helper لتحويل Blob error إلى JSON
   * لأن الباك يُرجِع { success, message } كـ JSON
   * لكن Angular بيعامله كـ Blob لما responseType: 'blob'
   */
  async parseBlobError(error: any): Promise<string> {
    let message = DEFAULT_ERROR_MESSAGE;
    const isBlobError = error?.error instanceof Blob;

    if (isBlobError) {
      try {
        const text = await error.error.text();
        try {
          const json = JSON.parse(text);
          message = getSafeErrorMessage(json, DEFAULT_ERROR_MESSAGE);
        } catch {
          message = getSafeErrorMessage(text, DEFAULT_ERROR_MESSAGE);
        }
      } catch {
        message = DEFAULT_ERROR_MESSAGE;
      }
    } else {
      message = getSafeErrorMessage(error, DEFAULT_ERROR_MESSAGE);
    }

    if (error && typeof error === 'object') {
      try {
        error.message = message;
      } catch {
        // Error normalization must not make the fallback unreadable.
      }
    }

    return message;
  }

  /* ============================================================
   * Private Helpers
   * ============================================================ */

  /**
   * ✅ بناء HttpParams للـ Attachment
   * الباك بيقبل: id أو attachmentId (نفس المعنى)، أو url
   * نرسل id (الأساسي) — الـ alias اختياري
   */
  private buildAttachmentParams(
    params: AttachmentRequestParams
  ): HttpParams {
    let httpParams = new HttpParams();

    // ✅ id له أولوية
    const id = params.id || params.attachmentId;
    if (id) {
      httpParams = httpParams.set('id', id);
    } else if (params.url) {
      httpParams = httpParams.set('url', params.url);
    }

    return httpParams;
  }

  /**
   * ✅ بناء HttpParams للـ Report
   * الباك بيقبل: id أو reportId، أو url، أو filename أو name
   * نرسل id (الأساسي) و filename (الأساسي)
   */
  private buildReportParams(
    params: ReportRequestParams
  ): HttpParams {
    let httpParams = new HttpParams();

    // ✅ id له أولوية
    const id = params.id || params.reportId;
    if (id) {
      httpParams = httpParams.set('id', id);
    } else if (params.url) {
      httpParams = httpParams.set('url', params.url);
    } else {
      // ✅ filename أو name (نفس المعنى)
      const filename = params.filename || params.name;
      if (filename) {
        httpParams = httpParams.set('filename', filename);
      }
    }

    return httpParams;
  }

  /**
   * إنشاء رابط تحميل مؤقت + ضغط عليه + تنظيف
   */
  private triggerDownload(blob: Blob, fileName: string): void {
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();

    // ✅ Cleanup مؤجّل — **مهم جدًا**.
    // الـ`revokeObjectURL` الفوري يلغي التحميل في نصه: المتصفح
    // يبدأ بقراءة الـBlob **بعد** أن يعود `click()`، فإلغاء الرابط
    // في نفس اللحظة كان يجعل الملف الكبير يتوقف ولا يكتمل.
    // بنستنى ثانية كاملة قبل الإلغاء كاحتياط.
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  }
}
