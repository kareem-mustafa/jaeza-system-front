import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, map } from 'rxjs';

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

  /** ✅ الباك بيستخدم /files مش /attachments */
  private readonly baseUrl = `${environment.apiUrl}/files`;

  /* ============================================================
   * Attachments
   * ============================================================ */

  /**
   * GET /files/view?id=xxx أو ?attachmentId=xxx أو ?url=xxx
   * بيرجع Blob (المستخدم بيعمله ObjectURL)
   *
   * ⚠️ في حالة الخطأ، Angular هيرمي error
   * والـ error.error هيكون Blob (لأن responseType: 'blob')
   * استخدم parseBlobError لاستخراج الرسالة
   */
  fetchAttachmentViewBlob(
    params: AttachmentRequestParams
  ): Observable<Blob> {
    return this.http.get(`${this.baseUrl}/view`, {
      params: this.buildAttachmentParams(params),
      responseType: 'blob',
    });
  }

  /**
   * GET /files/download?id=xxx أو ?attachmentId=xxx أو ?url=xxx
   */
  fetchAttachmentDownloadBlob(
    params: AttachmentRequestParams
  ): Observable<Blob> {
    return this.http.get(`${this.baseUrl}/download`, {
      params: this.buildAttachmentParams(params),
      responseType: 'blob',
    });
  }

  /* ============================================================
   * Reports
   * ============================================================ */

  /**
   * GET /files/report/view?id=xxx أو ?reportId=xxx
   *                      أو ?url=xxx أو ?filename=xxx أو ?name=xxx
   * بيرجع Blob (PDF)
   */
  fetchReportViewBlob(
    params: ReportRequestParams
  ): Observable<Blob> {
    return this.http.get(`${this.baseUrl}/report/view`, {
      params: this.buildReportParams(params),
      responseType: 'blob',
    });
  }

  /**
   * GET /files/report/download?id=xxx أو ?reportId=xxx
   *                           أو ?url=xxx أو ?filename=xxx أو ?name=xxx
   */
  fetchReportDownloadBlob(
    params: ReportRequestParams
  ): Observable<Blob> {
    return this.http.get(`${this.baseUrl}/report/download`, {
      params: this.buildReportParams(params),
      responseType: 'blob',
    });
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
   * لأن الباك بيرجع { success, message } كـ JSON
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
   * نبعت id (الأساسي) — الـ alias اختياري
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
   * نبعت id (الأساسي) و filename (الأساسي)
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

    // ✅ نظّف بعد الاستخدام لتجنب memory leak
    URL.revokeObjectURL(objectUrl);
  }
}
