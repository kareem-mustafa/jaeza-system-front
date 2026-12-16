/**
 * إعدادات كروت الملفات الموحّدة — حالة كل ملف (جاهز/جاري الرفع/تم/فشل)
 * وأيقونة نوع الملف من امتداده. مصدر واحد تستخدمه مكوّنات المرفقات.
 */
export type FileItemStatusKey = 'ready' | 'uploading' | 'success' | 'error';

export const FILE_STATUS_CONFIG: Record<FileItemStatusKey, { label: string; icon: string }> = {
  ready: { label: 'جاهز', icon: '' },
  uploading: { label: 'جاري الرفع', icon: 'fa-spinner fa-spin' },
  success: { label: 'تم الرفع', icon: 'fa-circle-check' },
  error: { label: 'فشل الرفع', icon: 'fa-circle-exclamation' },
};

/** أيقونة الملف حسب الامتداد (نفس قواعد file-item الحالية). */
export function fileIconForName(name: string | null | undefined): string {
  const lower = (name ?? '').toLowerCase();
  if (lower.endsWith('.pdf')) return 'fa-file-pdf';
  if (/\.(doc|docx)$/.test(lower)) return 'fa-file-word';
  if (/\.(xls|xlsx|csv)$/.test(lower)) return 'fa-file-excel';
  if (/\.(png|jpe?g|gif|webp|svg)$/.test(lower)) return 'fa-file-image';
  return 'fa-file-lines';
}
