import { toDateInputValue } from './date-input';

describe('toDateInputValue', () => {
  it('يحوّل تاريخ ISO-8601 القادم من الباك لـ YYYY-MM-DD', () => {
    // ✅ الباك بيخزّن `publishDate` كـ Mongoose Date فبيرجّعه ISO كامل
    expect(toDateInputValue('2026-09-30T00:00:00.000Z')).toBe('2026-09-30');
  });

  it('يتجاهل الوقت في الـISO', () => {
    expect(toDateInputValue('2026-09-30T13:45:12.001Z')).toBe('2026-09-30');
  });

  it('يخلي تاريخ بصيغة YYYY-MM-DD زي ما هو', () => {
    expect(toDateInputValue('2026-09-30')).toBe('2026-09-30');
  });

  it('م بيعملش timezone shift — التاريخ مش بيتغيّر حسب توقيت المتصفح', () => {
    // ✅ الباك بيخزّن التاريخ كـ UTC midnight، فالمفروض يفضل زي ما هو
    //    مهما كان الـtimezone المحلي.
    expect(toDateInputValue(new Date('2026-09-30T00:00:00.000Z'))).toBe(
      '2026-09-30',
    );
  });

  it('بيرجّع نص فاضي لو مفيش تاريخ', () => {
    expect(toDateInputValue(null)).toBe('');
    expect(toDateInputValue(undefined)).toBe('');
    expect(toDateInputValue('')).toBe('');
  });

  it('بيرجّع نص فاضي لو التاريخ مش صالح', () => {
    expect(toDateInputValue('not-a-date')).toBe('');
  });

  it('الناتج بيقبله تحقق isoDate بتاع الباك', () => {
    const isoDate = /^\d{4}-\d{2}-\d{2}$/;

    expect(toDateInputValue('2026-09-30T00:00:00.000Z')).toMatch(isoDate);
    expect(toDateInputValue('2026-01-01')).toMatch(isoDate);
  });
});
