/**
 * الدرجات: مصدر واحد لكل جائزة — يقرأ من award-hints.data.ts المولَّد من
 * config/awardHints في الخادم (الاستمارات الرسمية الست).
 *
 * كل شاشة تعرض حد البند وتلميحه من هنا: التفاصيل، التقييم، نموذج المتقدم،
 * التعديلات الاستثنائية، وتعديلات التحكيم. لا يُكتب حد أو تلميح في أي ملف آخر.
 */
import { AwardKindKey } from './award-kinds.config';
import {
  AWARD_HINTS,
  AwardHintField,
  AwardHintItem,
  AwardHintSection,
  AwardHints,
} from './award-hints.data';

export type { AwardHintField, AwardHintItem, AwardHintSection, AwardHints };

/** مفتاح الواجهة → معرّف الاستمارة الرسمية. */
const KIND_TO_ID: Readonly<Record<string, string>> = {
  superiority: 'superiority-general',
  encouraging: 'encouraging-general',
  appreciation: 'appreciation-general',
  superiorityHuman: 'superiority-human',
  encouragingHuman: 'encouraging-human',
  appreciationHuman: 'appreciation-human',
};

const cache = new Map<string, Map<string, AwardHintItem>>();

export const awardHintsOf = (kind: AwardKindKey | string): AwardHints | null =>
  AWARD_HINTS[KIND_TO_ID[kind] ?? ''] ?? null;

export const awardHintSections = (
  kind: AwardKindKey | string,
): readonly AwardHintSection[] => awardHintsOf(kind)?.sections ?? [];

export const awardHintSection = (
  kind: AwardKindKey | string,
  sectionKey: string,
): AwardHintSection | null =>
  awardHintSections(kind).find((section) => section.key === sectionKey) ?? null;

const itemsOf = (kind: AwardKindKey | string): Map<string, AwardHintItem> => {
  const id = String(kind);
  const cached = cache.get(id);
  if (cached) return cached;
  const map = new Map<string, AwardHintItem>();
  for (const section of awardHintSections(id)) {
    for (const item of section.items) map.set(item.key, item);
  }
  cache.set(id, map);
  return map;
};

export const awardHintItem = (
  kind: AwardKindKey | string,
  itemKey: string,
): AwardHintItem | null => itemsOf(kind).get(itemKey) ?? null;

/** الحد الأقصى للبند كما في الاستمارة الرسمية. */
export const awardHintMax = (
  kind: AwardKindKey | string,
  itemKey: string,
): number | undefined => awardHintItem(kind, itemKey)?.max;

/** نص التلميح الرسمي للبند (بلا أي إعادة صياغة). */
export const awardHintText = (
  kind: AwardKindKey | string,
  itemKey: string,
): string => awardHintItem(kind, itemKey)?.hint ?? '';

export const awardHintLabel = (
  kind: AwardKindKey | string,
  itemKey: string,
): string => awardHintItem(kind, itemKey)?.label ?? itemKey;

/** أقصى درجة للحقل الواحد داخل البند (لكل بحث أو دور أو مدخل). */
export const awardHintFieldMax = (
  kind: AwardKindKey | string,
  itemKey: string,
  fieldKey = 'score',
): number | undefined => {
  const item = awardHintItem(kind, itemKey);
  if (!item) return undefined;
  const field = item.fields.find((entry) => entry.key === fieldKey);
  if (field) return field.max;
  return Number.isFinite(item.fieldMax) ? item.fieldMax : item.max;
};

/** أسطر جدول البند (جدول المجلس أو مصفوفة الربع × الدور) كما تُعرض تحت التلميح. */
export const awardHintTableLines = (
  kind: AwardKindKey | string,
  itemKey: string,
): readonly string[] => awardHintItem(kind, itemKey)?.tables ?? [];

export const awardHintFields = (
  kind: AwardKindKey | string,
  itemKey: string,
): readonly AwardHintField[] => awardHintItem(kind, itemKey)?.fields ?? [];

/** خريطة التلميحات لكل بند + إجمالي كل قسم + الدرجة النهائية. */
export const awardHintScoreInfo = (
  kind: AwardKindKey | string,
): Readonly<Record<string, { label: string; hint: string; max: number }>> => {
  const award = awardHintsOf(kind);
  if (!award) return {};
  const info: Record<string, { label: string; hint: string; max: number }> = {};
  for (const section of award.sections) {
    for (const item of section.items) {
      const entry = { label: item.label, hint: item.hint, max: item.max };
      info[item.key] = entry;
      info[`${section.key}.${item.key}`] = entry;
    }
    info[`${section.key}.total`] = {
      label: `إجمالي ${section.label}`,
      hint: `مجموع بنود «${section.label}» بحد أقصى ${section.max}`,
      max: section.max,
    };
  }
  info['finalScore'] = {
    label: 'الدرجة النهائية',
    hint: `مجموع الأقسام بحد أقصى ${award.total}`,
    max: award.total,
  };
  return info;
};

/** بند التقييم المقابل لمفتاح قسم/كاتيجوري في الاستمارة. */
export const awardHintForCategory = (
  kind: AwardKindKey | string,
  categoryKey: string,
): AwardHintItem | null => {
  const item = awardHintItem(kind, categoryKey);
  if (item) return item;
  const section = awardHintSection(kind, categoryKey);
  if (!section) return null;
  // مفتاح قسم: تلميح القسم مجموع تلميحات بنوده.
  return {
    key: section.key,
    label: section.label,
    max: section.max,
    hint: section.items.map((entry) => entry.hint).join(' '),
    per: 'entry',
    path: section.path ?? section.key,
    section: section.key,
    fields: [{ key: 'score', label: 'الدرجة', max: section.max }],
  };
};
