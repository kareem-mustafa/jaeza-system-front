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
 * وترجع JSON للأخطاء (400, 403, 404)
 * ============================================================ */

/* ---------------------- Query Params ---------------------- */

/**
 * ✅ Params للـ Attachment (view/download)
 *
 * الباك بيقبل:
 *   - id أو attachmentId   (أولوية)
 *   - url
 *
 * Controller:
 *   id: req.query.id || req.query.attachmentId
 *   url: req.query.url
 */
export interface AttachmentRequestParams {
  /** ID الـ Attachment (أولوية على url) */
  id?: string;
  /** alias لـ id — نفس المعنى */
  attachmentId?: string;
  /** مسار الـ Attachment النسبي */
  url?: string;
}

/**
 * ✅ Params للـ Report (report/view + report/download)
 *
 * الباك بيقبل:
 *   - id أو reportId          (أولوية)
 *   - url
 *   - filename أو name        (للبحث في Report.filename)
 *
 * Controller:
 *   id: req.query.id || req.query.reportId
 *   url: req.query.url
 *   filename: req.query.filename || req.query.name
 */
export interface ReportRequestParams {
  /** ID التقرير (أولوية على url/filename) */
  id?: string;
  /** alias لـ id — نفس المعنى */
  reportId?: string;
  /** مسار التقرير */
  url?: string;
  /** اسم ملف التقرير */
  filename?: string;
  /** alias لـ filename — نفس المعنى */
  name?: string;
}

/* ---------------------- Error Response ---------------------- */

/**
 * ⚠️ الباك بيرجع ده في حالة الخطأ فقط
 * في حالة النجاح بيرجع binary stream
 *
 * Status codes:
 *   400 → معاملات ناقصة أو ID غير صالح
 *   403 → غير مصرح بالوصول
 *   404 → الملف غير موجود
 */
export interface FileErrorResponse {
  success: false;
  message: string;
}
