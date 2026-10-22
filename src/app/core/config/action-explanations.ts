// شرح كل إجراء مهم — في ملف واحد مركزي.
//
// أي زرار مهم (تقديم، حفظ مسودة، حذف، تعيين/استبدال محكّم، تظلم، تغيير حالة،
// إنشاء/حذف تقرير) بياخد شرحه من هنا، فالرسايل مش متكررة في كل component.
//
// الشكل المطلوب في المودال:
//  - إيه الحالة قبل وبعد
//  - هل ينفع ترجع فيها ولا لأ
//  - إيه البديل لو مش عايز تعملها

export type ActionTone = 'primary' | 'danger' | 'warning';

export interface ActionExplanation {
  /** عنوان المودال */
  title: string;
  /** نص السؤال الأساسي */
  message: string;
  /** الحالة قبل الإجراء */
  statusBefore?: string;
  /** الحالة بعد الإجراء */
  statusAfter?: string;
  /** هل الإجراء قابل للتراجع؟ */
  reversible: boolean;
  /** نص «لا يمكن التراجع» (لما reversible = false) */
  undoWarning?: string;
  /** البديل لو المستخدم مش عايز يعمل الإجراء */
  alternative?: string;
  /** نص زرار التأكيد */
  confirmText: string;
  /** نص زرار الإلغاء */
  cancelText: string;
  /** نبرة المودال */
  tone: ActionTone;
  /** تلميح صغير على الزرار نفسه (title attribute) */
  tooltip: string;
}

export type ActionKey =
  | 'submitApplication'
  | 'saveDraft'
  | 'deleteApplication'
  | 'assignJudges'
  | 'replaceJudge'
  | 'submitGrievance'
  | 'changeStatus'
  | 'createReport'
  | 'deleteReport'
  | 'startJudging'
  | 'finishJudging'
  | 'deleteResearchEntry';

export const ACTION_EXPLANATIONS: Record<ActionKey, ActionExplanation> = {
  /* ───────── تقديم الطلب ───────── */
  submitApplication: {
    title: 'تأكيد تقديم الطلب',
    message: 'هل أنت متأكد من تقديم الطلب؟',
    statusBefore: 'مسودة',
    statusAfter: 'معلّق (قيد المراجعة)',
    reversible: false,
    undoWarning: 'مش هينفع تعدّل في الطلب بعد التقديم.',
    alternative: 'لو لسه فيه نواقص، الغي و«احفظ كمسودة» الأول.',
    confirmText: 'نعم، قدّم الطلب',
    cancelText: 'إلغاء',
    tone: 'primary',
    tooltip: 'تقديم الطلب للمراجعة — بعد التقديم مش هينفع تعدّل فيه',
  },

  /* ───────── حفظ كمسودة ───────── */
  saveDraft: {
    title: 'حفظ الطلب كمسودة',
    message: 'هتحفظ الطلب كمسودة وتقدر ترجعله وتكمّل في أي وقت.',
    statusBefore: 'الطلب الحالي',
    statusAfter: 'مسودة',
    reversible: true,
    undoWarning: '',
    alternative: 'لو عايز تبعت الطلب للمراجعة دلوقتي، استخدم «تقديم الطلب».',
    confirmText: 'نعم، احفظ كمسودة',
    cancelText: 'إلغاء',
    tone: 'primary',
    tooltip: 'حفظ الطلب كمسودة — تقدر ترجعله وتكمّل في أي وقت',
  },

  /* ───────── حذف الطلب ───────── */
  deleteApplication: {
    title: 'تأكيد حذف الطلب',
    message: 'هل أنت متأكد من حذف الطلب؟',
    statusBefore: 'الطلب موجود',
    statusAfter: 'الطلب هيتشال نهائيًا',
    reversible: false,
    undoWarning: 'الحذف نهائي ومش هينفع ترجع للطلب بعد كده.',
    alternative: 'لو محتاج تفضل محتفظ بالبيانات، احفظه كمسودة بدل ما تحذفه.',
    confirmText: 'نعم، احذف الطلب',
    cancelText: 'إلغاء',
    tone: 'danger',
    tooltip: 'حذف الطلب نهائيًا — مش هينفع ترجعه',
  },

  /* ───────── تعيين المحكّمين ───────── */
  assignJudges: {
    title: 'تأكيد تعيين المحكّمين',
    message: 'هل أنت متأكد من تعيين المحكّمين على الطلب؟',
    statusBefore: 'الطلب من غير محكّمين',
    statusAfter: 'الطلب هيتعيّن عليه 3 محكّمين نشطين',
    reversible: true,
    undoWarning: '',
    alternative: 'تقدر تغيّر التعيين في أي وقت من نفس المودال.',
    confirmText: 'نعم، عيّن المحكّمين',
    cancelText: 'إلغاء',
    tone: 'primary',
    tooltip: 'تعيين 3 محكّمين نشطين على الطلب',
  },

  /* ───────── استبدال محكّم ───────── */
  replaceJudge: {
    title: 'تأكيد استبدال المحكّم',
    message: 'هل أنت متأكد من استبدال المحكّم؟',
    statusBefore: 'المحكّم الحالي هيتشال من القائمة النشطة',
    statusAfter: 'المحكّم الجديد هيتعيّن (3 محكّمين نشطين)',
    reversible: true,
    undoWarning: '',
    alternative: 'لو المحكّم لسه عايز يكمّل، سيبه في القائمة النشطة.',
    confirmText: 'نعم، استبدل المحكّم',
    cancelText: 'إلغاء',
    tone: 'warning',
    tooltip: 'استبدال أحد المحكّمين — القديم هيتسجّل في سجل الاستبدالات',
  },

  /* ───────── التظلم ───────── */
  submitGrievance: {
    title: 'تأكيد تقديم التظلم',
    message: 'هل أنت متأكد من تقديم التظلم؟',
    statusBefore: 'الطلب قيد المراجعة',
    statusAfter: 'الطلب هيتحوّل إلى «قيد تظلم»',
    reversible: false,
    undoWarning: 'بعد التظلم مش هينفع تعدّل في الطلب لحد ما اللجنة ترد.',
    alternative: 'لو عايز تصحّح بيانات، استخدم «تعديل بعد التظلم» بعد ما تفتح لك الإدارة.',
    confirmText: 'نعم، قدّم التظلم',
    cancelText: 'إلغاء',
    tone: 'warning',
    tooltip: 'تقديم تظلم على نتيجة الطلب',
  },

  /* ───────── تغيير حالة الطلب ───────── */
  changeStatus: {
    title: 'تأكيد تغيير حالة الطلب',
    message: 'هل أنت متأكد من تغيير حالة الطلب؟',
    statusBefore: 'الحالة الحالية',
    statusAfter: 'الحالة الجديدة',
    reversible: true,
    undoWarning: '',
    alternative: 'لو غلطت، ارجع الحالة القديمة من نفس المكان.',
    confirmText: 'نعم، غيّر الحالة',
    cancelText: 'إلغاء',
    tone: 'warning',
    tooltip: 'تغيير حالة الطلب — البديل هو الرجوع للحالة القديمة',
  },

  /* ───────── إنشاء تقرير ───────── */
  createReport: {
    title: 'تأكيد إنشاء التقرير',
    message: 'هل أنت متأكد من إنشاء تقرير التقييم؟',
    statusBefore: 'مفيش تقرير لهذا الطلب',
    statusAfter: 'التقرير هيتولّد ويتحفظ باسمك',
    reversible: true,
    undoWarning: '',
    alternative: 'تقدر تحذف التقرير اللي أنشأته في أي وقت.',
    confirmText: 'نعم، أنشئ التقرير',
    cancelText: 'إلغاء',
    tone: 'primary',
    tooltip: 'إنشاء تقرير التقييم (PDF) وحفظه باسمك',
  },

  /* ───────── حذف تقرير ───────── */
  deleteReport: {
    title: 'تأكيد حذف التقرير',
    message: 'هل أنت متأكد من حذف التقرير؟',
    statusBefore: 'التقرير موجود',
    statusAfter: 'التقرير هيتشال من السيرفر نهائيًا',
    reversible: false,
    undoWarning: 'الحذف نهائي ومش هينفع ترجع التقرير بعد كده.',
    alternative: 'لو محتاج نسخة، نزّلها الأول قبل ما تحذف.',
    confirmText: 'نعم، احذف التقرير',
    cancelText: 'إلغاء',
    tone: 'danger',
    tooltip: 'حذف التقرير نهائيًا',
  },

  /* ───────── بدء / إنهاء التحكيم ───────── */
  startJudging: {
    title: 'تأكيد بدء التحكيم',
    message: 'هل أنت متأكد من بدء التحكيم على الطلب؟',
    statusBefore: 'لم يبدأ التحكيم',
    statusAfter: 'بدأ التحكيم',
    reversible: false,
    undoWarning: 'مش هينفع ترجع لحالة «لم يبدأ» بعد ما تبدأ.',
    alternative: 'لو لسه مش جاهز، سيب الطلب زي ما هو.',
    confirmText: 'نعم، ابدأ التحكيم',
    cancelText: 'إلغاء',
    tone: 'primary',
    tooltip: 'بدء التحكيم على الطلب',
  },

  finishJudging: {
    title: 'تأكيد إنهاء التحكيم',
    message: 'هل أنت متأكد من إنهاء التحكيم؟',
    statusBefore: 'بدأ التحكيم',
    statusAfter: 'أنهى التحكيم',
    reversible: false,
    undoWarning: 'بعد الإنهاء مش هينفع تعدّل تقييمك.',
    alternative: 'لو لسه فاضل عليك، كمّل التحكيم الأول.',
    confirmText: 'نعم، أنهِ التحكيم',
    cancelText: 'إلغاء',
    tone: 'warning',
    tooltip: 'إنهاء التحكيم — بعده مش هينفع تعدّل التقييم',
  },

  /* ───────── حذف بحث ───────── */
  deleteResearchEntry: {
    title: 'تأكيد حذف البحث',
    message: 'هل أنت متأكد من حذف البحث من الطلب؟',
    statusBefore: 'البحث موجود في الطلب',
    statusAfter: 'البحث هيتشال من الطلب',
    reversible: false,
    undoWarning: 'الحذف نهائي ومش هينفع ترجع البحث بعد كده.',
    alternative: 'لو غلطت، الغي الحذف.',
    confirmText: 'نعم، احذف البحث',
    cancelText: 'إلغاء',
    tone: 'danger',
    tooltip: 'حذف بحث من الطلب',
  },
};

/* بيساعد يبني نص المودال من ملف الإعدادات */
export const actionExplanation = (key: ActionKey): ActionExplanation =>
  ACTION_EXPLANATIONS[key];
