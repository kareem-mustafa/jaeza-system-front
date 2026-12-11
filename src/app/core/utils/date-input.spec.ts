import { toDateInputValue } from './date-input';

describe('toDateInputValue', () => {
  it('يحوّل تاريخ ISO-8601 القادم من الباك لـ YYYY-MM-DD', () => {
    // ✅ الباك يخزّن `publishDate` كـ Mongoose Date فيعيده ISO كامل
    expect(toDateInputValue('2026-09-30T00:00:00.000Z')).toBe('2026-09-30');
  });

  it('يتجاهل الوقت في الـISO', () => {
    expect(toDateInputValue('2026-09-30T13:45:12.001Z')).toBe('2026-09-30');
  });

  it('يجعل تاريخًا بصيغة YYYY-MM-DD كما هو', () => {
    expect(toDateInputValue('2026-09-30')).toBe('2026-09-30');
  });

  it('لا يعمل timezone shift — التاريخ لا يتغيّر حسب توقيت المتصفح', () => {
    // ✅ الباك يخزّن التاريخ كـ UTC midnight، فيفترض أن يبقى كما هو
    //    مهما كان الـtimezone المحلي.
    expect(toDateInputValue(new Date('2026-09-30T00:00:00.000Z'))).toBe(
      '2026-09-30',
    );
  });

  it('يعيد نصًا فارغًا إذا لم يوجد تاريخ', () => {
    expect(toDateInputValue(null)).toBe('');
    expect(toDateInputValue(undefined)).toBe('');
    expect(toDateInputValue('')).toBe('');
  });

  it('يعيد نصًا فارغًا إذا كان التاريخ غير صالح', () => {
    expect(toDateInputValue('not-a-date')).toBe('');
  });

  it('يواجه الناتج تحقق isoDate الخاص بالباك', () => {
    const isoDate = /^\d{4}-\d{2}-\d{2}$/;

    expect(toDateInputValue('2026-09-30T00:00:00.000Z')).toMatch(isoDate);
    expect(toDateInputValue('2026-01-01')).toMatch(isoDate);
  });
});
