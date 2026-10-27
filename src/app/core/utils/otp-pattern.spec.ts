import { OTP_PATTERN, OTP_ERROR, isValidOtp } from './otp-pattern';

describe('otp-pattern (مطابق لـ backend otpSchema)', () => {
  it('يقبل 6 أرقام', () => {
    expect(isValidOtp('123456')).toBeTrue();
    expect(isValidOtp('000000')).toBeTrue();
  });

  it('يرفض أقل أو أكتر من 6', () => {
    expect(isValidOtp('12345')).toBeFalse();
    expect(isValidOtp('1234567')).toBeFalse();
  });

  it('يرفض الحروف (كانت تتخطى إلى السيرفر سابقًا)', () => {
    expect(isValidOtp('abcdef')).toBeFalse();
    expect(isValidOtp('12ab56')).toBeFalse();
  });

  it('يرفض الأرقام العربية', () => {
    expect(isValidOtp('١٢٣٤٥٦')).toBeFalse();
  });

  it('يعمل trim قبل المطابقة مطابقةً للـbackend', () => {
    expect(isValidOtp('  123456  ')).toBeTrue();
  });

  it('الرسالة مطابقة لرسالة الـbackend', () => {
    expect(OTP_ERROR).toBe('رمز التحقق يجب أن يكون 6 أرقام');
  });

  it('OTP_PATTERN مطابق لـ regex الـbackend', () => {
    expect(String(OTP_PATTERN)).toBe('/^\\d{6}$/');
  });
});
