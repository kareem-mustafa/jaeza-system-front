/**
 * ✅ college/department بقوا ObjectId في الـbackend (models/global/User.js)
 * وبيترجعوا معبّأين كـ `{ _id, title }` عن طريق `academicRef` في
 * controller/global/auth.js.
 *
 * مطابق لـ:
 *   - models/global/College.js
 *   - models/global/Department.js
 *   - controller/global/collegeDepartment.js
 *   - routes/global/collegeDepartment.js
 */

/** مرجع أكاديمي واحد (الكلية أو القسم) بالشكل اللي بيطلع من الباك. */
export interface AcademicRef {
  _id: string;
  title: string | null;
}

/**
 * الشكل المقبول من الـforms/الباك:
 *  - `{ _id, title }` → populate ناجح
 *  - `string`         → ObjectId خام (مفيش populate)
 *  - `null`/`undefined` → مفيش اختيار
 */
export type AcademicRefLike = AcademicRef | string | null | undefined;

export interface University {
  _id: string;
  title: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface College {
  _id: string;
  title: string;
  /** معرّف الجامعة صاحبة الكلية (ObjectId خام في شجرة `with-departments`). */
  university?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface Department {
  _id: string;
  title: string;
  /** بيطلع `{ _id, title }` بعد populate أو `string` خام في `/:collegeId/departments`. */
  college: AcademicRefLike;
  createdAt?: string;
  updatedAt?: string;
}

/** كل كليات الجامعة ومعها أقسامها — من `GET /colleges/with-departments`. */
export interface CollegeWithDepartments extends College {
  departments: Pick<Department, '_id' | 'title' | 'college'>[];
}

/* ----------------------------- Responses ----------------------------- */

export interface CollegeResponse {
  success: boolean;
  message?: string;
  data: College;
}

export interface CollegesResponse {
  success: boolean;
  data: College[];
}

export interface DepartmentResponse {
  success: boolean;
  message?: string;
  data: Department;
}

export interface DepartmentsResponse {
  success: boolean;
  data: Department[];
}

export interface CollegeTreeResponse {
  success: boolean;
  data: CollegeWithDepartments[];
  /** كل الجامعات — بيطلع مع `GET /colleges/with-departments`. */
  universities?: University[];
}

/** كل جامعات النظام مع كلياتها وأقسامها — `GET /universities/tree`. */
export interface UniversityWithColleges {
  _id: string;
  title: string;
  createdAt?: string;
  updatedAt?: string;
  colleges: {
    _id: string;
    title: string;
    university: string;
    departments: Pick<Department, '_id' | 'title' | 'college'>[];
  }[];
}

export interface UniversityResponse {
  success: boolean;
  message?: string;
  data: University;
}

export interface UniversitiesResponse {
  success: boolean;
  data: University[];
}

export interface UniversityTreeResponse {
  success: boolean;
  data: UniversityWithColleges[];
}

export interface DeleteCollegeDepartmentResponse {
  success: boolean;
  message: string;
}

/* ------------------------------ Helpers ------------------------------ */

/**
 * ✅ استخراج اسم الكلية/القسم من أي شكل (populate، ObjectId خام، أو null).
 * نفس منطق `academicTitle` في utils/academicRefs.js بالباك.
 */
export const academicTitle = (value: AcademicRefLike): string => {
  if (value === null || value === undefined || value === '') return '';
  if (typeof value === 'object') return value.title || '';
  return '';
};

/** استخراج الـ_id (بصيغة string) من أي شكل — مفيد لحذف/تعديل. */
export const academicId = (value: AcademicRefLike): string => {
  if (value === null || value === undefined || value === '') return '';
  if (typeof value === 'object') return value._id || '';
  return value;
};
