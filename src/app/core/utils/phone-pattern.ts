// core/utils/phone-pattern.ts
// مطابق لـ regex الـbackend في back-end-jaeza-system/validators/authValidators.js (phoneSchema)
export const EGYPT_PHONE_PATTERN = /^(01)(0|1|2|5)[0-9]{8}$/;

export const EGYPT_PHONE_ERROR =
  'رقم الهاتف غير صالح (يجب أن يبدأ بـ 010، 011، 012، 015 ويتبعه 8 أرقام)';

export function isValidEgyptianPhone(value: string): boolean {
  return EGYPT_PHONE_PATTERN.test((value || '').trim());
}
