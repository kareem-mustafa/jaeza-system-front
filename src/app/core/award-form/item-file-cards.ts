/**
 * بطاقات ملفات البند الواحد: بطاقة لكل بند فرعي مفعّل وله ملف،
 * بتسمية البند الفرعي نفسه وعدده هو — لا بجملة البند الكاملة ولا بمجموع الصف.
 *
 * مثال: بند «جائزة أو منحة أو براءة اختراع عالمية» يحمل ثلاثة بنود فرعية
 * (جائزة، منحة، براءة اختراع) بعدد لكل واحد منها؛ فتُعرض ثلاث بطاقات
 * «جائزة عالمية × 2» و«منحة عالمية × 1» و«براءة اختراع عالمية × 1»،
 * بينما تبقى شارة الصف مجموع البنود الفرعية كما يحسبها الخادم.
 *
 * البند الفرعي غير المفعّل أو الذي بلا ملف لا يُنتج بطاقة، لكنه يبقى
 * داخل مجموع الشارة لأن الخادم هو من يحسبه.
 */
export interface ItemFileCard {
  /** تسمية البند الفرعي وحدته، مثل «منحة عالمية». */
  label: string;
  /** عدد البند الفرعي كما في بيانات الطلب (null إن لم يحمل عددًا). */
  count: number | null;
  /** رابط ملف البند الفرعي. */
  url: string;
}

/** أسماء البنود الفرعية كما تأتي مفاتيح من الخادم. */
const SUB_ITEM_NAMES: Record<string, string> = {
  award: 'جائزة',
  grants: 'منحة',
  grant: 'منحة',
  patents: 'براءة اختراع',
  patent: 'براءة اختراع',
};

/** نطاق البند كما في آخر تسميته: «عالمية» من «جائزة أو منحة أو براءة اختراع عالمية». */
function scopeOf(label: string): string {
  const match = String(label || '').match(/^(?:جائزة أو منحة أو براءة اختراع)\s+(.+)$/);
  return match ? match[1].trim() : '';
}

export function fileCardsFor(label: string, holder: unknown): ItemFileCard[] {
  const cards: ItemFileCard[] = [];
  const scope = scopeOf(label);

  const walk = (node: unknown, key: string | null): void => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      node.forEach((child) => walk(child, key));
      return;
    }
    const record = node as Record<string, unknown>;
    const file = typeof record['file'] === 'string' ? record['file'] : '';
    if (file) {
      if (record['active'] === false) return;
      const subName = key ? SUB_ITEM_NAMES[key] || '' : '';
      const count = typeof record['count'] === 'number' ? record['count'] : null;
      cards.push({
        url: file,
        count,
        label: subName ? (scope ? `${subName} ${scope}` : subName) : label,
      });
      return;
    }
    Object.entries(record).forEach(([childKey, child]) => {
      if (childKey === '_id' || childKey === 'active') return;
      walk(child, childKey);
    });
  };

  walk(holder, null);
  return cards;
}
