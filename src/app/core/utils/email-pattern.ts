// core/utils/email-pattern.ts
// مطابق لـ regex الـbackend في back-end-jaeza-system/validators/authValidators.js (emailSchema)
import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

export const UNI_EMAIL_PATTERN = /^(?!.*@@)(?=.*@)\S*(svu|svnu)\.edu\.eg$/;

export const UNI_EMAIL_ERROR =
  'البريد الإلكتروني يجب أن ينتهي بـ svu.edu.eg أو svnu.edu.eg';

export function isValidUniversityEmail(value: string): boolean {
  return UNI_EMAIL_PATTERN.test((value || '').trim().toLowerCase());
}

// Validator للاستعمال مع Angular Forms (بنرجّع error key اسمه pattern عشان الـtemplates القديمة)
export function universityEmailValidator(): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const value = control.value;
    if (value == null || value === '') {
      return null; // required هيتولى بيها
    }
    return isValidUniversityEmail(String(value))
      ? null
      : { pattern: { requiredPattern: String(UNI_EMAIL_PATTERN), actualValue: value } };
  };
}
