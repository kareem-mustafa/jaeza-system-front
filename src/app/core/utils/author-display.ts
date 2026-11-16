/**
 * عرض "المؤلفين" في الـdropdowns وجوّه العرض.
 *
 * القاعدة المطلوبة: **يُمنع ظهور id أو `[object Object]`**.
 * الحقول قد تعود من الـAPI ككائنات مـpopulated (`{ _id, title }` / `{ nameAr }`)
 * أو كنصوص، لذلك نستخرج النص المقروء فقط ثم نبني سطر المؤلف.
 */
import { Author } from '../models/author';

/** نص بديل لمؤلف غير موجود في القائمة */
export const UNKNOWN_AUTHOR_LABEL = 'مؤلف غير متوفر';

/** هل القيمة ObjectId (شكل الـid القادم من الباك)؟ */
export const isObjectId = (value: unknown): boolean =>
  /^[0-9a-fA-F]{24}$/.test(String(value ?? '').trim());

const TEXT_KEYS = [
  'nameAr',
  'nameEn',
  'fullName',
  'name',
  'title',
  'titleAr',
  'titleEn',
  'label',
  'text',
];

/**
 * يحوّل أي قيمة (نص / كائن مرجع / كائن populated) إلى نص مقروء.
 * كائن بدون أي وصف نصي → '' (وليس `[object Object]`).
 */
export const readableText = (value: unknown): string => {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number') return String(value);
  if (typeof value === 'boolean') return '';

  if (typeof value === 'object') {
    const record = value as Record<string, unknown>;
    for (const key of TEXT_KEYS) {
      const candidate = record[key];
      if (typeof candidate === 'string' && candidate.trim()) {
        return candidate.trim();
      }
    }
  }

  return '';
};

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
    const name = readableText(value);
    if (name) return name;
    return isObjectId(String(value._id || ''))
      ? UNKNOWN_AUTHOR_LABEL
      : readableText(value._id) || UNKNOWN_AUTHOR_LABEL;
  }

  const v = String(value ?? '').trim();
  if (!v) return '';

  const found = authors.find((a) => a._id === v);
  if (found) return found.nameAr || found.nameEn || found.email || v;

  return isObjectId(v) ? UNKNOWN_AUTHOR_LABEL : v;
};

/**
 * سطر المؤلف الموحّد:
 *   الاسم — الدرجة العلمية — الكلية — القسم — الجامعة
 * مع تجاهل القيم الفارغة وإزالة التكرار (مثل "استاذ مساعد — استاذ مساعد").
 */
export const authorSubtitle = (author: any): string => {
  if (author === null || author === undefined) return '';

  if (typeof author === 'string') {
    return authorLabel(author);
  }

  if (typeof author !== 'object') return String(author);

  const parts = [
    readableText({
      nameAr: author.nameAr,
      nameEn: author.nameEn,
      fullName: author.fullName,
      name: author.name,
    }) || authorLabel(author),
    readableText(author.academicDegree ?? author.scientificDegree ?? author.degree),
    readableText(author.faculty ?? author.college),
    readableText(author.department),
    readableText(author.university),
  ];

  const seen = new Set<string>();
  const clean: string[] = [];

  for (const part of parts) {
    const value = String(part ?? '').trim();
    if (!value) continue;
    const key = value.replace(/\s+/g, ' ');
    if (seen.has(key)) continue;
    seen.add(key);
    clean.push(value);
  }

  return clean.join(' — ');
};
