/**
 * الرقم الذي تُطبعه بطاقة الملف بجانب تسمية البند، مثل «جائزة عالمية × 4».
 *
 * الأصل هو عدد البند نفسه — نفس الحقل الذي تطبعه شارة الصف — حتى يتفق
 * الرقمان دائمًا ولا يقرأ المستخدم رقمين مختلفين على السطر نفسه.
 * ولا نرجع إلى عدد الملفات إلا حين لا يحمل البند حقل عدد أصلًا؛
 * فإذا كانت الملفات أقل من العدد فذلك نقص في بيانات الطلب،
 * ولا يجوز أن تخفيه تسمية البطاقة.
 */
export function fileCardCount(
  itemCount: number | null | undefined,
  fileCount: number,
): number {
  return typeof itemCount === 'number' && Number.isFinite(itemCount)
    ? itemCount
    : fileCount;
}
