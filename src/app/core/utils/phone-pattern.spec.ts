import { EGYPT_PHONE_PATTERN, EGYPT_PHONE_ERROR, isValidEgyptianPhone } from './phone-pattern';

describe('phone-pattern (مطابق لـ backend phoneSchema)', () => {
  it('يقبل كل البدايات الصحيحة 010/011/012/015', () => {
    expect(isValidEgyptianPhone('01012345678')).toBeTrue();
    expect(isValidEgyptianPhone('01112345678')).toBeTrue();
    expect(isValidEgyptianPhone('01212345678')).toBeTrue();
    expect(isValidEgyptianPhone('01512345678')).toBeTrue();
  });

  it('يرفض البدايات غير الصحيحة 013/014/016', () => {
    expect(isValidEgyptianPhone('01312345678')).toBeFalse();
    expect(isValidEgyptianPhone('01412345678')).toBeFalse();
    expect(isValidEgyptianPhone('01612345678')).toBeFalse();
  });

  it('يرفض الأقصر أو الأطول من 11 رقم', () => {
    expect(isValidEgyptianPhone('0101234567')).toBeFalse();
    expect(isValidEgyptianPhone('010123456789')).toBeFalse();
  });

  it('يرفض الحروف والرموز', () => {
    expect(isValidEgyptianPhone('0101234567a')).toBeFalse();
    expect(isValidEgyptianPhone('+20101234567')).toBeFalse();
  });

  it('يعمل trim قبل المطابقة مطابقةً للـbackend', () => {
    expect(isValidEgyptianPhone('  01012345678  ')).toBeTrue();
  });

  it('الرسالة مطابقة لرسالة الـbackend', () => {
    expect(EGYPT_PHONE_ERROR).toBe(
      'رقم الهاتف غير صالح (يجب أن يبدأ بـ 010، 011، 012، 015 ويتبعه 8 أرقام)'
    );
  });

  it('EGYPT_PHONE_PATTERN مطابق لـ regex الـbackend', () => {
    expect(String(EGYPT_PHONE_PATTERN)).toBe('/^(01)(0|1|2|5)[0-9]{8}$/');
  });
});
