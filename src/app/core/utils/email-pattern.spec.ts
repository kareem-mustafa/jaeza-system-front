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

  it('يرفض ازدواج @ مطابقةً للـbackend', () => {
    expect(isValidUniversityEmail('student@@svu.edu.eg')).toBeFalse();
  });

  it('يرفض المسافات داخل النص', () => {
    expect(isValidUniversityEmail('stu dent@svu.edu.eg')).toBeFalse();
  });

  it('يعمل trim و lowercase قبل المطابقة مطابقةً للـbackend', () => {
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

  it('يعيد null للبريد الصحيح (أحرف كبيرة مسموحة مطابقةً للـbackend)', () => {
    expect(validate(ctrl('Student@SVU.EDU.EG'))).toBeNull();
  });

  it('يعيد null للقيمة الفارغة (الـrequired هو الذي يتعامل معها)', () => {
    expect(validate(ctrl(''))).toBeNull();
    expect(validate(ctrl(null))).toBeNull();
  });

  it('يعيد error باسم pattern لبريد domain غير صحيح', () => {
    const result = validate(ctrl('student@gmail.com'));
    expect(result).not.toBeNull();
    expect(result!['pattern']).toBeTruthy();
  });
});
