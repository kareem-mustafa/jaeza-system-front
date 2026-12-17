/**
 * ترتيب الأقسام والبنود كما في إعدادات الاستمارة الرسمية (award-hints.data
 * المولّد من config/awardHints في الخادم). مصدر واحد للترتيب في التحكيم
 * وصفحة التفاصيل، فلا ينحرف أي منهما عن الورقة.
 */
import { awardHintSections } from './award-hints.config';

export const sectionRank = (kind: string, sectionKey: string): number => {
  const index = awardHintSections(kind).findIndex((section) => section.key === sectionKey);
  return index < 0 ? Number.MAX_SAFE_INTEGER : index;
};

export const itemRank = (kind: string, sectionKey: string, itemKey: string): number => {
  const section = awardHintSections(kind).find((entry) => entry.key === sectionKey);
  if (!section) return Number.MAX_SAFE_INTEGER;
  const index = section.items.findIndex((item) => item.key === itemKey);
  return index < 0 ? Number.MAX_SAFE_INTEGER : index;
};

/** يرتب المجموعات وبنودها بترتيب الإعدادات، ويحافظ على الترتيب الحالي عند التعادل. */
export const sortByConfig = <G extends { key: string; criteria: Array<{ path: string }> }>(
  kind: string,
  groups: readonly G[],
): G[] =>
  groups
    .map((group, index) => ({
      group: {
        ...group,
        criteria: [...group.criteria].sort(
          (a, b) => itemRank(kind, group.key, a.path) - itemRank(kind, group.key, b.path),
        ),
      },
      index,
    }))
    .sort(
      (a, b) =>
        sectionRank(kind, a.group.key) - sectionRank(kind, b.group.key) || a.index - b.index,
    )
    .map((entry) => entry.group);

/** يرتب مجموعات صفحة التفاصيل بترتيب بنود النشاط العلمي في الإعدادات. */
export const sortActivityGroupsByConfig = <G extends { key: string }>(
  kind: string,
  groups: readonly G[],
  itemKeyOf: (groupKey: string) => string | undefined,
): G[] =>
  groups
    .map((group, index) => ({ group, index, rank: itemRank(kind, 'scientificActivity', itemKeyOf(group.key) || '') }))
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .map((entry) => entry.group);
