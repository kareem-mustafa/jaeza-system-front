// core/utils/otp-pattern.ts
// مطابق لـ regex الـbackend في back-end-jaeza-system/validators/authValidators.js (otpSchema)
export const OTP_PATTERN = /^\d{6}$/;

export const OTP_ERROR = 'رمز التحقق يجب أن يكون 6 أرقام';

export function isValidOtp(value: string): boolean {
  return OTP_PATTERN.test((value || '').trim());
}
