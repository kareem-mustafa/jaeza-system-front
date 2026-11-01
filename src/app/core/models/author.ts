/**
 * ✅ Author — مطابق لـ backend `models/global/Author.js`
 *    و endpoints `/api/authors` (controller/global/authors.js)
 *
 * المؤلف مربوط بـ`owner` (صاحب التطبيق)، والبيانات الأكاديمية
 * نص حر (university/college/department) لأن المؤلف ممكن يكون من
 * خارج جامعة قنا (belongsToQU = false).
 */
export interface Author {
  _id: string;
  owner?: string;
  belongsToQU: boolean;
  nationalId?: string;
  nameAr: string;
  nameEn: string;
  email: string;
  university?: string;
  college?: string;
  department?: string;
  job: string;
  academicDegree: string;
  createdAt?: string;
  updatedAt?: string;
}

/** Payload لإنشاء/تعديل مؤلف (POST / PUT) */
export interface AuthorPayload {
  belongsToQU: boolean;
  nationalId?: string;
  nameAr: string;
  nameEn: string;
  email: string;
  university?: string;
  college?: string;
  department?: string;
  job: string;
  academicDegree: string;
}

/**
 * GET /api/authors?search=&belongsToQU=&owner=&page=&limit=
 *
 * `owner` = جلب مؤلفات مستخدم آخر (صاحب الطلب الذي يُراجَع).
 *   مسموح للأدوار: judge / admin / supervisor، وأي دور آخر
 *   تُعيد الخلفية «مؤلفاتي» بدلًا من الرفض.
 */
export interface AuthorListParams {
  search?: string;
  belongsToQU?: boolean;
  owner?: string;
  /** جلب أسماء مؤلفين محددين بمعرّفاتهم (GET /api/authors?ids=a,b,c) */
  ids?: string[];
  page?: number;
  limit?: number;
}

export interface AuthorListPagination {
  page: number;
  limit: number;
  total: number;
  pages: number;
}

export interface AuthorListResponse {
  success: boolean;
  data: Author[];
  pagination: AuthorListPagination;
}

export interface AuthorResponse {
  success: boolean;
  message?: string;
  data: Author;
}

export interface DeleteAuthorResponse {
  success: boolean;
  message: string;
}
