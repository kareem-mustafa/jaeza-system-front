import { FormArray, FormGroup } from '@angular/forms';
import { AwardResearchSection } from './award-kinds.config';

/**
 * مُسلسِل واحد لبطاقات البحث لكل الجوائز.
 * نفس صيغة المفاتيح (أقواس مربعة) التي يتوقعها الباك في `applyItemFiles`.
 */

const authorId = (author: unknown): string => {
  if (author && typeof author === 'object') {
    return String((author as { _id?: string })._id || '');
  }
  return String(author ?? '');
};

export interface ResearchSerializeOptions {
  /** استثناء مقدّم الطلب من قائمة المؤلفين (يُضاف تلقائيًا في الباك). */
  skipAuthor?: (author: unknown) => boolean;
}

export const appendResearchEntry = (
  formData: FormData,
  section: AwardResearchSection,
  entry: FormGroup,
  index: number,
  options: ResearchSerializeOptions = {},
): void => {
  const prefix = `${section.arrayName}[${index}]`;
  const raw = entry.getRawValue() as Record<string, unknown>;

  if (raw['_id']) formData.append(`${prefix}[_id]`, String(raw['_id']));

  for (const [key, value] of Object.entries(raw)) {
    // journalRole / researcherRoles: حقول قديمة يرميها الباك — لا تُرسَل أصلًا.
    if (
      key === '_id' ||
      key === 'researchAuthors' ||
      key === 'attachments' ||
      key === 'journalRole' ||
      key === 'researcherRoles'
    ) {
      continue;
    }
    if (value === null || value === undefined) continue;
    formData.append(`${prefix}[${key}]`, String(value));
  }

  const authors = Array.isArray(raw['researchAuthors'])
    ? (raw['researchAuthors'] as unknown[])
    : [];
  authors
    .filter((author) => !options.skipAuthor?.(author))
    .map(authorId)
    .filter((id) => id.length > 0)
    .forEach((id, authorIndex) => {
      formData.append(`${prefix}[researchAuthors][${authorIndex}]`, id);
    });
};

export const appendResearchEntries = (
  formData: FormData,
  section: AwardResearchSection,
  entries: FormArray,
  options: ResearchSerializeOptions = {},
): void => {
  if (!section.enabled) return;
  entries.controls.forEach((control, index) => {
    appendResearchEntry(formData, section, control as FormGroup, index, options);
  });
};

export interface ResearchFileBuckets {
  newFiles?: Record<number, Record<string, File>>;
  removed?: Record<number, string[]>;
}

/**
 * ملفات بطاقات البحث: الجديد يُرفع، والمحذوف يُرسل فارغًا حتى يمسح الباك المرجع.
 */
export const appendResearchFiles = (
  formData: FormData,
  section: AwardResearchSection,
  buckets: ResearchFileBuckets,
): void => {
  if (!section.enabled) return;

  Object.entries(buckets.newFiles || {}).forEach(([index, files]) => {
    Object.entries(files || {}).forEach(([category, file]) => {
      formData.append(
        `${section.arrayName}[${index}][attachments][${category}]`,
        file,
        file.name,
      );
    });
  });

  Object.entries(buckets.removed || {}).forEach(([index, categories]) => {
    (categories || []).forEach((category) => {
      if (buckets.newFiles?.[Number(index)]?.[category]) return;
      formData.append(`${section.arrayName}[${index}][attachments][${category}]`, '');
    });
  });
};
