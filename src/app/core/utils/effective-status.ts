/**
 * مصدر الحقيقة الوحيد للحالة الفعّالة في الفرونت.
 * مطابق 100% لـ `back-end/utils/effectiveStatus.js`:
 *
 *   الحالة الفعّالة   = statusAfterGrievance  لو مش فاضية، وإلا status
 *   سبب الرفض الفعّال = rejectionReasonAfterGrievance لو موجود، وإلا rejectionReason
 *
 * القاعدة بتُستخدم للبحوث (journal entries) أثناء فترة الاعتراض:
 * الباك بيحفظ النتيجة الجديدة في `statusAfterGrievance` لحد الخروج
 * من الاعتراض، والعرض/التقرير لازم يقرأ الحالة الفعّالة مش الخام.
 */

export interface EffectiveStatusRecord {
  status?: string | null;
  statusAfterGrievance?: string | null;
  rejectionReason?: string | null;
  rejectionReasonAfterGrievance?: string | null;
}

const isNonEmptyString = (value: unknown): value is string =>
  typeof value === 'string' && value.trim() !== '';

export const getEffectiveStatus = (
  record: EffectiveStatusRecord | null | undefined,
): string | null | undefined => {
  if (record == null) return record;
  return isNonEmptyString(record.statusAfterGrievance)
    ? record.statusAfterGrievance.trim()
    : record.status;
};

export const getEffectiveRejectionReason = (
  record: EffectiveStatusRecord | null | undefined,
): string | null => {
  if (!record) return null;
  return isNonEmptyString(record.rejectionReasonAfterGrievance)
    ? record.rejectionReasonAfterGrievance.trim()
    : record.rejectionReason || null;
};

/** هل الحالة الفعّالة "مرفوض"؟ (للبحوث) */
export const isEffectiveRejected = (
  record: EffectiveStatusRecord | null | undefined,
): boolean => getEffectiveStatus(record) === 'rejected';

/** هل فيه بحث واحد على الأقل حالتاه الفعّالة "مرفوض"؟ */
export const hasAnyRejectedEntry = (
  entries: EffectiveStatusRecord[] = [],
): boolean => entries.some(isEffectiveRejected);
