import { Injectable, inject } from '@angular/core';
import {
  HttpClient,
  HttpParams,
  HttpEvent,
  HttpEventType,
  HttpResponse,
} from '@angular/common/http';
import { Observable, map, filter } from 'rxjs';
import { environment } from '../../environments/environment';
import {
  Attachment,
  AttachmentRequestParams,
  CreateAttachmentDto,
} from '../models/attachment';

@Injectable({ providedIn: 'root' })
export class AttachmentService {
  private http = inject(HttpClient);
  private baseUrl = `${environment.apiUrl}/attachments`;

  // ============ العرض / التحميل ============

  /**
   * جلب الملف كـ Blob لعرضه inline في المتصفح
   * GET /api/attachments/view?url=...
   */
  fetchViewBlob(params: AttachmentRequestParams): Observable<Blob> {
    const httpParams = new HttpParams().set('url', params.url);
    return this.http.get(`${this.baseUrl}/view`, {
      params: httpParams,
      responseType: 'blob',
    });
  }

  /**
   * جلب الملف كـ Blob للتحميل مع اسم الملف من Content-Disposition
   * GET /api/attachments/download?url=...
   */
  fetchDownloadBlob(
    params: AttachmentRequestParams
  ): Observable<{ blob: Blob; fileName: string }> {
    const httpParams = new HttpParams().set('url', params.url);
    return this.http
      .get(`${this.baseUrl}/download`, {
        params: httpParams,
        responseType: 'blob',
        observe: 'response',
      })
      .pipe(
        map((res) => {
          const disposition = res.headers.get('Content-Disposition') ?? '';
          const fileName = this.extractFileName(disposition, 'download');
          return { blob: res.body as Blob, fileName };
        })
      );
  }

  /**
   * إنشاء Object URL للعرض داخل iframe/img
   * ملاحظة: المستدعي مسؤول عن استدعاء URL.revokeObjectURL
   */
  createViewObjectUrl(params: AttachmentRequestParams): Observable<string> {
    return this.fetchViewBlob(params).pipe(
      map((blob) => URL.createObjectURL(blob))
    );
  }

  // ============ التحميل المباشر ============

  /**
   * تحميل الملف مباشرة (يُجبر المتصفح على تنزيله)
   */
  download(
    params: AttachmentRequestParams,
    fallbackFileName = 'download'
  ): Observable<void> {
    return this.fetchDownloadBlob(params).pipe(
      map(({ blob, fileName }) => {
        const objectUrl = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = objectUrl;
        link.download = fileName || fallbackFileName;
        document.body.appendChild(link);
        link.click();
        link.remove();
        URL.revokeObjectURL(objectUrl);
      })
    );
  }

  // ============ الرفع ============

  /**
   * رفع مرفق مع تتبع نسبة التقدم
   */
  upload(
    dto: CreateAttachmentDto
  ): Observable<{ progress: number; attachment?: Attachment }> {
    const formData = new FormData();
    formData.append('file', dto.file);
    if (dto.category) formData.append('category', dto.category);
    if (dto.applicationId) formData.append('applicationId', dto.applicationId);
    if (dto.journalEntryId) formData.append('journalEntryId', dto.journalEntryId);

    return this.http
      .post<Attachment>(this.baseUrl, formData, {
        reportProgress: true,
        observe: 'events',
      })
      .pipe(
        map((event: HttpEvent<Attachment>) => this.toUploadEvent(event)),
        filter(
          (
            e
          ): e is { progress: number; attachment?: Attachment } => e !== null
        )
      );
  }

  // ============ الحذف ============

  remove(attachmentId: string): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/${attachmentId}`);
  }

  // ============ Helpers ============

  /**
   * تحويل HttpEvent إلى شكل موحّد للـ upload progress
   * بيرجع null للأحداث اللي مش محتاجينها
   */
  private toUploadEvent(
    event: HttpEvent<Attachment>
  ): { progress: number; attachment?: Attachment } | null {
    if (event.type === HttpEventType.UploadProgress) {
      const progress = event.total
        ? Math.round((event.loaded * 100) / event.total)
        : 0;
      return { progress };
    }

    if (event instanceof HttpResponse) {
      return { progress: 100, attachment: event.body ?? undefined };
    }

    return null;
  }

  private extractFileName(
    contentDisposition: string,
    fallback: string
  ): string {
    if (!contentDisposition) return fallback;
    const match = /filename\*?=(?:UTF-8'')?["']?([^;"']+)/i.exec(
      contentDisposition
    );
    if (!match) return fallback;
    try {
      return decodeURIComponent(match[1]);
    } catch {
      return match[1];
    }
  }
}
