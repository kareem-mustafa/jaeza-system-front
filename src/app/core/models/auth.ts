// models/user.model.ts
export interface User {
  id: string;
  email: string;
  username: string;
  fullName: string;
  phoneNumber: string;
  role: 'user' | 'admin' | 'applicant';
   isRegistrationComplete?: boolean;
  NID: string;
  college: string;
  department: string;
  isActive: boolean;
  isVerified: boolean;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface RegisterFirstRequest {
  email: string;
}

export interface RegisterFirstResponse {
  message: string;
  userId: string;
  email: string;
}

export interface VerifyEmailRequest {
  userId: string;
  otp: string;
}

export interface VerifyEmailResponse {
  message: string;
  token: string;
  userId: string;
  email: string;
}

export interface RegisterCompleteRequest {
  userId: string;
  username: string;
  fullName: string;
  password: string;
  phoneNumber: string;
  NID: string;
  college: string;
  department: string;
}

export interface RegisterCompleteResponse {
  message: string;
  token: string;
  user: User;
}

export interface LoginResponse {
  message: string;
  token: string;
  user: User;
}

export interface ResendOTPResponse {
  message: string;
}

export interface ForgotPasswordRequest {
  email: string;
}

export interface ForgotPasswordResponse {
  exists: boolean;
  message: string;
  userId?: string;
}

export interface ResetPasswordRequest {
  userId: string;
  otp: string;
  newpassword: string;
}

export interface ResetPasswordResponse {
  message: string;
}

export interface UpdateUserRequest {
  username?: string;
  fullName?: string;
  password?: string;
  phoneNumber?: string;
  NID?: string;
  college?: string;
  department?: string;
}

export interface UpdateUserResponse {
  message: string;
  token: string;
  user: User;
}

export interface CreateApplicantRequest {
  username: string;
  email: string;
  password: string;
  fullName?: string;
  phoneNumber?: string;
  NID?: string;
  college?: string;
  department?: string;
}

export interface CreateApplicantResponse {
  message: string;
  user: User;
}

export interface DeleteUserResponse {
  message: string;
}

export interface AuthError {
  message: string;
  error?: string;
}
// models/auth.ts
export interface ResetPasswordVerifyRequest {
  userId: string;
  otp: string;
}

export interface ResetPasswordVerifyResponse {
  message: string;
  resetToken: string;
  userId: string;
}
