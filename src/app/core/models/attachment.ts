/* ============================================================
 * File Models — مطابق لـ Backend /files routes
 * ============================================================
 *
 * الباك عنده 4 endpoints:
 *   GET /files/view
 *   GET /files/download
 *   GET /files/report/view
 *   GET /files/report/download
 *
 * كلها بترجع Binary stream (PDF/Image)
 * وترجع JSON للأخطاء (403, 404, 400)
 * ============================================================ */

/* ---------------------- Query Params ---------------------- */

/**
 * ✅ Params للـ Attachment (view/download)
 * الباك بيقبل: id أو attachmentId، أو url
 */
export interface AttachmentRequestParams {
  /** ID الـ Attachment (أولوية على url) */
  id?: string;
  /** مسار الـ Attachment النسبي */
  url?: string;
}

/**
 * ✅ Params للـ Report (report/view + report/download)
 * الباك بيقبل: id أو reportId، أو url، أو filename/name
 */
export interface ReportRequestParams {
  /** ID التقرير (أولوية على url/filename) */
  id?: string;
  /** مسار التقرير */
  url?: string;
  /** اسم ملف التقرير */
  filename?: string;
}

/* ---------------------- Error Response ---------------------- */

/**
 * ⚠️ الباك بيرجع ده في حالة الخطأ فقط
 * في حالة النجاح بيرجع binary stream
 */
export interface FileErrorResponse {
  success: false;
  message: string;
}
