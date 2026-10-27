/**
 * عرض "المؤلفين" في الـdropdowns وجوّه العرض.
 *
 * القاعدة المطلوبة: **يُمنع ظهور id** — الـid يجب أن يتحوّل لاسم،
 * وإذا لم نجد الاسم (محذوف/بيانات قديمة/القائمة لم تُحمّل بعد)
 * نعرض وصفًا واضحًا بدل معرّف 24 حرف.
 */
import { Author } from '../models/author';

/** نص بديل لمؤلف غير موجود في القائمة */
export const UNKNOWN_AUTHOR_LABEL = 'مؤلف غير متوفر';

/** هل القيمة ObjectId (شكل الـid القادم من الباك)؟ */
export const isObjectId = (value: unknown): boolean =>
  /^[0-9a-fA-F]{24}$/.test(String(value ?? '').trim());

/**
 * عرض قيمة مؤلف كاسم — أبداً ما نعرض الـid.
 *
 * يقبل:
 * - object عملته populate (`{ _id, nameAr, nameEn }`) أو النص القديم
 * - id من `researchAuthors`
 * - نص قديم حر (يتحوّل لخيار محجوز بنفس النص)
 */
export const authorLabel = (value: any, authors: Author[] = []): string => {
  if (value && typeof value === 'object') {
    const name = value.nameAr || value.nameEn || value.fullName;
    if (name) return name;
    return isObjectId(String(value._id || '')) ? UNKNOWN_AUTHOR_LABEL : String(value._id || '');
  }

  const v = String(value ?? '').trim();
  if (!v) return '';

  const found = authors.find((a) => a._id === v);
  if (found) return found.nameAr || found.nameEn || found.email || v;

  return isObjectId(v) ? UNKNOWN_AUTHOR_LABEL : v;
};
