/**
 * تجميع ملفات الطلب المرجعية حسب البند، لعرضها للمحكّم كمجموعات
 * بتسمية وعدّاد بدل قائمة مسطّحة.
 */
export interface ReferenceFileLike {
  label?: string;
  category?: string;
  type?: string;
  itemType?: string;
  kind?: string;
}

export interface ReferenceFileGroup<T> {
  label: string;
  count: number;
  files: T[];
}

export const groupReferenceFiles = <T extends ReferenceFileLike>(
  files: readonly T[] | null | undefined,
  labelOf: (file: T) => string,
  fallback = 'ملفات أخرى',
): Array<ReferenceFileGroup<T>> => {
  const map = new Map<string, T[]>();
  (files || []).forEach((file) => {
    const label = String(labelOf(file) || '').trim() || fallback;
    const list = map.get(label) || [];
    list.push(file);
    map.set(label, list);
  });
  return Array.from(map, ([label, groupFiles]) => ({
    label,
    count: groupFiles.length,
    files: groupFiles,
  }));
};
