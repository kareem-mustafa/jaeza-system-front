// models/report.ts

/* ============================================================
   Reports — Models
   مطابق 100% للباك /reports
============================================================ */

import { User } from './auth';
import { Prize } from './prize';
import { Award } from './award';
import { Category } from './category';

/* ============================================================
   Report Entity
============================================================ */

/**
 * ✅ Report — كما يُرجِعه الباك بعد الـ populate
 * الباك يعمل populate على:
 *  - applicantId (fullName email NID college department)
 *  - type (title) — Prize
 *  - category (title) — Category
 *  - awardId (title status) — Award
 */
export interface Report {
  _id: string;

  /** populated بـ { fullName, email, NID, college, department } */
  applicantId?: string | Partial<User> | null;

  /** صاحب التقرير: من أنشأه أو رفعه (populated بـ { fullName, role }) */
  createdBy?: string | Partial<User> | null;

  /** ObjectId للـ Application — قد يأتي populated بـ { referenceCode, applicantId, ... } */
  applicationId?: string | Partial<ApplicationRef> | null;

  /** populated بـ { _id, title } */
  type?: string | Partial<Prize> | null;

  /** populated بـ { _id, title, status } */
  awardId?: string | Partial<Award> | null;

  /** populated بـ { _id, title } */
  category?: string | Partial<Category> | null;

  /** اسم ملف التقرير على السيرفر */
  filename?: string;

  /**
   * نوع ملف التقرير في الباك (`models/global/Report.js`):
   *  - "generated" → تقرير مولَّد آليًا من الطلب
   *  - "upload"    → التقرير الموقّع (بعد الإمضاء) المرفوع يدويًا
   */
  fileType?: 'upload' | 'generated';

  /** المستخدم الذي رفع/ولّد التقرير — يُرجِعه الباك عند توفره (لصلاحية المحكّم: uploaded_by) */
  uploadedBy?: string | Partial<User> | null;

  /** دور صاحب التقرير: "supervisor" | "judge" — يُرجِعه الباك عند توفره */
  ownerRole?: string | null;

  /** دور رافع التقرير في الباك (admin/supervisor/judge) — يُرجِعه الباك عند الرفع الموقّع */
  uploaderRole?: string | null;

  createdAt?: string;
  updatedAt?: string;
}

/** شكل الـ Application عند الـ populate داخل Report */
export interface ApplicationRef {
  _id?: string;
  id?: string;
  referenceCode?: string;
  /** حالة الطلب — تُدمج من الباك (attachReferenceCodes) لفلاتر الواجهة */
  status?: string;
  /** تاريخ إنشاء الطلب — تُدمج من الباك كذلك */
  createdAt?: string;
  applicantId?: string | Partial<User> | null;
  userId?: string | Partial<User> | null;
  awardId?: string | Partial<Award> | null;
  category?: string | Partial<Category> | null;
}

/* ============================================================
   Responses
============================================================ */

/**
 * ✅ GET /reports/:id
 * Response shape: { success, data: Report }
 */
export interface ReportResponse {
  success: boolean;
  message?: string;
  data: Report;
}

/**
 * ✅ GET /reports
 * ✅ GET /reports/judge/:judgeId
 * ✅ GET /reports/user/:userId
 * ✅ GET /reports/application/:applicationId
 * ✅ GET /reports/award/:awardId
 *
 * Response shape: { success, total, page, pages, data: Report[] }
 */
export interface ReportsResponse {
  success: boolean;
  message?: string;
  total: number;
  page: number;
  pages: number;
  data: Report[];
}

/**
 * ✅ DELETE /reports/:id
 * Response shape: { success, message, fileDeleted }
 *
 * fileDeleted = true  → حُذف الملف من القرص بنجاح
 * fileDeleted = false → حُذف التقرير من الـ DB فقط وفشل حذف الملف
 */
export interface DeleteReportResponse {
  success: boolean;
  message: string;
  fileDeleted: boolean;
}

/**
 * ✅ Error response
   */
