import {
  getEffectiveStatus,
  getEffectiveRejectionReason,
  isEffectiveRejected,
  hasAnyRejectedEntry,
} from './effective-status';

describe('effective-status', () => {
  describe('getEffectiveStatus', () => {
    it('يرجع statusAfterGrievance لو مش فاضي', () => {
      expect(
        getEffectiveStatus({
          status: 'pending',
          statusAfterGrievance: 'approved',
        }),
      ).toBe('approved');
    });

    it('يتجاهل statusAfterGrievance الفاضي/المليان مسافات', () => {
      expect(
        getEffectiveStatus({ status: 'pending', statusAfterGrievance: '' }),
      ).toBe('pending');
      expect(
        getEffectiveStatus({ status: 'pending', statusAfterGrievance: '   ' }),
      ).toBe('pending');
    });

    it('يرجع status الأصلي لو مافيش statusAfterGrievance', () => {
      expect(getEffectiveStatus({ status: 'approved' })).toBe('approved');
      expect(getEffectiveStatus({ status: 'approved', statusAfterGrievance: null })).toBe(
        'approved',
      );
    });

    it('يرجع الحالة الخام لو السجل فاضي', () => {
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

    it('يرجع rejectionReason لو الآخر فاضي', () => {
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
    it('الحالة الفعّالة هي اللي بتحدد الرفض', () => {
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
