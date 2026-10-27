import {
  getEffectiveStatus,
  getEffectiveRejectionReason,
  isEffectiveRejected,
  hasAnyRejectedEntry,
} from './effective-status';

describe('effective-status', () => {
  describe('getEffectiveStatus', () => {
    it('يعيد statusAfterGrievance إذا لم تكن فارغة', () => {
      expect(
        getEffectiveStatus({
          status: 'pending',
          statusAfterGrievance: 'approved',
        }),
      ).toBe('approved');
    });

    it('يتجاهل statusAfterGrievance الفارغة/المليانة مسافات', () => {
      expect(
        getEffectiveStatus({ status: 'pending', statusAfterGrievance: '' }),
      ).toBe('pending');
      expect(
        getEffectiveStatus({ status: 'pending', statusAfterGrievance: '   ' }),
      ).toBe('pending');
    });

    it('يعيد status الأصلي إذا لم يوجد statusAfterGrievance', () => {
      expect(getEffectiveStatus({ status: 'approved' })).toBe('approved');
      expect(getEffectiveStatus({ status: 'approved', statusAfterGrievance: null })).toBe(
        'approved',
      );
    });

    it('يعيد الحالة الخام إذا كان السجل فارغًا', () => {
      expect(getEffectiveStatus(null)).toBeNull();
      expect(getEffectiveStatus(undefined)).toBeUndefined();
      expect(getEffectiveStatus({})).toBeUndefined();
    });
  });

  describe('getEffectiveRejectionReason', () => {
    it('يفضّل rejectionReasonAfterGrievance', () => {
      expect(
        getEffectiveRejectionReason({
          rejectionReason: 'سبب قديم',
          rejectionReasonAfterGrievance: 'سبب جديد',
        }),
      ).toBe('سبب جديد');
    });

    it('يعيد rejectionReason إذا كان الآخر فارغًا', () => {
      expect(
        getEffectiveRejectionReason({
          rejectionReason: 'سبب قديم',
          rejectionReasonAfterGrievance: '',
        }),
      ).toBe('سبب قديم');
      expect(getEffectiveRejectionReason({})).toBeNull();
      expect(getEffectiveRejectionReason(null)).toBeNull();
    });

    it('يقصّ المسافات من السبب الجديد', () => {
      expect(
        getEffectiveRejectionReason({
          rejectionReasonAfterGrievance: '  سبب  ',
        }),
      ).toBe('سبب');
    });
  });

  describe('isEffectiveRejected / hasAnyRejectedEntry', () => {
    it('الحالة الفعّالة هي التي تحدد الرفض', () => {
      expect(isEffectiveRejected({ status: 'pending', statusAfterGrievance: 'rejected' })).toBe(
        true,
      );
      expect(isEffectiveRejected({ status: 'rejected', statusAfterGrievance: 'approved' })).toBe(
        false,
      );
      expect(isEffectiveRejected(null)).toBe(false);
    });

    it('hasAnyRejectedEntry يفحص كل البحوث', () => {
      expect(
        hasAnyRejectedEntry([
          { status: 'approved' },
          { status: 'pending', statusAfterGrievance: 'rejected' },
        ]),
      ).toBe(true);
      expect(hasAnyRejectedEntry([{ status: 'approved' }])).toBe(false);
      expect(hasAnyRejectedEntry()).toBe(false);
    });
  });
});
