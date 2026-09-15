// ============ Enums & Constants ============
export const ATTACHMENT_CATEGORIES = [
  'invoiceFile',
  'confirmationFile',
  'declarationFile',
  'journalFile',
  'certificateFile',
  'other',
] as const;

export type AttachmentCategory = (typeof ATTACHMENT_CATEGORIES)[number];

export const ATTACHMENT_CATEGORY_LABELS: Record<AttachmentCategory, string> = {
  invoiceFile: 'ملف الفاتورة',
  confirmationFile: 'ملف التأكيد',
  declarationFile: 'ملف الإقرار',
  journalFile: 'ملف المجلة',
  certificateFile: 'ملف الشهادة',
  other: 'أخرى',
};

// ============ Interfaces ============
export interface Attachment {
  _id: string;
  url: string;
  fileName: string;
  mimeType: string;
  category: AttachmentCategory;
  uploadedBy?: string;
  applicationId?: string;
  journalEntryId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateAttachmentDto {
  file: File;
  category?: AttachmentCategory;
  applicationId?: string;
  journalEntryId?: string;
}

export interface AttachmentRequestParams {
  url: string;
}

// ============ Helpers ============
export const isImage = (mimeType: string): boolean =>
  mimeType.startsWith('image/');

export const isPdf = (mimeType: string): boolean =>
  mimeType === 'application/pdf';

export const isPreviewable = (mimeType: string): boolean =>
  isImage(mimeType) || isPdf(mimeType);

export const getFileExtension = (fileName: string): string => {
  const idx = fileName.lastIndexOf('.');
  return idx >= 0 ? fileName.slice(idx + 1).toLowerCase() : '';
};
