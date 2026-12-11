/**
 * مصدر الحقيقة الوحيد للحالة الفعّالة في الفرونت.
 * مطابق 100% لـ `back-end/utils/effectiveStatus.js`:
 *
 *   الحالة الفعّالة   = statusAfterGrievance  إذا لم تكن فارغة، وإلا status
 *   سبب الرفض الفعّال = rejectionReasonAfterGrievance إن وُجد، وإلا rejectionReason
 *
 * القاعدة تُستخدم للبحوث (journal entries) أثناء فترة التظلم:
 * الباك يحفظ النتيجة الجديدة في `statusAfterGrievance` حتى الخروج
 * من التظلم، والعرض/التقرير يجب أن يقرأ الحالة الفعّالة لا الخام.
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
