import { UNI_EMAIL_PATTERN, UNI_EMAIL_ERROR, isValidUniversityEmail, universityEmailValidator } from './email-pattern';

describe('email-pattern (مطابق لـ backend emailSchema)', () => {
  it('يقبل البريد المنتهي بـ svu.edu.eg', () => {
    expect(isValidUniversityEmail('student@svu.edu.eg')).toBeTrue();
  });

  it('يقبل البريد المنتهي بـ svnu.edu.eg', () => {
    expect(isValidUniversityEmail('student@svnu.edu.eg')).toBeTrue();
  });

  it('يرفض أي domain آخر', () => {
    expect(isValidUniversityEmail('student@gmail.com')).toBeFalse();
    expect(isValidUniversityEmail('student@svu.edu.com')).toBeFalse();
  });

  it('يرفض النص بدون @', () => {
    expect(isValidUniversityEmail('studentsvu.edu.eg')).toBeFalse();
  });

  it('يرفض ازدواج @ زي الـbackend', () => {
    expect(isValidUniversityEmail('student@@svu.edu.eg')).toBeFalse();
  });

  it('يرفض المسافات داخل النص', () => {
    expect(isValidUniversityEmail('stu dent@svu.edu.eg')).toBeFalse();
  });

  it('بيعمل trim و lowercase قبل المطابقة زي الـbackend', () => {
    expect(isValidUniversityEmail('  Student@SVU.EDU.EG  ')).toBeTrue();
  });

  it('الرسالة مطابقة لرسالة الـbackend', () => {
    expect(UNI_EMAIL_ERROR).toBe(
      'البريد الإلكتروني يجب أن ينتهي بـ svu.edu.eg أو svnu.edu.eg'
    );
  });

  it('UNI_EMAIL_PATTERN مطابق لـ regex الـbackend', () => {
    expect(String(UNI_EMAIL_PATTERN)).toBe('/^(?!.*@@)(?=.*@)\\S*(svu|svnu)\\.edu\\.eg$/');
  });
});

describe('universityEmailValidator', () => {
  const validate = universityEmailValidator();
  const ctrl = (value: any) => ({ value } as any);

  it('بيرجع null للبريد الصح (أحرف كبيرة مسموحة زي الـbackend)', () => {
    expect(validate(ctrl('Student@SVU.EDU.EG'))).toBeNull();
  });

  it('بيرجع null للقيمة الفاضية (الـrequired هو اللي بيتعامل معاها)', () => {
    expect(validate(ctrl(''))).toBeNull();
    expect(validate(ctrl(null))).toBeNull();
  });

  it('بيرجع error باسم pattern لبريد domain غلط', () => {
    const result = validate(ctrl('student@gmail.com'));
    expect(result).not.toBeNull();
    expect(result!['pattern']).toBeTruthy();
  });
});
