import { AcademicRef } from './college-department';

export type UserRole =
  | 'applicant'
  | 'judge'
  | 'admin'
  | 'supervisor';

/**
 * ✅ الدرجات العلمية المسموح بها — مطابقة لـ `SCIENTIFIC_DEGREES`
 * في `validators/authValidators.js` بالباك.
 */
export const SCIENTIFIC_DEGREES = [
  'معيد',
  'مدرس مساعد',
  'مدرس',
  'استاذ مساعد',
  'استاذ',
] as const;

export interface User {
  id: string;
  email: string;
  fullName: string;
  phoneNumber: string;
  role: UserRole;
  NID: string;
  /** الدرجة العلمية (معيد/مدرس/…) — `null` إذا لم يوجد. */
  scientificDegree: string | null;
  /**
   * ✅ ObjectId معبّأ من الباك (academicRef) → `{ _id, title }` أو `null`.
   * استخدم `academicTitle()` / `academicId()` من core/models/college-department
   * إذا كنت تحتاج النص أو الـid فقط.
   */
  university: AcademicRef | null;
  college: AcademicRef | null;
  department: AcademicRef | null;
  isActive: boolean;
  isVerified: boolean;
  createdAt?: string;
}

/* ----------------------------- Login ----------------------------- */

export interface LoginRequest {
  email: string;
  password: string;
}

export interface LoginResponse {
  success: boolean;
  message: string;
  token: string;
  user: User;
}

/* ------------------------- Register First ------------------------- */

export interface RegisterFirstRequest {
  email: string;
}

export interface RegisterFirstResponse {
  success: boolean;
  message: string;
  userId: string;
  email: string;
}

/* ------------------------- Verify Email ------------------------- */

export interface VerifyEmailRequest {
  userId: string;
  otp: string;
}

export interface VerifyEmailResponse {
  success: boolean;
  message: string;
  token: string;
  userId: string;
  email: string;
}

/* ----------------------- Register Complete ----------------------- */

export interface RegisterCompleteRequest {
  userId: string;
  fullName: string;
  password: string;
  phoneNumber: string;
  NID: string;
  university: string;
  college: string;
  department: string;
  scientificDegree?: string;
}

export interface RegisterCompleteResponse {
  success: boolean;
  message: string;
  token: string;
  user: User;
}

/* ---------------------------- Resend OTP ---------------------------- */

export interface ResendOTPResponse {
  success: boolean;
  message: string;
}

/* ------------------------------ Logout ------------------------------ */

export interface LogoutResponse {
  success: boolean;
  message: string;
}

/* ------------------------- Forgot Password ------------------------- */

export interface ForgotPasswordRequest {
  email: string;
}

export interface ForgotPasswordResponse {
  success: boolean;
  message: string;
  userId?: string;
}

/* ---------------------- Verify Reset Password ---------------------- */

export interface ResetPasswordVerifyRequest {
  userId: string;
  otp: string;
}

export interface ResetPasswordVerifyResponse {
  success: boolean;
  message: string;
  resetToken: string;
  userId: string;
}

/* -------------------------- Reset Password -------------------------- */

export interface ResetPasswordRequest {
  resetToken: string;
  newpassword: string;
}

export interface ResetPasswordResponse {
  success: boolean;
  message: string;
}

/* --------------------------- Update User --------------------------- */

/**
 * ✅ مطابق لـ updateUser في الباك
 *
 * ⚠️ ملاحظات مهمة:
 *  - `isActive` و `isVerified` و `role` — للأدمن/رئيس اللجنة فقط
 *    (الباك يرفضها إذا لم يكن المستخدم admin/supervisor)
 *  - `currentPassword` غير مستخدم في الباك حاليًا
 *    (إذا أردت تأمينًا إضافيًا، يلزم تعديل الباك)
 */
export interface UpdateUserRequest {
  fullName?: string;
  password?: string;
  phoneNumber?: string;
  NID?: string;
  university?: string;
  college?: string;
  department?: string;
  scientificDegree?: string;

  /** ⚠️ للأدمن/رئيس اللجنة فقط */
  role?: UserRole;

  /** ⚠️ للأدمن/رئيس اللجنة فقط */
  isActive?: boolean;

  /** ⚠️ للأدمن/رئيس اللجنة فقط */
  isVerified?: boolean;

  /**
   * ⚠️ غير مستخدم في الباك حاليًا — احتياطي للمستقبل
   * (إذا أردت تأمينًا إضافيًا، يلزم تعديل الباك)
   */
  currentPassword?: string;
}

export interface UpdateUserResponse {
  success: boolean;
  message: string;
  /** Only returned when the user updates their own active account. */
  token?: string;
  user: User;
}

/* ------------------------- Create Applicant ------------------------- */

export interface CreateApplicantRequest {
  email: string;
  password: string;
  fullName?: string;
  phoneNumber?: string;
  NID?: string;
  /** مطلوب من الباك للمتقدم/المحكّم */
  university?: string;
  college?: string;
  department?: string;
  scientificDegree?: string;
}

export interface CreateApplicantResponse {
  success: boolean;
  message: string;
  user: User;
}

/* --------------------------- Create Admin --------------------------- */
/* الإيميل وكلمة المرور فقط */

export interface CreateAdminRequest {
  email: string;
  password: string;
  /** إجباري (الباك يرفض إنشاء أدمن/رئيس لجنة بدونها) */
  fullName: string;
  phoneNumber?: string;
  NID?: string;
  /** اختياري للأدمن/رئيس اللجنة */
  university?: string;
  scientificDegree?: string;
}

export interface CreateAdminResponse {
  success: boolean;
  message: string;
  user: User;
}

/* ------------------------ Create Supervisor ------------------------ */
/* الإيميل وكلمة المرور فقط */

export interface CreateSupervisorRequest {
  email: string;
  password: string;
  /** إجباري (الباك يرفض إنشاء أدمن/رئيس لجنة بدونها) */
  fullName: string;
  phoneNumber?: string;
  NID?: string;
  /** اختياري للأدمن/رئيس اللجنة */
  university?: string;
  scientificDegree?: string;
}

export interface CreateSupervisorResponse {
  success: boolean;
  message: string;
  user: User;
}

/* --------------------------- Create Judge --------------------------- */
/* الإيميل وكلمة المرور فقط */

export interface CreateJudgeRequest {
  email: string;
  password: string;
  /** يُولَّد تلقائياً من الإيميل إن لم يُرسل */
  fullName?: string;
  phoneNumber?: string;
  NID?: string;
  /** مطلوب من الباك للمتقدم/المحكّم */
  university?: string;
  college?: string;
  department?: string;
  scientificDegree?: string;
}

export interface CreateJudgeResponse {
  success: boolean;
  message: string;
  user: User;
}

/* ---------------------------- Delete User ---------------------------- */

export interface DeleteUserResponse {
  success: boolean;
  message: string;
}

/* --------------------------- Get User By ID --------------------------- */

export interface GetUserByIdResponse {
  success: boolean;
  message?: string;
  user: User;
}

/* ---------------------------- Get Users ---------------------------- */

/**
 * ✅ مطابق لـ getAllUsers في الباك
 * الباك يُرجِع `users` مباشرة (وليس data)
 */
export interface GetAllUsersResponse {
  success: boolean;
  total: number;
  page: number;
  pages: number;
  users: User[];
}

/* ----------------------------- User Stats ----------------------------- */

export interface UserStats {
  totalUsers: number;

  usersByRole: {
    applicants: number;
    judges: number;
    admins: number;
    supervisors: number;
  };

  usersByStatus: {
    active: number;
    inactive: number;
  };
}

export interface UserStatsResponse {
  success: boolean;
  message?: string;
  data: UserStats;
}

/* ----------------------------- API Error ----------------------------- */

/**
 * شكل عنصر واحد في `errors` عندما يرسله الـbackend كـarray of objects
 * (نفس شكل أخطاء Mongoose).
 */
export interface AuthFieldErrorItem {
  field?: string;
  path?: string;
  name?: string;
  param?: string;
  message?: string;
  msg?: string;
}

/**
 * كل الأشكال التي يحوّلها `parseFieldErrors` إلى حقول: أخطاء zod آتية
 * كـarray of strings ('[email]: رسالة')، أخطاء Mongoose كـarray of objects،
 * أو object عادي { email: 'رسالة' }.
 * `parseAuthFieldErrors` في `core/utils/auth-field-errors.ts` هو الذي يقرؤها.
 */
export type AuthErrorsPayload =
  | string[]
  | AuthFieldErrorItem[]
  | Record<string, string | string[] | { message?: string }>;

export interface AuthError {
  message: string;
  error?: string;
  status?: number;
  /** أخطاء الـbackend المرتبطة بحقل معين، لكي تظهر inline تحت الحقل. */
  errors?: AuthErrorsPayload;
  /**
   * الشكل الأوضح الذي يُرجِعه `middleware/validate.js` لأخطاء Zod:
   * مفهرس بالحقل مباشرة `{ email: 'البريد الإلكتروني غير صالح' }`.
   * يُعطى أولوية في `parseFieldErrors`.
   */
  errorsByField?: Record<string, string>;
  /** رسائل على مستوى الـroot (بلا حقل)، تظهر في الـbanner. */
  global?: string[];
}
