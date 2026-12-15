/**
 * ============================================================================
 *  بيانات فريق العمل — المصدر الوحيد لتعديل بطاقات «فريق العمل»
 * ----------------------------------------------------------------------------
 *  • لتغيير الاسم أو المسمى الوظيفي: عدّل الحقلين `name` و `role` هنا فقط.
 *  • لإضافة صورة: ضع ملف الصورة داخل  src/assets/img/team/  ثم اكتب مساره
 *    في الحقل `image` (مثال: 'assets/img/team/president.jpg').
 *  • إذا تُرك `image` فارغًا (أو فشل تحميل الصورة) تُعرض أيقونة دائرية
 *    من `fallbackIcon` بنفس الحجم، فلا يتأثر تخطيط البطاقات.
 *  • العدد ثابت: 6 بطاقات = رئيس الجامعة (الأولى) + 5 أعضاء.
 * ============================================================================
 */
export interface TeamMember {
  /** الاسم الظاهر على البطاقة */
  name: string;
  /** المسمى الوظيفي داخل المنظومة */
  role: string;
  /** مسار الصورة داخل assets — اتركه فارغًا لعرض الأيقونة البديلة */
  image: string;
  /** أيقونة Font Awesome تُستخدم عند عدم توفر صورة */
  fallbackIcon: string;
  /** true لبطاقة رئيس الجامعة (البطاقة الأولى فقط) */
  isPresident?: boolean;
}

export const TEAM_MEMBERS: readonly TeamMember[] = [
  {
    name: 'أ.د. أحمد عكاوى',
    role: 'رئيس الجامعة',
    image: '/assets/img/akawy.jpg',
    fallbackIcon: 'fa-solid fa-user-tie',
    isPresident: true,
  },
  {
    name: 'أ.د. محمد وائل عبد العظيم',
    role: 'نائب رئيس الجامعة لشؤون الدراسات العليا والبحوث',
    image: 'assets/img/Mohamed Wael.jpeg',
    fallbackIcon: 'fa-solid fa-user',
  },
  {
    name: 'أ.م.د سامح محمد مصطفى',
    role: 'مشرف التطبيق',
    image: 'assets/img/samih.png',
    fallbackIcon: 'fa-solid fa-user',
  },
  {
    name: 'م. مصطفى أسامة',
    role: 'مهندس برمجيات',
    image: 'assets/img/Mustafa-Osama.png',
    fallbackIcon: 'fa-solid fa-user',
  },
  {
    name: 'م. كريم مصطفى',
    role: ' مهندس برمجيات',
    image: 'assets/img/Kareem-Elkady.jpeg',
    fallbackIcon: 'fa-solid fa-user',
  },
  {
    name: 'م. عبدالله عبدالعاطي',
    role: 'مهندس برمجيات',
    image: 'assets/img/Abdallah.jpeg',
    fallbackIcon: 'fa-solid fa-user',
  },
];
