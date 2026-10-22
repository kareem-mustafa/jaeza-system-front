// core/utils/email-pattern.ts
// مطابق لـ regex الـbackend في back-end-jaeza-system/validators/authValidators.js (emailSchema)
//
// ⚠️ الـregex نفسه دلوقتي بيجي من الباك (GET /api/config/form-rules → patterns.universityEmail)
//    والقيمة الثابتة دي بس fallback لو الباك لسه ما ردّش.
import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

export const UNI_EMAIL_PATTERN = /^(?!.*@@)(?=.*@)\S*(svu|svnu)\.edu\.eg$/;

export const UNI_EMAIL_ERROR =
  'البريد الإلكتروني يجب أن ينتهي بـ svu.edu.eg أو svnu.edu.eg';

export function isValidUniversityEmail(value: string): boolean {
  return UNI_EMAIL_PATTERN.test((value || '').trim().toLowerCase());
}

/**
 * Validator للاستعمال مع Angular Forms (بنرجّع error key اسمه pattern عشان الـtemplates القديمة)
 * @param pattern regex من الباك (لو اتحمّل)، وإلا الـfallback الثابت.
 */
export function universityEmailValidator(pattern?: RegExp): ValidatorFn {
  const regex = pattern ?? UNI_EMAIL_PATTERN;
  return (control: AbstractControl): ValidationErrors | null => {
    const value = control.value;
    if (value == null || value === '') {
      return null; // required هيتولى بيها
    }
    return regex.test(String(value).trim().toLowerCase())
      ? null
      : { pattern: { requiredPattern: String(regex), actualValue: value } };
  };
}
