import { NID_PATTERN, NID_ERROR, isValidNid } from './nid-pattern';

describe('nid-pattern (مطابق لـ backend nidSchema)', () => {
  it('يقبل 14 رقم', () => {
    expect(isValidNid('12345678901234')).toBeTrue();
  });

  it('يرفض أقل أو أكتر من 14 رقم', () => {
    expect(isValidNid('1234567890123')).toBeFalse();
    expect(isValidNid('123456789012345')).toBeFalse();
  });

  it('يرفض الحروف', () => {
    expect(isValidNid('1234567890123a')).toBeFalse();
    expect(isValidNid('abcdefghijklmn')).toBeFalse();
  });

  it('يرفض الأرقام العربية', () => {
    expect(isValidNid('١٢٣٤٥٦٧٨٩٠١٢٣٤')).toBeFalse();
  });

  it('يعمل trim قبل المطابقة مطابقةً للـbackend', () => {
    expect(isValidNid('  12345678901234  ')).toBeTrue();
  });

  it('الرسالة مطابقة لرسالة الـbackend', () => {
    expect(NID_ERROR).toBe('الرقم القومي يجب أن يكون 14 رقماً');
  });

  it('NID_PATTERN مطابق لـ regex الـbackend', () => {
    expect(String(NID_PATTERN)).toBe('/^\\d{14}$/');
  });
});
