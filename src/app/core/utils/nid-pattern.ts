// core/utils/nid-pattern.ts
// مطابق لـ regex الـbackend في back-end-jaeza-system/validators/authValidators.js (nidSchema)
export const NID_PATTERN = /^\d{14}$/;

export const NID_ERROR = 'الرقم القومي يجب أن يكون 14 رقماً';

export function isValidNid(value: string): boolean {
  return NID_PATTERN.test((value || '').trim());
}
